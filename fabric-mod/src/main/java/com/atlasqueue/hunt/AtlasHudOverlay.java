package com.atlasqueue.hunt;

import com.atlasqueue.config.AtlasConfig;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.render.RenderTickCounter;
import net.minecraft.text.Text;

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

        AtlasQueueManager.ensureLoaded();
        int remaining = AtlasQueueManager.countQueuedRemaining(cfg.minecraftVersion);
        int x = 8;
        int y = 8;

        if (state == AtlasHuntEngine.HuntState.IDLE) {
            int width = 236;
            int height = 24;
            context.fill(x, y, x + width, y + height, 0xA8090B10);
            context.fill(x, y, x + 2, y + height, 0xFF6B7280);
            String baritoneTag = BaritoneBridge.isAvailable() ? "Baritone OK" : "HUD Mode";
            String line = String.format("Atlas Queue Ready (%d targets) | %s", remaining, baritoneTag);
            String hint = "Press [H] Start Hunt  |  [V] Controls  |  /atlas start";
            context.drawTextWithShadow(client.textRenderer, Text.literal(line), x + 7, y + 3, 0xFFF3F4F6);
            context.drawTextWithShadow(client.textRenderer, Text.literal(hint), x + 7, y + 13, 0xFF9CA3AF);
            return;
        }

        AtlasQueueManager.EvaluatedPick pick = AtlasHuntEngine.getActivePick();
        int width = 258;
        int height = 46;
        int accent = switch (state) {
            case TRAVELING -> 0xFF22C55E;
            case SCANNING -> 0xFFF59E0B;
            case PAUSED -> 0xFFEF4444;
            default -> 0xFF6B7280;
        };

        context.fill(x, y, x + width, y + height, 0xB8090B10);
        context.fill(x, y, x + 3, y + height, accent);

        String stateText = switch (state) {
            case TRAVELING -> "HUNTING";
            case SCANNING -> "SCANNING (" + AtlasHuntEngine.getScanSecondsRemaining() + "s)";
            case PAUSED -> "PAUSED";
            default -> "IDLE";
        };
        String baritoneStr = BaritoneBridge.isAvailable() ? "Baritone" : "Direct";

        String header = String.format("ATLAS QUEUE  [%s]  (%s)", stateText, baritoneStr);
        context.drawTextWithShadow(client.textRenderer, Text.literal(header), x + 7, y + 4, accent);

        if (pick != null) {
            String targetLine = String.format(
                    "%s -> %d, %d (%dm | %s)",
                    pick.target.label,
                    pick.effectiveNavCoords.x,
                    pick.effectiveNavCoords.z,
                    AtlasHuntEngine.getLastDistanceBlocks(),
                    pick.target.dimension
            );
            String statsLine = String.format(
                    "EV %.1f/hr | Queue: %d left | Apples: %d",
                    pick.evPerHour,
                    remaining,
                    AtlasHuntEngine.getSessionApplesCollected()
            );
            context.drawTextWithShadow(client.textRenderer, Text.literal(targetLine), x + 7, y + 15, 0xFFFDE68A);
            context.drawTextWithShadow(client.textRenderer, Text.literal(statsLine), x + 7, y + 26, 0xFFE5E7EB);
        } else {
            context.drawTextWithShadow(client.textRenderer, Text.literal("Selecting next EV/hr target..."), x + 7, y + 17, 0xFFE5E7EB);
        }

        context.drawTextWithShadow(
                client.textRenderer,
                Text.literal("[H] Start/Pause  [N] Next  [V] Config  /atlas"),
                x + 7,
                y + 36,
                0xFF9CA3AF
        );
    }
}
