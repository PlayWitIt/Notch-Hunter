import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Download,
  History,
  ListOrdered,
  Map as MapIcon,
  Menu,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { BlacklistView } from './components/BlacklistView';
import { ExportView } from './components/ExportView';
import { LogoffView } from './components/LogoffView';
import { QueueView } from './components/QueueView';
import { RouteMapView } from './components/RouteMapView';
import { RoutingConfigView } from './components/RoutingConfigView';
import { AddTargetModal, BlacklistModal } from './components/TargetModal';
import {
  buildGreedyRoute,
  createDefaultConfig,
  findSeedStructuresAroundOrigin,
  generateExportBundle,
  matchesConfigShortcut,
  sortQueueByEV,
} from './lib/planner';
import {
  INITIAL_BLACKLIST,
  INITIAL_LOGOUT_SNAPSHOT,
  INITIAL_TARGETS,
} from './lib/seedData';
import {
  BlacklistEntry,
  Coordinates,
  EvaluatedTarget,
  FailureReason,
  LogoutSnapshot,
  PlannerConfig,
  StructureTarget,
} from './lib/types';

type ActiveView = 'queue' | 'map' | 'logoff' | 'blacklist' | 'routing' | 'export';

const STORAGE_KEY = 'atlas-queue-state-v1';

interface PersistedState {
  targets: StructureTarget[];
  blacklist: BlacklistEntry[];
  config: PlannerConfig;
  startCoords: Coordinates;
  logoutSnapshot: LogoutSnapshot;
}

function loadState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        targets: INITIAL_TARGETS,
        blacklist: INITIAL_BLACKLIST,
        config: createDefaultConfig(),
        startCoords: { x: 0, y: 64, z: 0 },
        logoutSnapshot: INITIAL_LOGOUT_SNAPSHOT,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const defaultCfg = createDefaultConfig();
    const savedKeybinds = parsed.config?.keybinds;
    const isLegacyDefaultBind =
      savedKeybinds?.openConfigKey === 'key.keyboard.l' &&
      savedKeybinds?.openConfigModifier === 'key.keyboard.right.control';
    return {
      targets: Array.isArray(parsed.targets) && parsed.targets.length > 0 ? parsed.targets : INITIAL_TARGETS,
      blacklist: Array.isArray(parsed.blacklist) ? parsed.blacklist : INITIAL_BLACKLIST,
      config: parsed.config
        ? {
            ...defaultCfg,
            ...parsed.config,
            elytraProfile: { ...defaultCfg.elytraProfile, ...(parsed.config.elytraProfile ?? {}) },
            routing: { ...defaultCfg.routing, ...(parsed.config.routing ?? {}) },
            scanning: { ...defaultCfg.scanning, ...(parsed.config.scanning ?? {}) },
            stashing: { ...defaultCfg.stashing, ...(parsed.config.stashing ?? {}) },
            keybinds: isLegacyDefaultBind
              ? defaultCfg.keybinds
              : { ...defaultCfg.keybinds, ...(savedKeybinds ?? {}) },
            modMenu: { ...defaultCfg.modMenu, ...(parsed.config.modMenu ?? {}) },
            logoutCapture: { ...defaultCfg.logoutCapture, ...(parsed.config.logoutCapture ?? {}) },
            stability: { ...defaultCfg.stability, ...(parsed.config.stability ?? {}) },
          }
        : defaultCfg,
      startCoords:
        parsed.startCoords && typeof parsed.startCoords.x === 'number'
          ? parsed.startCoords
          : { x: 0, y: 64, z: 0 },
      logoutSnapshot:
        parsed.logoutSnapshot && Array.isArray(parsed.logoutSnapshot.nearbyActors)
          ? parsed.logoutSnapshot
          : INITIAL_LOGOUT_SNAPSHOT,
    };
  } catch {
    return {
      targets: INITIAL_TARGETS,
      blacklist: INITIAL_BLACKLIST,
      config: createDefaultConfig(),
      startCoords: { x: 0, y: 64, z: 0 },
      logoutSnapshot: INITIAL_LOGOUT_SNAPSHOT,
    };
  }
}

const NAV_ITEMS: { id: ActiveView; label: string; icon: typeof ListOrdered }[] = [
  { id: 'queue', label: 'Seed queue', icon: ListOrdered },
  { id: 'map', label: 'Route map', icon: MapIcon },
  { id: 'logoff', label: 'Last log-off', icon: History },
  { id: 'blacklist', label: 'Blacklist', icon: Ban },
  { id: 'routing', label: 'Routing', icon: SlidersHorizontal },
  { id: 'export', label: 'Export', icon: Download },
];

const VIEW_TITLES: Record<ActiveView, string> = {
  queue: 'Seed queue',
  map: 'Route map',
  logoff: 'Last log-off',
  blacklist: 'Failure blacklist',
  routing: 'Routing & guards',
  export: 'Export bundle',
};

export default function App() {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [activeView, setActiveView] = useState<ActiveView>('queue');
  const [selectedMapTargetId, setSelectedMapTargetId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [blacklistTarget, setBlacklistTarget] = useState<EvaluatedTarget | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const rightCtrlHeldRef = useRef(false);

  const keybindsRef = useRef(state.config.keybinds);
  keybindsRef.current = state.config.keybinds;

  useEffect(() => {
    function isEditableTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.code === 'ControlRight') {
        rightCtrlHeldRef.current = true;
        return;
      }
      if (isEditableTarget(e.target)) return;
      const activeBinds = keybindsRef.current;
      if (matchesConfigShortcut(e, activeBinds, rightCtrlHeldRef.current)) {
        e.preventDefault();
        setActiveView('routing');
        setNotice(`Opened configuration settings (${activeBinds.openConfigLabel || 'V'})`);
      }
    }
    function handleKeyUp(e: KeyboardEvent) {
      if (e.code === 'ControlRight') {
        rightCtrlHeldRef.current = false;
      }
    }
    function handleBlur() {
      rightCtrlHeldRef.current = false;
    }
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }, [state]);

  function flashNotice(message: string) {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((prev) => (prev === message ? null : prev));
    }, 2800);
  }

  const evaluatedTargets = useMemo(
    () => sortQueueByEV(state.targets, state.startCoords, state.config, state.blacklist),
    [state.targets, state.startCoords, state.config, state.blacklist]
  );

  const routeStops = useMemo(
    () => buildGreedyRoute(state.targets, state.startCoords, state.config, state.blacklist),
    [state.targets, state.startCoords, state.config, state.blacklist]
  );

  const exportBundle = useMemo(
    () =>
      generateExportBundle(
        state.targets,
        state.blacklist,
        state.config,
        state.startCoords,
        Date.now(),
        state.logoutSnapshot
      ),
    [state.targets, state.blacklist, state.config, state.startCoords, state.logoutSnapshot]
  );

  function handleAddTarget(target: StructureTarget) {
    setState((prev) => ({
      ...prev,
      targets: [target, ...prev.targets],
    }));
    flashNotice(`Added '${target.label}' to queue`);
  }

  function handleMarkFound(targetId: string) {
    setState((prev) => ({
      ...prev,
      targets: prev.targets.map((t) =>
        t.id === targetId
          ? { ...t, foundCount: (t.foundCount ?? 0) + 1, lastCheckedAt: Date.now() }
          : t
      ),
    }));
    flashNotice('Recorded enchanted golden apple find');
  }

  function handleRecordBlacklist(params: {
    target: EvaluatedTarget;
    reason: FailureReason;
    permanent: boolean;
    cooldownHours: number;
    scanDurationSec: number;
  }) {
    const now = Date.now();
    const { target, reason, permanent, cooldownHours, scanDurationSec } = params;
    setState((prev) => {
      const existing = prev.blacklist.find(
        (b) => b.targetId === target.target.id || b.chunkKey === target.chunkKey
      );
      const nextEntry: BlacklistEntry = {
        id: existing?.id ?? `bl-${now.toString(36)}`,
        chunkKey: target.chunkKey,
        targetId: target.target.id,
        label: target.target.label,
        dimension: target.target.dimension,
        coords: target.target.coords,
        versionTag: target.target.versionTag,
        chunkHash: target.target.chunkHash,
        reason,
        permanent,
        recordedAt: now,
        expiresAt: permanent ? null : now + cooldownHours * 3600 * 1000,
        scanDurationSec,
        attempts: (existing?.attempts ?? 0) + 1,
      };
      return {
        ...prev,
        blacklist: existing
          ? prev.blacklist.map((b) => (b.id === existing.id ? nextEntry : b))
          : [nextEntry, ...prev.blacklist],
      };
    });
    flashNotice(
      permanent
        ? `Blacklisted '${target.target.label}' permanently`
        : `Placed '${target.target.label}' on ${cooldownHours}h cooldown`
    );
  }

  function handleRestoreTarget(targetId: string) {
    setState((prev) => ({
      ...prev,
      targets: prev.targets.map((t) =>
        t.id === targetId ? { ...t, foundCount: undefined } : t
      ),
      blacklist: prev.blacklist.filter((b) => b.targetId !== targetId),
    }));
    flashNotice('Target restored to active queue');
  }

  function handleRestoreBlacklistEntry(entryId: string) {
    setState((prev) => ({
      ...prev,
      blacklist: prev.blacklist.filter((b) => b.id !== entryId),
    }));
    flashNotice('Removed entry from failure cache');
  }

  function handleClearExpired() {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      blacklist: prev.blacklist.filter(
        (b) => b.permanent || b.expiresAt === null || b.expiresAt > now
      ),
    }));
    flashNotice('Cleared expired cooldowns');
  }

  function handleAddManualBlacklist(entry: Omit<BlacklistEntry, 'id'>) {
    setState((prev) => ({
      ...prev,
      blacklist: [{ ...entry, id: `bl-${Date.now().toString(36)}` }, ...prev.blacklist],
    }));
    flashNotice(`Logged dead chunk ${entry.chunkKey}`);
  }

  function handleDeleteTarget(targetId: string) {
    setState((prev) => ({
      ...prev,
      targets: prev.targets.filter((t) => t.id !== targetId),
      blacklist: prev.blacklist.filter((b) => b.targetId !== targetId),
    }));
    flashNotice('Target deleted');
  }

  function handleSwitchTravelMode(mode: 'manual' | 'walking' | 'elytra') {
    setState((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        travelMode: mode,
        elytraFlyEnabled: mode === 'elytra',
      },
    }));
  }

  function handleScanSeedAroundOrigin() {
    const generated = findSeedStructuresAroundOrigin({
      seed: state.config.worldSeed,
      origin: state.startCoords,
      versionTag: state.config.minecraftVersion,
      maxResults: 16,
    });
    setState((prev) => ({
      ...prev,
      targets: generated,
    }));
    flashNotice(
      `Generated ${generated.length} closest seed targets near (${state.startCoords.x}, ${state.startCoords.z})`
    );
  }

  function handleImportQueueJson(rawJson: string): { ok: boolean; message: string } {
    try {
      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed.queue)) {
        return { ok: false, message: 'Invalid format: JSON must contain a "queue" array.' };
      }
      const allowedTypes = new Set<StructureTarget['structureType']>([
        'ancient_city',
        'woodland_mansion',
        'bastion_remnant',
        'desert_pyramid',
      ]);
      const imported: StructureTarget[] = parsed.queue.map(
        (item: Record<string, unknown>, idx: number) => {
          const rawCoords = (item.coords as Partial<Coordinates> | undefined) ?? {};
          const rawType = String(item.structureType ?? 'ancient_city') as StructureTarget['structureType'];
          const rawDim = String(item.dimension ?? 'overworld');
          return {
            id: String(item.id ?? `imp-${Date.now()}-${idx}`),
            label: String(item.label ?? `Imported target ${idx + 1}`),
            structureType: allowedTypes.has(rawType) ? rawType : 'ancient_city',
            dimension: rawDim === 'nether' ? 'nether' : 'overworld',
            coords: {
              x: Number.isFinite(Number(rawCoords.x)) ? Math.round(Number(rawCoords.x)) : 0,
              y: Number.isFinite(Number(rawCoords.y)) ? Math.round(Number(rawCoords.y)) : 64,
              z: Number.isFinite(Number(rawCoords.z)) ? Math.round(Number(rawCoords.z)) : 0,
            },
            seed: String(parsed.worldSeed ?? state.config.worldSeed),
            versionTag: String(item.versionTag ?? parsed.minecraftVersion ?? state.config.minecraftVersion),
            expectedChests: Math.max(1, Number(item.expectedChests) || 8),
            chunkHash: String(item.chunkHash ?? '00000000'),
            notes: String(item.notes ?? ''),
            createdAt: Date.now(),
          };
        }
      );
      setState((prev) => ({
        ...prev,
        targets: imported,
        config: {
          ...prev.config,
          minecraftVersion: String(parsed.minecraftVersion ?? prev.config.minecraftVersion),
          worldSeed: String(parsed.worldSeed ?? prev.config.worldSeed),
        },
      }));
      return { ok: true, message: `Imported ${imported.length} structure targets.` };
    } catch {
      return { ok: false, message: 'Could not parse JSON file.' };
    }
  }

  const blacklistCount = state.blacklist.length;

  return (
    <div className="min-h-screen flex bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 shrink-0 bg-surface border-r border-border-hairline sticky top-0 h-screen">
        <div className="px-5 h-16 flex items-center border-b border-border-hairline">
          <a
            href="#queue"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('queue');
            }}
            className="text-base font-bold tracking-tight text-ink font-display whitespace-nowrap"
          >
            Atlas Queue
          </a>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveView(id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-surface-muted text-ink'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-muted/60'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </span>
                {id === 'queue' && (
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    {routeStops.length}
                  </span>
                )}
                {id === 'logoff' && (
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    {state.logoutSnapshot.nearbyActors.length}
                  </span>
                )}
                {id === 'blacklist' && (
                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                    {blacklistCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-border-hairline text-xs text-ink-secondary space-y-1">
          <p className="font-medium text-ink">Fabric {state.config.minecraftVersion}</p>
          <p className="font-mono text-ink-muted truncate tabular-nums">
            Mode:{' '}
            {state.config.travelMode === 'manual'
              ? 'Manual mode'
              : state.config.travelMode === 'elytra'
              ? 'Elytra fly'
              : 'Walking (default)'}
          </p>
          <p className="font-mono text-ink-muted truncate">
            Settings: {state.config.keybinds.openConfigLabel || 'V'}
            {state.config.modMenu.enabled ? ' · Mod Menu' : ''}
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-ink/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-surface border-r border-border-hairline flex flex-col h-full">
            <div className="px-4 h-14 flex items-center justify-between border-b border-border-hairline">
              <span className="text-base font-bold font-display text-ink">Atlas Queue</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded text-ink-secondary hover:text-ink"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1" aria-label="Mobile navigation">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveView(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                    activeView === id
                      ? 'bg-surface-muted text-ink'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-surface border-b border-border-hairline px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-1.5 -ml-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-muted"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-ink font-display truncate">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeView !== 'export' && (
              <button
                type="button"
                onClick={() => setActiveView('export')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-surface border border-border-hairline rounded-lg text-ink hover:border-border-strong transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export bundle
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-accent text-white rounded-lg hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add target
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="mb-4 px-4 py-2.5 text-xs font-medium text-ink bg-surface border border-border-strong rounded-lg flex items-center justify-between"
            >
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss notification"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {activeView === 'queue' && (
            <QueueView
              evaluatedTargets={evaluatedTargets}
              routeStops={routeStops}
              config={state.config}
              startCoords={state.startCoords}
              logoutSnapshot={state.logoutSnapshot}
              onUpdateStartCoords={(startCoords) => setState((prev) => ({ ...prev, startCoords }))}
              onOpenAddModal={() => setShowAddModal(true)}
              onOpenBlacklistModal={(ev) => setBlacklistTarget(ev)}
              onMarkFound={handleMarkFound}
              onRestoreTarget={handleRestoreTarget}
              onDeleteTarget={handleDeleteTarget}
              onSwitchTravelMode={handleSwitchTravelMode}
              onScanSeedNearOrigin={handleScanSeedAroundOrigin}
              onNavigateToMap={(id) => {
                setSelectedMapTargetId(id);
                setActiveView('map');
              }}
              onNavigateToLogoff={() => setActiveView('logoff')}
            />
          )}

          {activeView === 'map' && (
            <RouteMapView
              evaluatedTargets={evaluatedTargets}
              routeStops={routeStops}
              startCoords={state.startCoords}
              logoutSnapshot={state.logoutSnapshot}
              config={state.config}
              selectedTargetId={selectedMapTargetId}
              onSelectTarget={(id) => setSelectedMapTargetId(id)}
              onOpenBlacklistModal={(ev) => setBlacklistTarget(ev)}
              onMarkFound={handleMarkFound}
            />
          )}

          {activeView === 'logoff' && (
            <LogoffView
              snapshot={state.logoutSnapshot}
              onUpdateSnapshot={(logoutSnapshot) => {
                setState((prev) => ({ ...prev, logoutSnapshot }));
                flashNotice('Updated last log-off snapshot');
              }}
              onUseAsOrigin={(overworldCoords) => {
                setState((prev) => ({ ...prev, startCoords: overworldCoords }));
                setActiveView('queue');
                flashNotice(
                  `Queue origin set to log-off coords (${overworldCoords.x}, ${overworldCoords.y}, ${overworldCoords.z})`
                );
              }}
            />
          )}

          {activeView === 'blacklist' && (
            <BlacklistView
              entries={state.blacklist}
              onRestoreEntry={handleRestoreBlacklistEntry}
              onClearExpired={handleClearExpired}
              onAddManualEntry={handleAddManualBlacklist}
              currentVersionTag={state.config.minecraftVersion}
            />
          )}

          {activeView === 'routing' && (
            <RoutingConfigView
              config={state.config}
              onChange={(next) => setState((prev) => ({ ...prev, config: next }))}
            />
          )}

          {activeView === 'export' && (
            <ExportView
              bundle={exportBundle}
              config={state.config}
              onImportQueueJson={handleImportQueueJson}
            />
          )}
        </main>
      </div>

      {showAddModal && (
        <AddTargetModal
          config={state.config}
          onClose={() => setShowAddModal(false)}
          onSave={handleAddTarget}
        />
      )}

      {blacklistTarget && (
        <BlacklistModal
          evaluated={blacklistTarget}
          defaultCooldownHours={state.config.stability.defaultCooldownHours}
          versionMismatchPermanent={state.config.stability.versionMismatchPermanent}
          onClose={() => setBlacklistTarget(null)}
          onConfirm={handleRecordBlacklist}
        />
      )}
    </div>
  );
}
