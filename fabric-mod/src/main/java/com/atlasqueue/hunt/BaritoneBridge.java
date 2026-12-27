package com.atlasqueue.hunt;

import com.atlasqueue.config.AtlasConfig;
import net.fabricmc.loader.api.FabricLoader;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.lang.reflect.Method;

public class BaritoneBridge {
    private static final Logger LOGGER = LoggerFactory.getLogger("atlas_queue");
    private static boolean checkedAvailability = false;
    private static boolean apiAvailable = false;

    public static boolean isAvailable() {
        if (!checkedAvailability) {
            checkedAvailability = true;
            try {
                Class.forName("baritone.api.BaritoneAPI", false, BaritoneBridge.class.getClassLoader());
                apiAvailable = true;
            } catch (Throwable ignored) {
                apiAvailable = FabricLoader.getInstance().isModLoaded("baritone")
                        || FabricLoader.getInstance().isModLoaded("baritone-meteor");
            }
        }
        return apiAvailable;
    }

    public static void applySafeSettings(AtlasConfig cfg) {
        if (!isAvailable()) {
            return;
        }
        execute("set allowBreak true");
        execute("set allowPlace true");
        execute("set chunkCaching true");
        execute("set maxFallHeightNoWater " + ("elytra".equals(cfg.travelMode) && cfg.elytraFlyEnabled ? 256 : 3));
    }

    public static boolean gotoCoords(int x, Integer yOrNull, int z) {
        if (!isAvailable()) {
            return false;
        }
        String cmd = yOrNull != null
                ? String.format("goto %d %d %d", x, yOrNull, z)
                : String.format("goto %d %d", x, z);
        return execute(cmd);
    }

    public static boolean cancel() {
        if (!isAvailable()) {
            return false;
        }
        return execute("cancel");
    }

    public static boolean execute(String command) {
        if (!isAvailable() || command == null || command.isBlank()) {
            return false;
        }
        try {
            ClassLoader cl = BaritoneBridge.class.getClassLoader();
            Class<?> apiClass = Class.forName("baritone.api.BaritoneAPI", true, cl);
            Class<?> providerIface = Class.forName("baritone.api.IBaritoneProvider", true, cl);
            Class<?> baritoneIface = Class.forName("baritone.api.IBaritone", true, cl);
            Class<?> cmdMgrIface = Class.forName("baritone.api.command.manager.ICommandManager", true, cl);

            Object provider = apiClass.getMethod("getProvider").invoke(null);
            if (provider == null) {
                return false;
            }
            Object baritone = providerIface.getMethod("getPrimaryBaritone").invoke(provider);
            if (baritone == null) {
                return false;
            }
            Object commandManager = baritoneIface.getMethod("getCommandManager").invoke(baritone);
            if (commandManager == null) {
                return false;
            }
            Method executeMethod = cmdMgrIface.getMethod("execute", String.class);
            Object result = executeMethod.invoke(commandManager, command);
            return !(result instanceof Boolean b) || b;
        } catch (Throwable t) {
            LOGGER.warn("Failed to invoke Baritone command '{}': {}", command, t.getMessage());
            return false;
        }
    }
}
