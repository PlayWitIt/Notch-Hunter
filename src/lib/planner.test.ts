import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessLogoutRisk,
  buildGreedyRoute,
  computeChunkHash,
  computeChunkKey,
  createDefaultConfig,
  evaluateTarget,
  generateExportBundle,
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

test('default config and exports bind Right Ctrl + L to open settings', () => {
  const cfg = createDefaultConfig();
  assert.equal(cfg.keybinds.openConfigLabel, 'Right Ctrl + L');
  assert.equal(cfg.keybinds.openConfigModifier, 'key.keyboard.right.control');
  assert.equal(cfg.keybinds.openConfigKey, 'key.keyboard.l');

  const bundle = generateExportBundle(INITIAL_TARGETS, INITIAL_BLACKLIST, cfg, { x: 0, y: 64, z: 0 });
  const modCfg = JSON.parse(bundle.modConfigJson);
  assert.equal(modCfg.keybinds.openConfig.modifier, 'key.keyboard.right.control');
  assert.equal(modCfg.keybinds.openConfig.key, 'key.keyboard.l');
  assert.equal(modCfg.keybinds.openConfig.label, 'Right Ctrl + L');
  assert.ok(bundle.baritoneCommands.includes('Open settings keybind: Right Ctrl + L'));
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



