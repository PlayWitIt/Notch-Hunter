import { useMemo, useState } from 'react';
import { Crosshair, Plus, Trash2 } from 'lucide-react';
import {
  assessLogoutRisk,
  LOGOUT_REASON_LABELS,
  sortNearbyActors,
  toNetherCoords,
  toOverworldCoords,
} from '../lib/planner';
import {
  ActorKind,
  Coordinates,
  Dimension,
  LogoutReason,
  LogoutSnapshot,
  NearbyActorSnapshot,
} from '../lib/types';

interface LogoffViewProps {
  snapshot: LogoutSnapshot;
  onUpdateSnapshot: (next: LogoutSnapshot) => void;
  onUseAsOrigin: (overworldCoords: Coordinates) => void;
}

const KIND_LABELS: Record<ActorKind, string> = {
  player: 'Player',
  hostile: 'Hostile',
  neutral: 'Neutral',
  passive: 'Passive',
};

const KIND_TEXT_COLORS: Record<ActorKind, string> = {
  player: 'text-status-err',
  hostile: 'text-status-warn',
  neutral: 'text-ink-secondary',
  passive: 'text-status-ok',
};

const RISK_TEXT_COLORS = {
  clear: 'text-status-ok',
  caution: 'text-status-warn',
  danger: 'text-status-err',
};

function formatRelativeTime(timestamp: number): string {
  const diffMin = Math.max(0, Math.round((Date.now() - timestamp) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hrs < 24) return `${hrs}h ${mins}m ago`;
  return new Date(timestamp).toLocaleDateString();
}

export function LogoffView({
  snapshot,
  onUpdateSnapshot,
  onUseAsOrigin,
}: LogoffViewProps) {
  const [editingCoords, setEditingCoords] = useState(false);
  const [coordDraft, setCoordDraft] = useState({
    x: String(snapshot.coords.x),
    y: String(snapshot.coords.y),
    z: String(snapshot.coords.z),
    dimension: snapshot.dimension,
    reason: snapshot.reason,
    playerHealth: String(snapshot.playerHealth),
    playerHunger: String(snapshot.playerHunger),
    emptyShulkers: String(snapshot.emptyShulkers),
    fullShulkers: String(snapshot.fullShulkers),
    hasEnderChest: snapshot.hasEnderChest,
    applesCollected: String(snapshot.applesCollected),
    rocketsRemaining: String(snapshot.rocketsRemaining),
    notes: snapshot.notes,
  });

  const [kindFilter, setKindFilter] = useState<ActorKind | 'all'>('all');
  const [showAddActor, setShowAddActor] = useState(false);
  const [actorDraft, setActorDraft] = useState({
    name: '',
    kind: 'player' as ActorKind,
    health: '20',
    maxHealth: '20',
    distance: '24',
    note: '',
  });
  const [actorError, setActorError] = useState('');

  const overworldCoords =
    snapshot.dimension === 'overworld' ? snapshot.coords : toOverworldCoords(snapshot.coords);
  const netherCoords =
    snapshot.dimension === 'nether' ? snapshot.coords : toNetherCoords(snapshot.coords);

  const risk = useMemo(() => assessLogoutRisk(snapshot), [snapshot]);

  const sortedActors = useMemo(
    () =>
      sortNearbyActors(snapshot.nearbyActors).filter(
        (a) => kindFilter === 'all' || a.kind === kindFilter
      ),
    [snapshot.nearbyActors, kindFilter]
  );

  const playerCount = snapshot.nearbyActors.filter((a) => a.kind === 'player').length;
  const hostileCount = snapshot.nearbyActors.filter((a) => a.kind === 'hostile').length;

  function openEditForm() {
    setCoordDraft({
      x: String(snapshot.coords.x),
      y: String(snapshot.coords.y),
      z: String(snapshot.coords.z),
      dimension: snapshot.dimension,
      reason: snapshot.reason,
      playerHealth: String(snapshot.playerHealth),
      playerHunger: String(snapshot.playerHunger),
      emptyShulkers: String(snapshot.emptyShulkers),
      fullShulkers: String(snapshot.fullShulkers),
      hasEnderChest: snapshot.hasEnderChest,
      applesCollected: String(snapshot.applesCollected),
      rocketsRemaining: String(snapshot.rocketsRemaining),
      notes: snapshot.notes,
    });
    setEditingCoords(true);
  }

  function handleSaveSnapshot(e: React.FormEvent) {
    e.preventDefault();
    const rawX = Number(coordDraft.x);
    const rawY = Number(coordDraft.y);
    const rawZ = Number(coordDraft.z);
    const x = coordDraft.x.trim() !== '' && Number.isFinite(rawX) ? Math.round(rawX) : snapshot.coords.x;
    const y =
      coordDraft.y.trim() !== '' && Number.isFinite(rawY)
        ? Math.min(320, Math.max(-64, Math.round(rawY)))
        : snapshot.coords.y;
    const z = coordDraft.z.trim() !== '' && Number.isFinite(rawZ) ? Math.round(rawZ) : snapshot.coords.z;
    const rawHp = Number(coordDraft.playerHealth);
    const rawHunger = Number(coordDraft.playerHunger);
    onUpdateSnapshot({
      ...snapshot,
      capturedAt: Date.now(),
      dimension: coordDraft.dimension,
      coords: { x, y, z },
      reason: coordDraft.reason,
      playerHealth: Math.min(
        snapshot.playerMaxHealth,
        Math.max(0, coordDraft.playerHealth.trim() !== '' && Number.isFinite(rawHp) ? rawHp : snapshot.playerHealth)
      ),
      playerHunger: Math.min(
        20,
        Math.max(0, coordDraft.playerHunger.trim() !== '' && Number.isFinite(rawHunger) ? Math.round(rawHunger) : snapshot.playerHunger)
      ),
      emptyShulkers: Math.max(0, Math.round(Number(coordDraft.emptyShulkers) || 0)),
      fullShulkers: Math.max(0, Math.round(Number(coordDraft.fullShulkers) || 0)),
      hasEnderChest: coordDraft.hasEnderChest,
      applesCollected: Math.max(0, Math.round(Number(coordDraft.applesCollected) || 0)),
      rocketsRemaining: Math.max(0, Math.round(Number(coordDraft.rocketsRemaining) || 0)),
      notes: coordDraft.notes.trim(),
    });
    setEditingCoords(false);
  }

  function handleAddActor(e: React.FormEvent) {
    e.preventDefault();
    if (!actorDraft.name.trim()) {
      setActorError('Enter a player or entity name.');
      return;
    }
    const maxHp = Math.max(1, Number(actorDraft.maxHealth) || 20);
    const hp = Math.min(maxHp, Math.max(0, Number(actorDraft.health) || 0));
    const dist = Math.max(0, Number(actorDraft.distance) || 0);

    const newActor: NearbyActorSnapshot = {
      id: `act-${Date.now().toString(36)}`,
      name: actorDraft.name.trim(),
      kind: actorDraft.kind,
      health: hp,
      maxHealth: maxHp,
      distance: dist,
      note: actorDraft.note.trim(),
    };
    onUpdateSnapshot({
      ...snapshot,
      nearbyActors: [newActor, ...snapshot.nearbyActors],
    });
    setActorDraft({
      name: '',
      kind: 'player',
      health: '20',
      maxHealth: '20',
      distance: '24',
      note: '',
    });
    setActorError('');
    setShowAddActor(false);
  }

  function handleDeleteActor(actorId: string) {
    onUpdateSnapshot({
      ...snapshot,
      nearbyActors: snapshot.nearbyActors.filter((a) => a.id !== actorId),
    });
  }

  const playerHpPct = Math.min(
    100,
    Math.max(0, Math.round((snapshot.playerHealth / Math.max(1, snapshot.playerMaxHealth)) * 100))
  );

  return (
    <div className="space-y-6">
      {/* Summary bar */}
      <div className="bg-surface border border-border-hairline rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-border-hairline">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Latest log-off coords</p>
          <p className="mt-1 text-lg font-semibold font-mono text-ink tabular-nums">
            {snapshot.coords.x}, {snapshot.coords.y}, {snapshot.coords.z}
          </p>
          <p className="mt-1 text-xs text-ink-secondary capitalize">
            {snapshot.dimension} · {formatRelativeTime(snapshot.capturedAt)}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Log-in safety check</p>
          <p className={`mt-1 text-lg font-semibold font-display ${RISK_TEXT_COLORS[risk.level]}`}>
            {risk.label}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {risk.summary}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Your health & hunger</p>
          <p className="mt-1 text-lg font-semibold font-mono text-ink tabular-nums">
            {snapshot.playerHealth}/{snapshot.playerMaxHealth} HP
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="h-1.5 flex-1 bg-surface-muted rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  playerHpPct <= 40
                    ? 'bg-status-err'
                    : playerHpPct <= 70
                    ? 'bg-status-warn'
                    : 'bg-status-ok'
                }`}
                style={{ width: `${playerHpPct}%` }}
              />
            </div>
            <span className="text-xs font-mono text-ink-secondary tabular-nums whitespace-nowrap">
              {snapshot.playerHunger}/20 food
            </span>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-muted">Stash & flight readiness</p>
          <p className="mt-1 text-lg font-semibold font-mono text-ink tabular-nums">
            {snapshot.applesCollected} apples
          </p>
          <p className="mt-1 text-xs text-ink-secondary tabular-nums">
            {snapshot.emptyShulkers} empty / {snapshot.fullShulkers} full shulkers ·{' '}
            {snapshot.hasEnderChest ? 'Ender chest ready' : 'No ender chest'} ·{' '}
            {snapshot.rocketsRemaining} rockets
          </p>
        </div>
      </div>

      {/* Action bar & Overworld / Nether coords breakdown */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-secondary">
          <span>
            OW:{' '}
            <span className="font-mono text-ink tabular-nums">
              {overworldCoords.x}, {overworldCoords.y}, {overworldCoords.z}
            </span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Nether:{' '}
            <span className="font-mono text-ink tabular-nums">
              {netherCoords.x}, {netherCoords.y}, {netherCoords.z}
            </span>
          </span>
          <span aria-hidden="true">·</span>
          <span>{LOGOUT_REASON_LABELS[snapshot.reason]}</span>
          {snapshot.notes && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-ink-muted">{snapshot.notes}</span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onUseAsOrigin(overworldCoords)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-surface border border-border-hairline rounded-lg text-ink hover:border-accent hover:text-accent transition-colors whitespace-nowrap cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
            Use as queue origin
          </button>
          <button
            type="button"
            onClick={() => (editingCoords ? setEditingCoords(false) : openEditForm())}
            className="px-3 py-2 text-xs font-medium bg-surface border border-border-hairline rounded-lg text-ink-secondary hover:text-ink transition-colors whitespace-nowrap cursor-pointer"
          >
            {editingCoords ? 'Cancel edit' : 'Update snapshot'}
          </button>
        </div>
      </div>

      {/* Snapshot edit panel */}
      {editingCoords && (
        <form
          onSubmit={handleSaveSnapshot}
          className="bg-surface border border-border-hairline rounded-lg p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-ink font-display">
            Update latest log-off snapshot
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Dimension</span>
              <select
                value={coordDraft.dimension}
                onChange={(e) =>
                  setCoordDraft((d) => ({ ...d, dimension: e.target.value as Dimension }))
                }
                className="mt-1 w-full px-3 py-2 text-xs bg-surface border border-border-hairline rounded-lg text-ink"
              >
                <option value="overworld">Overworld</option>
                <option value="nether">Nether</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">X</span>
              <input
                type="number"
                value={coordDraft.x}
                onChange={(e) => setCoordDraft((d) => ({ ...d, x: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Y</span>
              <input
                type="number"
                value={coordDraft.y}
                onChange={(e) => setCoordDraft((d) => ({ ...d, y: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Z</span>
              <input
                type="number"
                value={coordDraft.z}
                onChange={(e) => setCoordDraft((d) => ({ ...d, z: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block col-span-2 sm:col-span-1">
              <span className="text-xs font-medium text-ink-secondary">Reason</span>
              <select
                value={coordDraft.reason}
                onChange={(e) =>
                  setCoordDraft((d) => ({ ...d, reason: e.target.value as LogoutReason }))
                }
                className="mt-1 w-full px-3 py-2 text-xs bg-surface border border-border-hairline rounded-lg text-ink"
              >
                {Object.entries(LOGOUT_REASON_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Your HP</span>
              <input
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={coordDraft.playerHealth}
                onChange={(e) => setCoordDraft((d) => ({ ...d, playerHealth: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Hunger</span>
              <input
                type="number"
                min={0}
                max={20}
                value={coordDraft.playerHunger}
                onChange={(e) => setCoordDraft((d) => ({ ...d, playerHunger: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Empty shulkers</span>
              <input
                type="number"
                min={0}
                value={coordDraft.emptyShulkers}
                onChange={(e) => setCoordDraft((d) => ({ ...d, emptyShulkers: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Full shulkers</span>
              <input
                type="number"
                min={0}
                value={coordDraft.fullShulkers}
                onChange={(e) => setCoordDraft((d) => ({ ...d, fullShulkers: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Apples collected</span>
              <input
                type="number"
                min={0}
                value={coordDraft.applesCollected}
                onChange={(e) => setCoordDraft((d) => ({ ...d, applesCollected: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Rockets left</span>
              <input
                type="number"
                min={0}
                value={coordDraft.rocketsRemaining}
                onChange={(e) => setCoordDraft((d) => ({ ...d, rocketsRemaining: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Snapshot note</span>
            <input
              type="text"
              value={coordDraft.notes}
              onChange={(e) => setCoordDraft((d) => ({ ...d, notes: e.target.value }))}
              placeholder="Location context or portal note..."
              className="mt-1 w-full px-3 py-2 text-xs bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={coordDraft.hasEnderChest}
                onChange={(e) => setCoordDraft((d) => ({ ...d, hasEnderChest: e.target.checked }))}
                className="accent-accent"
              />
              <span>Ender chest available in inventory</span>
            </label>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-lg hover:bg-accent-hover transition-colors cursor-pointer"
            >
              Save snapshot
            </button>
          </div>
        </form>
      )}

      {/* Nearby players & entities toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex items-center gap-1 p-1 bg-surface-muted border border-border-hairline rounded-lg overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Filter nearby actors by type"
        >
          {(
            [
              ['all', `All (${snapshot.nearbyActors.length})`],
              ['player', `Players (${playerCount})`],
              ['hostile', `Hostile (${hostileCount})`],
              ['neutral', 'Neutral'],
              ['passive', 'Passive'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={kindFilter === key}
              onClick={() => setKindFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                kindFilter === key ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowAddActor((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-surface border border-border-hairline rounded-lg text-ink hover:border-border-strong transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          {showAddActor ? 'Close form' : 'Log player or entity'}
        </button>
      </div>

      {showAddActor && (
        <form
          onSubmit={handleAddActor}
          className="bg-surface border border-border-hairline rounded-lg p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <label className="block lg:col-span-2">
              <span className="text-xs font-medium text-ink-secondary">Name</span>
              <input
                type="text"
                value={actorDraft.name}
                onChange={(e) => setActorDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="e.g. PlayerName or Warden"
                className="mt-1 w-full px-3 py-2 text-xs bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Type</span>
              <select
                value={actorDraft.kind}
                onChange={(e) => setActorDraft((d) => ({ ...d, kind: e.target.value as ActorKind }))}
                className="mt-1 w-full px-3 py-2 text-xs bg-surface border border-border-hairline rounded-lg text-ink"
              >
                <option value="player">Player</option>
                <option value="hostile">Hostile</option>
                <option value="neutral">Neutral</option>
                <option value="passive">Passive</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">HP</span>
              <input
                type="number"
                min={0}
                step={0.5}
                value={actorDraft.health}
                onChange={(e) => setActorDraft((d) => ({ ...d, health: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Max HP</span>
              <input
                type="number"
                min={1}
                value={actorDraft.maxHealth}
                onChange={(e) => setActorDraft((d) => ({ ...d, maxHealth: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Distance (m)</span>
              <input
                type="number"
                min={0}
                value={actorDraft.distance}
                onChange={(e) => setActorDraft((d) => ({ ...d, distance: e.target.value }))}
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="block flex-1 min-w-[200px]">
              <span className="text-xs font-medium text-ink-secondary">Gear / note (optional)</span>
              <input
                type="text"
                value={actorDraft.note}
                onChange={(e) => setActorDraft((d) => ({ ...d, note: e.target.value }))}
                placeholder="e.g. Full netherite, bow drawn"
                className="mt-1 w-full px-3 py-2 text-xs bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              />
            </label>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-ink text-white rounded-lg hover:bg-ink/90 whitespace-nowrap cursor-pointer"
            >
              Add entry
            </button>
          </div>
          {actorError && <p className="text-xs text-status-err">{actorError}</p>}
        </form>
      )}

      {/* Nearby players & entities table */}
      <div className="bg-surface border border-border-hairline rounded-lg overflow-hidden">
        {sortedActors.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-ink">No matching players or entities recorded</p>
            <p className="mt-1 text-xs text-ink-secondary">
              Log nearby actors or change the type filter to view the full log-off scan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border-hairline bg-surface-muted/60 text-xs font-medium text-ink-secondary">
                  <th className="py-3 pl-4 pr-3 min-w-[180px]">Name</th>
                  <th className="py-3 px-3 whitespace-nowrap">Type</th>
                  <th className="py-3 px-3 min-w-[180px]">Health level</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap tabular-nums">Distance</th>
                  <th className="py-3 px-3 min-w-[200px]">Equipment / note</th>
                  <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline text-[13px]">
                {sortedActors.map((actor) => {
                  const pct = Math.min(
                    100,
                    Math.max(0, Math.round((actor.health / Math.max(1, actor.maxHealth)) * 100))
                  );
                  const barColor =
                    pct <= 35 ? 'bg-status-err' : pct <= 70 ? 'bg-status-warn' : 'bg-status-ok';
                  return (
                    <tr key={actor.id} className="hover:bg-surface-muted/50 transition-colors">
                      <td className="py-3 pl-4 pr-3 font-medium text-ink">{actor.name}</td>
                      <td className={`py-3 px-3 text-xs font-medium whitespace-nowrap ${KIND_TEXT_COLORS[actor.kind]}`}>
                        {KIND_LABELS[actor.kind]}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-24 h-1.5 bg-surface-muted rounded-full overflow-hidden shrink-0">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs text-ink tabular-nums whitespace-nowrap">
                            {actor.health}/{actor.maxHealth} HP ({pct}%)
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                        {actor.distance}m
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-secondary">
                        {actor.note || '—'}
                      </td>
                      <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDeleteActor(actor.id)}
                          aria-label={`Remove '${actor.name}'`}
                          className="p-1.5 rounded text-ink-muted hover:text-status-err hover:bg-surface-muted transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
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
