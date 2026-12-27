package com.atlasqueue.config;

import com.atlasqueue.hunt.AtlasHuntEngine;
import com.atlasqueue.hunt.AtlasQueueManager;
import com.atlasqueue.hunt.BaritoneBridge;
import com.atlasqueue.snapshot.LogoutSnapshotTracker;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;

public class AtlasConfigScreen extends Screen {
    private static final int[] SCAN_LIMITS = {30, 45, 60, 90};

    private final Screen parent;
    private final AtlasConfig config;
    private ButtonWidget toggleHuntBtn;

    public AtlasConfigScreen(Screen parent) {
        super(Text.literal("Atlas Queue — Hunt & Config"));
        this.parent = parent;
        this.config = AtlasConfig.get();
    }

    @Override
    protected void init() {
        super.init();
        AtlasQueueManager.ensureLoaded();

        int colWidth = Math.min(185, Math.max(140, (this.width - 36) / 2));
        int gap = 8;
        int leftX = (this.width - (colWidth * 2 + gap)) / 2;
        int rightX = leftX + colWidth + gap;
        int topY = 44;
        int rowHeight = 22;

        // Row 0: Primary Hunt Controls
        this.toggleHuntBtn = this.addDrawableChild(ButtonWidget.builder(toggleHuntText(), button -> {
            AtlasHuntEngine.toggleHunt(this.client);
            button.setMessage(toggleHuntText());
            if (AtlasHuntEngine.isRunning()) {
                this.close();
            }
        }).dimensions(leftX, topY, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(Text.literal("Next / Skip Target"), button -> {
            AtlasHuntEngine.nextTarget(this.client, false);
            if (this.toggleHuntBtn != null) {
                this.toggleHuntBtn.setMessage(toggleHuntText());
            }
        }).dimensions(rightX, topY, colWidth, 20).build());

        // Row 1: Queue Actions
        this.addDrawableChild(ButtonWidget.builder(Text.literal("Add Current Pos to Queue"), button -> {
            if (this.client != null && this.client.player != null && this.client.world != null) {
                String dim = AtlasHuntEngine.currentDimension(this.client.world);
                String type = "nether".equals(dim) ? "bastion_remnant" : "ancient_city";
                int px = (int) Math.round(this.client.player.getX());
                int py = (int) Math.round(this.client.player.getY());
                int pz = (int) Math.round(this.client.player.getZ());
                AtlasQueueManager.addTarget("Marked (" + px + ", " + pz + ")", type, dim, px, py, pz, 12);
                AtlasHuntEngine.sendFeedback(this.client, Text.literal(
                        "[Atlas Queue] Added target at " + px + ", " + py + ", " + pz + " (" + dim + ")"
                ).formatted(Formatting.GREEN));
            }
        }).dimensions(leftX, topY + rowHeight, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(Text.literal("Reload Queue JSON"), button -> {
            AtlasQueueManager.reload();
            AtlasConfig.reload();
            AtlasHuntEngine.sendFeedback(this.client, Text.literal("[Atlas Queue] Reloaded seed-queue.json & config.")
                    .formatted(Formatting.AQUA));
        }).dimensions(rightX, topY + rowHeight, colWidth, 20).build());

        // Row 2: Navigation & Baritone Settings
        this.addDrawableChild(ButtonWidget.builder(travelModeText(), button -> {
            if ("walking".equals(config.travelMode)) {
                config.travelMode = "elytra";
                config.elytraFlyEnabled = true;
            } else {
                config.travelMode = "walking";
                config.elytraFlyEnabled = false;
            }
            button.setMessage(travelModeText());
        }).dimensions(leftX, topY + rowHeight * 2, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(baritoneDispatchText(), button -> {
            config.baritoneAutoDispatch = !config.baritoneAutoDispatch;
            button.setMessage(baritoneDispatchText());
        }).dimensions(rightX, topY + rowHeight * 2, colWidth, 20).build());

        // Row 3: Routing & Auto-Walk
        this.addDrawableChild(ButtonWidget.builder(netherRoofText(), button -> {
            config.preferNetherRoof = !config.preferNetherRoof;
            button.setMessage(netherRoofText());
        }).dimensions(leftX, topY + rowHeight * 3, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(autoWalkText(), button -> {
            config.autoWalkAssist = !config.autoWalkAssist;
            button.setMessage(autoWalkText());
        }).dimensions(rightX, topY + rowHeight * 3, colWidth, 20).build());

        // Row 4: Stashing & Scan Limits
        this.addDrawableChild(ButtonWidget.builder(shulkerStashText(), button -> {
            config.stashIntoEmptyShulker = !config.stashIntoEmptyShulker;
            button.setMessage(shulkerStashText());
        }).dimensions(leftX, topY + rowHeight * 4, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(scanLimitText(), button -> {
            int next = SCAN_LIMITS[0];
            for (int i = 0; i < SCAN_LIMITS.length; i++) {
                if (SCAN_LIMITS[i] == config.boundedScanSeconds) {
                    next = SCAN_LIMITS[(i + 1) % SCAN_LIMITS.length];
                    break;
                }
            }
            config.boundedScanSeconds = next;
            button.setMessage(scanLimitText());
        }).dimensions(rightX, topY + rowHeight * 4, colWidth, 20).build());

        // Row 5: HUD, Snapshots & Save
        this.addDrawableChild(ButtonWidget.builder(hudText(), button -> {
            config.hudEnabled = !config.hudEnabled;
            button.setMessage(hudText());
        }).dimensions(leftX, topY + rowHeight * 5, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(Text.literal("Save & Close"), button -> {
            config.save();
            this.close();
        }).dimensions(rightX, topY + rowHeight * 5, colWidth, 20).build());
    }

    @Override
    public void render(DrawContext context, int mouseX, int mouseY, float delta) {
        super.render(context, mouseX, mouseY, delta);
        context.drawCenteredTextWithShadow(this.textRenderer, this.title, this.width / 2, 12, 0xFFFFFFFF);

        int remaining = AtlasQueueManager.countQueuedRemaining(config.minecraftVersion);
        String baritoneState = BaritoneBridge.isAvailable() ? "Baritone Detected" : "Baritone Not Found";
        context.drawCenteredTextWithShadow(
                this.textRenderer,
                Text.literal(String.format("Keys: [H] Start/Pause  [N] Next  [V] Config  |  %s  |  Queued: %d", baritoneState, remaining)),
                this.width / 2,
                25,
                0xFFD4D4D8
        );

        AtlasQueueManager.EvaluatedPick pick = AtlasHuntEngine.getActivePick();
        int infoY = 182;
        if (AtlasHuntEngine.isRunning() && pick != null) {
            String huntLine = String.format(
                    "Active [%s]: %s -> %d, %d (%dm | EV %.1f/hr)",
                    AtlasHuntEngine.getState().name(),
                    pick.target.label,
                    pick.effectiveNavCoords.x,
                    pick.effectiveNavCoords.z,
                    AtlasHuntEngine.getLastDistanceBlocks(),
                    pick.evPerHour
            );
            context.drawCenteredTextWithShadow(this.textRenderer, Text.literal(huntLine), this.width / 2, infoY, 0xFF86EFAC);
        } else {
            context.drawCenteredTextWithShadow(
                    this.textRenderer,
                    Text.literal("Hunt idle. Click 'Start Hunt' above, press [H] in game, or type /atlas start."),
                    this.width / 2,
                    infoY,
                    0xFFFDE68A
            );
        }

        LogoutSnapshotTracker.SnapshotData snap = LogoutSnapshotTracker.getLatest();
        if (snap != null) {
            String coordsLine = String.format(
                    "Last Log-off (%s): %d, %d, %d  |  HP: %.1f/%.1f  |  Nearby: %d",
                    snap.dimension, snap.x, snap.y, snap.z,
                    snap.playerHealth, snap.playerMaxHealth, snap.nearbyActors.size()
            );
            context.drawCenteredTextWithShadow(this.textRenderer, Text.literal(coordsLine), this.width / 2, infoY + 13, 0xFFA1A1AA);
        }
    }

    @Override
    public void close() {
        config.save();
        if (this.client != null) {
            this.client.setScreen(this.parent);
        }
    }

    @Override
    public boolean shouldPause() {
        return false;
    }

    private Text toggleHuntText() {
        if (AtlasHuntEngine.isRunning()) {
            return Text.literal("Pause Hunt (" + AtlasHuntEngine.getState().name() + ")").formatted(Formatting.GOLD);
        }
        return Text.literal("Start Hunt").formatted(Formatting.GREEN);
    }

    private Text travelModeText() {
        return Text.literal("Mode: " + ("elytra".equals(config.travelMode) ? "Elytra Fly" : "Walking (Default)"));
    }

    private Text baritoneDispatchText() {
        return Text.literal("Baritone Auto-Goto: " + (config.baritoneAutoDispatch ? "ON" : "OFF"));
    }

    private Text netherRoofText() {
        return Text.literal("Nether Roof 8:1: " + (config.preferNetherRoof ? "ON" : "OFF"));
    }

    private Text autoWalkText() {
        return Text.literal("Fallback Auto-Walk: " + (config.autoWalkAssist ? "ON" : "OFF"));
    }

    private Text shulkerStashText() {
        return Text.literal("Shulker Stash: " + (config.stashIntoEmptyShulker ? "ON" : "OFF"));
    }

    private Text scanLimitText() {
        return Text.literal("Max Scan Time: " + config.boundedScanSeconds + "s");
    }

    private Text hudText() {
        return Text.literal("Hunt HUD: " + (config.hudEnabled ? "ON" : "OFF"));
    }
}
