import { useState } from 'react';
import { X } from 'lucide-react';
import {
  computeChunkHash,
  FAILURE_REASON_LABELS,
  STRUCTURE_META,
  validateTargetInput,
} from '../lib/planner';
import {
  Dimension,
  EvaluatedTarget,
  FailureReason,
  PlannerConfig,
  StructureTarget,
  StructureType,
} from '../lib/types';

interface AddTargetModalProps {
  config: PlannerConfig;
  onClose: () => void;
  onSave: (target: StructureTarget) => void;
}

export function AddTargetModal({ config, onClose, onSave }: AddTargetModalProps) {
  const [label, setLabel] = useState('');
  const [structureType, setStructureType] = useState<StructureType>('ancient_city');
  const [dimension, setDimension] = useState<Dimension>('overworld');
  const [x, setX] = useState('');
  const [y, setY] = useState('-51');
  const [z, setZ] = useState('');
  const [expectedChests, setExpectedChests] = useState(
    String(config.weights.ancient_city.avgChests)
  );
  const [versionTag, setVersionTag] = useState(config.minecraftVersion);
  const [seed, setSeed] = useState(config.worldSeed);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function handleStructureChange(next: StructureType) {
    setStructureType(next);
    const meta = STRUCTURE_META[next];
    setDimension(meta.defaultDim);
    setExpectedChests(String(config.weights[next].avgChests));
    if (next === 'ancient_city') setY('-51');
    else if (next === 'bastion_remnant') setY('68');
    else setY('66');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors = validateTargetInput({ label, x, y, z, expectedChests, versionTag, seed });
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    const nx = Math.round(Number(x));
    const ny = Math.round(Number(y));
    const nz = Math.round(Number(z));
    const chunkHash = computeChunkHash({
      seed: seed.trim(),
      versionTag: versionTag.trim(),
      dimension,
      x: nx,
      z: nz,
      structureType,
    });
    onSave({
      id: `t-${Date.now().toString(36)}`,
      label: label.trim(),
      structureType,
      dimension,
      coords: { x: nx, y: ny, z: nz },
      seed: seed.trim(),
      versionTag: versionTag.trim(),
      expectedChests: Math.round(Number(expectedChests)),
      chunkHash,
      notes: notes.trim(),
      createdAt: Date.now(),
    });
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-target-title"
    >
      <div className="bg-surface border border-border-hairline rounded-lg w-full max-w-lg shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border-hairline">
          <h2 id="add-target-title" className="text-base font-semibold text-ink font-display">
            Add structure target
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Target name</span>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. West Corridor City"
              className="mt-1 w-full px-3 py-2 text-sm bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
            />
            {errors.label && <span className="mt-1 block text-xs text-status-err">{errors.label}</span>}
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Structure type</span>
              <select
                value={structureType}
                onChange={(e) => handleStructureChange(e.target.value as StructureType)}
                className="mt-1 w-full px-3 py-2 text-sm bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              >
                <option value="ancient_city">Ancient City</option>
                <option value="bastion_remnant">Bastion Remnant</option>
                <option value="woodland_mansion">Woodland Mansion</option>
                <option value="desert_pyramid">Desert Pyramid</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Dimension</span>
              <select
                value={dimension}
                onChange={(e) => setDimension(e.target.value as Dimension)}
                className="mt-1 w-full px-3 py-2 text-sm bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              >
                <option value="overworld">Overworld</option>
                <option value="nether">Nether</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">X</span>
              <input
                type="number"
                value={x}
                onChange={(e) => setX(e.target.value)}
                placeholder="1200"
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums focus:outline-none focus:border-accent"
              />
              {errors.x && <span className="mt-1 block text-xs text-status-err">{errors.x}</span>}
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Y</span>
              <input
                type="number"
                value={y}
                onChange={(e) => setY(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums focus:outline-none focus:border-accent"
              />
              {errors.y && <span className="mt-1 block text-xs text-status-err">{errors.y}</span>}
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Z</span>
              <input
                type="number"
                value={z}
                onChange={(e) => setZ(e.target.value)}
                placeholder="-450"
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums focus:outline-none focus:border-accent"
              />
              {errors.z && <span className="mt-1 block text-xs text-status-err">{errors.z}</span>}
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Expected chests</span>
              <input
                type="number"
                value={expectedChests}
                onChange={(e) => setExpectedChests(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums focus:outline-none focus:border-accent"
              />
              {errors.expectedChests && (
                <span className="mt-1 block text-xs text-status-err">{errors.expectedChests}</span>
              )}
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">MC version tag</span>
              <input
                type="text"
                value={versionTag}
                onChange={(e) => setVersionTag(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              />
              {errors.versionTag && (
                <span className="mt-1 block text-xs text-status-err">{errors.versionTag}</span>
              )}
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">World seed</span>
              <input
                type="text"
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
              />
              {errors.seed && (
                <span className="mt-1 block text-xs text-status-err">{errors.seed}</span>
              )}
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Notes (optional)</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Portal entrance, biome hint, or chest wing..."
              className="mt-1 w-full px-3 py-2 text-sm bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-hairline">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-lg hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer"
            >
              Save to queue
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface BlacklistModalProps {
  evaluated: EvaluatedTarget;
  defaultCooldownHours: number;
  versionMismatchPermanent: boolean;
  onClose: () => void;
  onConfirm: (params: {
    target: EvaluatedTarget;
    reason: FailureReason;
    permanent: boolean;
    cooldownHours: number;
    scanDurationSec: number;
  }) => void;
}

export function BlacklistModal({
  evaluated,
  defaultCooldownHours,
  versionMismatchPermanent,
  onClose,
  onConfirm,
}: BlacklistModalProps) {
  const [reason, setReason] = useState<FailureReason>('empty_loot');
  const [permanent, setPermanent] = useState(false);
  const [cooldownHours, setCooldownHours] = useState(String(defaultCooldownHours));
  const [scanDurationSec, setScanDurationSec] = useState('22');

  function handleReasonChange(next: FailureReason) {
    setReason(next);
    if (next === 'version_mismatch' && versionMismatchPermanent) {
      setPermanent(true);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onConfirm({
      target: evaluated,
      reason,
      permanent,
      cooldownHours: Math.max(1, Number(cooldownHours) || defaultCooldownHours),
      scanDurationSec: Math.max(1, Number(scanDurationSec) || 20),
    });
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="blacklist-modal-title"
    >
      <div className="bg-surface border border-border-hairline rounded-lg w-full max-w-md shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border-hairline">
          <h2 id="blacklist-modal-title" className="text-base font-semibold text-ink font-display">
            Cooldown / blacklist target
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="text-xs text-ink-secondary">
            <span className="font-medium text-ink">{evaluated.target.label}</span> ·{' '}
            <span className="font-mono">{evaluated.chunkKey}</span> ·{' '}
            <span className="font-mono">#{evaluated.target.chunkHash}</span>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-ink-secondary">Failure reason</span>
            <select
              value={reason}
              onChange={(e) => handleReasonChange(e.target.value as FailureReason)}
              className="mt-1 w-full px-3 py-2 text-sm bg-surface border border-border-hairline rounded-lg text-ink focus:outline-none focus:border-accent"
            >
              {Object.entries(FAILURE_REASON_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Cooldown (hours)</span>
              <input
                type="number"
                min={1}
                disabled={permanent}
                value={cooldownHours}
                onChange={(e) => setCooldownHours(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-surface border border-border-hairline rounded-lg text-ink disabled:opacity-50 tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-ink-secondary">Scan duration (sec)</span>
              <input
                type="number"
                min={1}
                value={scanDurationSec}
                onChange={(e) => setScanDurationSec(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm font-mono bg-surface border border-border-hairline rounded-lg text-ink tabular-nums"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={permanent}
              onChange={(e) => setPermanent(e.target.checked)}
              className="accent-accent"
            />
            <span>Persist permanently (never re-check this chunk hash)</span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-hairline">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-ink text-white rounded-lg hover:bg-ink/90 whitespace-nowrap cursor-pointer"
            >
              Record failure
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
