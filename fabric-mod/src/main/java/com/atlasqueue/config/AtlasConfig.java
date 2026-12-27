package com.atlasqueue.config;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import net.fabricmc.loader.api.FabricLoader;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

public class AtlasConfig {
    private static final Logger LOGGER = LoggerFactory.getLogger("atlas_queue");
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static final Path CONFIG_DIR = FabricLoader.getInstance().getConfigDir().resolve("atlas_queue");
    private static final Path CONFIG_FILE = CONFIG_DIR.resolve("atlas-queue.json");

    public String minecraftVersion = "1.21.11";
    public String worldSeed = "-4172144997902289642";

    // "manual" (default: HUD bearing + exact OW/Nether coords, zero movement interference),
    // "baritone" (#goto dispatch), or "autowalk"
    public String navigationMode = "manual";
    public String structureFilter = "all";
    public String travelMode = "elytra";
    public boolean elytraFlyEnabled = true;
    public double manualSpeedBps = 35.0;

    public boolean preferNetherRoof = true;
    public int netherRoofY = 128;
    public boolean useHighwayNetwork = true;
    public int boundedScanSeconds = 45;
    public boolean advanceImmediatelyOnEmpty = true;

    public boolean autoWalkAssist = false;
    public boolean baritoneAutoDispatch = false;
    public boolean hudEnabled = true;

    public boolean strictItemIdMatch = true;
    public boolean ignoreRenamedDecoys = true;
    public boolean autoCollectAndAdvance = true;
    public boolean stashIntoEmptyShulker = true;
    public int shulkerSlotCapacity = 27;
    public boolean depositFullShulkerInEnderChest = true;
    public boolean reclaimEnderChestAfterDeposit = true;

    public boolean logoutCaptureEnabled = true;
    public int logoutScanRadius = 64;
    public boolean recordPlayers = true;
    public boolean recordEntities = true;
    public boolean recordHealthLevels = true;

    public int maxActionsPerSecond = 4;
    public int minContainerOpenDelayMs = 350;
    public boolean pauseOnLowTps = true;
    public double minTpsThreshold = 14.0;
    public boolean autoRequeueOnDisconnect = true;
    public int defaultCooldownHours = 72;

    public String openConfigKey = "key.keyboard.v";
    public String toggleHuntKey = "";
    public String nextTargetKey = "key.keyboard.comma";
    public boolean modMenuEnabled = true;

    private static AtlasConfig instance;

    public static AtlasConfig get() {
        if (instance == null) {
            instance = load();
        }
        return instance;
    }

    public static AtlasConfig reload() {
        instance = load();
        return instance;
    }

    public static AtlasConfig load() {
        if (Files.exists(CONFIG_FILE)) {
            try {
                String json = Files.readString(CONFIG_FILE, StandardCharsets.UTF_8);
                AtlasConfig loaded = GSON.fromJson(json, AtlasConfig.class);
                if (loaded != null) {
                    if (loaded.navigationMode == null || loaded.navigationMode.isBlank()) {
                        loaded.navigationMode = "manual";
                    }
                    if (loaded.structureFilter == null || loaded.structureFilter.isBlank()) {
                        loaded.structureFilter = "all";
                    }
                    if (loaded.manualSpeedBps <= 0) {
                        loaded.manualSpeedBps = 35.0;
                    }
                    return loaded;
                }
            } catch (Exception e) {
                LOGGER.warn("Failed to read Atlas Queue config; falling back to defaults.", e);
            }
        }
        AtlasConfig defaults = new AtlasConfig();
        defaults.save();
        return defaults;
    }

    public void save() {
        try {
            Files.createDirectories(CONFIG_DIR);
            Files.writeString(CONFIG_FILE, GSON.toJson(this), StandardCharsets.UTF_8);
        } catch (IOException e) {
            LOGGER.error("Failed to save Atlas Queue config.", e);
        }
    }

    public static Path getConfigDir() {
        return CONFIG_DIR;
    }
}
