package com.atlasqueue.hunt;

import com.atlasqueue.config.AtlasConfig;
import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

public class AtlasQueueManager {
    private static final Logger LOGGER = LoggerFactory.getLogger("atlas_queue");
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static final Path QUEUE_FILE = AtlasConfig.getConfigDir().resolve("seed-queue.json");
    private static final Path BLACKLIST_FILE = AtlasConfig.getConfigDir().resolve("blacklist.json");

    public static class Coords {
        public int x;
        public int y;
        public int z;

        public Coords() {
        }

        public Coords(int x, int y, int z) {
            this.x = x;
            this.y = y;
            this.z = z;
        }
    }

    public static class QueueTarget {
        public String id;
        public String label;
        public String structureType = "ancient_city";
        public String dimension = "overworld";
        public String versionTag = "1.21.11";
        public String chunkHash = "00000000";
        public Coords coords = new Coords(0, 64, 0);
        public Coords netherCoords;
        public Coords overworldCoords;
        public int expectedChests = 12;
        public double evScore;
        public double evPerHour;
        public double expectedGapples;
        public int foundCount = 0;
        public long lastCheckedAt = 0L;

        public Coords getOverworldCoords() {
            if (overworldCoords != null) {
                return overworldCoords;
            }
            if ("nether".equalsIgnoreCase(dimension)) {
                return new Coords(coords.x * 8, coords.y, coords.z * 8);
            }
            return coords;
        }

        public Coords getNetherCoords(int roofY) {
            if (netherCoords != null) {
                return new Coords(netherCoords.x, Math.max(roofY, netherCoords.y), netherCoords.z);
            }
            if ("nether".equalsIgnoreCase(dimension)) {
                return coords;
            }
            return new Coords(coords.x / 8, Math.max(roofY, coords.y), coords.z / 8);
        }

        public String getChunkKey() {
            int cx = Math.floorDiv(coords.x, 16);
            int cz = Math.floorDiv(coords.z, 16);
            return dimension + ":" + cx + ":" + cz;
        }
    }

    public static class BlacklistEntry {
        public String id;
        public String targetId;
        public String chunkKey;
        public String label;
        public String dimension;
        public Coords coords;
        public String versionTag;
        public String reason;
        public boolean permanent;
        public long recordedAt;
        public long expiresAt;
        public int attempts = 1;
    }

    public static class QueueFilePayload {
        public String schema = "atlas-queue/v1";
        public String minecraftVersion = "1.21.11";
        public String worldSeed = "-4172144997902289642";
        public List<QueueTarget> queue = new ArrayList<>();
        public List<BlacklistEntry> blacklist = new ArrayList<>();
    }

    public static class EvaluatedPick {
        public final QueueTarget target;
        public final Coords effectiveNavCoords;
        public final double directDistance;
        public final double evPerHour;

        public EvaluatedPick(QueueTarget target, Coords effectiveNavCoords, double directDistance, double evPerHour) {
            this.target = target;
            this.effectiveNavCoords = effectiveNavCoords;
            this.directDistance = directDistance;
            this.evPerHour = evPerHour;
        }
    }

    private static final List<QueueTarget> targets = new ArrayList<>();
    private static final List<BlacklistEntry> blacklist = new ArrayList<>();
    private static boolean loaded = false;

    public static synchronized void ensureLoaded() {
        if (!loaded) {
            reload();
        }
    }

    public static synchronized void reload() {
        targets.clear();
        blacklist.clear();
        AtlasConfig cfg = AtlasConfig.get();

        if (Files.exists(QUEUE_FILE)) {
            try {
                String json = Files.readString(QUEUE_FILE, StandardCharsets.UTF_8);
                QueueFilePayload payload = GSON.fromJson(json, QueueFilePayload.class);
                if (payload != null && payload.queue != null) {
                    for (QueueTarget t : payload.queue) {
                        if (t != null && t.coords != null) {
                            if (t.id == null || t.id.isBlank()) {
                                t.id = UUID.randomUUID().toString();
                            }
                            if (t.label == null || t.label.isBlank()) {
                                t.label = t.structureType + " (" + t.coords.x + ", " + t.coords.z + ")";
                            }
                            if (t.versionTag == null || t.versionTag.isBlank()) {
                                t.versionTag = cfg.minecraftVersion;
                            }
                            targets.add(t);
                        }
                    }
                }
                if (payload != null && payload.blacklist != null) {
                    blacklist.addAll(payload.blacklist);
                }
            } catch (Exception e) {
                LOGGER.warn("Failed to parse seed-queue.json; loading starter queue.", e);
            }
        }

        if (Files.exists(BLACKLIST_FILE)) {
            try {
                String json = Files.readString(BLACKLIST_FILE, StandardCharsets.UTF_8);
                BlacklistEntry[] entries = GSON.fromJson(json, BlacklistEntry[].class);
                if (entries != null) {
                    for (BlacklistEntry entry : entries) {
                        if (entry != null && !containsBlacklist(entry.chunkKey)) {
                            blacklist.add(entry);
                        }
                    }
                }
            } catch (Exception e) {
                LOGGER.warn("Failed to read blacklist.json.", e);
            }
        }

        if (targets.isEmpty()) {
            seedStarterTargets(cfg.minecraftVersion);
            saveQueue();
        }

        loaded = true;
    }

    private static boolean containsBlacklist(String chunkKey) {
        if (chunkKey == null) {
            return false;
        }
        for (BlacklistEntry b : blacklist) {
            if (chunkKey.equals(b.chunkKey)) {
                return true;
            }
        }
        return false;
    }

    private static void seedStarterTargets(String version) {
        targets.add(makeTarget("seed-ancient-west", "Deep Dark Basin", "ancient_city", "overworld", -1480, -48, 2120, 18, version));
        targets.add(makeTarget("seed-bastion-north", "Treasure Bastion North", "bastion_remnant", "nether", 280, 64, -520, 12, version));
        targets.add(makeTarget("seed-mansion-east", "Pale Oak Ridge", "woodland_mansion", "overworld", 4240, 74, -1840, 16, version));
        targets.add(makeTarget("seed-pyramid-south", "Dune Temple Alpha", "desert_pyramid", "overworld", 860, 66, 1340, 4, version));
        targets.add(makeTarget("seed-ancient-deep", "Silent Citadel South", "ancient_city", "overworld", 3120, -44, 3480, 20, version));
        targets.add(makeTarget("seed-bastion-west", "Basalt Vault", "bastion_remnant", "nether", -490, 58, 190, 10, version));
    }

    private static QueueTarget makeTarget(
            String id, String label, String type, String dim,
            int x, int y, int z, int chests, String version
    ) {
        QueueTarget t = new QueueTarget();
        t.id = id;
        t.label = label;
        t.structureType = type;
        t.dimension = dim;
        t.coords = new Coords(x, y, z);
        t.expectedChests = chests;
        t.versionTag = version;
        return t;
    }

    public static synchronized QueueTarget addTarget(
            String label, String structureType, String dimension,
            int x, int y, int z, int expectedChests
    ) {
        ensureLoaded();
        AtlasConfig cfg = AtlasConfig.get();
        QueueTarget target = makeTarget(
                "user-" + UUID.randomUUID().toString().substring(0, 8),
                label,
                structureType,
                dimension,
                x, y, z,
                Math.max(1, expectedChests),
                cfg.minecraftVersion
        );
        targets.add(0, target);
        saveQueue();
        return target;
    }

    public static synchronized List<QueueTarget> getAllTargets() {
        ensureLoaded();
        return new ArrayList<>(targets);
    }

    public static synchronized int countQueuedRemaining(String versionTag) {
        ensureLoaded();
        long now = System.currentTimeMillis();
        int count = 0;
        for (QueueTarget t : targets) {
            if (isEligible(t, versionTag, now)) {
                count++;
            }
        }
        return count;
    }

    public static synchronized EvaluatedPick pickNextBest(
            double playerX, double playerZ, String currentDim, AtlasConfig cfg
    ) {
        ensureLoaded();
        long now = System.currentTimeMillis();

        int playerOverworldX = "nether".equals(currentDim) ? (int) Math.round(playerX * 8.0) : (int) Math.round(playerX);
        int playerOverworldZ = "nether".equals(currentDim) ? (int) Math.round(playerZ * 8.0) : (int) Math.round(playerZ);
        int playerNetherX = "nether".equals(currentDim) ? (int) Math.round(playerX) : (int) Math.round(playerX / 8.0);
        int playerNetherZ = "nether".equals(currentDim) ? (int) Math.round(playerZ) : (int) Math.round(playerZ / 8.0);

        double speedBps = ("elytra".equals(cfg.travelMode) && cfg.elytraFlyEnabled) ? 30.0 : 4.3;

        EvaluatedPick best = null;
        for (QueueTarget t : targets) {
            if (!isEligible(t, cfg.minecraftVersion, now)) {
                continue;
            }

            Coords overworld = t.getOverworldCoords();
            Coords nether = t.getNetherCoords(cfg.netherRoofY);
            Coords navTarget;
            double navDist;

            if ("nether".equals(currentDim)) {
                navTarget = nether;
                navDist = Math.hypot(navTarget.x - playerNetherX, navTarget.z - playerNetherZ);
            } else if (cfg.preferNetherRoof || "nether".equals(t.dimension)) {
                navTarget = "nether".equals(t.dimension) ? nether : overworld;
                navDist = Math.hypot(nether.x - playerNetherX, nether.z - playerNetherZ)
                        + ("overworld".equals(t.dimension) ? 140.0 : 60.0);
            } else {
                navTarget = overworld;
                navDist = Math.hypot(overworld.x - playerOverworldX, overworld.z - playerOverworldZ);
            }

            double dropChance = switch (t.structureType) {
                case "ancient_city" -> 0.084;
                case "bastion_remnant" -> 0.065;
                case "woodland_mansion" -> 0.031;
                default -> 0.026;
            };
            double weight = switch (t.structureType) {
                case "ancient_city" -> 1.45;
                case "bastion_remnant" -> 1.35;
                case "woodland_mansion" -> 1.20;
                default -> 0.90;
            };
            double clearMins = switch (t.structureType) {
                case "ancient_city" -> 5.5;
                case "bastion_remnant" -> 4.5;
                case "woodland_mansion" -> 6.0;
                default -> 1.5;
            };

            int chests = t.expectedChests > 0 ? t.expectedChests : 8;
            double evScore = (1.0 - Math.pow(1.0 - dropChance, chests)) * weight * 100.0;
            double travelMins = Math.max(0.2, (navDist / speedBps) / 60.0);
            double totalMins = Math.max(0.5, travelMins + clearMins);
            double evPerHour = Math.round((evScore / totalMins) * 600.0) / 10.0;

            double directDist = Math.hypot(overworld.x - playerOverworldX, overworld.z - playerOverworldZ);
            if ("nether".equals(currentDim)) {
                directDist = Math.hypot(nether.x - playerNetherX, nether.z - playerNetherZ);
            }

            if (best == null || evPerHour > best.evPerHour) {
                best = new EvaluatedPick(t, navTarget, directDist, evPerHour);
            }
        }
        return best;
    }

    private static boolean isEligible(QueueTarget t, String versionTag, long now) {
        if (t.foundCount > 0) {
            return false;
        }
        if (versionTag != null && !versionTag.isBlank() && !versionTag.equals(t.versionTag)) {
            return false;
        }
        String key = t.getChunkKey();
        for (BlacklistEntry b : blacklist) {
            boolean matches = (t.id != null && t.id.equals(b.targetId)) || key.equals(b.chunkKey);
            if (!matches) {
                continue;
            }
            if (b.permanent || b.expiresAt <= 0L || b.expiresAt > now) {
                return false;
            }
        }
        return true;
    }

    public static synchronized void blacklistTarget(QueueTarget t, String reason, boolean permanent, int cooldownHours) {
        ensureLoaded();
        if (t == null) {
            return;
        }
        long now = System.currentTimeMillis();
        BlacklistEntry entry = new BlacklistEntry();
        entry.id = UUID.randomUUID().toString();
        entry.targetId = t.id;
        entry.chunkKey = t.getChunkKey();
        entry.label = t.label;
        entry.dimension = t.dimension;
        entry.coords = t.coords;
        entry.versionTag = t.versionTag;
        entry.reason = reason;
        entry.permanent = permanent;
        entry.recordedAt = now;
        entry.expiresAt = permanent ? 0L : now + Math.max(1, cooldownHours) * 3600_000L;
        blacklist.add(0, entry);
        t.lastCheckedAt = now;
        saveBlacklist();
        saveQueue();
    }

    public static synchronized void markFound(QueueTarget t, int apples) {
        ensureLoaded();
        if (t == null) {
            return;
        }
        t.foundCount += Math.max(1, apples);
        t.lastCheckedAt = System.currentTimeMillis();
        saveQueue();
    }

    public static synchronized void resetAllTargetStates() {
        ensureLoaded();
        for (QueueTarget t : targets) {
            t.foundCount = 0;
            t.lastCheckedAt = 0L;
        }
        blacklist.clear();
        saveBlacklist();
        saveQueue();
    }

    public static synchronized void saveQueue() {
        try {
            Files.createDirectories(AtlasConfig.getConfigDir());
            AtlasConfig cfg = AtlasConfig.get();
            QueueFilePayload payload = new QueueFilePayload();
            payload.minecraftVersion = cfg.minecraftVersion;
            payload.worldSeed = cfg.worldSeed;
            payload.queue = new ArrayList<>(targets);
            payload.blacklist = new ArrayList<>(blacklist);
            Files.writeString(QUEUE_FILE, GSON.toJson(payload), StandardCharsets.UTF_8);
        } catch (IOException e) {
            LOGGER.error("Failed to save seed-queue.json", e);
        }
    }

    public static synchronized void saveBlacklist() {
        try {
            Files.createDirectories(AtlasConfig.getConfigDir());
            Files.writeString(BLACKLIST_FILE, GSON.toJson(blacklist), StandardCharsets.UTF_8);
        } catch (IOException e) {
            LOGGER.error("Failed to save blacklist.json", e);
        }
    }
}
