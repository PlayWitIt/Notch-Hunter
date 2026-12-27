package com.atlasqueue;

import com.atlasqueue.config.AtlasConfig;
import com.atlasqueue.config.AtlasConfigScreen;
import com.atlasqueue.snapshot.LogoutSnapshotTracker;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keybinding.v1.KeyBindingHelper;
import net.fabricmc.fabric.api.client.networking.v1.ClientPlayConnectionEvents;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.util.InputUtil;
import org.lwjgl.glfw.GLFW;

public class AtlasQueueClient implements ClientModInitializer {
    private static KeyBinding openConfigKey;
    private static int snapshotTickCounter = 0;

    @Override
    public void onInitializeClient() {
        AtlasConfig.get();

        openConfigKey = KeyBindingHelper.registerKeyBinding(new KeyBinding(
                "key.atlas_queue.open_config",
                InputUtil.Type.KEYSYM,
                GLFW.GLFW_KEY_V,
                KeyBinding.Category.MISC
        ));

        ClientTickEvents.END_CLIENT_TICK.register(client -> {
            while (openConfigKey.wasPressed()) {
                client.setScreen(new AtlasConfigScreen(client.currentScreen));
            }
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

        ClientPlayConnectionEvents.DISCONNECT.register((handler, client) ->
                LogoutSnapshotTracker.captureNow(client, "disconnect")
        );
    }
}
