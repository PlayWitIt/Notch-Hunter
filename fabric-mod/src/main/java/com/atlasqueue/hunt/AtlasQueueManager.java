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
import java.util.Comparator;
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
            if ("nether".equals(dimension)) {
                return coords;
            }
            return new Coords(Math.floorDiv(coords.x, 8), Math.max(roofY, coords.y), Math.floorDiv(coords.z, 8));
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
        public final double etaSeconds;

        public EvaluatedPick(
                QueueTarget target, Coords effectiveNavCoords,
                double directDistance, double evPerHour, double etaSeconds
        ) {
            this.target = target;
            this.effectiveNavCoords = effectiveNavCoords;
            this.directDistance = directDistance;
            this.evPerHour = evPerHour;
            this.etaSeconds = etaSeconds;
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
                            // Drop legacy far-from-player dummy targets unless user-marked
                            if (t.id.startsWith("seed-") && Math.hypot(t.coords.x, t.coords.z) < 6000) {
                                // Replaced lazily at player position on first pick/scan
                                continue;
                            }
                            targets.add(t);
                        }
                    }
                }
                if (payload != null && payload.blacklist != null) {
                    blacklist.addAll(payload.blacklist);
                }
            } catch (Exception e) {
                LOGGER.warn("Failed to parse seed-queue.json.", e);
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

    public static synchronized int generateFromSeedAround(
            double playerX, double playerZ, String currentDim, AtlasConfig cfg, boolean replaceSeedTargets
    ) {
        ensureLoaded();
        int owX = "nether".equals(currentDim) ? (int) Math.round(playerX * 8.0) : (int) Math.round(playerX);
        int owZ = "nether".equals(currentDim) ? (int) Math.round(playerZ * 8.0) : (int) Math.round(playerZ);

        if (replaceSeedTargets) {
            targets.removeIf(t -> t.id != null && t.id.startsWith("seed-"));
        }

        List<AtlasQueueManager.QueueTarget> generated = StructureSeedFinder.findNearestTargets(
                cfg.worldSeed, owX, owZ, cfg, 24
        );

        int added = 0;
        for (QueueTarget g : generated) {
            boolean exists = false;
            for (QueueTarget existing : targets) {
                if (g.id.equals(existing.id) || g.getChunkKey().equals(existing.getChunkKey())) {
                    exists = true;
                    break;
                }
            }
            if (!exists) {
                targets.add(g);
                added++;
            }
        }
        saveQueue();
        return added;
    }

    public static synchronized QueueTarget addTarget(
            String label, String structureType, String dimension,
            int x, int y, int z, int expectedChests
    ) {
        ensureLoaded();
        AtlasConfig cfg = AtlasConfig.get();
        QueueTarget t = new QueueTarget();
        t.id = "user-" + UUID.randomUUID().toString().substring(0, 8);
        t.label = label;
        t.structureType = structureType;
        t.dimension = dimension;
        t.coords = new Coords(x, y, z);
        t.expectedChests = Math.max(1, expectedChests);
        t.versionTag = cfg.minecraftVersion;
        targets.add(0, t);
        saveQueue();
        return t;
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
        List<EvaluatedPick> ranked = getTopUpcoming(playerX, playerZ, currentDim, cfg, 1);
        return ranked.isEmpty() ? null : ranked.get(0);
    }

    public static synchronized List<EvaluatedPick> getTopUpcoming(
            double playerX, double playerZ, String currentDim, AtlasConfig cfg, int limit
    ) {
        ensureLoaded();
        long now = System.currentTimeMillis();

        int owX = "nether".equals(currentDim) ? (int) Math.round(playerX * 8.0) : (int) Math.round(playerX);
        int owZ = "nether".equals(currentDim) ? (int) Math.round(playerZ * 8.0) : (int) Math.round(playerZ);
        int neX = "nether".equals(currentDim) ? (int) Math.round(playerX) : Math.floorDiv(owX, 8);
        int neZ = "nether".equals(currentDim) ? (int) Math.round(playerZ) : Math.floorDiv(owZ, 8);

        // Ensure we have seed-derived targets reasonably near the player's actual location
        boolean hasNearTarget = false;
        for (QueueTarget t : targets) {
            if (!isEligible(t, cfg.minecraftVersion, now)) {
                continue;
            }
            if (!matchesFilter(t, cfg.structureFilter)) {
                continue;
            }
            Coords ow = t.getOverworldCoords();
            if (Math.hypot(ow.x - owX, ow.z - owZ) <= 25000.0) {
                hasNearTarget = true;
                break;
            }
        }
        if (!hasNearTarget) {
            generateFromSeedAround(playerX, playerZ, currentDim, cfg, true);
        }

        double speedBps = ("manual".equals(cfg.navigationMode) || ("elytra".equals(cfg.travelMode) && cfg.elytraFlyEnabled))
                ? Math.max(20.0, cfg.manualSpeedBps)
                : 4.3;

        List<EvaluatedPick> ranked = new ArrayList<>();
        for (QueueTarget t : targets) {
            if (!isEligible(t, cfg.minecraftVersion, now) || !matchesFilter(t, cfg.structureFilter)) {
                continue;
            }

            Coords overworld = t.getOverworldCoords();
            Coords nether = t.getNetherCoords(cfg.netherRoofY);
            Coords navTarget;
            double directDist;
            double travelDistEffective;

            if ("nether".equals(currentDim)) {
                navTarget = nether;
                directDist = Math.hypot(navTarget.x - neX, navTarget.z - neZ);
                travelDistEffective = directDist;
            } else if ("nether".equals(t.dimension)) {
                navTarget = nether;
                directDist = Math.hypot(overworld.x - owX, overworld.z - owZ);
                travelDistEffective = Math.hypot(nether.x - neX, nether.z - neZ) + 40.0;
            } else {
                navTarget = overworld;
                directDist = Math.hypot(overworld.x - owX, overworld.z - owZ);
                travelDistEffective = directDist;
            }

            double dropChance = switch (t.structureType) {
                case "ancient_city" -> 0.084;
                case "bastion_remnant" -> 0.065;
                case "woodland_mansion" -> 0.031;
                case "desert_pyramid" -> 0.026;
                default -> 0.015;
            };
            double weight = switch (t.structureType) {
                case "ancient_city" -> 1.5;
                case "bastion_remnant" -> 1.35;
                case "woodland_mansion" -> 1.15;
                case "desert_pyramid" -> 1.0;
                default -> 0.9;
            };
            double clearMins = switch (t.structureType) {
                case "ancient_city" -> 3.0;
                case "bastion_remnant" -> 2.5;
                case "woodland_mansion" -> 4.0;
                case "desert_pyramid" -> 0.5;
                default -> 0.25;
            };

            int chests = t.expectedChests > 0 ? t.expectedChests : 6;
            double evScore = (1.0 - Math.pow(1.0 - dropChance, chests)) * weight * 100.0;
            double etaSec = Math.max(2.0, travelDistEffective / speedBps);
            double totalMins = Math.max(0.25, (etaSec / 60.0) + clearMins);
            double evPerHour = Math.round((evScore / totalMins) * 600.0) / 10.0;

            ranked.add(new EvaluatedPick(t, navTarget, directDist, evPerHour, etaSec));
        }

        ranked.sort(Comparator.comparingDouble((EvaluatedPick p) -> p.evPerHour).reversed());
        if (ranked.size() > limit) {
            return new ArrayList<>(ranked.subList(0, limit));
        }
        return ranked;
    }

    private static boolean matchesFilter(QueueTarget t, String filter) {
        if (filter == null || filter.isBlank() || "all".equals(filter)) {
            return true;
        }
        return switch (filter) {
            case "ancient_city" -> "ancient_city".equals(t.structureType);
            case "bastion_remnant" -> "bastion_remnant".equals(t.structureType);
            case "surface_fast" -> "desert_pyramid".equals(t.structureType) || "ruined_portal".equals(t.structureType);
            default -> true;
        };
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
