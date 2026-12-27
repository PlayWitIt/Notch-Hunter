export type StructureType =
  | 'ancient_city'
  | 'woodland_mansion'
  | 'bastion_remnant'
  | 'desert_pyramid';

export type Dimension = 'overworld' | 'nether';

export type TravelMode = 'manual' | 'walking' | 'elytra';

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
  modMenu: {
    enabled: boolean;
    entrypoint: string;
    configScreenTitle: string;
    openWithKeybindInScreens: boolean;
  };
  logoutCapture: {
    enabled: boolean;
    scanRadiusBlocks: number;
    recordPlayers: boolean;
    recordEntities: boolean;
    recordHealthLevels: boolean;
    recordInventoryCounts: boolean;
    setOriginOnReconnect: boolean;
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

export type ActorKind = 'player' | 'hostile' | 'neutral' | 'passive';

export type LogoutReason = 'manual_logout' | 'disconnect' | 'server_restart' | 'low_tps_pause';

export interface NearbyActorSnapshot {
  id: string;
  name: string;
  kind: ActorKind;
  health: number;
  maxHealth: number;
  distance: number;
  note: string;
}

export interface LogoutSnapshot {
  capturedAt: number;
  dimension: Dimension;
  coords: Coordinates;
  reason: LogoutReason;
  playerHealth: number;
  playerMaxHealth: number;
  playerHunger: number;
  emptyShulkers: number;
  fullShulkers: number;
  hasEnderChest: boolean;
  applesCollected: number;
  rocketsRemaining: number;
  nearbyActors: NearbyActorSnapshot[];
  notes: string;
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
