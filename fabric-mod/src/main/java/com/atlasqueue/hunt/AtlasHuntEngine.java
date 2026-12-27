package com.atlasqueue.hunt;

import com.atlasqueue.config.AtlasConfig;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.ClientPlayerEntity;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.component.DataComponentTypes;
import net.minecraft.entity.player.PlayerInventory;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.screen.GenericContainerScreenHandler;
import net.minecraft.screen.HopperScreenHandler;
import net.minecraft.screen.ScreenHandler;
import net.minecraft.screen.ShulkerBoxScreenHandler;
import net.minecraft.screen.slot.Slot;
import net.minecraft.screen.slot.SlotActionType;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;

public class AtlasHuntEngine {
    public enum HuntState {
        IDLE,
        TRAVELING,
        SCANNING,
        PAUSED
    }

    private static HuntState state = HuntState.IDLE;
    private static AtlasQueueManager.EvaluatedPick activePick = null;
    private static int scanTicksElapsed = 0;
    private static int foundInCurrentTarget = 0;
    private static int sessionApplesCollected = 0;
    private static int lastDistanceBlocks = 0;
    private static long lastContainerActionMs = 0L;
    private static int lastOpenSyncId = -1;
    private static long containerOpenedAtMs = 0L;
    private static boolean holdingAutoWalk = false;
    private static boolean pendingResumeOnJoin = false;

    public static HuntState getState() {
        return state;
    }

    public static boolean isRunning() {
        return state == HuntState.TRAVELING || state == HuntState.SCANNING;
    }

    public static AtlasQueueManager.EvaluatedPick getActivePick() {
        return activePick;
    }

    public static int getLastDistanceBlocks() {
        return lastDistanceBlocks;
    }

    public static int getScanSecondsRemaining() {
        int limit = Math.max(5, AtlasConfig.get().boundedScanSeconds);
        int elapsedSec = scanTicksElapsed / 20;
        return Math.max(0, limit - elapsedSec);
    }

    public static int getSessionApplesCollected() {
        return sessionApplesCollected;
    }

    public static void toggleHunt(MinecraftClient client) {
        if (isRunning()) {
            pauseHunt(client);
        } else {
            startHunt(client);
        }
    }

    public static void startHunt(MinecraftClient client) {
        AtlasQueueManager.ensureLoaded();
        AtlasConfig cfg = AtlasConfig.get();

        if (client == null || client.player == null || client.world == null) {
            pendingResumeOnJoin = true;
            state = HuntState.PAUSED;
            return;
        }

        pendingResumeOnJoin = false;
        String dim = currentDimension(client.world);
        AtlasQueueManager.EvaluatedPick pick = AtlasQueueManager.pickNextBest(
                client.player.getX(), client.player.getZ(), dim, cfg
        );
        if (pick == null) {
            state = HuntState.IDLE;
            activePick = null;
            sendFeedback(client, Text.literal("[Atlas Queue] No eligible targets left in queue. Add targets or clear cooldowns.")
                    .formatted(Formatting.YELLOW));
            return;
        }

        activePick = pick;
        state = HuntState.TRAVELING;
        scanTicksElapsed = 0;
        foundInCurrentTarget = 0;
        dispatchNavigation(client, cfg, pick, dim);
    }

    public static void pauseHunt(MinecraftClient client) {
        pendingResumeOnJoin = false;
        releaseAutoWalk(client);
        if (AtlasConfig.get().baritoneAutoDispatch) {
            BaritoneBridge.cancel();
        }
        if (isRunning()) {
            state = HuntState.PAUSED;
            sendFeedback(client, Text.literal("[Atlas Queue] Hunt paused. Press H or /atlas start to resume.")
                    .formatted(Formatting.GOLD));
        }
    }

    public static void stopHunt(MinecraftClient client) {
        pendingResumeOnJoin = false;
        releaseAutoWalk(client);
        if (AtlasConfig.get().baritoneAutoDispatch) {
            BaritoneBridge.cancel();
        }
        state = HuntState.IDLE;
        activePick = null;
        scanTicksElapsed = 0;
        foundInCurrentTarget = 0;
        sendFeedback(client, Text.literal("[Atlas Queue] Hunt stopped.").formatted(Formatting.GRAY));
    }

    public static void nextTarget(MinecraftClient client, boolean markEmptyCooldown) {
        if (activePick != null && markEmptyCooldown) {
            AtlasQueueManager.blacklistTarget(
                    activePick.target,
                    "empty_loot",
                    false,
                    AtlasConfig.get().defaultCooldownHours
            );
        }
        activePick = null;
        scanTicksElapsed = 0;
        foundInCurrentTarget = 0;
        startHunt(client);
    }

    public static void onDisconnect(MinecraftClient client) {
        releaseAutoWalk(client);
        if (AtlasConfig.get().baritoneAutoDispatch) {
            BaritoneBridge.cancel();
        }
        if (isRunning()) {
            state = HuntState.PAUSED;
            pendingResumeOnJoin = AtlasConfig.get().autoRequeueOnDisconnect;
        }
    }

    public static void tick(MinecraftClient client) {
        if (client == null || client.player == null || client.world == null) {
            releaseAutoWalk(client);
            return;
        }

        if (pendingResumeOnJoin && state == HuntState.PAUSED) {
            pendingResumeOnJoin = false;
            startHunt(client);
            return;
        }

        if (!isRunning() || activePick == null) {
            releaseAutoWalk(client);
            return;
        }

        AtlasConfig cfg = AtlasConfig.get();
        ClientPlayerEntity player = client.player;
        String dim = currentDimension(client.world);
        AtlasQueueManager.Coords navCoords = resolveNavCoords(activePick.target, dim, cfg);

        double dx = navCoords.x - player.getX();
        double dz = navCoords.z - player.getZ();
        double horizDist = Math.hypot(dx, dz);
        lastDistanceBlocks = (int) Math.round(horizDist);

        scanOpenedContainers(client, cfg);

        if (state == HuntState.TRAVELING) {
            if (horizDist <= 48.0) {
                state = HuntState.SCANNING;
                scanTicksElapsed = 0;
                releaseAutoWalk(client);
                if (cfg.baritoneAutoDispatch && BaritoneBridge.isAvailable()) {
                    BaritoneBridge.cancel();
                }
                sendFeedback(client, Text.literal(String.format(
                        "[Atlas Queue] Reached %s (%dm). Scanning chests for %ds...",
                        activePick.target.label, lastDistanceBlocks, cfg.boundedScanSeconds
                )).formatted(Formatting.AQUA));
            } else if (cfg.autoWalkAssist && client.currentScreen == null && !BaritoneBridge.isAvailable()) {
                steerToward(client, player, dx, dz);
            } else {
                releaseAutoWalk(client);
            }
        } else if (state == HuntState.SCANNING) {
            releaseAutoWalk(client);
            scanTicksElapsed++;
            int limitTicks = Math.max(5, cfg.boundedScanSeconds) * 20;
            if (scanTicksElapsed >= limitTicks && cfg.advanceImmediatelyOnEmpty && foundInCurrentTarget == 0) {
                sendFeedback(client, Text.literal(String.format(
                        "[Atlas Queue] Scan timer (%ds) elapsed with 0 apples at %s -> advancing.",
                        cfg.boundedScanSeconds, activePick.target.label
                )).formatted(Formatting.YELLOW));
                nextTarget(client, true);
            }
        }
    }

    private static void dispatchNavigation(
            MinecraftClient client,
            AtlasConfig cfg,
            AtlasQueueManager.EvaluatedPick pick,
            String playerDim
    ) {
        AtlasQueueManager.Coords nav = resolveNavCoords(pick.target, playerDim, cfg);
        Integer goalY = ("nether".equals(playerDim) && cfg.preferNetherRoof && client.player.getY() >= 125.0)
                ? cfg.netherRoofY
                : null;
        boolean usedBaritone = false;
        if (cfg.baritoneAutoDispatch && BaritoneBridge.isAvailable()) {
            BaritoneBridge.applySafeSettings(cfg);
            usedBaritone = BaritoneBridge.gotoCoords(nav.x, goalY, nav.z);
        }

        String navNote = usedBaritone
                ? "Baritone #goto dispatched"
                : (cfg.autoWalkAssist ? "Auto-walk steering active" : "Follow HUD / set Baritone #goto");

        String portalHint = (!"nether".equals(playerDim) && cfg.preferNetherRoof && "nether".equals(pick.target.dimension))
                ? " (Bastion in Nether!)"
                : "";

        sendFeedback(client, Text.literal(String.format(
                "[Atlas Queue] Hunt started -> %s [%d, %d] (%dm, EV %.1f/hr)%s | %s",
                pick.target.label, nav.x, nav.z, (int) Math.round(pick.directDistance), pick.evPerHour, portalHint, navNote
        )).formatted(Formatting.GREEN));
    }

    private static AtlasQueueManager.Coords resolveNavCoords(
            AtlasQueueManager.QueueTarget target,
            String playerDim,
            AtlasConfig cfg
    ) {
        if ("nether".equals(playerDim)) {
            return target.getNetherCoords(cfg.netherRoofY);
        }
        if ("nether".equals(target.dimension)) {
            return target.getOverworldCoords();
        }
        return target.getOverworldCoords();
    }

    private static void scanOpenedContainers(MinecraftClient client, AtlasConfig cfg) {
        ClientPlayerEntity player = client.player;
        if (player == null || client.interactionManager == null) {
            return;
        }
        ScreenHandler handler = player.currentScreenHandler;
        boolean isSupportedContainer = handler instanceof GenericContainerScreenHandler
                || handler instanceof ShulkerBoxScreenHandler
                || handler instanceof HopperScreenHandler;
        if (!isSupportedContainer) {
            lastOpenSyncId = -1;
            return;
        }

        long now = System.currentTimeMillis();
        if (handler.syncId != lastOpenSyncId) {
            lastOpenSyncId = handler.syncId;
            containerOpenedAtMs = now;
            return;
        }

        if (now - containerOpenedAtMs < Math.max(50, cfg.minContainerOpenDelayMs)) {
            return;
        }

        long minActionGapMs = Math.max(100L, 1000L / Math.max(1, cfg.maxActionsPerSecond));
        if (now - lastContainerActionMs < minActionGapMs) {
            return;
        }

        for (int i = 0; i < handler.slots.size(); i++) {
            Slot slot = handler.slots.get(i);
            if (slot.inventory instanceof PlayerInventory) {
                continue;
            }
            ItemStack stack = slot.getStack();
            if (stack.isEmpty() || !stack.isOf(Items.ENCHANTED_GOLDEN_APPLE)) {
                continue;
            }
            if (cfg.ignoreRenamedDecoys && stack.contains(DataComponentTypes.CUSTOM_NAME)) {
                continue;
            }

            int grabbedCount = stack.getCount();
            client.interactionManager.clickSlot(
                    handler.syncId,
                    slot.id,
                    0,
                    SlotActionType.QUICK_MOVE,
                    player
            );
            lastContainerActionMs = now;
            foundInCurrentTarget += grabbedCount;
            sessionApplesCollected += grabbedCount;
            if (activePick != null) {
                AtlasQueueManager.markFound(activePick.target, grabbedCount);
                sendFeedback(client, Text.literal(String.format(
                        "[Atlas Queue] Collected %dx enchanted golden apple from %s!",
                        grabbedCount, activePick.target.label
                )).formatted(Formatting.GOLD));
            }
            return;
        }
    }

    private static void steerToward(MinecraftClient client, ClientPlayerEntity player, double dx, double dz) {
        float targetYaw = (float) (Math.toDegrees(Math.atan2(dz, dx)) - 90.0);
        float delta = wrapDegrees(targetYaw - player.getYaw());
        player.setYaw(player.getYaw() + Math.max(-12.0f, Math.min(12.0f, delta)));
        client.options.forwardKey.setPressed(true);
        holdingAutoWalk = true;
    }

    private static void releaseAutoWalk(MinecraftClient client) {
        if (holdingAutoWalk && client != null && client.options != null) {
            client.options.forwardKey.setPressed(false);
        }
        holdingAutoWalk = false;
    }

    private static float wrapDegrees(float value) {
        float wrapped = value % 360.0f;
        if (wrapped >= 180.0f) wrapped -= 360.0f;
        if (wrapped < -180.0f) wrapped += 360.0f;
        return wrapped;
    }

    public static String currentDimension(ClientWorld world) {
        String id = world.getRegistryKey().getValue().toString();
        return "minecraft:the_nether".equals(id) ? "nether" : "overworld";
    }

    public static void sendFeedback(MinecraftClient client, Text message) {
        if (client != null && client.player != null) {
            client.player.sendMessage(message, false);
        }
    }
}
