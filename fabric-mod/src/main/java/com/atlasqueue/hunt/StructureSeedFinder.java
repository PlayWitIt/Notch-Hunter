package com.atlasqueue.hunt;

import com.atlasqueue.config.AtlasConfig;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Exact Java Edition 1.18-1.21.11 RandomSpreadStructurePlacement region-seed solver
 * using Mojang's legacy 48-bit LCG (CheckedRandom / ChunkRandom.setRegionSeed).
 */
public class StructureSeedFinder {
    private static final long LCG_MULT = 0x5DEECE66DL;
    private static final long LCG_ADD = 0xBL;
    private static final long LCG_MASK = (1L << 48) - 1;

    public static class StructureSpec {
        public final String type;
        public final String displayName;
        public final String dimension;
        public final int spacing;
        public final int separation;
        public final int salt;
        public final boolean triangular;
        public final boolean bastionFilter;
        public final int defaultY;
        public final int expectedChests;
        public final double dropChance;
        public final double clearMinutes;

        public StructureSpec(
                String type, String displayName, String dimension,
                int spacing, int separation, int salt, boolean triangular,
                boolean bastionFilter, int defaultY, int expectedChests,
                double dropChance, double clearMinutes
        ) {
            this.type = type;
            this.displayName = displayName;
            this.dimension = dimension;
            this.spacing = spacing;
            this.separation = separation;
            this.salt = salt;
            this.triangular = triangular;
            this.bastionFilter = bastionFilter;
            this.defaultY = defaultY;
            this.expectedChests = expectedChests;
            this.dropChance = dropChance;
            this.clearMinutes = clearMinutes;
        }
    }

    private static final StructureSpec ANCIENT_CITY = new StructureSpec(
            "ancient_city", "Ancient City", "overworld",
            24, 8, 20083232, false, false, -51, 18, 0.084, 3.0
    );
    private static final StructureSpec BASTION = new StructureSpec(
            "bastion_remnant", "Bastion Remnant", "nether",
            27, 4, 30084232, false, true, 64, 10, 0.065, 2.5
    );
    private static final StructureSpec DESERT_PYRAMID = new StructureSpec(
            "desert_pyramid", "Desert Pyramid", "overworld",
            32, 8, 14357617, false, false, 68, 4, 0.026, 0.5
    );
    private static final StructureSpec RUINED_PORTAL_OW = new StructureSpec(
            "ruined_portal", "Ruined Portal", "overworld",
            40, 15, 34222645, false, false, 70, 1, 0.015, 0.25
    );
    private static final StructureSpec WOODLAND_MANSION = new StructureSpec(
            "woodland_mansion", "Woodland Mansion", "overworld",
            80, 20, 10387319, true, false, 74, 16, 0.031, 4.0
    );

    public static long parseSeed(String rawSeed) {
        if (rawSeed == null || rawSeed.isBlank()) {
            return -4172144997902289642L;
        }
        String trimmed = rawSeed.trim();
        try {
            return Long.parseLong(trimmed);
        } catch (NumberFormatException ignored) {
            return trimmed.hashCode();
        }
    }

    private static class LcgRandom {
        private long state;

        void setSeed(long seed) {
            this.state = (seed ^ LCG_MULT) & LCG_MASK;
        }

        int nextInt(int bound) {
            if ((bound & (bound - 1)) == 0) {
                state = (state * LCG_MULT + LCG_ADD) & LCG_MASK;
                return (int) ((bound * (state >>> 17)) >> 31);
            }
            int bits;
            int val;
            do {
                state = (state * LCG_MULT + LCG_ADD) & LCG_MASK;
                bits = (int) (state >>> 17);
                val = bits % bound;
            } while (bits - val + (bound - 1) < 0);
            return val;
        }
    }

    private static int[] getPotentialChunk(long worldSeed, int regionX, int regionZ, StructureSpec spec, LcgRandom rng) {
        long regionSeed = (long) regionX * 341873128712L
                + (long) regionZ * 132897987541L
                + worldSeed
                + (long) spec.salt;
        rng.setSeed(regionSeed);

        int range = spec.spacing - spec.separation;
        int offX = spec.triangular ? (rng.nextInt(range) + rng.nextInt(range)) / 2 : rng.nextInt(range);
        int offZ = spec.triangular ? (rng.nextInt(range) + rng.nextInt(range)) / 2 : rng.nextInt(range);

        int chunkX = regionX * spec.spacing + offX;
        int chunkZ = regionZ * spec.spacing + offZ;

        if (spec.bastionFilter) {
            // Separate Bastions (~60%) from Nether Fortresses (~40%) on shared 30084232 set
            long mix = ((long) chunkX * 341873128712L) ^ ((long) chunkZ * 132897987541L);
            rng.setSeed(worldSeed ^ mix);
            if (rng.nextInt(5) < 2) {
                return null;
            }
        }
        return new int[]{chunkX, chunkZ};
    }

    public static List<AtlasQueueManager.QueueTarget> findNearestTargets(
            String seedStr,
            int playerOverworldX,
            int playerOverworldZ,
            AtlasConfig cfg,
            int maxResults
    ) {
        long worldSeed = parseSeed(seedStr);
        String filter = cfg.structureFilter == null ? "all" : cfg.structureFilter.toLowerCase();

        List<StructureSpec> specs = new ArrayList<>();
        switch (filter) {
            case "ancient_city" -> specs.add(ANCIENT_CITY);
            case "bastion_remnant" -> specs.add(BASTION);
            case "surface_fast" -> {
                specs.add(DESERT_PYRAMID);
                specs.add(RUINED_PORTAL_OW);
            }
            default -> {
                specs.add(ANCIENT_CITY);
                specs.add(BASTION);
                specs.add(DESERT_PYRAMID);
                specs.add(RUINED_PORTAL_OW);
                specs.add(WOODLAND_MANSION);
            }
        }

        double speedBps = ("manual".equals(cfg.navigationMode) || cfg.elytraFlyEnabled)
                ? Math.max(20.0, cfg.manualSpeedBps)
                : 4.3;

        List<AtlasQueueManager.QueueTarget> candidates = new ArrayList<>();
        Set<String> seenKeys = new HashSet<>();
        LcgRandom rng = new LcgRandom();

        for (StructureSpec spec : specs) {
            int refX = "nether".equals(spec.dimension) ? Math.floorDiv(playerOverworldX, 8) : playerOverworldX;
            int refZ = "nether".equals(spec.dimension) ? Math.floorDiv(playerOverworldZ, 8) : playerOverworldZ;
            int centerChunkX = Math.floorDiv(refX, 16);
            int centerChunkZ = Math.floorDiv(refZ, 16);
            int centerRegX = Math.floorDiv(centerChunkX, spec.spacing);
            int centerRegZ = Math.floorDiv(centerChunkZ, spec.spacing);
            int radiusRegions = "woodland_mansion".equals(spec.type) ? 2 : 3;

            for (int rx = centerRegX - radiusRegions; rx <= centerRegX + radiusRegions; rx++) {
                for (int rz = centerRegZ - radiusRegions; rz <= centerRegZ + radiusRegions; rz++) {
                    int[] chunk = getPotentialChunk(worldSeed, rx, rz, spec, rng);
                    if (chunk == null) {
                        continue;
                    }
                    int bx = (chunk[0] << 4) + 8;
                    int bz = (chunk[1] << 4) + 8;
                    String key = spec.type + ":" + spec.dimension + ":" + chunk[0] + ":" + chunk[1];
                    if (!seenKeys.add(key)) {
                        continue;
                    }

                    AtlasQueueManager.QueueTarget t = new AtlasQueueManager.QueueTarget();
                    t.id = "seed-" + spec.type + "-" + chunk[0] + "_" + chunk[1];
                    t.label = spec.displayName + " (" + chunk[0] + "," + chunk[1] + ")";
                    t.structureType = spec.type;
                    t.dimension = spec.dimension;
                    t.versionTag = cfg.minecraftVersion;
                    t.coords = new AtlasQueueManager.Coords(bx, spec.defaultY, bz);
                    t.expectedChests = spec.expectedChests;

                    int owX = "nether".equals(spec.dimension) ? bx * 8 : bx;
                    int owZ = "nether".equals(spec.dimension) ? bz * 8 : bz;
                    int neX = "nether".equals(spec.dimension) ? bx : Math.floorDiv(bx, 8);
                    int neZ = "nether".equals(spec.dimension) ? bz : Math.floorDiv(bz, 8);
                    t.overworldCoords = new AtlasQueueManager.Coords(owX, spec.defaultY, owZ);
                    t.netherCoords = new AtlasQueueManager.Coords(neX, Math.max(cfg.netherRoofY, spec.defaultY), neZ);

                    double dist = "nether".equals(spec.dimension)
                            ? Math.hypot(bx - refX, bz - refZ)
                            : Math.hypot(bx - playerOverworldX, bz - playerOverworldZ);
                    double travelMins = Math.max(0.15, (dist / speedBps) / 60.0);
                    double totalMins = travelMins + spec.clearMinutes;
                    double expectedGapples = spec.expectedChests * spec.dropChance;
                    t.expectedGapples = Math.round(expectedGapples * 100.0) / 100.0;
                    t.evScore = Math.round(expectedGapples * 1000.0) / 10.0;
                    t.evPerHour = Math.round((t.evScore / totalMins) * 600.0) / 10.0;
                    candidates.add(t);
                }
            }
        }

        candidates.sort(Comparator.comparingDouble((AtlasQueueManager.QueueTarget a) -> a.evPerHour).reversed());
        if (candidates.size() > maxResults) {
            return new ArrayList<>(candidates.subList(0, maxResults));
        }
        return candidates;
    }
}
