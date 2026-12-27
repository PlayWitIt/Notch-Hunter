import {
  BlacklistEntry,
  Coordinates,
  Dimension,
  EvaluatedTarget,
  ExportBundle,
  FailureReason,
  LogoutReason,
  LogoutSnapshot,
  NearbyActorSnapshot,
  PlannerConfig,
  RouteStop,
  StructureTarget,
  StructureType,
  TargetState,
} from './types';

export const LOGOUT_REASON_LABELS: Record<LogoutReason, string> = {
  manual_logout: 'Manual log-off',
  disconnect: 'Connection lost',
  server_restart: 'Server restart',
  low_tps_pause: 'Low TPS pause',
};

export const STRUCTURE_META: Record<
  StructureType,
  { name: string; shortName: string; defaultDim: Dimension; color: string }
> = {
  ancient_city: {
    name: 'Ancient City',
    shortName: 'Ancient City',
    defaultDim: 'overworld',
    color: '#1e3a5f',
  },
  woodland_mansion: {
    name: 'Woodland Mansion',
    shortName: 'Mansion',
    defaultDim: 'overworld',
    color: '#5c4033',
  },
  bastion_remnant: {
    name: 'Bastion Remnant',
    shortName: 'Bastion',
    defaultDim: 'nether',
    color: '#7c2d12',
  },
  desert_pyramid: {
    name: 'Desert Pyramid',
    shortName: 'Pyramid',
    defaultDim: 'overworld',
    color: '#b45309',
  },
};

export const FAILURE_REASON_LABELS: Record<FailureReason, string> = {
  empty_loot: 'Empty containers',
  missing_structure: 'Missing structure',
  version_mismatch: 'Version mismatch',
  chunk_hash_changed: 'Chunk hash changed',
  timeout_scan: 'Scan time exceeded',
};

export const WALKING_BLOCKS_PER_SEC = 4.3;
export const ELYTRA_BLOCKS_PER_SEC = 30.0;
export const MANUAL_BLOCKS_PER_SEC = 35.0;
export const HIGHWAY_SPEED_BONUS = 1.18;

export function createDefaultConfig(): PlannerConfig {
  return {
    modLoader: 'fabric',
    minecraftVersion: '1.21.11',
    worldSeed: '-4172144997902289642',
    targetItemId: 'minecraft:enchanted_golden_apple',
    travelMode: 'walking',
    elytraFlyEnabled: false,
    elytraProfile: {
      cruisingAltitude: 128,
      highwaySnapRadius: 96,
      autoLandOnArrival: true,
      rocketReserveMin: 16,
    },
    routing: {
      preferNetherRoof: true,
      netherRoofY: 128,
      useHighwayNetwork: true,
      highwayPenaltyFactor: 1.25,
      boundedScanSeconds: 45,
      advanceImmediatelyOnEmpty: true,
      maxDetourBlocks: 256,
    },
    scanning: {
      scanChests: true,
      scanBarrelsAndShulkers: true,
      scanHoppersAndMinecarts: true,
      scanGroundDrops: true,
      strictItemIdMatch: true,
      ignoreRenamedDecoys: true,
      cacheChunkHashes: true,
    },
    stashing: {
      autoCollectAndAdvance: true,
      stashIntoEmptyShulker: true,
      shulkerSlotCapacity: 27,
      depositFullShulkerInEnderChest: true,
      reclaimEnderChestAfterDeposit: true,
      requireEnderChestInInventory: true,
    },
    keybinds: {
      openConfigKey: 'key.keyboard.v',
      openConfigModifier: '',
      openConfigLabel: 'V',
    },
    modMenu: {
      enabled: true,
      entrypoint: 'com.atlasqueue.config.AtlasQueueModMenuIntegration',
      configScreenTitle: 'Atlas Queue Configuration',
      openWithKeybindInScreens: true,
    },
    logoutCapture: {
      enabled: true,
      scanRadiusBlocks: 64,
      recordPlayers: true,
      recordEntities: true,
      recordHealthLevels: true,
      recordInventoryCounts: true,
      setOriginOnReconnect: true,
    },
    stability: {
      maxActionsPerSecond: 4,
      minContainerOpenDelayMs: 350,
      minTpsThreshold: 14.0,
      pauseOnLowTps: true,
      autoRequeueOnDisconnect: true,
      reconnectBackoffSec: 15,
      defaultCooldownHours: 72,
      versionMismatchPermanent: true,
    },
    weights: {
      ancient_city: {
        evWeight: 1.45,
        baseDropChance: 0.084,
        avgChests: 18,
        avgClearMinutes: 5.5,
      },
      woodland_mansion: {
        evWeight: 1.2,
        baseDropChance: 0.031,
        avgChests: 16,
        avgClearMinutes: 6.0,
      },
      bastion_remnant: {
        evWeight: 1.35,
        baseDropChance: 0.065,
        avgChests: 10,
        avgClearMinutes: 4.5,
      },
      desert_pyramid: {
        evWeight: 0.9,
        baseDropChance: 0.026,
        avgChests: 4,
        avgClearMinutes: 1.5,
      },
    },
  };
}

export function toNetherCoords(pos: Coordinates): Coordinates {
  return {
    x: Math.trunc(pos.x / 8),
    y: Math.max(128, pos.y),
    z: Math.trunc(pos.z / 8),
  };
}

export function toOverworldCoords(pos: Coordinates): Coordinates {
  return {
    x: pos.x * 8,
    y: pos.y,
    z: pos.z * 8,
  };
}

export function toChunkCoords(x: number, z: number): { cx: number; cz: number } {
  return {
    cx: Math.floor(x / 16),
    cz: Math.floor(z / 16),
  };
}

export function computeChunkKey(x: number, z: number, dimension: Dimension): string {
  const { cx, cz } = toChunkCoords(x, z);
  return `${dimension}:${cx}:${cz}`;
}

/**
 * Deterministic 32-bit FNV-1a hex digest used for version-stamp & chunk-terrain caching.
 */
export function computeChunkHash(params: {
  seed: string;
  versionTag: string;
  dimension: Dimension;
  x: number;
  z: number;
  structureType: StructureType;
}): string {
  const { cx, cz } = toChunkCoords(params.x, params.z);
  const input = `${params.versionTag}|${params.seed}|${params.dimension}|${cx}|${cz}|${params.structureType}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function calculateDistance2D(a: Coordinates, b: Coordinates): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.hypot(dx, dz);
}

export function resolveHighwayAxis(netherTarget: Coordinates): EvaluatedTarget['highwayAxis'] {
  const ax = Math.abs(netherTarget.x);
  const az = Math.abs(netherTarget.z);
  if (Math.max(ax, az) < 120) return 'Direct';
  const ratio = Math.min(ax, az) / Math.max(ax, az);
  if (ax > az && ratio < 0.22) return 'X-axis';
  if (az >= ax && ratio < 0.22) return 'Z-axis';
  if (ratio > 0.72) return 'Diagonal';
  return 'Direct';
}

export function computeTravelPlan(
  fromOverworld: Coordinates,
  target: StructureTarget,
  config: PlannerConfig
): {
  overworldCoords: Coordinates;
  netherCoords: Coordinates;
  directDistance: number;
  effectiveDistance: number;
  highwayAxis: EvaluatedTarget['highwayAxis'];
  estimatedTravelMinutes: number;
} {
  const overworldCoords =
    target.dimension === 'overworld' ? target.coords : toOverworldCoords(target.coords);
  const netherCoords =
    target.dimension === 'nether' ? target.coords : toNetherCoords(target.coords);
  const fromNether = toNetherCoords(fromOverworld);

  const directDistance = calculateDistance2D(fromOverworld, overworldCoords);
  const highwayAxis = resolveHighwayAxis(netherCoords);

  const speedBps =
    config.travelMode === 'manual'
      ? MANUAL_BLOCKS_PER_SEC
      : config.travelMode === 'elytra' && config.elytraFlyEnabled
      ? ELYTRA_BLOCKS_PER_SEC
      : WALKING_BLOCKS_PER_SEC;

  // Nether roof/highway travel distance is measured in Nether blocks (8:1)
  if (config.routing.preferNetherRoof || target.dimension === 'nether') {
    const rawNetherDist = calculateDistance2D(fromNether, netherCoords);
    let highwayBlocks = rawNetherDist;
    let offHighwayBlocks = 0;

    if (config.routing.useHighwayNetwork) {
      const distToAxis = Math.min(Math.abs(netherCoords.x), Math.abs(netherCoords.z));
      const distToDiag = Math.abs(Math.abs(netherCoords.x) - Math.abs(netherCoords.z)) / Math.SQRT2;
      offHighwayBlocks = Math.min(distToAxis, distToDiag);
      highwayBlocks = Math.max(0, rawNetherDist - offHighwayBlocks);
    }

    const portalOverheadBlocks = target.dimension === 'overworld' ? 140 : 60;
    const weightedNether =
      highwayBlocks / (config.routing.useHighwayNetwork ? HIGHWAY_SPEED_BONUS : 1) +
      offHighwayBlocks * config.routing.highwayPenaltyFactor +
      portalOverheadBlocks;

    const effectiveDistance = Math.round(weightedNether);
    const travelSec = effectiveDistance / speedBps;
    return {
      overworldCoords,
      netherCoords,
      directDistance: Math.round(directDistance),
      effectiveDistance,
      highwayAxis,
      estimatedTravelMinutes: Math.max(0.2, travelSec / 60),
    };
  }

  // Pure Overworld travel
  const effectiveDistance = Math.round(directDistance);
  const travelSec = effectiveDistance / speedBps;
  return {
    overworldCoords,
    netherCoords,
    directDistance: Math.round(directDistance),
    effectiveDistance,
    highwayAxis: 'Direct',
    estimatedTravelMinutes: Math.max(0.2, travelSec / 60),
  };
}

export function findActiveBlacklistEntry(
  target: StructureTarget,
  blacklist: BlacklistEntry[],
  currentVersionTag: string,
  now: number
): BlacklistEntry | undefined {
  const key = computeChunkKey(target.coords.x, target.coords.z, target.dimension);
  const exact = blacklist.find((entry) => {
    const matchesTarget = entry.targetId === target.id || entry.chunkKey === key;
    if (!matchesTarget) return false;
    if (entry.permanent) return true;
    if (entry.expiresAt === null) return true;
    return entry.expiresAt > now;
  });

  if (exact) return exact;

  // Check for implicit chunk-hash collision with a different version entry
  const hashMismatch = blacklist.find(
    (entry) =>
      entry.chunkKey === key &&
      entry.versionTag !== currentVersionTag &&
      (entry.permanent || (entry.expiresAt !== null && entry.expiresAt > now))
  );

  return hashMismatch;
}

export function evaluateTarget(
  target: StructureTarget,
  fromOverworld: Coordinates,
  config: PlannerConfig,
  blacklist: BlacklistEntry[],
  now: number = Date.now()
): EvaluatedTarget {
  const chunkKey = computeChunkKey(target.coords.x, target.coords.z, target.dimension);
  const weightCfg = config.weights[target.structureType];
  const travel = computeTravelPlan(fromOverworld, target, config);

  const chestCount = target.expectedChests > 0 ? target.expectedChests : weightCfg.avgChests;
  const probAtLeastOne = 1 - Math.pow(1 - weightCfg.baseDropChance, chestCount);
  const expectedGapples = chestCount * weightCfg.baseDropChance;
  const evScore = Math.round(probAtLeastOne * weightCfg.evWeight * 1000) / 10;

  const boundedMinutes = Math.max(0.5, config.routing.boundedScanSeconds / 60);
  const estimatedClearMinutes = Math.min(weightCfg.avgClearMinutes, Math.max(weightCfg.avgClearMinutes * 0.6, boundedMinutes * 4));
  const totalMinutes = Math.max(0.5, travel.estimatedTravelMinutes + estimatedClearMinutes);
  const evPerHour = Math.round((evScore / totalMinutes) * 60 * 10) / 10;

  const activeBlacklist = findActiveBlacklistEntry(target, blacklist, config.minecraftVersion, now);

  let state: TargetState = 'queued';
  if (target.foundCount && target.foundCount > 0) {
    state = 'scanned_found';
  } else if (activeBlacklist) {
    if (activeBlacklist.reason === 'version_mismatch' || activeBlacklist.reason === 'chunk_hash_changed') {
      state = 'version_mismatch';
    } else if (activeBlacklist.permanent) {
      state = 'blacklisted';
    } else {
      state = 'cooldown';
    }
  } else if (target.versionTag !== config.minecraftVersion) {
    state = 'version_mismatch';
  }

  return {
    target,
    chunkKey,
    overworldCoords: travel.overworldCoords,
    netherCoords: travel.netherCoords,
    directDistance: travel.directDistance,
    effectiveDistance: travel.effectiveDistance,
    highwayAxis: travel.highwayAxis,
    estimatedTravelMinutes: Math.round(travel.estimatedTravelMinutes * 10) / 10,
    estimatedClearMinutes: Math.round(estimatedClearMinutes * 10) / 10,
    totalMinutes: Math.round(totalMinutes * 10) / 10,
    evScore,
    evPerHour,
    expectedGapples: Math.round(expectedGapples * 100) / 100,
    state,
    activeBlacklist,
  };
}

export function sortQueueByEV(
  targets: StructureTarget[],
  fromOverworld: Coordinates,
  config: PlannerConfig,
  blacklist: BlacklistEntry[],
  now: number = Date.now()
): EvaluatedTarget[] {
  const rankOrder: Record<TargetState, number> = {
    queued: 0,
    scanned_found: 1,
    cooldown: 2,
    version_mismatch: 3,
    blacklisted: 4,
  };

  return targets
    .map((t) => evaluateTarget(t, fromOverworld, config, blacklist, now))
    .sort((a, b) => {
      if (rankOrder[a.state] !== rankOrder[b.state]) {
        return rankOrder[a.state] - rankOrder[b.state];
      }
      return b.evPerHour - a.evPerHour;
    });
}

export function buildGreedyRoute(
  targets: StructureTarget[],
  startOverworld: Coordinates,
  config: PlannerConfig,
  blacklist: BlacklistEntry[],
  now: number = Date.now()
): RouteStop[] {
  const remaining = targets.filter((t) => {
    const ev = evaluateTarget(t, startOverworld, config, blacklist, now);
    return ev.state === 'queued';
  });

  const stops: RouteStop[] = [];
  let cursor = { ...startOverworld };
  let cumulativeMinutes = 0;
  let cumulativeEv = 0;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestEval = evaluateTarget(remaining[0], cursor, config, blacklist, now);

    for (let i = 1; i < remaining.length; i++) {
      const candidate = evaluateTarget(remaining[i], cursor, config, blacklist, now);
      if (candidate.evPerHour > bestEval.evPerHour) {
        bestEval = candidate;
        bestIdx = i;
      }
    }

    const fromCoords = { ...cursor };
    cumulativeMinutes = Math.round((cumulativeMinutes + bestEval.totalMinutes) * 10) / 10;
    cumulativeEv = Math.round((cumulativeEv + bestEval.expectedGapples) * 100) / 100;

    stops.push({
      order: stops.length + 1,
      evaluated: bestEval,
      legDistance: bestEval.effectiveDistance,
      legMinutes: bestEval.totalMinutes,
      cumulativeMinutes,
      cumulativeEv,
      fromCoords,
    });

    cursor = { ...bestEval.overworldCoords };
    remaining.splice(bestIdx, 1);
  }

  return stops;
}

export function formatCoords(pos: Coordinates): string {
  return `${Math.round(pos.x)}, ${Math.round(pos.y)}, ${Math.round(pos.z)}`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 1) return `${Math.max(1, Math.round(minutes * 60))}s`;
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

export function validateTargetInput(input: {
  label: string;
  x: string;
  y: string;
  z: string;
  expectedChests: string;
  versionTag: string;
  seed: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.label.trim()) {
    errors.label = 'Enter a short name for this target.';
  }
  const x = Number(input.x);
  const y = Number(input.y);
  const z = Number(input.z);
  if (input.x.trim() === '' || Number.isNaN(x) || !Number.isFinite(x)) {
    errors.x = 'Enter a valid integer X coordinate.';
  }
  if (input.y.trim() === '' || Number.isNaN(y) || !Number.isFinite(y) || y < -64 || y > 320) {
    errors.y = 'Y must be between -64 and 320.';
  }
  if (input.z.trim() === '' || Number.isNaN(z) || !Number.isFinite(z)) {
    errors.z = 'Enter a valid integer Z coordinate.';
  }
  const chests = Number(input.expectedChests);
  if (input.expectedChests.trim() === '' || Number.isNaN(chests) || chests < 1 || chests > 100) {
    errors.expectedChests = 'Chests must be between 1 and 100.';
  }
  if (!input.versionTag.trim()) {
    errors.versionTag = 'Specify a version tag (e.g. 1.21.11).';
  }
  if (!input.seed.trim()) {
    errors.seed = 'World seed cannot be empty.';
  }
  return errors;
}

export function sortNearbyActors(actors: NearbyActorSnapshot[]): NearbyActorSnapshot[] {
  const kindRank: Record<NearbyActorSnapshot['kind'], number> = {
    player: 0,
    hostile: 1,
    neutral: 2,
    passive: 3,
  };
  return [...actors].sort((a, b) => {
    if (kindRank[a.kind] !== kindRank[b.kind]) {
      return kindRank[a.kind] - kindRank[b.kind];
    }
    return a.distance - b.distance;
  });
}

export function assessLogoutRisk(snapshot: LogoutSnapshot): {
  level: 'clear' | 'caution' | 'danger';
  label: string;
  summary: string;
} {
  const players = snapshot.nearbyActors.filter((a) => a.kind === 'player');
  const hostiles = snapshot.nearbyActors.filter((a) => a.kind === 'hostile');
  const closeHostiles = hostiles.filter((a) => a.distance <= 16);
  const lowHp = snapshot.playerHealth <= 8;

  if (players.length > 0 || lowHp || closeHostiles.length >= 2) {
    const reasons: string[] = [];
    if (players.length > 0) {
      reasons.push(`${players.length} ${players.length === 1 ? 'player' : 'players'} nearby`);
    }
    if (lowHp) {
      reasons.push(`low health (${snapshot.playerHealth}/${snapshot.playerMaxHealth} HP)`);
    }
    if (closeHostiles.length >= 2) {
      reasons.push(`${closeHostiles.length} hostiles within 16m`);
    }
    return {
      level: 'danger',
      label: 'High alert',
      summary: reasons.join(' · '),
    };
  }

  if (hostiles.length > 0 || snapshot.playerHealth <= 14 || snapshot.playerHunger <= 8) {
    const reasons: string[] = [];
    if (hostiles.length > 0) {
      reasons.push(`${hostiles.length} ${hostiles.length === 1 ? 'hostile' : 'hostiles'} in range`);
    }
    if (snapshot.playerHealth <= 14) {
      reasons.push(`health at ${snapshot.playerHealth}/${snapshot.playerMaxHealth} HP`);
    }
    if (snapshot.playerHunger <= 8) {
      reasons.push(`low hunger (${snapshot.playerHunger}/20)`);
    }
    return {
      level: 'caution',
      label: 'Caution',
      summary: reasons.join(' · '),
    };
  }

  return {
    level: 'clear',
    label: 'Clear',
    summary: 'No players or hostiles recorded nearby.',
  };
}

export function minecraftKeyToDomCode(mcKey: string): string {
  const normalized = mcKey.trim().toLowerCase();
  if (!normalized) return 'KeyV';
  if (!normalized.startsWith('key.keyboard.')) {
    return mcKey.trim();
  }
  const suffix = normalized.slice('key.keyboard.'.length);
  if (/^[a-z]$/.test(suffix)) {
    return `Key${suffix.toUpperCase()}`;
  }
  if (/^[0-9]$/.test(suffix)) {
    return `Digit${suffix}`;
  }
  if (/^f([1-9]|1[0-2])$/.test(suffix)) {
    return suffix.toUpperCase();
  }
  const specialMap: Record<string, string> = {
    'right.control': 'ControlRight',
    'left.control': 'ControlLeft',
    'right.shift': 'ShiftRight',
    'left.shift': 'ShiftLeft',
    'right.alt': 'AltRight',
    'left.alt': 'AltLeft',
    'left.bracket': 'BracketLeft',
    'right.bracket': 'BracketRight',
    semicolon: 'Semicolon',
    comma: 'Comma',
    period: 'Period',
    slash: 'Slash',
    grave: 'Backquote',
    tab: 'Tab',
    space: 'Space',
  };
  return specialMap[suffix] ?? suffix;
}

export function matchesConfigShortcut(
  event: {
    code: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    shiftKey?: boolean;
    repeat?: boolean;
  },
  keybinds: PlannerConfig['keybinds'],
  rightCtrlHeld: boolean = false
): boolean {
  if (event.repeat) return false;
  const targetCode = minecraftKeyToDomCode(keybinds.openConfigKey);
  if (event.code !== targetCode) return false;

  const mod = keybinds.openConfigModifier.trim().toLowerCase();
  if (!mod || mod === 'none') {
    return !event.ctrlKey && !event.metaKey && !event.altKey;
  }
  if (mod === 'key.keyboard.right.control') {
    return rightCtrlHeld;
  }
  if (mod === 'key.keyboard.left.control' || mod === 'ctrl') {
    return Boolean(event.ctrlKey);
  }
  if (mod === 'key.keyboard.left.alt' || mod === 'key.keyboard.right.alt' || mod === 'alt') {
    return Boolean(event.altKey);
  }
  if (mod === 'key.keyboard.left.shift' || mod === 'key.keyboard.right.shift' || mod === 'shift') {
    return Boolean(event.shiftKey);
  }
  return false;
}

export function generateExportBundle(
  targets: StructureTarget[],
  blacklist: BlacklistEntry[],
  config: PlannerConfig,
  startOverworld: Coordinates,
  now: number = Date.now(),
  logoutSnapshot?: LogoutSnapshot
): ExportBundle {
  const route = buildGreedyRoute(targets, startOverworld, config, blacklist, now);

  const seedQueuePayload = {
    schema: 'atlas-queue/v1',
    loader: config.modLoader,
    minecraftVersion: config.minecraftVersion,
    worldSeed: config.worldSeed,
    targetItem: config.targetItemId,
    travelMode: config.travelMode,
    elytraFlyEnabled: config.elytraFlyEnabled,
    generatedAt: new Date(now).toISOString(),
    startOverworld,
    ...(logoutSnapshot
      ? {
          lastLogoutSnapshot: {
            capturedAt: new Date(logoutSnapshot.capturedAt).toISOString(),
            reason: logoutSnapshot.reason,
            dimension: logoutSnapshot.dimension,
            coords: logoutSnapshot.coords,
            playerHealth: logoutSnapshot.playerHealth,
            playerMaxHealth: logoutSnapshot.playerMaxHealth,
            playerHunger: logoutSnapshot.playerHunger,
            inventory: {
              emptyShulkers: logoutSnapshot.emptyShulkers,
              fullShulkers: logoutSnapshot.fullShulkers,
              hasEnderChest: logoutSnapshot.hasEnderChest,
              applesCollected: logoutSnapshot.applesCollected,
              rocketsRemaining: logoutSnapshot.rocketsRemaining,
            },
            nearbyActors: sortNearbyActors(logoutSnapshot.nearbyActors),
            notes: logoutSnapshot.notes,
          },
        }
      : {}),
    weights: config.weights,
    queue: route.map((stop) => ({
      order: stop.order,
      id: stop.evaluated.target.id,
      label: stop.evaluated.target.label,
      structureType: stop.evaluated.target.structureType,
      dimension: stop.evaluated.target.dimension,
      versionTag: stop.evaluated.target.versionTag,
      chunkKey: stop.evaluated.chunkKey,
      chunkHash: stop.evaluated.target.chunkHash,
      coords: stop.evaluated.target.coords,
      netherCoords: stop.evaluated.netherCoords,
      overworldCoords: stop.evaluated.overworldCoords,
      highwayAxis: stop.evaluated.highwayAxis,
      expectedChests: stop.evaluated.target.expectedChests,
      evScore: stop.evaluated.evScore,
      evPerHour: stop.evaluated.evPerHour,
      expectedGapples: stop.evaluated.expectedGapples,
      estimatedTravelMinutes: stop.evaluated.estimatedTravelMinutes,
      estimatedClearMinutes: stop.evaluated.estimatedClearMinutes,
    })),
    blacklist: blacklist.map((b) => ({
      chunkKey: b.chunkKey,
      chunkHash: b.chunkHash,
      versionTag: b.versionTag,
      dimension: b.dimension,
      coords: b.coords,
      reason: b.reason,
      permanent: b.permanent,
      expiresAt: b.expiresAt ? new Date(b.expiresAt).toISOString() : null,
      attempts: b.attempts,
    })),
  };

  const keybindCombo = config.keybinds.openConfigModifier.trim()
    ? `${config.keybinds.openConfigModifier} + ${config.keybinds.openConfigKey}`
    : config.keybinds.openConfigKey;

  const cmdLines: string[] = [
    `# Atlas Queue — Baritone route script (Fabric ${config.minecraftVersion})`,
    `# Target item: ${config.targetItemId}`,
    `# Open settings keybind: ${config.keybinds.openConfigLabel} (${keybindCombo})`,
    `# Mod Menu config access: ${config.modMenu.enabled ? `enabled (${config.modMenu.entrypoint})` : 'disabled'}`,
    `# Collect & advance: ${config.stashing.autoCollectAndAdvance ? 'enabled' : 'disabled'}`,
    `# Shulker stash: ${config.stashing.stashIntoEmptyShulker ? `enabled (${config.stashing.shulkerSlotCapacity} slots/box)` : 'disabled'}`,
    `# Ender chest deposit: ${config.stashing.depositFullShulkerInEnderChest ? 'deposit full shulker if ender_chest in inventory' : 'disabled'}`,
    `# Travel mode: ${config.travelMode}${config.elytraFlyEnabled ? ' (optional Meteor Elytra Fly profile)' : ' (default walking)'}`,
    `# Nether roof routing: ${config.routing.preferNetherRoof ? `enabled (Y=${config.routing.netherRoofY})` : 'disabled'}`,
    `# Rate limit: max ${config.stability.maxActionsPerSecond} actions/sec · min container delay ${config.stability.minContainerOpenDelayMs}ms`,
    '',
    '# Conservative Baritone defaults',
    '#set allowBreak true',
    '#set allowPlace true',
    '#set chunkCaching true',
    `#set maxFallHeightNoWater ${config.travelMode === 'elytra' ? 256 : 3}`,
    '',
  ];

  for (const stop of route) {
    const t = stop.evaluated.target;
    const navCoords = config.routing.preferNetherRoof
      ? stop.evaluated.netherCoords
      : stop.evaluated.overworldCoords;
    cmdLines.push(
      `# ${stop.order}. ${t.label} [${STRUCTURE_META[t.structureType].name}] · EV ${stop.evaluated.evScore} (${stop.evaluated.evPerHour}/hr) · ${stop.evaluated.highwayAxis}`
    );
    cmdLines.push(
      `#chunk-stamp ${stop.evaluated.chunkKey} hash=${t.chunkHash} ver=${t.versionTag} scan_limit=${config.routing.boundedScanSeconds}s`
    );
    cmdLines.push(
      config.routing.preferNetherRoof
        ? `#goto ${navCoords.x} ${config.routing.netherRoofY} ${navCoords.z}`
        : `#goto ${navCoords.x} ${navCoords.y} ${navCoords.z}`
    );
    if (t.dimension === 'overworld' && config.routing.preferNetherRoof) {
      cmdLines.push(`#portal-target overworld ${t.coords.x} ${t.coords.y} ${t.coords.z}`);
    }
    cmdLines.push('');
  }

  const modConfigPayload = {
    modId: 'atlas_queue',
    loader: 'fabric',
    minecraftVersion: config.minecraftVersion,
    targetItemId: config.targetItemId,
    navigation: {
      mode: config.travelMode,
      defaultMode: 'walking',
      baritoneEnabled: true,
      meteorElytraFlyIntegration: config.elytraFlyEnabled
        ? {
            enabled: true,
            cruisingAltitude: config.elytraProfile.cruisingAltitude,
            highwaySnapRadius: config.elytraProfile.highwaySnapRadius,
            autoLandOnArrival: config.elytraProfile.autoLandOnArrival,
            rocketReserveMin: config.elytraProfile.rocketReserveMin,
          }
        : {
            enabled: false,
          },
      netherRoofAware: config.routing.preferNetherRoof,
      netherRoofY: config.routing.netherRoofY,
      highwayAware: config.routing.useHighwayNetwork,
      boundedScanSeconds: config.routing.boundedScanSeconds,
      advanceImmediatelyOnEmpty: config.routing.advanceImmediatelyOnEmpty,
    },
    scanner: {
      strictItemIdMatch: config.scanning.strictItemIdMatch,
      matchIds: [config.targetItemId],
      ignoreRenamedDecoys: config.scanning.ignoreRenamedDecoys,
      sources: {
        chests: config.scanning.scanChests,
        barrelsAndShulkers: config.scanning.scanBarrelsAndShulkers,
        hoppersAndMinecarts: config.scanning.scanHoppersAndMinecarts,
        groundDrops: config.scanning.scanGroundDrops,
      },
      chunkHashCacheEnabled: config.scanning.cacheChunkHashes,
    },
    stashing: {
      autoCollectAndAdvance: config.stashing.autoCollectAndAdvance,
      stashIntoEmptyShulker: config.stashing.stashIntoEmptyShulker,
      shulkerItemMatch: 'minecraft:*shulker_box',
      shulkerSlotCapacity: config.stashing.shulkerSlotCapacity,
      depositFullShulkerInEnderChest: config.stashing.depositFullShulkerInEnderChest,
      enderChestItemId: 'minecraft:ender_chest',
      requireEnderChestInInventory: config.stashing.requireEnderChestInInventory,
      reclaimEnderChestAfterDeposit: config.stashing.reclaimEnderChestAfterDeposit,
    },
    keybinds: {
      openConfig: {
        label: config.keybinds.openConfigLabel,
        modifier: config.keybinds.openConfigModifier.trim() || null,
        key: config.keybinds.openConfigKey,
      },
    },
    modMenu: {
      enabled: config.modMenu.enabled,
      entrypoint: config.modMenu.entrypoint,
      configScreenTitle: config.modMenu.configScreenTitle,
      openWithKeybindInScreens: config.modMenu.openWithKeybindInScreens,
    },
    logoutCapture: {
      enabled: config.logoutCapture.enabled,
      scanRadiusBlocks: config.logoutCapture.scanRadiusBlocks,
      recordPlayers: config.logoutCapture.recordPlayers,
      recordEntities: config.logoutCapture.recordEntities,
      recordHealthLevels: config.logoutCapture.recordHealthLevels,
      recordInventoryCounts: config.logoutCapture.recordInventoryCounts,
      setOriginOnReconnect: config.logoutCapture.setOriginOnReconnect,
      persistFile: 'config/atlas_queue/last_logout.json',
    },
    guards: {
      maxActionsPerSecond: config.stability.maxActionsPerSecond,
      minContainerOpenDelayMs: config.stability.minContainerOpenDelayMs,
      pauseOnLowTps: config.stability.pauseOnLowTps,
      minTpsThreshold: config.stability.minTpsThreshold,
      autoRequeueOnDisconnect: config.stability.autoRequeueOnDisconnect,
      reconnectBackoffSec: config.stability.reconnectBackoffSec,
    },
    failureCache: {
      persistFile: 'config/atlas_queue/blacklist.json',
      defaultCooldownHours: config.stability.defaultCooldownHours,
      permanentOnVersionMismatch: config.stability.versionMismatchPermanent,
    },
  };

  const fabricMetaPayload = {
    schemaVersion: 1,
    id: 'atlas_queue',
    version: '1.0.0',
    name: 'Atlas Queue',
    description:
      'Version-tagged structure seed queue runner for minecraft:enchanted_golden_apple hunts with chunk-hash failure caching, Baritone routing, and Mod Menu config access.',
    environment: 'client',
    entrypoints: {
      client: ['com.atlasqueue.AtlasQueueClient'],
      ...(config.modMenu.enabled && config.modMenu.entrypoint.trim()
        ? { modmenu: [config.modMenu.entrypoint.trim()] }
        : {}),
    },
    depends: {
      fabricloader: '>=0.16.10',
      minecraft: `~${config.minecraftVersion}`,
      java: '>=21',
      'fabric-api': '*',
    },
    suggests: {
      modmenu: '*',
      baritone: '*',
      'meteor-client': '*',
    },
  };

  const csvHeader = [
    'order',
    'label',
    'structure_type',
    'dimension',
    'x',
    'y',
    'z',
    'nether_x',
    'nether_z',
    'version_tag',
    'chunk_key',
    'chunk_hash',
    'expected_chests',
    'ev_score',
    'ev_per_hour',
    'est_minutes',
    'highway_axis',
  ].join(',');

  const csvRows = route.map((stop) => {
    const e = stop.evaluated;
    const t = e.target;
    const escapedLabel = `"${t.label.replaceAll('"', '""')}"`;
    return [
      stop.order,
      escapedLabel,
      t.structureType,
      t.dimension,
      t.coords.x,
      t.coords.y,
      t.coords.z,
      e.netherCoords.x,
      e.netherCoords.z,
      t.versionTag,
      e.chunkKey,
      t.chunkHash,
      t.expectedChests,
      e.evScore,
      e.evPerHour,
      e.totalMinutes,
      e.highwayAxis,
    ].join(',');
  });

  return {
    seedQueueJson: JSON.stringify(seedQueuePayload, null, 2),
    baritoneCommands: cmdLines.join('\n'),
    modConfigJson: JSON.stringify(modConfigPayload, null, 2),
    fabricMetaJson: JSON.stringify(fabricMetaPayload, null, 2),
    csv: [csvHeader, ...csvRows].join('\n'),
  };
}

const LCG_MULT = 0x5deece66dn;
const LCG_ADD = 0xbn;
const LCG_MASK = (1n << 48n) - 1n;

function parseSeedBigInt(rawSeed: string): bigint {
  const trimmed = rawSeed.trim();
  if (!trimmed) return -4172144997902289642n;
  if (/^-?\d+$/.test(trimmed)) {
    return BigInt.asIntN(64, BigInt(trimmed));
  }
  let hash = 0;
  for (let i = 0; i < trimmed.length; i++) {
    hash = (Math.imul(31, hash) + trimmed.charCodeAt(i)) | 0;
  }
  return BigInt(hash);
}

function lcgNextInt(stateRef: { s: bigint }, bound: number): number {
  const b = BigInt(bound);
  if ((bound & (bound - 1)) === 0) {
    stateRef.s = (stateRef.s * LCG_MULT + LCG_ADD) & LCG_MASK;
    return Number((b * (stateRef.s >> 17n)) >> 31n);
  }
  let bits = 0;
  let val = 0;
  do {
    stateRef.s = (stateRef.s * LCG_MULT + LCG_ADD) & LCG_MASK;
    bits = Number(stateRef.s >> 17n);
    val = bits % bound;
  } while (bits - val + (bound - 1) < 0);
  return val;
}

export function findSeedStructuresAroundOrigin(params: {
  seed: string;
  origin: Coordinates;
  versionTag: string;
  maxResults?: number;
}): StructureTarget[] {
  const worldSeed = parseSeedBigInt(params.seed);
  const maxResults = params.maxResults ?? 16;

  const specs: {
    structureType: StructureType;
    labelPrefix: string;
    dimension: Dimension;
    spacing: number;
    separation: number;
    salt: bigint;
    triangular: boolean;
    bastionFilter: boolean;
    defaultY: number;
    expectedChests: number;
    weight: number;
  }[] = [
    {
      structureType: 'ancient_city',
      labelPrefix: 'Ancient City',
      dimension: 'overworld',
      spacing: 24,
      separation: 8,
      salt: 20083232n,
      triangular: false,
      bastionFilter: false,
      defaultY: -51,
      expectedChests: 18,
      weight: 1.45,
    },
    {
      structureType: 'bastion_remnant',
      labelPrefix: 'Bastion Remnant',
      dimension: 'nether',
      spacing: 27,
      separation: 4,
      salt: 30084232n,
      triangular: false,
      bastionFilter: true,
      defaultY: 64,
      expectedChests: 10,
      weight: 1.35,
    },
    {
      structureType: 'desert_pyramid',
      labelPrefix: 'Desert Pyramid',
      dimension: 'overworld',
      spacing: 32,
      separation: 8,
      salt: 14357617n,
      triangular: false,
      bastionFilter: false,
      defaultY: 68,
      expectedChests: 4,
      weight: 0.9,
    },
    {
      structureType: 'woodland_mansion',
      labelPrefix: 'Woodland Mansion',
      dimension: 'overworld',
      spacing: 80,
      separation: 20,
      salt: 10387319n,
      triangular: true,
      bastionFilter: false,
      defaultY: 74,
      expectedChests: 16,
      weight: 1.2,
    },
  ];

  const scored: { target: StructureTarget; score: number }[] = [];
  const seen = new Set<string>();

  for (const spec of specs) {
    const refX = spec.dimension === 'nether' ? Math.floor(params.origin.x / 8) : params.origin.x;
    const refZ = spec.dimension === 'nether' ? Math.floor(params.origin.z / 8) : params.origin.z;
    const cChunkX = Math.floor(refX / 16);
    const cChunkZ = Math.floor(refZ / 16);
    const cRegX = Math.floor(cChunkX / spec.spacing);
    const cRegZ = Math.floor(cChunkZ / spec.spacing);
    const rad = spec.structureType === 'woodland_mansion' ? 1 : 2;
    const range = spec.spacing - spec.separation;

    for (let rx = cRegX - rad; rx <= cRegX + rad; rx++) {
      for (let rz = cRegZ - rad; rz <= cRegZ + rad; rz++) {
        const regSeed = BigInt.asIntN(
          64,
          BigInt(rx) * 341873128712n + BigInt(rz) * 132897987541n + worldSeed + spec.salt
        );
        const rng = { s: (regSeed ^ LCG_MULT) & LCG_MASK };
        const offX = spec.triangular
          ? Math.trunc((lcgNextInt(rng, range) + lcgNextInt(rng, range)) / 2)
          : lcgNextInt(rng, range);
        const offZ = spec.triangular
          ? Math.trunc((lcgNextInt(rng, range) + lcgNextInt(rng, range)) / 2)
          : lcgNextInt(rng, range);

        const chunkX = rx * spec.spacing + offX;
        const chunkZ = rz * spec.spacing + offZ;

        if (spec.bastionFilter) {
          const mix = BigInt.asIntN(
            64,
            BigInt(chunkX) * 341873128712n ^ (BigInt(chunkZ) * 132897987541n)
          );
          const carverSeed = BigInt.asIntN(64, worldSeed ^ mix);
          rng.s = (carverSeed ^ LCG_MULT) & LCG_MASK;
          if (lcgNextInt(rng, 5) < 2) continue;
        }

        const key = `${spec.structureType}:${chunkX}:${chunkZ}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const bx = chunkX * 16 + 8;
        const bz = chunkZ * 16 + 8;
        const dist = Math.hypot(bx - refX, bz - refZ);
        const minutes = Math.max(0.2, dist / MANUAL_BLOCKS_PER_SEC / 60 + 2);
        const score = (spec.expectedChests * spec.weight) / minutes;

        scored.push({
          score,
          target: {
            id: `seed-${spec.structureType}-${chunkX}_${chunkZ}`,
            label: `${spec.labelPrefix} (${chunkX}, ${chunkZ})`,
            structureType: spec.structureType,
            dimension: spec.dimension,
            coords: { x: bx, y: spec.defaultY, z: bz },
            seed: params.seed,
            versionTag: params.versionTag,
            expectedChests: spec.expectedChests,
            chunkHash: computeChunkHash({
              seed: params.seed,
              versionTag: params.versionTag,
              dimension: spec.dimension,
              x: bx,
              z: bz,
              structureType: spec.structureType,
            }),
            notes: 'Seed-derived structure candidate near origin',
            createdAt: Date.now(),
          },
        });
      }
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((entry) => entry.target);
}
