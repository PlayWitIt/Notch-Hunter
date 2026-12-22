export type StructureType =
  | 'ancient_city'
  | 'woodland_mansion'
  | 'bastion_remnant'
  | 'desert_pyramid';

export type Dimension = 'overworld' | 'nether';

export type TravelMode = 'walking' | 'elytra';

export type TargetState = 'queued' | 'scanned_found' | 'cooldown' | 'blacklisted' | 'version_mismatch';

export type FailureReason =
  | 'empty_loot'
  | 'missing_structure'
  | 'version_mismatch'
  | 'chunk_hash_changed'
  | 'timeout_scan';

export interface Coordinates {
  x: number;
  y: number;
  z: number;
}

export interface StructureTarget {
  id: string;
  label: string;
  structureType: StructureType;
  dimension: Dimension;
  coords: Coordinates;
  seed: string;
  versionTag: string;
  expectedChests: number;
  chunkHash: string;
  notes: string;
  createdAt: number;
  lastCheckedAt?: number;
  foundCount?: number;
}

export interface BlacklistEntry {
  id: string;
  chunkKey: string;
  targetId?: string;
  label: string;
  dimension: Dimension;
  coords: Coordinates;
  versionTag: string;
  chunkHash: string;
  reason: FailureReason;
  permanent: boolean;
  recordedAt: number;
  expiresAt: number | null;
  scanDurationSec: number;
  attempts: number;
}

export interface StructureWeightConfig {
  evWeight: number;
  baseDropChance: number;
  avgChests: number;
  avgClearMinutes: number;
}

export interface PlannerConfig {
  modLoader: 'fabric';
  minecraftVersion: string;
  worldSeed: string;
  targetItemId: 'minecraft:enchanted_golden_apple';
  travelMode: TravelMode;
  elytraFlyEnabled: boolean;
  elytraProfile: {
    cruisingAltitude: number;
    highwaySnapRadius: number;
    autoLandOnArrival: boolean;
    rocketReserveMin: number;
  };
  routing: {
    preferNetherRoof: boolean;
    netherRoofY: number;
    useHighwayNetwork: boolean;
    highwayPenaltyFactor: number;
    boundedScanSeconds: number;
    advanceImmediatelyOnEmpty: boolean;
    maxDetourBlocks: number;
  };
  scanning: {
    scanChests: boolean;
    scanBarrelsAndShulkers: boolean;
    scanHoppersAndMinecarts: boolean;
    scanGroundDrops: boolean;
    strictItemIdMatch: boolean;
    ignoreRenamedDecoys: boolean;
    cacheChunkHashes: boolean;
  };
  stashing: {
    autoCollectAndAdvance: boolean;
    stashIntoEmptyShulker: boolean;
    shulkerSlotCapacity: number;
    depositFullShulkerInEnderChest: boolean;
    reclaimEnderChestAfterDeposit: boolean;
    requireEnderChestInInventory: boolean;
  };
  keybinds: {
    openConfigKey: string;
    openConfigModifier: string;
    openConfigLabel: string;
  };
  stability: {
    maxActionsPerSecond: number;
    minContainerOpenDelayMs: number;
    minTpsThreshold: number;
    pauseOnLowTps: boolean;
    autoRequeueOnDisconnect: boolean;
    reconnectBackoffSec: number;
    defaultCooldownHours: number;
    versionMismatchPermanent: boolean;
  };
  weights: Record<StructureType, StructureWeightConfig>;
}

export interface EvaluatedTarget {
  target: StructureTarget;
  chunkKey: string;
  overworldCoords: Coordinates;
  netherCoords: Coordinates;
  directDistance: number;
  effectiveDistance: number;
  highwayAxis: 'X-axis' | 'Z-axis' | 'Diagonal' | 'Direct';
  estimatedTravelMinutes: number;
  estimatedClearMinutes: number;
  totalMinutes: number;
  evScore: number;
  evPerHour: number;
  expectedGapples: number;
  state: TargetState;
  activeBlacklist?: BlacklistEntry;
}

export interface RouteStop {
  order: number;
  evaluated: EvaluatedTarget;
  legDistance: number;
  legMinutes: number;
  cumulativeMinutes: number;
  cumulativeEv: number;
  fromCoords: Coordinates;
}

export interface ExportBundle {
  seedQueueJson: string;
  baritoneCommands: string;
  modConfigJson: string;
  fabricMetaJson: string;
  csv: string;
}
