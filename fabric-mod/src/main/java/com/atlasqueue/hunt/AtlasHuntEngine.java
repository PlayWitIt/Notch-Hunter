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

import java.util.Collections;
import java.util.List;

public class AtlasHuntEngine {
    public enum HuntState {
        IDLE,
        TRAVELING,
        SCANNING,
        PAUSED
    }

    private static HuntState state = HuntState.IDLE;
    private static AtlasQueueManager.EvaluatedPick activePick = null;
    private static List<AtlasQueueManager.EvaluatedPick> upcomingPicks = Collections.emptyList();
    private static int scanTicksElapsed = 0;
    private static int foundInCurrentTarget = 0;
    private static int sessionApplesCollected = 0;
    private static int lastDistanceBlocks = 0;
    private static double liveSpeedBps = 35.0;
    private static double lastBearingDeltaDeg = 0.0;
    private static double prevPlayerX = Double.NaN;
    private static double prevPlayerZ = Double.NaN;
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

    public static List<AtlasQueueManager.EvaluatedPick> getUpcomingPicks() {
        return upcomingPicks;
    }

    public static int getLastDistanceBlocks() {
        return lastDistanceBlocks;
    }

    public static double getLiveSpeedBps() {
        return liveSpeedBps;
    }

    public static double getLastBearingDeltaDeg() {
        return lastBearingDeltaDeg;
    }

    public static int getEtaSeconds() {
        AtlasConfig cfg = AtlasConfig.get();
        double baseSpeed = "manual".equals(cfg.navigationMode) || cfg.elytraFlyEnabled
                ? Math.max(20.0, cfg.manualSpeedBps)
                : 4.3;
        double speed = liveSpeedBps > 6.0 ? Math.max(baseSpeed, liveSpeedBps) : baseSpeed;
        return (int) Math.max(1, Math.round(lastDistanceBlocks / speed));
    }

    public static String formatEta(int totalSec) {
        if (totalSec < 60) {
            return totalSec + "s";
        }
        int mins = totalSec / 60;
        int secs = totalSec % 60;
        if (mins < 60) {
            return mins + "m " + secs + "s";
        }
        return (mins / 60) + "h " + (mins % 60) + "m";
    }

    public static int getScanSecondsRemaining() {
        int limit = Math.max(5, AtlasConfig.get().boundedScanSeconds);
        return Math.max(0, limit - (scanTicksElapsed / 20));
    }

    public static int getSessionApplesCollected() {
        return sessionApplesCollected;
    }

    public static void syncSingleplayerSeedIfPresent(MinecraftClient client) {
        if (client != null && client.getServer() != null && client.getServer().getOverworld() != null) {
            String spSeed = String.valueOf(client.getServer().getOverworld().getSeed());
            AtlasConfig cfg = AtlasConfig.get();
            if (!spSeed.equals(cfg.worldSeed)) {
                cfg.worldSeed = spSeed;
                cfg.save();
            }
        }
    }

    public static void rescanSeedAroundPlayer(MinecraftClient client, boolean startImmediately) {
        if (client == null || client.player == null || client.world == null) {
            return;
        }
        syncSingleplayerSeedIfPresent(client);
        AtlasConfig cfg = AtlasConfig.get();
        String dim = currentDimension(client.world);
        int count = AtlasQueueManager.generateFromSeedAround(
                client.player.getX(), client.player.getZ(), dim, cfg, true
        );
        upcomingPicks = AtlasQueueManager.getTopUpcoming(
                client.player.getX(), client.player.getZ(), dim, cfg, 5
        );
        sendFeedback(client, Text.literal(String.format(
                "[Atlas Queue] Scanned %d closest structures around you (Seed: %s).",
                count, cfg.worldSeed
        )).formatted(Formatting.AQUA));
        if (startImmediately) {
            startHunt(client);
        } else {
            printTopWaypoints(client);
        }
    }

    public static void printTopWaypoints(MinecraftClient client) {
        if (client == null || client.player == null || client.world == null) {
            return;
        }
        AtlasConfig cfg = AtlasConfig.get();
        String dim = currentDimension(client.world);
        List<AtlasQueueManager.EvaluatedPick> list = AtlasQueueManager.getTopUpcoming(
                client.player.getX(), client.player.getZ(), dim, cfg, 5
        );
        upcomingPicks = list;
        if (list.isEmpty()) {
            sendFeedback(client, Text.literal("[Atlas Queue] Queue empty. Click 'Scan Seed Near Me' or /atlas scan.")
                    .formatted(Formatting.YELLOW));
            return;
        }
        sendFeedback(client, Text.literal("=== Closest Enchanted Apple Targets (Seed: " + cfg.worldSeed + ") ===")
                .formatted(Formatting.GOLD));
        for (int i = 0; i < list.size(); i++) {
            AtlasQueueManager.EvaluatedPick p = list.get(i);
            AtlasQueueManager.Coords ow = p.target.getOverworldCoords();
            AtlasQueueManager.Coords ne = p.target.getNetherCoords(cfg.netherRoofY);
            int sec = (int) Math.max(1, Math.round(p.etaSeconds));
            sendFeedback(client, Text.literal(String.format(
                    "#%d %s | OW: %d %d %d | Nether: %d %d | %dm (~%s) | EV %.1f/hr",
                    i + 1, p.target.label, ow.x, ow.y, ow.z, ne.x, ne.z,
                    (int) Math.round(p.directDistance), formatEta(sec), p.evPerHour
            )).formatted(i == 0 ? Formatting.GREEN : Formatting.WHITE));
        }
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

        syncSingleplayerSeedIfPresent(client);
        pendingResumeOnJoin = false;
        String dim = currentDimension(client.world);
        upcomingPicks = AtlasQueueManager.getTopUpcoming(
                client.player.getX(), client.player.getZ(), dim, cfg, 5
        );
        AtlasQueueManager.EvaluatedPick pick = upcomingPicks.isEmpty() ? null : upcomingPicks.get(0);
        if (pick == null) {
            state = HuntState.IDLE;
            activePick = null;
            sendFeedback(client, Text.literal("[Atlas Queue] No eligible targets found. Try /atlas reset or change filter.")
                    .formatted(Formatting.YELLOW));
            return;
        }

        activePick = pick;
        state = HuntState.TRAVELING;
        scanTicksElapsed = 0;
        foundInCurrentTarget = 0;
        updateNavigationTelemetry(client, cfg, pick, dim);
        dispatchNavigation(client, cfg, pick, dim);
    }

    public static void pauseHunt(MinecraftClient client) {
        pendingResumeOnJoin = false;
        releaseAutoWalk(client);
        if ("baritone".equals(AtlasConfig.get().navigationMode)) {
            BaritoneBridge.cancel();
        }
        if (isRunning()) {
            state = HuntState.PAUSED;
            sendFeedback(client, Text.literal("[Atlas Queue] Hunt paused. Press V -> Start Hunt or /atlas start.")
                    .formatted(Formatting.GOLD));
        }
    }

    public static void stopHunt(MinecraftClient client) {
        pendingResumeOnJoin = false;
        releaseAutoWalk(client);
        if ("baritone".equals(AtlasConfig.get().navigationMode)) {
            BaritoneBridge.cancel();
        }
        state = HuntState.IDLE;
        activePick = null;
        scanTicksElapsed = 0;
        foundInCurrentTarget = 0;
        sendFeedback(client, Text.literal("[Atlas Queue] Hunt stopped.").formatted(Formatting.GRAY));
    }

    public static void nextTarget(MinecraftClient client, boolean markEmptyCooldown) {
        if (activePick != null) {
            if (markEmptyCooldown) {
                AtlasQueueManager.blacklistTarget(
                        activePick.target,
                        "empty_loot",
                        false,
                        AtlasConfig.get().defaultCooldownHours
                );
            } else {
                // Soft-skip this stop during current session cooldown
                AtlasQueueManager.blacklistTarget(
                        activePick.target,
                        "skipped_manual",
                        false,
                        1
                );
            }
        }
        activePick = null;
        scanTicksElapsed = 0;
        foundInCurrentTarget = 0;
        startHunt(client);
    }

    public static void onDisconnect(MinecraftClient client) {
        releaseAutoWalk(client);
        if ("baritone".equals(AtlasConfig.get().navigationMode)) {
            BaritoneBridge.cancel();
        }
        prevPlayerX = Double.NaN;
        prevPlayerZ = Double.NaN;
        if (isRunning()) {
            state = HuntState.PAUSED;
            pendingResumeOnJoin = AtlasConfig.get().autoRequeueOnDisconnect;
        }
    }

    public static void tick(MinecraftClient client) {
        if (client == null || client.player == null || client.world == null) {
            releaseAutoWalk(client);
            prevPlayerX = Double.NaN;
            prevPlayerZ = Double.NaN;
            return;
        }

        // Track live player horizontal speed (blocks/sec)
        double px = client.player.getX();
        double pz = client.player.getZ();
        if (!Double.isNaN(prevPlayerX)) {
            double instantBps = Math.hypot(px - prevPlayerX, pz - prevPlayerZ) * 20.0;
            if (instantBps < 120.0) {
                liveSpeedBps = liveSpeedBps * 0.85 + instantBps * 0.15;
            }
        }
        prevPlayerX = px;
        prevPlayerZ = pz;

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
        String dim = currentDimension(client.world);
        updateNavigationTelemetry(client, cfg, activePick, dim);

        scanOpenedContainers(client, cfg);

        boolean isManual = "manual".equals(cfg.navigationMode);
        AtlasQueueManager.Coords navCoords = resolveNavCoords(activePick.target, dim, cfg);
        double dx = navCoords.x - client.player.getX();
        double dz = navCoords.z - client.player.getZ();

        if (state == HuntState.TRAVELING) {
            if (lastDistanceBlocks <= 56) {
                state = HuntState.SCANNING;
                scanTicksElapsed = 0;
                releaseAutoWalk(client);
                if ("baritone".equals(cfg.navigationMode) && BaritoneBridge.isAvailable()) {
                    BaritoneBridge.cancel();
                }
                sendFeedback(client, Text.literal(String.format(
                        "[Atlas Queue] Arrived at %s (%dm)! Loot chests; press [,] or /atlas next when done.",
                        activePick.target.label, lastDistanceBlocks
                )).formatted(Formatting.AQUA));
            } else if ("autowalk".equals(cfg.navigationMode) && client.currentScreen == null) {
                steerToward(client, client.player, dx, dz);
            } else {
                releaseAutoWalk(client);
            }
        } else if (state == HuntState.SCANNING) {
            releaseAutoWalk(client);
            scanTicksElapsed++;
            // In Manual Mode never abruptly skip while player is diving/looting an Ancient City or Bastion!
            if (!isManual) {
                int limitTicks = Math.max(5, cfg.boundedScanSeconds) * 20;
                if (scanTicksElapsed >= limitTicks && cfg.advanceImmediatelyOnEmpty && foundInCurrentTarget == 0) {
                    sendFeedback(client, Text.literal(String.format(
                            "[Atlas Queue] Scan timer (%ds) elapsed with 0 apples at %s -> advancing.",
                            cfg.boundedScanSeconds, activePick.target.label
                    )).formatted(Formatting.YELLOW));
                    nextTarget(client, true);
                }
            } else if (lastDistanceBlocks > 180) {
                // Player flew onward past the structure -> advance automatically to next fastest target
                nextTarget(client, foundInCurrentTarget == 0);
            }
        }
    }

    private static void updateNavigationTelemetry(
            MinecraftClient client,
            AtlasConfig cfg,
            AtlasQueueManager.EvaluatedPick pick,
            String dim
    ) {
        AtlasQueueManager.Coords navCoords = resolveNavCoords(pick.target, dim, cfg);
        double dx = navCoords.x - client.player.getX();
        double dz = navCoords.z - client.player.getZ();
        lastDistanceBlocks = (int) Math.round(Math.hypot(dx, dz));

        double targetYaw = Math.toDegrees(Math.atan2(dz, dx)) - 90.0;
        lastBearingDeltaDeg = wrapDegrees((float) (targetYaw - client.player.getYaw()));
    }

    private static void dispatchNavigation(
            MinecraftClient client,
            AtlasConfig cfg,
            AtlasQueueManager.EvaluatedPick pick,
            String playerDim
    ) {
        AtlasQueueManager.Coords nav = resolveNavCoords(pick.target, playerDim, cfg);
        AtlasQueueManager.Coords ow = pick.target.getOverworldCoords();
        AtlasQueueManager.Coords ne = pick.target.getNetherCoords(cfg.netherRoofY);

        boolean usedBaritone = false;
        if ("baritone".equals(cfg.navigationMode) && BaritoneBridge.isAvailable()) {
            Integer goalY = ("nether".equals(playerDim) && cfg.preferNetherRoof && client.player.getY() >= 125.0)
                    ? cfg.netherRoofY
                    : null;
            BaritoneBridge.applySafeSettings(cfg);
            usedBaritone = BaritoneBridge.gotoCoords(nav.x, goalY, nav.z);
        }

        int etaSec = (int) Math.max(2, Math.round(pick.etaSeconds));
        String modeLabel = usedBaritone ? "Baritone #goto" : "MANUAL MODE";

        sendFeedback(client, Text.literal(String.format(
                "[Atlas %s] -> %s | Fly to OW: %d, %d, %d | Nether: %d, %d | %dm (~%s) | EV %.1f/hr",
                modeLabel, pick.target.label, ow.x, ow.y, ow.z, ne.x, ne.z,
                lastDistanceBlocks, formatEta(etaSec), pick.evPerHour
        )).formatted(Formatting.GREEN));
    }

    public static AtlasQueueManager.Coords resolveNavCoords(
            AtlasQueueManager.QueueTarget target,
            String playerDim,
            AtlasConfig cfg
    ) {
        if ("nether".equals(playerDim)) {
            return target.getNetherCoords(cfg.netherRoofY);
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
                        "[Atlas Queue] Grabbed %dx Enchanted Golden Apple from %s! (Session: %d)",
                        grabbedCount, activePick.target.label, sessionApplesCollected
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
