package com.atlasqueue.config;

import com.atlasqueue.hunt.AtlasHuntEngine;
import com.atlasqueue.hunt.AtlasQueueManager;
import com.atlasqueue.hunt.BaritoneBridge;
import com.atlasqueue.snapshot.LogoutSnapshotTracker;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.gui.widget.TextFieldWidget;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;

public class AtlasConfigScreen extends Screen {
    private static final String[] NAV_MODES = {"manual", "baritone", "autowalk"};
    private static final String[] STRUCTURE_FILTERS = {"all", "ancient_city", "bastion_remnant", "surface_fast"};

    private final Screen parent;
    private final AtlasConfig config;
    private TextFieldWidget seedField;
    private ButtonWidget toggleHuntBtn;

    public AtlasConfigScreen(Screen parent) {
        super(Text.literal("Atlas Queue — Fast Gapple Hunt & Seed Locator"));
        this.parent = parent;
        this.config = AtlasConfig.get();
    }

    @Override
    protected void init() {
        super.init();
        AtlasQueueManager.ensureLoaded();
        AtlasHuntEngine.syncSingleplayerSeedIfPresent(this.client);

        int colWidth = Math.min(185, Math.max(145, (this.width - 36) / 2));
        int gap = 8;
        int leftX = (this.width - (colWidth * 2 + gap)) / 2;
        int rightX = leftX + colWidth + gap;
        int topY = 36;
        int rowHeight = 22;

        // Row 0: World Seed Input + Scan Near Me
        this.seedField = new TextFieldWidget(
                this.textRenderer,
                leftX,
                topY,
                colWidth,
                20,
                Text.literal("World Seed")
        );
        this.seedField.setMaxLength(64);
        this.seedField.setText(config.worldSeed != null ? config.worldSeed : "");
        this.addDrawableChild(this.seedField);

        this.addDrawableChild(ButtonWidget.builder(Text.literal("Scan Seed Near Me").formatted(Formatting.AQUA), button -> {
            applySeedFromField();
            AtlasHuntEngine.rescanSeedAroundPlayer(this.client, false);
        }).dimensions(rightX, topY, colWidth, 20).build());

        // Row 1: Primary Hunt Controls
        this.toggleHuntBtn = this.addDrawableChild(ButtonWidget.builder(toggleHuntText(), button -> {
            applySeedFromField();
            AtlasHuntEngine.toggleHunt(this.client);
            button.setMessage(toggleHuntText());
            if (AtlasHuntEngine.isRunning()) {
                this.close();
            }
        }).dimensions(leftX, topY + rowHeight, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(Text.literal("Next Target (,)"), button -> {
            applySeedFromField();
            AtlasHuntEngine.nextTarget(this.client, false);
            if (this.toggleHuntBtn != null) {
                this.toggleHuntBtn.setMessage(toggleHuntText());
            }
        }).dimensions(rightX, topY + rowHeight, colWidth, 20).build());

        // Row 2: Navigation Mode (Manual Mode default) & Structure Filter
        this.addDrawableChild(ButtonWidget.builder(navModeText(), button -> {
            String next = NAV_MODES[0];
            for (int i = 0; i < NAV_MODES.length; i++) {
                if (NAV_MODES[i].equals(config.navigationMode)) {
                    next = NAV_MODES[(i + 1) % NAV_MODES.length];
                    break;
                }
            }
            config.navigationMode = next;
            config.baritoneAutoDispatch = "baritone".equals(next);
            config.autoWalkAssist = "autowalk".equals(next);
            config.save();
            button.setMessage(navModeText());
        }).dimensions(leftX, topY + rowHeight * 2, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(filterText(), button -> {
            String next = STRUCTURE_FILTERS[0];
            for (int i = 0; i < STRUCTURE_FILTERS.length; i++) {
                if (STRUCTURE_FILTERS[i].equals(config.structureFilter)) {
                    next = STRUCTURE_FILTERS[(i + 1) % STRUCTURE_FILTERS.length];
                    break;
                }
            }
            config.structureFilter = next;
            config.save();
            button.setMessage(filterText());
            AtlasHuntEngine.rescanSeedAroundPlayer(this.client, false);
        }).dimensions(rightX, topY + rowHeight * 2, colWidth, 20).build());

        // Row 3: Waypoint Output & Mark Current Position
        this.addDrawableChild(ButtonWidget.builder(Text.literal("Print Top 5 Coords to Chat"), button -> {
            applySeedFromField();
            AtlasHuntEngine.printTopWaypoints(this.client);
        }).dimensions(leftX, topY + rowHeight * 3, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(Text.literal("Add Current Pos"), button -> {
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
        }).dimensions(rightX, topY + rowHeight * 3, colWidth, 20).build());

        // Row 4: Nether 8:1 & Shulker Stash
        this.addDrawableChild(ButtonWidget.builder(netherRoofText(), button -> {
            config.preferNetherRoof = !config.preferNetherRoof;
            button.setMessage(netherRoofText());
        }).dimensions(leftX, topY + rowHeight * 4, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(shulkerStashText(), button -> {
            config.stashIntoEmptyShulker = !config.stashIntoEmptyShulker;
            button.setMessage(shulkerStashText());
        }).dimensions(rightX, topY + rowHeight * 4, colWidth, 20).build());

        // Row 5: HUD & Save
        this.addDrawableChild(ButtonWidget.builder(hudText(), button -> {
            config.hudEnabled = !config.hudEnabled;
            button.setMessage(hudText());
        }).dimensions(leftX, topY + rowHeight * 5, colWidth, 20).build());

        this.addDrawableChild(ButtonWidget.builder(Text.literal("Save & Close"), button -> {
            applySeedFromField();
            this.close();
        }).dimensions(rightX, topY + rowHeight * 5, colWidth, 20).build());
    }

    private void applySeedFromField() {
        if (this.seedField != null) {
            String raw = this.seedField.getText().trim();
            if (!raw.isEmpty()) {
                config.worldSeed = raw;
            }
        }
        config.save();
    }

    @Override
    public void render(DrawContext context, int mouseX, int mouseY, float delta) {
        super.render(context, mouseX, mouseY, delta);
        context.drawCenteredTextWithShadow(this.textRenderer, this.title, this.width / 2, 10, 0xFFFFFFFF);

        String baritoneState = BaritoneBridge.isAvailable() ? "Baritone Detected" : "Manual Ready";
        context.drawCenteredTextWithShadow(
                this.textRenderer,
                Text.literal("Keys: [V] Menu  [,] Next Target  |  " + baritoneState + "  |  /atlas scan | /atlas seed <seed>"),
                this.width / 2,
                22,
                0xFFD4D4D8
        );

        AtlasQueueManager.EvaluatedPick pick = AtlasHuntEngine.getActivePick();
        int infoY = 172;
        if (AtlasHuntEngine.isRunning() && pick != null) {
            AtlasQueueManager.Coords ow = pick.target.getOverworldCoords();
            String huntLine = String.format(
                    "Target: %s -> OW %d, %d, %d (%dm | ETA %s | EV %.1f/hr)",
                    pick.target.label, ow.x, ow.y, ow.z,
                    AtlasHuntEngine.getLastDistanceBlocks(),
                    AtlasHuntEngine.formatEta(AtlasHuntEngine.getEtaSeconds()),
                    pick.evPerHour
            );
            context.drawCenteredTextWithShadow(this.textRenderer, Text.literal(huntLine), this.width / 2, infoY, 0xFF86EFAC);
        } else {
            context.drawCenteredTextWithShadow(
                    this.textRenderer,
                    Text.literal("Enter your World Seed above -> click 'Scan Seed Near Me' or 'Start Hunt'."),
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
        applySeedFromField();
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
            return Text.literal("Pause Hunt").formatted(Formatting.GOLD);
        }
        return Text.literal("Start Hunt").formatted(Formatting.GREEN);
    }

    private Text navModeText() {
        return switch (config.navigationMode) {
            case "baritone" -> Text.literal("Mode: BARITONE (#goto)");
            case "autowalk" -> Text.literal("Mode: AUTO-WALK");
            default -> Text.literal("Mode: MANUAL MODE (You Fly)").formatted(Formatting.AQUA);
        };
    }

    private Text filterText() {
        return switch (config.structureFilter) {
            case "ancient_city" -> Text.literal("Filter: Ancient Cities Only");
            case "bastion_remnant" -> Text.literal("Filter: Bastions Only");
            case "surface_fast" -> Text.literal("Filter: Surface (Pyramids)");
            default -> Text.literal("Filter: All Gapple Loot");
        };
    }

    private Text netherRoofText() {
        return Text.literal("Nether Roof 8:1: " + (config.preferNetherRoof ? "ON" : "OFF"));
    }

    private Text shulkerStashText() {
        return Text.literal("Shulker Stash: " + (config.stashIntoEmptyShulker ? "ON" : "OFF"));
    }

    private Text hudText() {
        return Text.literal("Hunt HUD: " + (config.hudEnabled ? "ON" : "OFF"));
    }
}
