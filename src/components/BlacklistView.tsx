import { useMemo, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { FAILURE_REASON_LABELS } from '../lib/planner';
import { BlacklistEntry, FailureReason } from '../lib/types';

interface BlacklistViewProps {
  entries: BlacklistEntry[];
  onRestoreEntry: (id: string) => void;
  onClearExpired: () => void;
  onAddManualEntry: (entry: Omit<BlacklistEntry, 'id'>) => void;
  currentVersionTag: string;
}

function formatExpiry(entry: BlacklistEntry, now: number): string {
  if (entry.permanent || entry.expiresAt === null) return 'Permanent';
  const diffMs = entry.expiresAt - now;
  if (diffMs <= 0) return 'Expired';
  const hrs = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    return `${days}d ${hrs % 24}h left`;
  }
  return `${hrs}h ${mins}m left`;
}

export function BlacklistView({
  entries,
  onRestoreEntry,
  onClearExpired,
  onAddManualEntry,
  currentVersionTag,
}: BlacklistViewProps) {
  const [reasonFilter, setReasonFilter] = useState<FailureReason | 'all'>('all');
  const [showManualForm, setShowManualForm] = useState(false);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftX, setDraftX] = useState('');
  const [draftZ, setDraftZ] = useState('');
  const [draftDim, setDraftDim] = useState<'overworld' | 'nether'>('overworld');
  const [draftReason, setDraftReason] = useState<FailureReason>('empty_loot');
  const [draftPermanent, setDraftPermanent] = useState(false);
  const [draftError, setDraftError] = useState('');

  const now = Date.now();

  const filtered = useMemo(() => {
    return entries.filter((e) => reasonFilter === 'all' || e.reason === reasonFilter);
  }, [entries, reasonFilter]);

  const expiredCount = useMemo(
    () => entries.filter((e) => !e.permanent && e.expiresAt !== null && e.expiresAt <= now).length,
    [entries, now]
  );

  function handleSubmitManual(e: React.FormEvent) {
    e.preventDefault();
    const x = Number(draftX);
    const z = Number(draftZ);
    if (!draftLabel.trim() || draftX.trim() === '' || Number.isNaN(x) || draftZ.trim() === '' || Number.isNaN(z)) {
      setDraftError('Provide a label and valid integer X/Z coordinates.');
      return;
    }
    const cx = Math.floor(x / 16);
    const cz = Math.floor(z / 16);
    const rawHash = `${currentVersionTag}:${draftDim}:${cx}:${cz}:${draftReason}`;
    let hash = 0x811c9dc5;
    for (let i = 0; i < rawHash.length; i++) {
      hash ^= rawHash.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }

    onAddManualEntry({
      chunkKey: `${draftDim}:${cx}:${cz}`,
      label: draftLabel.trim(),
      dimension: draftDim,
      coords: { x: Math.round(x), y: 64, z: Math.round(z) },
      versionTag: currentVersionTag,
      chunkHash: (hash >>> 0).toString(16).padStart(8, '0'),
      reason: draftReason,
      permanent: draftPermanent || draftReason === 'version_mismatch',
      recordedAt: now,
      expiresAt: draftPermanent || draftReason === 'version_mismatch' ? null : now + 72 * 3600 * 1000,
      scanDurationSec: 20,
      attempts: 1,
    });
    setDraftLabel('');
    setDraftX('');
    setDraftZ('');
    setDraftError('');
    setShowManualForm(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex items-center gap-1 p-1 bg-surface-muted border border-border-hairline rounded-lg overflow-x-auto max-w-full"
          role="tablist"
          aria-label="Filter blacklist by reason"
        >
          {(
            [
              ['all', 'All entries'],
              ['empty_loot', 'Empty'],
              ['missing_structure', 'Missing'],
              ['version_mismatch', 'Version mismatch'],
              ['chunk_hash_changed', 'Hash changed'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={reasonFilter === key}
              onClick={() => setReasonFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                reasonFilter === key ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="px-3 py-2 text-xs font-medium bg-surface border border-border-hairline rounded-lg text-ink hover:border-border-strong transition-colors whitespace-nowrap cursor-pointer"
          >
            {showManualForm ? 'Close form' : 'Log dead chunk'}
          </button>
          <button
            type="button"
            onClick={onClearExpired}
            disabled={expiredCount === 0}
            className="px-3 py-2 text-xs font-medium bg-surface border border-border-hairline rounded-lg text-ink-secondary hover:text-ink disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
          >
            Clear expired ({expiredCount})
          </button>
        </div>
      </div>

      {showManualForm && (
        <form
          onSubmit={handleSubmitManual}
          className="bg-surface border border-border-hairline rounded-lg p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <label className="block lg:col-span-2">
              <span className="text-xs font-medium text-ink-secondary">Label</span>
              <input
                type="text"
                value={draftLabel}
                onChange={(e) => setDraftLabel(e.target.value)}
                placeholder="e.g. Looted bastion north"
                className="mt-1 w-full px-3 py-2 text-xs bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Dimension</span>
              <select
                value={draftDim}
                onChange={(e) => setDraftDim(e.target.value as 'overworld' | 'nether')}
                className="mt-1 w-full px-3 py-2 text-xs bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              >
                <option value="overworld">Overworld</option>
                <option value="nether">Nether</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">X</span>
              <input
                type="number"
                value={draftX}
                onChange={(e) => setDraftX(e.target.value)}
                placeholder="0"
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Z</span>
              <input
                type="number"
                value={draftZ}
                onChange={(e) => setDraftZ(e.target.value)}
                placeholder="0"
                className="mt-1 w-full px-3 py-2 text-xs font-mono bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent tabular-nums"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs text-ink-secondary">
                <span>Reason</span>
                <select
                  value={draftReason}
                  onChange={(e) => setDraftReason(e.target.value as FailureReason)}
                  className="px-2.5 py-1.5 text-xs bg-surface border border-border-hairline rounded-lg text-ink"
                >
                  {Object.entries(FAILURE_REASON_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  checked={draftPermanent}
                  onChange={(e) => setDraftPermanent(e.target.checked)}
                  className="accent-accent"
                />
                <span>Permanent blacklist</span>
              </label>
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-ink text-white rounded-lg hover:bg-ink/90 whitespace-nowrap cursor-pointer"
            >
              Add to cache
            </button>
          </div>
          {draftError && <p className="text-xs text-status-err">{draftError}</p>}
        </form>
      )}

      <div className="bg-surface border border-border-hairline rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-ink">No cached failure entries</p>
            <p className="mt-1 text-xs text-ink-secondary">
              Empty, missing, or version-mismatched chunks flagged from the queue will persist here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border-hairline bg-surface-muted/60 text-xs font-medium text-ink-secondary">
                  <th className="py-3 pl-4 pr-3 min-w-[200px]">Location & chunk key</th>
                  <th className="py-3 px-3 whitespace-nowrap">Version & hash</th>
                  <th className="py-3 px-3 whitespace-nowrap">Failure reason</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap tabular-nums">Scan / attempts</th>
                  <th className="py-3 px-3 whitespace-nowrap">Cooldown</th>
                  <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline text-[13px]">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-surface-muted/50 transition-colors">
                    <td className="py-3 pl-4 pr-3">
                      <div className="font-medium text-ink">{entry.label}</div>
                      <div className="mt-0.5 text-xs font-mono text-ink-muted tabular-nums">
                        {entry.chunkKey} · ({entry.coords.x}, {entry.coords.z})
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                      <div
                        className={
                          entry.versionTag !== currentVersionTag
                            ? 'text-status-err font-medium'
                            : 'text-ink'
                        }
                      >
                        {entry.versionTag}
                      </div>
                      <div className="text-ink-muted mt-0.5">#{entry.chunkHash}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-xs font-medium text-ink">
                      {FAILURE_REASON_LABELS[entry.reason]}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-ink-secondary tabular-nums whitespace-nowrap">
                      {entry.scanDurationSec}s · {entry.attempts}x
                    </td>
                    <td
                      className={`py-3 px-3 text-xs font-medium whitespace-nowrap ${
                        entry.permanent ? 'text-status-err' : 'text-status-warn'
                      }`}
                    >
                      {formatExpiry(entry, now)}
                    </td>
                    <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onRestoreEntry(entry.id)}
                        title={`Restore '${entry.label}' to queue`}
                        aria-label={`Restore '${entry.label}' to queue`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-muted rounded transition-colors cursor-pointer"
                      >
                        {entry.targetId ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Restore</span>
                          </>
                        ) : (
                          <>
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
