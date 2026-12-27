import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  formatCoords,
  formatDuration,
  STRUCTURE_META,
} from '../lib/planner';
import {
  Coordinates,
  EvaluatedTarget,
  LogoutSnapshot,
  PlannerConfig,
  RouteStop,
  StructureType,
  TargetState,
} from '../lib/types';

interface QueueViewProps {
  evaluatedTargets: EvaluatedTarget[];
  routeStops: RouteStop[];
  config: PlannerConfig;
  startCoords: Coordinates;
  logoutSnapshot: LogoutSnapshot;
  onUpdateStartCoords: (coords: Coordinates) => void;
  onOpenAddModal: () => void;
  onOpenBlacklistModal: (target: EvaluatedTarget) => void;
  onMarkFound: (targetId: string) => void;
  onRestoreTarget: (targetId: string) => void;
  onDeleteTarget: (targetId: string) => void;
  onSwitchTravelMode: (mode: 'manual' | 'walking' | 'elytra') => void;
  onScanSeedNearOrigin: () => void;
  onNavigateToMap: (targetId: string) => void;
  onNavigateToLogoff: () => void;
}

const STATE_LABELS: Record<TargetState, string> = {
  queued: 'Queued',
  scanned_found: 'Found',
  cooldown: 'Cooldown',
  version_mismatch: 'Version mismatch',
  blacklisted: 'Blacklisted',
};

const STATE_TEXT_COLORS: Record<TargetState, string> = {
  queued: 'text-ink',
  scanned_found: 'text-status-ok',
  cooldown: 'text-status-warn',
  version_mismatch: 'text-status-err',
  blacklisted: 'text-status-err',
};

export function QueueView({
  evaluatedTargets,
  routeStops,
  config,
  startCoords,
  logoutSnapshot,
  onUpdateStartCoords,
  onOpenAddModal,
  onOpenBlacklistModal,
  onMarkFound,
  onRestoreTarget,
  onDeleteTarget,
  onSwitchTravelMode,
  onScanSeedNearOrigin,
  onNavigateToMap,
  onNavigateToLogoff,
}: QueueViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [structureFilter, setStructureFilter] = useState<StructureType | 'all'>('all');
  const [showOnlyQueued, setShowOnlyQueued] = useState(false);
  const [editingStart, setEditingStart] = useState(false);
  const [startDraft, setStartDraft] = useState({
    x: String(startCoords.x),
    z: String(startCoords.z),
  });

  const routeOrderById = useMemo(() => {
    const map = new Map<string, number>();
    for (const stop of routeStops) {
      map.set(stop.evaluated.target.id, stop.order);
    }
    return map;
  }, [routeStops]);

  const filteredTargets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = evaluatedTargets.filter((ev) => {
      if (structureFilter !== 'all' && ev.target.structureType !== structureFilter) return false;
      if (showOnlyQueued && ev.state !== 'queued') return false;
      if (!q) return true;
      return (
        ev.target.label.toLowerCase().includes(q) ||
        STRUCTURE_META[ev.target.structureType].name.toLowerCase().includes(q) ||
        ev.chunkKey.toLowerCase().includes(q) ||
        ev.target.chunkHash.toLowerCase().includes(q) ||
        ev.target.versionTag.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const ra = routeOrderById.get(a.target.id);
      const rb = routeOrderById.get(b.target.id);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return 0;
    });
  }, [evaluatedTargets, structureFilter, showOnlyQueued, searchQuery, routeOrderById]);

  const summary = useMemo(() => {
    const queuedCount = routeStops.length;
    const totalExpected = routeStops.reduce((sum, s) => sum + s.evaluated.expectedGapples, 0);
    const totalMinutes = routeStops.length > 0 ? routeStops[routeStops.length - 1].cumulativeMinutes : 0;
    const excludedCount = evaluatedTargets.filter(
      (e) => e.state === 'cooldown' || e.state === 'blacklisted' || e.state === 'version_mismatch'
    ).length;
    const nextStop = routeStops[0] ?? null;
    return { queuedCount, totalExpected, totalMinutes, excludedCount, nextStop };
  }, [evaluatedTargets, routeStops]);

  function handleSaveStart(e: React.FormEvent) {
    e.preventDefault();
    if (startDraft.x.trim() === '' || startDraft.z.trim() === '') return;
    const x = Number(startDraft.x);
    const z = Number(startDraft.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    onUpdateStartCoords({ x: Math.round(x), y: startCoords.y, z: Math.round(z) });
    setEditingStart(false);
  }

  return (
    <div className="space-y-6">
      {/* Compact KPI summary bar — flat hairline grid, no card nesting */}
      <div className="bg-surface border border-border-hairline rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border-hairline">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Queued stops</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-ink tabular-nums font-display">
            {summary.queuedCount}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {summary.excludedCount} skipped via cache
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Expected apples</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-ink tabular-nums font-display">
            {summary.totalExpected.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary font-mono truncate">
            enchanted_golden_apple
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Estimated route time</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-ink tabular-nums font-display">
            {formatDuration(summary.totalMinutes)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {config.travelMode === 'manual'
              ? 'Manual mode (35 m/s)'
              : config.travelMode === 'elytra'
              ? 'Elytra flight'
              : 'Walking default'}{' '}
            · {config.routing.preferNetherRoof ? 'Nether roof' : 'Overworld'}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Highest-EV next target</p>
          {summary.nextStop ? (
            <>
              <p className="mt-1 text-base font-semibold text-ink truncate font-display">
                {summary.nextStop.evaluated.target.label}
              </p>
              <button
                type="button"
                onClick={() => onNavigateToMap(summary.nextStop!.evaluated.target.id)}
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-accent hover:text-accent-hover transition-colors max-w-full cursor-pointer"
              >
                <span className="truncate">
                  {summary.nextStop.evaluated.evPerHour.toFixed(1)} EV/hr · Map
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            </>
          ) : (
            <p className="mt-1 text-sm text-ink-secondary">No active targets</p>
          )}
        </div>
      </div>

      {/* Workspace toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {/* Structure filter tabs */}
          <div
            className="inline-flex items-center gap-1 p-1 bg-surface-muted border border-border-hairline rounded-lg overflow-x-auto max-w-full"
            role="tablist"
            aria-label="Filter by structure type"
          >
            {(
              [
                ['all', 'All'],
                ['ancient_city', 'Ancient Cities'],
                ['bastion_remnant', 'Bastions'],
                ['woodland_mansion', 'Mansions'],
                ['desert_pyramid', 'Pyramids'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={structureFilter === key}
                onClick={() => setStructureFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  structureFilter === key
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowOnlyQueued((v) => !v)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showOnlyQueued
                ? 'bg-ink text-white border-ink'
                : 'bg-surface text-ink-secondary border-border-hairline hover:text-ink hover:border-border-strong'
            }`}
          >
            {showOnlyQueued ? 'Showing queued only' : 'Queued only'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick travel mode switch (Manual / Walking / Elytra) */}
          <div
            className="inline-flex items-center gap-1 p-1 bg-surface-muted border border-border-hairline rounded-lg"
            role="group"
            aria-label="Travel mode"
          >
            <button
              type="button"
              onClick={() => onSwitchTravelMode('manual')}
              aria-pressed={config.travelMode === 'manual'}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.travelMode === 'manual'
                  ? 'bg-accent text-white shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Manual mode
            </button>
            <button
              type="button"
              onClick={() => onSwitchTravelMode('walking')}
              aria-pressed={config.travelMode === 'walking'}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.travelMode === 'walking'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Walking
            </button>
            <button
              type="button"
              onClick={() => onSwitchTravelMode('elytra')}
              aria-pressed={config.travelMode === 'elytra'}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                config.travelMode === 'elytra'
                  ? 'bg-accent text-white shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Elytra fly
            </button>
          </div>

          {/* Search */}
          <div className="relative flex-1 sm:flex-initial sm:w-56">
            <Search
              className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, hash, chunk..."
              aria-label="Search targets"
              className="w-full pl-9 pr-3 py-2 text-xs bg-surface border border-border-hairline rounded-lg text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent"
            />
          </div>
        </div>
      </div>

      {/* Start coordinate strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-secondary px-1">
        {editingStart ? (
          <form onSubmit={handleSaveStart} className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-ink">Origin (Overworld):</span>
            <label className="inline-flex items-center gap-1">
              <span>X</span>
              <input
                type="number"
                value={startDraft.x}
                onChange={(e) => setStartDraft((d) => ({ ...d, x: e.target.value }))}
                className="w-24 px-2 py-1 text-xs font-mono bg-surface border border-border-strong rounded text-ink tabular-nums"
              />
            </label>
            <label className="inline-flex items-center gap-1">
              <span>Z</span>
              <input
                type="number"
                value={startDraft.z}
                onChange={(e) => setStartDraft((d) => ({ ...d, z: e.target.value }))}
                className="w-24 px-2 py-1 text-xs font-mono bg-surface border border-border-strong rounded text-ink tabular-nums"
              />
            </label>
            <button
              type="submit"
              className="px-2.5 py-1 text-xs font-medium bg-ink text-white rounded hover:bg-ink/90 whitespace-nowrap cursor-pointer"
            >
              Update origin
            </button>
            <button
              type="button"
              onClick={() => setEditingStart(false)}
              className="px-2 py-1 text-xs text-ink-secondary hover:text-ink whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Origin:{' '}
              <span className="font-mono text-ink tabular-nums">
                {startCoords.x}, {startCoords.y}, {startCoords.z}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                setStartDraft({ x: String(startCoords.x), z: String(startCoords.z) });
                setEditingStart(true);
              }}
              className="font-medium text-accent hover:text-accent-hover underline-offset-2 hover:underline cursor-pointer"
            >
              Edit origin
            </button>
            <span aria-hidden="true">·</span>
            <span>
              Seed <span className="font-mono text-ink tabular-nums">{config.worldSeed}</span>
            </span>
            <button
              type="button"
              onClick={onScanSeedNearOrigin}
              className="font-medium text-accent hover:text-accent-hover underline-offset-2 hover:underline cursor-pointer"
            >
              Find nearest from seed
            </button>
            <span aria-hidden="true">·</span>
            <span>Fabric {config.minecraftVersion}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onNavigateToLogoff}
              className="text-ink-secondary hover:text-accent underline-offset-2 hover:underline cursor-pointer"
            >
              Last log-off:{' '}
              <span className="font-mono text-ink tabular-nums">
                {logoutSnapshot.coords.x}, {logoutSnapshot.coords.y}, {logoutSnapshot.coords.z}
              </span>{' '}
              ({logoutSnapshot.playerHealth} HP ·{' '}
              {logoutSnapshot.nearbyActors.filter((a) => a.kind === 'player').length}p /{' '}
              {logoutSnapshot.nearbyActors.filter((a) => a.kind === 'hostile').length}h)
            </button>
          </div>
        )}
      </div>

      {/* Main EV-ranked Queue Table */}
      <div className="bg-surface border border-border-hairline rounded-lg overflow-hidden">
        {filteredTargets.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-ink">No matching structure targets</p>
            <p className="mt-1 text-xs text-ink-secondary">
              Adjust your filters or add a new coordinate to the seed queue.
            </p>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-accent text-white rounded-lg hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add target
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border-hairline bg-surface-muted/60 text-xs font-medium text-ink-secondary">
                  <th className="py-3 pl-4 pr-2 w-12 text-right tabular-nums">#</th>
                  <th className="py-3 px-3 min-w-[200px]">Target & structure</th>
                  <th className="py-3 px-3 whitespace-nowrap">Coordinates (OW / Nether)</th>
                  <th className="py-3 px-3 whitespace-nowrap">Version & hash</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap tabular-nums">EV score</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap tabular-nums">EV / hr</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap tabular-nums">ETA</th>
                  <th className="py-3 px-3 whitespace-nowrap">State</th>
                  <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline text-[13px]">
                {filteredTargets.map((ev) => {
                  const routeNum = routeOrderById.get(ev.target.id);
                  const meta = STRUCTURE_META[ev.target.structureType];
                  const isExcluded =
                    ev.state === 'cooldown' ||
                    ev.state === 'blacklisted' ||
                    ev.state === 'version_mismatch';

                  return (
                    <tr
                      key={ev.target.id}
                      className={`hover:bg-surface-muted/50 transition-colors ${
                        isExcluded ? 'opacity-70' : ''
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2 text-right font-mono text-xs text-ink-muted tabular-nums">
                        {routeNum ?? '—'}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-ink leading-snug">
                          {ev.target.label}
                        </div>
                        <div className="mt-0.5 text-xs text-ink-secondary flex items-center gap-1.5 flex-wrap">
                          <span>{meta.name}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{ev.target.dimension}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{ev.target.expectedChests} chests</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                        <div className="text-ink">{formatCoords(ev.overworldCoords)}</div>
                        <div className="text-ink-muted mt-0.5">
                          N: {ev.netherCoords.x}, {ev.netherCoords.z} · {ev.highwayAxis}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                        <div
                          className={
                            ev.target.versionTag !== config.minecraftVersion
                              ? 'text-status-err font-medium'
                              : 'text-ink'
                          }
                        >
                          {ev.target.versionTag}
                        </div>
                        <div className="text-ink-muted mt-0.5">#{ev.target.chunkHash}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-ink whitespace-nowrap">
                        <div>{ev.evScore.toFixed(1)}</div>
                        <div className="text-ink-muted mt-0.5">
                          E={ev.expectedGapples.toFixed(2)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs font-medium tabular-nums text-ink whitespace-nowrap">
                        {ev.evPerHour.toFixed(1)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-ink-secondary whitespace-nowrap">
                        {formatDuration(ev.totalMinutes)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`text-xs font-medium ${STATE_TEXT_COLORS[ev.state]}`}>
                          {STATE_LABELS[ev.state]}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onNavigateToMap(ev.target.id)}
                            title={`Show '${ev.target.label}' on map`}
                            aria-label={`Show '${ev.target.label}' on map`}
                            className="p-1.5 rounded text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                          >
                            <MapPin className="w-4 h-4" aria-hidden="true" />
                          </button>
                          {isExcluded || ev.state === 'scanned_found' ? (
                            <button
                              type="button"
                              onClick={() => onRestoreTarget(ev.target.id)}
                              title={`Re-queue '${ev.target.label}'`}
                              aria-label={`Re-queue '${ev.target.label}'`}
                              className="p-1.5 rounded text-ink-muted hover:text-status-ok hover:bg-surface-muted transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-4 h-4" aria-hidden="true" />
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onMarkFound(ev.target.id)}
                                title={`Mark apple found at '${ev.target.label}'`}
                                aria-label={`Mark apple found at '${ev.target.label}'`}
                                className="p-1.5 rounded text-ink-muted hover:text-status-ok hover:bg-surface-muted transition-colors cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenBlacklistModal(ev)}
                                title={`Cooldown or blacklist '${ev.target.label}'`}
                                aria-label={`Cooldown or blacklist '${ev.target.label}'`}
                                className="p-1.5 rounded text-ink-muted hover:text-status-warn hover:bg-surface-muted transition-colors cursor-pointer"
                              >
                                <Ban className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteTarget(ev.target.id)}
                            title={`Delete '${ev.target.label}'`}
                            aria-label={`Delete '${ev.target.label}'`}
                            className="p-1.5 rounded text-ink-muted hover:text-status-err hover:bg-surface-muted transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
