package com.atlasqueue;

import com.atlasqueue.config.AtlasConfig;
import com.atlasqueue.config.AtlasConfigScreen;
import com.atlasqueue.hunt.AtlasHudOverlay;
import com.atlasqueue.hunt.AtlasHuntEngine;
import com.atlasqueue.hunt.AtlasQueueManager;
import com.atlasqueue.snapshot.LogoutSnapshotTracker;
import com.mojang.brigadier.arguments.IntegerArgumentType;
import com.mojang.brigadier.arguments.StringArgumentType;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandManager;
import net.fabricmc.fabric.api.client.command.v2.ClientCommandRegistrationCallback;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.networking.v1.ClientPlayConnectionEvents;
import net.fabricmc.fabric.api.client.rendering.v1.hud.HudElementRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.hud.VanillaHudElements;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.util.InputUtil;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import net.minecraft.util.Identifier;
import org.lwjgl.glfw.GLFW;

public class AtlasQueueClient implements ClientModInitializer {
    private static KeyBinding openConfigKey;
    private static KeyBinding toggleHuntKey;
    private static KeyBinding nextTargetKey;
    private static int snapshotTickCounter = 0;

    @Override
    public void onInitializeClient() {
        AtlasConfig.get();
        AtlasQueueManager.ensureLoaded();

        openConfigKey = KeyBindingHelper.registerKeyBinding(new KeyBinding(
                "key.atlas_queue.open_config",
                InputUtil.Type.KEYSYM,
                GLFW.GLFW_KEY_V,
                KeyBinding.Category.MISC
        ));

        toggleHuntKey = KeyBindingHelper.registerKeyBinding(new KeyBinding(
                "key.atlas_queue.toggle_hunt",
                InputUtil.Type.KEYSYM,
                GLFW.GLFW_KEY_UNKNOWN,
                KeyBinding.Category.MISC
        ));

        nextTargetKey = KeyBindingHelper.registerKeyBinding(new KeyBinding(
                "key.atlas_queue.next_target",
                InputUtil.Type.KEYSYM,
                GLFW.GLFW_KEY_COMMA,
                KeyBinding.Category.MISC
        ));

        HudElementRegistry.attachElementAfter(
                VanillaHudElements.HOTBAR,
                Identifier.of("atlas_queue", "hunt_hud"),
                AtlasHudOverlay::render
        );

        registerCommands();

        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            while (openConfigKey.wasPressed()) {
                client.setScreen(new AtlasConfigScreen(client.currentScreen));
            }
            while (toggleHuntKey.wasPressed()) {
                AtlasHuntEngine.toggleHunt(client);
            }
            while (nextTargetKey.wasPressed()) {
                AtlasHuntEngine.nextTarget(client, false);
            }

            AtlasHuntEngine.tick(client);

            if (client.player != null && client.world != null) {
                snapshotTickCounter++;
                if (snapshotTickCounter >= 200) {
                    snapshotTickCounter = 0;
                    LogoutSnapshotTracker.captureNow(client, "periodic_backup");
                }
            } else {
                snapshotTickCounter = 0;
            }
        });

        ClientPlayConnectionEvents.DISCONNECT.register((handler, client) -> {
            AtlasHuntEngine.onDisconnect(client);
            LogoutSnapshotTracker.captureNow(client, "disconnect");
        });
    }

    private static void registerCommands() {
        ClientCommandRegistrationCallback.EVENT.register((dispatcher, registryAccess) -> dispatcher.register(
                ClientCommandManager.literal("atlas")
                        .executes(ctx -> {
                            printStatus(MinecraftClient.getInstance());
                            return 1;
                        })
                        .then(ClientCommandManager.literal("start").executes(ctx -> {
                            AtlasHuntEngine.startHunt(MinecraftClient.getInstance());
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("stop").executes(ctx -> {
                            AtlasHuntEngine.stopHunt(MinecraftClient.getInstance());
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("pause").executes(ctx -> {
                            AtlasHuntEngine.pauseHunt(MinecraftClient.getInstance());
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("next").executes(ctx -> {
                            AtlasHuntEngine.nextTarget(MinecraftClient.getInstance(), false);
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("skip").executes(ctx -> {
                            AtlasHuntEngine.nextTarget(MinecraftClient.getInstance(), true);
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("blacklist").executes(ctx -> {
                            AtlasHuntEngine.nextTarget(MinecraftClient.getInstance(), true);
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("scan").executes(ctx -> {
                            AtlasHuntEngine.rescanSeedAroundPlayer(MinecraftClient.getInstance(), true);
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("list").executes(ctx -> {
                            AtlasHuntEngine.printTopWaypoints(MinecraftClient.getInstance());
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("waypoints").executes(ctx -> {
                            AtlasHuntEngine.printTopWaypoints(MinecraftClient.getInstance());
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("seed")
                                .then(ClientCommandManager.argument("seed", StringArgumentType.greedyString())
                                        .executes(ctx -> {
                                            AtlasConfig cfg = AtlasConfig.get();
                                            cfg.worldSeed = StringArgumentType.getString(ctx, "seed").trim();
                                            cfg.save();
                                            AtlasHuntEngine.rescanSeedAroundPlayer(MinecraftClient.getInstance(), true);
                                            return 1;
                                        })))
                        .then(ClientCommandManager.literal("mode")
                                .then(ClientCommandManager.literal("manual").executes(ctx -> setMode("manual")))
                                .then(ClientCommandManager.literal("baritone").executes(ctx -> setMode("baritone")))
                                .then(ClientCommandManager.literal("autowalk").executes(ctx -> setMode("autowalk"))))
                        .then(ClientCommandManager.literal("filter")
                                .then(ClientCommandManager.literal("all").executes(ctx -> setFilter("all")))
                                .then(ClientCommandManager.literal("cities").executes(ctx -> setFilter("ancient_city")))
                                .then(ClientCommandManager.literal("bastions").executes(ctx -> setFilter("bastion_remnant")))
                                .then(ClientCommandManager.literal("surface").executes(ctx -> setFilter("surface_fast"))))
                        .then(ClientCommandManager.literal("reset").executes(ctx -> {
                            AtlasQueueManager.resetAllTargetStates();
                            AtlasHuntEngine.rescanSeedAroundPlayer(MinecraftClient.getInstance(), false);
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("reload").executes(ctx -> {
                            AtlasConfig.reload();
                            AtlasQueueManager.reload();
                            AtlasHuntEngine.sendFeedback(
                                    MinecraftClient.getInstance(),
                                    Text.literal("[Atlas Queue] Reloaded config and seed-queue.json.").formatted(Formatting.AQUA)
                            );
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("config").executes(ctx -> {
                            MinecraftClient client = MinecraftClient.getInstance();
                            client.execute(() -> client.setScreen(new AtlasConfigScreen(client.currentScreen)));
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("status").executes(ctx -> {
                            printStatus(MinecraftClient.getInstance());
                            return 1;
                        }))
                        .then(ClientCommandManager.literal("add")
                                .then(ClientCommandManager.argument("x", IntegerArgumentType.integer())
                                        .then(ClientCommandManager.argument("y", IntegerArgumentType.integer())
                                                .then(ClientCommandManager.argument("z", IntegerArgumentType.integer())
                                                        .executes(ctx -> addCommandTarget(
                                                                IntegerArgumentType.getInteger(ctx, "x"),
                                                                IntegerArgumentType.getInteger(ctx, "y"),
                                                                IntegerArgumentType.getInteger(ctx, "z"),
                                                                null
                                                        ))
                                                        .then(ClientCommandManager.argument("label", StringArgumentType.greedyString())
                                                                .executes(ctx -> addCommandTarget(
                                                                        IntegerArgumentType.getInteger(ctx, "x"),
                                                                        IntegerArgumentType.getInteger(ctx, "y"),
                                                                        IntegerArgumentType.getInteger(ctx, "z"),
                                                                        StringArgumentType.getString(ctx, "label")
                                                                )))))))
        ));
    }

    private static int setMode(String mode) {
        AtlasConfig cfg = AtlasConfig.get();
        cfg.navigationMode = mode;
        cfg.baritoneAutoDispatch = "baritone".equals(mode);
        cfg.autoWalkAssist = "autowalk".equals(mode);
        cfg.save();
        AtlasHuntEngine.sendFeedback(MinecraftClient.getInstance(), Text.literal(
                "[Atlas Queue] Navigation mode set to: " + mode.toUpperCase()
        ).formatted(Formatting.GREEN));
        return 1;
    }

    private static int setFilter(String filter) {
        AtlasConfig cfg = AtlasConfig.get();
        cfg.structureFilter = filter;
        cfg.save();
        AtlasHuntEngine.rescanSeedAroundPlayer(MinecraftClient.getInstance(), AtlasHuntEngine.isRunning());
        return 1;
    }

    private static int addCommandTarget(int x, int y, int z, String label) {
        MinecraftClient client = MinecraftClient.getInstance();
        String dim = (client.world != null) ? AtlasHuntEngine.currentDimension(client.world) : "overworld";
        String type = "nether".equals(dim) ? "bastion_remnant" : "ancient_city";
        String name = (label == null || label.isBlank()) ? "Target (" + x + ", " + z + ")" : label.trim();
        AtlasQueueManager.addTarget(name, type, dim, x, y, z, 12);
        AtlasHuntEngine.sendFeedback(client, Text.literal(
                String.format("[Atlas Queue] Queued '%s' at %d, %d, %d (%s).", name, x, y, z, dim)
        ).formatted(Formatting.GREEN));
        return 1;
    }

    private static void printStatus(MinecraftClient client) {
        AtlasConfig cfg = AtlasConfig.get();
        int remaining = AtlasQueueManager.countQueuedRemaining(cfg.minecraftVersion);
        AtlasQueueManager.EvaluatedPick pick = AtlasHuntEngine.getActivePick();
        String targetMsg = pick != null
                ? String.format("%s (%d, %d | %dm | ETA %s)",
                pick.target.label, pick.effectiveNavCoords.x, pick.effectiveNavCoords.z,
                AtlasHuntEngine.getLastDistanceBlocks(),
                AtlasHuntEngine.formatEta(AtlasHuntEngine.getEtaSeconds()))
                : "none";
        AtlasHuntEngine.sendFeedback(client, Text.literal(String.format(
                "[Atlas Queue] Mode=%s | Seed=%s | Target=%s | Queue=%d | Cmds: /atlas seed|scan|start|list|next|mode manual",
                cfg.navigationMode.toUpperCase(), cfg.worldSeed, targetMsg, remaining
        )).formatted(Formatting.AQUA));
    }
}
