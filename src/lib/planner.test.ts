import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessLogoutRisk,
  buildGreedyRoute,
  computeChunkHash,
  computeChunkKey,
  createDefaultConfig,
  evaluateTarget,
  findSeedStructuresAroundOrigin,
  generateExportBundle,
  matchesConfigShortcut,
  sortNearbyActors,
  toNetherCoords,
  validateTargetInput,
} from './planner';
import {
  INITIAL_BLACKLIST,
  INITIAL_LOGOUT_SNAPSHOT,
  INITIAL_TARGETS,
} from './seedData';

test('default config uses Fabric 1.21.11 and walking mode as default', () => {
  const cfg = createDefaultConfig();
  assert.equal(cfg.modLoader, 'fabric');
  assert.equal(cfg.minecraftVersion, '1.21.11');
  assert.equal(cfg.travelMode, 'walking');
  assert.equal(cfg.elytraFlyEnabled, false);
  assert.equal(cfg.targetItemId, 'minecraft:enchanted_golden_apple');
});

test('Nether coordinate conversion uses exact 8:1 division', () => {
  const nether = toNetherCoords({ x: 1600, y: 64, z: -800 });
  assert.equal(nether.x, 200);
  assert.equal(nether.z, -100);
  assert.ok(nether.y >= 128);
});

test('chunk key and FNV-1a hash are deterministic and version sensitive', () => {
  const key = computeChunkKey(32, -17, 'overworld');
  assert.equal(key, 'overworld:2:-2');

  const h1 = computeChunkHash({
    seed: '123',
    versionTag: '1.21.11',
    dimension: 'overworld',
    x: 100,
    z: 200,
    structureType: 'ancient_city',
  });
  const h2 = computeChunkHash({
    seed: '123',
    versionTag: '1.21.11',
    dimension: 'overworld',
    x: 105,
    z: 207,
    structureType: 'ancient_city',
  });
  const h3 = computeChunkHash({
    seed: '123',
    versionTag: '1.20.4',
    dimension: 'overworld',
    x: 100,
    z: 200,
    structureType: 'ancient_city',
  });
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test('elytra mode produces faster travel ETAs than default walking mode', () => {
  const walkingCfg = createDefaultConfig();
  const elytraCfg = createDefaultConfig();
  elytraCfg.travelMode = 'elytra';
  elytraCfg.elytraFlyEnabled = true;

  const target = INITIAL_TARGETS[0];
  const walkEval = evaluateTarget(target, { x: 0, y: 64, z: 0 }, walkingCfg, []);
  const flyEval = evaluateTarget(target, { x: 0, y: 64, z: 0 }, elytraCfg, []);

  assert.ok(flyEval.estimatedTravelMinutes < walkEval.estimatedTravelMinutes);
  assert.ok(flyEval.evPerHour > walkEval.evPerHour);
});

test('blacklisted and version-mismatched targets are skipped by greedy route', () => {
  const cfg = createDefaultConfig();
  const route = buildGreedyRoute(INITIAL_TARGETS, { x: 0, y: 64, z: 0 }, cfg, INITIAL_BLACKLIST);
  const ids = route.map((s) => s.evaluated.target.id);
  assert.ok(!ids.includes('t-11'), 'cooldown target must be excluded');
  assert.ok(!ids.includes('t-09'), 'version mismatch target must be excluded');
  assert.ok(!ids.includes('t-10'), 'already found target must be excluded');
  assert.ok(route.length > 0);
});

test('export bundle includes Fabric 1.21.11 metadata, Baritone commands, and strict item matching', () => {
  const cfg = createDefaultConfig();
  const bundle = generateExportBundle(INITIAL_TARGETS, INITIAL_BLACKLIST, cfg, { x: 0, y: 64, z: 0 });
  const modCfg = JSON.parse(bundle.modConfigJson);
  const fabricMeta = JSON.parse(bundle.fabricMetaJson);
  assert.equal(modCfg.loader, 'fabric');
  assert.equal(modCfg.minecraftVersion, '1.21.11');
  assert.equal(modCfg.navigation.defaultMode, 'walking');
  assert.equal(modCfg.scanner.strictItemIdMatch, true);
  assert.deepEqual(modCfg.scanner.matchIds, ['minecraft:enchanted_golden_apple']);
  assert.equal(fabricMeta.depends.minecraft, '~1.21.11');
  assert.ok(bundle.baritoneCommands.includes('#goto'));
  assert.ok(bundle.csv.startsWith('order,label,structure_type'));
});

test('target validation catches missing and out-of-range fields', () => {
  const errors = validateTargetInput({
    label: '',
    x: 'abc',
    y: '500',
    z: '10',
    expectedChests: '0',
    versionTag: '',
    seed: '',
  });
  assert.ok(errors.label);
  assert.ok(errors.x);
  assert.ok(errors.y);
  assert.ok(errors.expectedChests);
  assert.ok(errors.versionTag);
  assert.ok(errors.seed);
});

test('export bundle includes shulker box and ender chest stashing rules', () => {
  const cfg = createDefaultConfig();
  assert.equal(cfg.stashing.autoCollectAndAdvance, true);
  assert.equal(cfg.stashing.stashIntoEmptyShulker, true);
  assert.equal(cfg.stashing.shulkerSlotCapacity, 27);
  assert.equal(cfg.stashing.depositFullShulkerInEnderChest, true);
  assert.equal(cfg.stashing.requireEnderChestInInventory, true);

  const bundle = generateExportBundle(INITIAL_TARGETS, INITIAL_BLACKLIST, cfg, { x: 0, y: 64, z: 0 });
  const modCfg = JSON.parse(bundle.modConfigJson);
  assert.equal(modCfg.stashing.stashIntoEmptyShulker, true);
  assert.equal(modCfg.stashing.shulkerItemMatch, 'minecraft:*shulker_box');
  assert.equal(modCfg.stashing.depositFullShulkerInEnderChest, true);
  assert.equal(modCfg.stashing.enderChestItemId, 'minecraft:ender_chest');
  assert.ok(bundle.baritoneCommands.includes('Shulker stash: enabled (27 slots/box)'));
  assert.ok(bundle.baritoneCommands.includes('Ender chest deposit: deposit full shulker'));
});

test('default config and exports bind V to open settings and expose Mod Menu config', () => {
  const cfg = createDefaultConfig();
  assert.equal(cfg.keybinds.openConfigLabel, 'V');
  assert.equal(cfg.keybinds.openConfigModifier, '');
  assert.equal(cfg.keybinds.openConfigKey, 'key.keyboard.v');
  assert.equal(cfg.modMenu.enabled, true);
  assert.equal(cfg.modMenu.entrypoint, 'com.atlasqueue.config.AtlasQueueModMenuIntegration');

  assert.equal(matchesConfigShortcut({ code: 'KeyV' }, cfg.keybinds), true);
  assert.equal(matchesConfigShortcut({ code: 'KeyV', ctrlKey: true }, cfg.keybinds), false);
  assert.equal(matchesConfigShortcut({ code: 'KeyV', metaKey: true }, cfg.keybinds), false);

  const bundle = generateExportBundle(INITIAL_TARGETS, INITIAL_BLACKLIST, cfg, { x: 0, y: 64, z: 0 });
  const modCfg = JSON.parse(bundle.modConfigJson);
  const fabricMeta = JSON.parse(bundle.fabricMetaJson);
  assert.equal(modCfg.keybinds.openConfig.modifier, null);
  assert.equal(modCfg.keybinds.openConfig.key, 'key.keyboard.v');
  assert.equal(modCfg.keybinds.openConfig.label, 'V');
  assert.equal(modCfg.modMenu.enabled, true);
  assert.deepEqual(fabricMeta.entrypoints.modmenu, [
    'com.atlasqueue.config.AtlasQueueModMenuIntegration',
  ]);
  assert.equal(fabricMeta.suggests.modmenu, '*');
  assert.ok(bundle.baritoneCommands.includes('Open settings keybind: V (key.keyboard.v)'));
  assert.ok(bundle.baritoneCommands.includes('Mod Menu config access: enabled'));

  const disabledModMenuCfg = {
    ...cfg,
    modMenu: { ...cfg.modMenu, enabled: false },
  };
  const disabledBundle = generateExportBundle(
    INITIAL_TARGETS,
    INITIAL_BLACKLIST,
    disabledModMenuCfg,
    { x: 0, y: 64, z: 0 }
  );
  const disabledFabricMeta = JSON.parse(disabledBundle.fabricMetaJson);
  assert.equal(disabledFabricMeta.entrypoints.modmenu, undefined);
});

test('logout snapshot sorts players first, assesses risk, and exports cleanly', () => {
  const sorted = sortNearbyActors(INITIAL_LOGOUT_SNAPSHOT.nearbyActors);
  assert.equal(sorted[0].kind, 'player');
  assert.equal(sorted[1].kind, 'hostile');

  const highRisk = assessLogoutRisk(INITIAL_LOGOUT_SNAPSHOT);
  assert.equal(highRisk.level, 'danger');
  assert.ok(highRisk.summary.includes('player'));

  const clearRisk = assessLogoutRisk({
    ...INITIAL_LOGOUT_SNAPSHOT,
    playerHealth: 20,
    playerHunger: 20,
    nearbyActors: [],
  });
  assert.equal(clearRisk.level, 'clear');

  const cfg = createDefaultConfig();
  const bundle = generateExportBundle(
    INITIAL_TARGETS,
    INITIAL_BLACKLIST,
    cfg,
    { x: 0, y: 64, z: 0 },
    Date.now(),
    INITIAL_LOGOUT_SNAPSHOT
  );
  const queueJson = JSON.parse(bundle.seedQueueJson);
  const modCfg = JSON.parse(bundle.modConfigJson);
  assert.equal(queueJson.lastLogoutSnapshot.coords.x, 214);
  assert.equal(queueJson.lastLogoutSnapshot.nearbyActors[0].name, 'Kestrel_94');
  assert.equal(queueJson.lastLogoutSnapshot.nearbyActors[0].health, 19);
  assert.equal(modCfg.logoutCapture.enabled, true);
  assert.equal(modCfg.logoutCapture.recordHealthLevels, true);
});

test('seed finder returns nearby high-EV structures around distant origins in manual mode', () => {
  const origin = { x: 209320, y: 80, z: 209322 };
  const nearby = findSeedStructuresAroundOrigin({
    seed: '-4172144997902289642',
    origin,
    versionTag: '1.21.11',
    maxResults: 12,
  });
  assert.ok(nearby.length >= 8);

  const manualCfg = createDefaultConfig();
  manualCfg.travelMode = 'manual';
  const topEval = evaluateTarget(nearby[0], origin, manualCfg, []);
  assert.ok(topEval.directDistance < 6000, 'closest seed targets must be near origin, not 24h away');
  assert.ok(topEval.estimatedTravelMinutes < 5, 'manual mode travel ETA must be minutes, not hours');
});




