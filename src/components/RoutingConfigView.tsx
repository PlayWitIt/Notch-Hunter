import { RotateCcw } from 'lucide-react';
import { createDefaultConfig, STRUCTURE_META } from '../lib/planner';
import { PlannerConfig, StructureType } from '../lib/types';

interface RoutingConfigViewProps {
  config: PlannerConfig;
  onChange: (next: PlannerConfig) => void;
}

export function RoutingConfigView({ config, onChange }: RoutingConfigViewProps) {
  function updateField<K extends keyof PlannerConfig>(key: K, value: PlannerConfig[K]) {
    onChange({ ...config, [key]: value });
  }

  function setTravelMode(mode: 'manual' | 'walking' | 'elytra') {
    onChange({
      ...config,
      travelMode: mode,
      elytraFlyEnabled: mode === 'elytra',
    });
  }

  function updateWeight(type: StructureType, evWeight: number, avgClearMinutes: number) {
    onChange({
      ...config,
      weights: {
        ...config.weights,
        [type]: {
          ...config.weights[type],
          evWeight,
          avgClearMinutes,
        },
      },
    });
  }

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header action row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-secondary">
          All settings persist locally and populate the exported Fabric {config.minecraftVersion} config and Baritone script.
        </p>
        <button
          type="button"
          onClick={() => onChange(createDefaultConfig())}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface border border-border-hairline rounded-lg text-ink-secondary hover:text-ink transition-colors whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset defaults
        </button>
      </div>

      {/* Section 1: Loader, Version & Travel Mode */}
      <section className="bg-surface border border-border-hairline rounded-lg divide-y divide-border-hairline">
        <div className="p-5">
          <h2 className="text-sm font-semibold text-ink font-display">
            Target environment & travel mode
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Walking mode is the default profile. Enable optional Elytra flight only when running a compatible Meteor Client setup.
          </p>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Minecraft version tag</span>
              <input
                type="text"
                value={config.minecraftVersion}
                onChange={(e) => updateField('minecraftVersion', e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">World seed</span>
              <input
                type="text"
                value={config.worldSeed}
                onChange={(e) => updateField('worldSeed', e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              />
            </label>
          </div>

          <div className="mt-4 pt-4 border-t border-border-hairline grid grid-cols-1 sm:grid-cols-12 gap-3">
            <label className="block sm:col-span-4">
              <span className="text-xs font-medium text-ink-secondary">Settings keybind (display)</span>
              <input
                type="text"
                value={config.keybinds.openConfigLabel}
                onChange={(e) =>
                  updateField('keybinds', {
                    ...config.keybinds,
                    openConfigLabel: e.target.value,
                  })
                }
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              />
            </label>
            <label className="block sm:col-span-5">
              <span className="text-xs font-medium text-ink-secondary">Modifier ID (optional)</span>
              <input
                type="text"
                value={config.keybinds.openConfigModifier}
                placeholder="None (single-key bind)"
                onChange={(e) =>
                  updateField('keybinds', {
                    ...config.keybinds,
                    openConfigModifier: e.target.value,
                  })
                }
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
              />
            </label>
            <label className="block sm:col-span-3">
              <span className="text-xs font-medium text-ink-secondary">Key ID</span>
              <input
                type="text"
                value={config.keybinds.openConfigKey}
                onChange={(e) =>
                  updateField('keybinds', {
                    ...config.keybinds,
                    openConfigKey: e.target.value,
                  })
                }
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              />
            </label>
          </div>
          <p className="mt-1.5 text-xs text-ink-muted">
            Press <span className="font-mono text-ink">{config.keybinds.openConfigLabel || 'V'}</span> in-game or in this workbench to open configuration settings{config.modMenu.enabled ? ', or click Configure in Mod Menu.' : '.'}
          </p>

          <div className="mt-4 pt-4 border-t border-border-hairline space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.modMenu.enabled}
                  onChange={(e) =>
                    updateField('modMenu', {
                      ...config.modMenu,
                      enabled: e.target.checked,
                    })
                  }
                  className="accent-accent"
                />
                <span>
                  <span className="font-medium text-ink block">Expose config screen in Mod Menu</span>
                  <span className="text-ink-secondary">
                    Registers the Fabric <span className="font-mono text-ink">modmenu</span> entrypoint and <span className="font-mono text-ink">ModMenuApi</span> screen factory.
                  </span>
                </span>
              </label>
            </div>

            {config.modMenu.enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
                <label className="block sm:col-span-7">
                  <span className="text-xs font-medium text-ink-secondary">Mod Menu entrypoint</span>
                  <input
                    type="text"
                    value={config.modMenu.entrypoint}
                    onChange={(e) =>
                      updateField('modMenu', {
                        ...config.modMenu,
                        entrypoint: e.target.value,
                      })
                    }
                    className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
                  />
                </label>
                <label className="block sm:col-span-5">
                  <span className="text-xs font-medium text-ink-secondary">Config screen title</span>
                  <input
                    type="text"
                    value={config.modMenu.configScreenTitle}
                    onChange={(e) =>
                      updateField('modMenu', {
                        ...config.modMenu,
                        configScreenTitle: e.target.value,
                      })
                    }
                    className="mt-1 w-full px-3 py-2 text-xs bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setTravelMode('manual')}
              aria-pressed={config.travelMode === 'manual'}
              className={`p-4 text-left rounded-lg border transition-colors cursor-pointer ${
                config.travelMode === 'manual'
                  ? 'border-accent bg-accent-soft/40'
                  : 'border-border-hairline bg-surface hover:border-border-strong'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink font-display">Manual mode</span>
                <span className="text-xs font-medium text-accent">Guidance</span>
              </div>
              <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
                You fly or travel yourself using your own Elytra setup while Atlas Queue points you to the closest high-EV coordinates.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTravelMode('walking')}
              aria-pressed={config.travelMode === 'walking'}
              className={`p-4 text-left rounded-lg border transition-colors cursor-pointer ${
                config.travelMode === 'walking'
                  ? 'border-ink bg-surface-muted/70'
                  : 'border-border-hairline bg-surface hover:border-border-strong'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink font-display">Walking mode</span>
                <span className="text-xs font-medium text-ink-muted">Default</span>
              </div>
              <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
                Standard Baritone ground routing (~4.3 blocks/s). Zero elytra or firework dependencies; safest across unloaded chunks.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTravelMode('elytra')}
              aria-pressed={config.travelMode === 'elytra'}
              className={`p-4 text-left rounded-lg border transition-colors cursor-pointer ${
                config.travelMode === 'elytra'
                  ? 'border-accent bg-accent-soft/40'
                  : 'border-border-hairline bg-surface hover:border-border-strong'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink font-display">Elytra flight</span>
                <span className="text-xs font-medium text-accent">Auto</span>
              </div>
              <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
                Meteor Client Elytra Fly profile (~30 blocks/s). Greatly reduces Nether highway travel ETAs with auto-land on arrival.
              </p>
            </button>
          </div>
        </div>

        {config.elytraFlyEnabled && (
          <div className="p-5 bg-surface-muted/30 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Cruising altitude (Y)</span>
              <input
                type="number"
                value={config.elytraProfile.cruisingAltitude}
                onChange={(e) =>
                  updateField('elytraProfile', {
                    ...config.elytraProfile,
                    cruisingAltitude: Number(e.target.value) || 128,
                  })
                }
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Highway snap radius</span>
              <input
                type="number"
                value={config.elytraProfile.highwaySnapRadius}
                onChange={(e) =>
                  updateField('elytraProfile', {
                    ...config.elytraProfile,
                    highwaySnapRadius: Number(e.target.value) || 96,
                  })
                }
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Min firework reserve</span>
              <input
                type="number"
                value={config.elytraProfile.rocketReserveMin}
                onChange={(e) =>
                  updateField('elytraProfile', {
                    ...config.elytraProfile,
                    rocketReserveMin: Number(e.target.value) || 16,
                  })
                }
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="sm:col-span-3 inline-flex items-center gap-2 text-xs text-ink">
              <input
                type="checkbox"
                checked={config.elytraProfile.autoLandOnArrival}
                onChange={(e) =>
                  updateField('elytraProfile', {
                    ...config.elytraProfile,
                    autoLandOnArrival: e.target.checked,
                  })
                }
                className="accent-accent"
              />
              <span>Auto-land and switch to Baritone walking when entering target portal radius</span>
            </label>
          </div>
        )}
      </section>

      {/* Section 2: Nether-roof & highway routing */}
      <section className="bg-surface border border-border-hairline rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-ink font-display">
            Nether-roof & highway routing
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Weights distance by 8:1 Nether coordinates, prefers cardinal/diagonal highways, and bounds dead-chunk scan duration.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.routing.preferNetherRoof}
              onChange={(e) =>
                updateField('routing', { ...config.routing, preferNetherRoof: e.target.checked })
              }
              className="mt-0.5 accent-accent"
            />
            <span>
              <span className="font-medium text-ink block">Prefer Nether roof routing (8:1)</span>
              <span className="text-ink-secondary">Convert Overworld targets into Nether roof transit legs.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.routing.useHighwayNetwork}
              onChange={(e) =>
                updateField('routing', { ...config.routing, useHighwayNetwork: e.target.checked })
              }
              className="mt-0.5 accent-accent"
            />
            <span>
              <span className="font-medium text-ink block">Highway-aware distance penalty</span>
              <span className="text-ink-secondary">Favor targets near X/Z axes and 45° diagonal corridors.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer sm:col-span-2">
            <input
              type="checkbox"
              checked={config.routing.advanceImmediatelyOnEmpty}
              onChange={(e) =>
                updateField('routing', {
                  ...config.routing,
                  advanceImmediatelyOnEmpty: e.target.checked,
                })
              }
              className="mt-0.5 accent-accent"
            />
            <span>
              <span className="font-medium text-ink block">Advance immediately on empty, missing, or version-mismatched chunks</span>
              <span className="text-ink-secondary">Persist failure cooldown/blacklist entry and move straight to next highest-EV coordinate.</span>
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Nether roof Y</span>
            <input
              type="number"
              min={120}
              max={250}
              value={config.routing.netherRoofY}
              onChange={(e) =>
                updateField('routing', {
                  ...config.routing,
                  netherRoofY: Number(e.target.value) || 128,
                })
              }
              className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Bounded scan limit (sec)</span>
            <input
              type="number"
              min={10}
              max={300}
              value={config.routing.boundedScanSeconds}
              onChange={(e) =>
                updateField('routing', {
                  ...config.routing,
                  boundedScanSeconds: Number(e.target.value) || 45,
                })
              }
              className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Off-highway penalty</span>
            <input
              type="number"
              step={0.05}
              min={1}
              max={3}
              value={config.routing.highwayPenaltyFactor}
              onChange={(e) =>
                updateField('routing', {
                  ...config.routing,
                  highwayPenaltyFactor: Number(e.target.value) || 1.25,
                })
              }
              className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Section 3: Scanner Rules & Strict Item Matching */}
      <section className="bg-surface border border-border-hairline rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-ink font-display">
            Container & drop scanner rules
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Strictly matches <span className="font-mono text-ink">minecraft:enchanted_golden_apple</span> across loaded inventories and ground drops.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {(
            [
              ['scanChests', 'Chests & trapped chests'],
              ['scanBarrelsAndShulkers', 'Barrels & shulker boxes'],
              ['scanHoppersAndMinecarts', 'Hoppers & chest minecarts'],
              ['scanGroundDrops', 'Loaded ground item drops'],
              ['strictItemIdMatch', 'Strict registry ID match only'],
              ['ignoreRenamedDecoys', 'Ignore renamed regular golden apples'],
              ['cacheChunkHashes', 'Verify chunk-hash & version stamp'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-2.5 cursor-pointer text-ink">
              <input
                type="checkbox"
                checked={config.scanning[key]}
                onChange={(e) =>
                  updateField('scanning', { ...config.scanning, [key]: e.target.checked })
                }
                className="accent-accent"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </section>

      {/* Section 4: Auto-collect, Shulker & Ender Chest Stashing */}
      <section className="bg-surface border border-border-hairline rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-ink font-display">
            Collection, shulker & ender chest stashing
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Collects only <span className="font-mono text-ink">minecraft:enchanted_golden_apple</span>, stashes into an empty shulker box when available, and deposits full boxes into an ender chest if one is in your inventory before advancing.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.stashing.autoCollectAndAdvance}
              onChange={(e) =>
                updateField('stashing', {
                  ...config.stashing,
                  autoCollectAndAdvance: e.target.checked,
                })
              }
              className="mt-0.5 accent-accent"
            />
            <span>
              <span className="font-medium text-ink block">Collect & advance immediately</span>
              <span className="text-ink-secondary">Move to next highest-EV target once loot sweep finishes.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.stashing.stashIntoEmptyShulker}
              onChange={(e) =>
                updateField('stashing', {
                  ...config.stashing,
                  stashIntoEmptyShulker: e.target.checked,
                })
              }
              className="mt-0.5 accent-accent"
            />
            <span>
              <span className="font-medium text-ink block">Stash finds in empty shulker box</span>
              <span className="text-ink-secondary">Place collected apples into any empty shulker in inventory.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.stashing.depositFullShulkerInEnderChest}
              onChange={(e) =>
                updateField('stashing', {
                  ...config.stashing,
                  depositFullShulkerInEnderChest: e.target.checked,
                })
              }
              className="mt-0.5 accent-accent"
            />
            <span>
              <span className="font-medium text-ink block">Deposit full shulker in ender chest</span>
              <span className="text-ink-secondary">When full, place an ender chest from inventory and store it.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.stashing.reclaimEnderChestAfterDeposit}
              onChange={(e) =>
                updateField('stashing', {
                  ...config.stashing,
                  reclaimEnderChestAfterDeposit: e.target.checked,
                })
              }
              className="mt-0.5 accent-accent"
            />
            <span>
              <span className="font-medium text-ink block">Reclaim ender chest after deposit</span>
              <span className="text-ink-secondary">Mine and pick up the placed ender chest before departing.</span>
            </span>
          </label>
        </div>

        <div className="max-w-xs pt-1">
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Shulker full threshold (stacks)</span>
            <input
              type="number"
              min={1}
              max={27}
              value={config.stashing.shulkerSlotCapacity}
              onChange={(e) =>
                updateField('stashing', {
                  ...config.stashing,
                  shulkerSlotCapacity: Math.min(27, Math.max(1, Number(e.target.value) || 27)),
                })
              }
              className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Section 5: Pacing & disconnect stability */}
      <section className="bg-surface border border-border-hairline rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-ink font-display">
            Rate-limit pacing & reconnect guards
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Conservative interaction spacing and auto-requeue defaults to stay stable during low server TPS or restarts.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Max actions / sec</span>
            <input
              type="number"
              min={1}
              max={10}
              value={config.stability.maxActionsPerSecond}
              onChange={(e) =>
                updateField('stability', {
                  ...config.stability,
                  maxActionsPerSecond: Math.max(1, Number(e.target.value) || 4),
                })
              }
              className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Container delay (ms)</span>
            <input
              type="number"
              min={100}
              step={50}
              value={config.stability.minContainerOpenDelayMs}
              onChange={(e) =>
                updateField('stability', {
                  ...config.stability,
                  minContainerOpenDelayMs: Math.max(100, Number(e.target.value) || 350),
                })
              }
              className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Low TPS pause floor</span>
            <input
              type="number"
              step={0.5}
              min={5}
              max={20}
              value={config.stability.minTpsThreshold}
              onChange={(e) =>
                updateField('stability', {
                  ...config.stability,
                  minTpsThreshold: Number(e.target.value) || 14,
                })
              }
              className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Failure cooldown (hr)</span>
            <input
              type="number"
              min={1}
              value={config.stability.defaultCooldownHours}
              onChange={(e) =>
                updateField('stability', {
                  ...config.stability,
                  defaultCooldownHours: Math.max(1, Number(e.target.value) || 72),
                })
              }
              className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-ink">
            <input
              type="checkbox"
              checked={config.stability.pauseOnLowTps}
              onChange={(e) =>
                updateField('stability', { ...config.stability, pauseOnLowTps: e.target.checked })
              }
              className="accent-accent"
            />
            <span>Pause scanning below TPS floor</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-ink">
            <input
              type="checkbox"
              checked={config.stability.autoRequeueOnDisconnect}
              onChange={(e) =>
                updateField('stability', {
                  ...config.stability,
                  autoRequeueOnDisconnect: e.target.checked,
                })
              }
              className="accent-accent"
            />
            <span>Auto-requeue active target on disconnect</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-ink">
            <input
              type="checkbox"
              checked={config.stability.versionMismatchPermanent}
              onChange={(e) =>
                updateField('stability', {
                  ...config.stability,
                  versionMismatchPermanent: e.target.checked,
                })
              }
              className="accent-accent"
            />
            <span>Permanently blacklist version mismatches</span>
          </label>
        </div>
      </section>

      {/* Section 6: Log-off snapshot & entity tracking */}
      <section className="bg-surface border border-border-hairline rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-ink font-display">
            Log-off snapshot & nearby entity tracking
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Records your latest coordinates, nearby players/entities with health levels, and shulker/ender chest inventory counts whenever you log off or disconnect.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {(
            [
              ['enabled', 'Save snapshot on log-off or disconnect'],
              ['recordPlayers', 'Record nearby players & distance'],
              ['recordEntities', 'Record nearby hostile, neutral & passive mobs'],
              ['recordHealthLevels', 'Capture player & entity HP levels'],
              ['recordInventoryCounts', 'Save shulker, ender chest, apple & rocket counts'],
              ['setOriginOnReconnect', 'Auto-set queue origin from log-off coords'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="inline-flex items-center gap-2.5 cursor-pointer text-ink">
              <input
                type="checkbox"
                checked={config.logoutCapture[key]}
                onChange={(e) =>
                  updateField('logoutCapture', {
                    ...config.logoutCapture,
                    [key]: e.target.checked,
                  })
                }
                className="accent-accent"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="max-w-xs pt-1">
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Entity scan radius (blocks)</span>
            <input
              type="number"
              min={8}
              max={128}
              value={config.logoutCapture.scanRadiusBlocks}
              onChange={(e) =>
                updateField('logoutCapture', {
                  ...config.logoutCapture,
                  scanRadiusBlocks: Math.min(128, Math.max(8, Number(e.target.value) || 64)),
                })
              }
              className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Section 7: Structure EV weights */}
      <section className="bg-surface border border-border-hairline rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-ink font-display">
            Structure EV weightings
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Tune multipliers for Ancient Cities, Bastions, Woodland Mansions, and Desert Pyramids.
          </p>
        </div>

        <div className="divide-y divide-border-hairline">
          {(
            ['ancient_city', 'bastion_remnant', 'woodland_mansion', 'desert_pyramid'] as const
          ).map((type) => {
            const w = config.weights[type];
            return (
              <div
                key={type}
                className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center gap-3 justify-between"
              >
                <div className="min-w-[180px]">
                  <p className="text-xs font-semibold text-ink">{STRUCTURE_META[type].name}</p>
                  <p className="text-xs text-ink-muted font-mono tabular-nums">
                    {(w.baseDropChance * 100).toFixed(1)}%/chest · ~{w.avgChests} chests
                  </p>
                </div>

                <div className="flex items-center gap-4 flex-1 max-w-md">
                  <label className="flex items-center gap-2.5 flex-1 text-xs text-ink-secondary">
                    <span className="w-14 shrink-0">Weight</span>
                    <input
                      type="range"
                      min={0.5}
                      max={2.5}
                      step={0.05}
                      value={w.evWeight}
                      onChange={(e) =>
                        updateWeight(type, Number(e.target.value), w.avgClearMinutes)
                      }
                      className="flex-1 accent-accent"
                    />
                    <span className="font-mono text-ink w-10 text-right tabular-nums">
                      {w.evWeight.toFixed(2)}x
                    </span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
