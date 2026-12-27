package com.atlasqueue.hunt;

import com.atlasqueue.config.AtlasConfig;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.render.RenderTickCounter;
import net.minecraft.text.Text;

import java.util.List;

public class AtlasHudOverlay {
    public static void render(DrawContext context, RenderTickCounter tickCounter) {
        MinecraftClient client = MinecraftClient.getInstance();
        if (client == null || client.player == null || client.world == null || client.options.hudHidden) {
            return;
        }

        AtlasConfig cfg = AtlasConfig.get();
        AtlasHuntEngine.HuntState state = AtlasHuntEngine.getState();
        if (!cfg.hudEnabled && state == AtlasHuntEngine.HuntState.IDLE) {
            return;
        }

        int x = 8;
        int y = 8;

        if (state == AtlasHuntEngine.HuntState.IDLE) {
            int width = 256;
            int height = 24;
            context.fill(x, y, x + width, y + height, 0xAA090B10);
            context.fill(x, y, x + 2, y + height, 0xFF6B7280);
            String modeTag = "manual".equals(cfg.navigationMode) ? "MANUAL" : cfg.navigationMode.toUpperCase();
            String line = String.format("Atlas Queue [%s]  |  Seed: %s", modeTag, cfg.worldSeed);
            String hint = "[V] Start / Set Seed / Coords  |  /atlas start  |  /atlas scan";
            context.drawTextWithShadow(client.textRenderer, Text.literal(line), x + 7, y + 3, 0xFFF3F4F6);
            context.drawTextWithShadow(client.textRenderer, Text.literal(hint), x + 7, y + 13, 0xFF9CA3AF);
            return;
        }

        AtlasQueueManager.EvaluatedPick pick = AtlasHuntEngine.getActivePick();
        List<AtlasQueueManager.EvaluatedPick> upcoming = AtlasHuntEngine.getUpcomingPicks();
        int extraRows = Math.min(2, Math.max(0, upcoming.size() - 1));
        int width = 286;
        int height = 56 + extraRows * 10;
        int accent = switch (state) {
            case TRAVELING -> "manual".equals(cfg.navigationMode) ? 0xFF38BDF8 : 0xFF22C55E;
            case SCANNING -> 0xFF22C55E;
            case PAUSED -> 0xFFEF4444;
            default -> 0xFF6B7280;
        };

        context.fill(x, y, x + width, y + height, 0xBD090B10);
        context.fill(x, y, x + 3, y + height, accent);

        String modeStr = switch (cfg.navigationMode) {
            case "baritone" -> "BARITONE";
            case "autowalk" -> "AUTO-WALK";
            default -> "MANUAL MODE";
        };
        String stateText = switch (state) {
            case TRAVELING -> modeStr + " · GO";
            case SCANNING -> "AT TARGET · LOOT CHESTS";
            case PAUSED -> "PAUSED";
            default -> "IDLE";
        };

        String header = String.format(
                "ATLAS  [%s]  |  Apples: %d  |  EV %.1f/hr",
                stateText,
                AtlasHuntEngine.getSessionApplesCollected(),
                pick != null ? pick.evPerHour : 0.0
        );
        context.drawTextWithShadow(client.textRenderer, Text.literal(header), x + 7, y + 4, accent);

        if (pick != null) {
            String bearing = formatCompass(AtlasHuntEngine.getLastBearingDeltaDeg());
            int etaSec = AtlasHuntEngine.getEtaSeconds();
            String navLine = String.format(
                    "%s  |  %dm  |  ETA %s",
                    bearing,
                    AtlasHuntEngine.getLastDistanceBlocks(),
                    AtlasHuntEngine.formatEta(etaSec)
            );
            context.drawTextWithShadow(client.textRenderer, Text.literal(navLine), x + 7, y + 15, 0xFFFFFFFF);

            AtlasQueueManager.Coords ow = pick.target.getOverworldCoords();
            AtlasQueueManager.Coords ne = pick.target.getNetherCoords(cfg.netherRoofY);
            String coordLine = String.format(
                    "%s -> OW %d, %d, %d  (N %d, %d)",
                    pick.target.label, ow.x, ow.y, ow.z, ne.x, ne.z
            );
            context.drawTextWithShadow(client.textRenderer, Text.literal(coordLine), x + 7, y + 26, 0xFFFDE68A);

            for (int i = 1; i <= extraRows; i++) {
                AtlasQueueManager.EvaluatedPick nextPick = upcoming.get(i);
                AtlasQueueManager.Coords nextOw = nextPick.target.getOverworldCoords();
                String nextStr = String.format(
                        "Next #%d: %s (%d, %d · ~%s)",
                        i + 1, nextPick.target.label, nextOw.x, nextOw.z,
                        AtlasHuntEngine.formatEta((int) Math.max(1, Math.round(nextPick.etaSeconds)))
                );
                context.drawTextWithShadow(client.textRenderer, Text.literal(nextStr), x + 7, y + 27 + i * 10, 0xFF9CA3AF);
            }
        }

        context.drawTextWithShadow(
                client.textRenderer,
                Text.literal("[,] Next Target   [V] Menu/Seed   /atlas skip"),
                x + 7,
                y + height - 11,
                0xFF94A3B8
        );
    }

    private static String formatCompass(double deltaDeg) {
        double abs = Math.abs(deltaDeg);
        if (abs <= 12.0) {
            return "^ STRAIGHT";
        }
        if (abs >= 150.0) {
            return "v BEHIND YOU";
        }
        if (deltaDeg < 0) {
            return String.format("<< LEFT %d°", (int) Math.round(abs));
        }
        return String.format(">> RIGHT %d°", (int) Math.round(abs));
    }
}
