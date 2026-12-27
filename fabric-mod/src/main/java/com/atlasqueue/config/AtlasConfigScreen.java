package com.atlasqueue.config;

import com.atlasqueue.snapshot.LogoutSnapshotTracker;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.text.Text;

public class AtlasConfigScreen extends Screen {
    private static final int[] SCAN_LIMITS = {30, 45, 60, 90};

    private final Screen parent;
    private final AtlasConfig config;

    public AtlasConfigScreen(Screen parent) {
        super(Text.literal("Atlas Queue Configuration"));
        this.parent = parent;
        this.config = AtlasConfig.get();
    }

    @Override
    protected void init() {
        super.init();

        int colWidth = Math.min(185, Math.max(135, (this.width - 36) / 2));
        int gap = 8;
        int leftX = (this.width - (colWidth * 2 + gap)) / 2;
        int rightX = leftX + colWidth + gap;
        int topY = 44;
        int rowHeight = 24;

        this.addDrawableChild(ButtonWidget.builder(travelModeText(), button -> {
            if ("walking".equals(config.travelMode)) {
                config.travelMode = "elytra";
                config.elytraFlyEnabled = true;
            } else {
                config.travelMode = "walking";
                config.elytraFlyEnabled = false;
            }
            button.setMessage(travelModeText());
        }).dimensions(leftX, topY, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(netherRoofText(), button -> {
            config.preferNetherRoof = !config.preferNetherRoof;
            button.setMessage(netherRoofText());
        }).dimensions(rightX, topY, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(shulkerStashText(), button -> {
            config.stashIntoEmptyShulker = !config.stashIntoEmptyShulker;
            button.setMessage(shulkerStashText());
        }).dimensions(leftX, topY + rowHeight, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(enderChestText(), button -> {
            config.depositFullShulkerInEnderChest = !config.depositFullShulkerInEnderChest;
            button.setMessage(enderChestText());
        }).dimensions(rightX, topY + rowHeight, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(logoutCaptureText(), button -> {
            config.logoutCaptureEnabled = !config.logoutCaptureEnabled;
            button.setMessage(logoutCaptureText());
        }).dimensions(leftX, topY + rowHeight * 2, colWidth, 20).build());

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
        }).dimensions(rightX, topY + rowHeight * 2, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(Text.literal("Capture Snapshot Now"), button -> {
            if (this.client != null) {
                LogoutSnapshotTracker.captureNow(this.client, "manual_snapshot");
            }
        }).dimensions(leftX, topY + rowHeight * 3, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(Text.literal("Save & Close"), button -> {
            config.save();
            this.close();
        }).dimensions(rightX, topY + rowHeight * 3, colWidth, 20).build());
    }

    @Override
    public void render(DrawContext context, int mouseX, int mouseY, float delta) {
        super.render(context, mouseX, mouseY, delta);
        context.drawCenteredTextWithShadow(this.textRenderer, this.title, this.width / 2, 14, 0xFFFFFFFF);
        context.drawCenteredTextWithShadow(
                this.textRenderer,
                Text.literal("Keybind: V  |  Mod Menu Enabled  |  Target: minecraft:enchanted_golden_apple"),
                this.width / 2,
                27,
                0xFFD4D4D8
        );

        LogoutSnapshotTracker.SnapshotData snap = LogoutSnapshotTracker.getLatest();
        int infoY = 148;
        if (snap != null) {
            String coordsLine = String.format(
                    "Last Log-off (%s): %d, %d, %d  |  HP: %.1f/%.1f  |  Nearby: %d",
                    snap.dimension, snap.x, snap.y, snap.z,
                    snap.playerHealth, snap.playerMaxHealth, snap.nearbyActors.size()
            );
            context.drawCenteredTextWithShadow(this.textRenderer, Text.literal(coordsLine), this.width / 2, infoY, 0xFFFDE68A);
        } else {
            context.drawCenteredTextWithShadow(
                    this.textRenderer,
                    Text.literal("No log-off snapshot recorded yet. Captures automatically on disconnect."),
                    this.width / 2,
                    infoY,
                    0xFFA1A1AA
            );
        }
    }

    @Override
    public void close() {
        if (this.client != null) {
            this.client.setScreen(this.parent);
        }
    }

    @Override
    public boolean shouldPause() {
        return false;
    }

    private Text travelModeText() {
        return Text.literal("Mode: " + ("elytra".equals(config.travelMode) ? "Elytra Fly" : "Walking (Default)"));
    }

    private Text netherRoofText() {
        return Text.literal("Nether Roof 8:1: " + (config.preferNetherRoof ? "ON" : "OFF"));
    }

    private Text shulkerStashText() {
        return Text.literal("Shulker Stash: " + (config.stashIntoEmptyShulker ? "ON" : "OFF"));
    }

    private Text enderChestText() {
        return Text.literal("Ender Chest Deposit: " + (config.depositFullShulkerInEnderChest ? "ON" : "OFF"));
    }

    private Text logoutCaptureText() {
        return Text.literal("Log-off Snapshot: " + (config.logoutCaptureEnabled ? "ON" : "OFF"));
    }

    private Text scanLimitText() {
        return Text.literal("Max Scan Time: " + config.boundedScanSeconds + "s");
    }
}
