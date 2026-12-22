import { useMemo, useState } from 'react';
import { Ban, CheckCircle2 } from 'lucide-react';
import {
  formatCoords,
  formatDuration,
  STRUCTURE_META,
  toNetherCoords,
  toOverworldCoords,
} from '../lib/planner';
import {
  Coordinates,
  EvaluatedTarget,
  LogoutSnapshot,
  PlannerConfig,
  RouteStop,
} from '../lib/types';

interface RouteMapViewProps {
  evaluatedTargets: EvaluatedTarget[];
  routeStops: RouteStop[];
  startCoords: Coordinates;
  logoutSnapshot: LogoutSnapshot;
  config: PlannerConfig;
  selectedTargetId: string | null;
  onSelectTarget: (id: string) => void;
  onOpenBlacklistModal: (ev: EvaluatedTarget) => void;
  onMarkFound: (id: string) => void;
}

const SVG_W = 820;
const SVG_H = 540;
const PAD = 54;

export function RouteMapView({
  evaluatedTargets,
  routeStops,
  startCoords,
  logoutSnapshot,
  config,
  selectedTargetId,
  onSelectTarget,
  onOpenBlacklistModal,
  onMarkFound,
}: RouteMapViewProps) {
  const [spaceMode, setSpaceMode] = useState<'nether' | 'overworld'>(
    config.routing.preferNetherRoof ? 'nether' : 'overworld'
  );

  const selectedEval = useMemo(() => {
    if (selectedTargetId) {
      const hit = evaluatedTargets.find((e) => e.target.id === selectedTargetId);
      if (hit) return hit;
    }
    return routeStops[0]?.evaluated ?? evaluatedTargets[0] ?? null;
  }, [evaluatedTargets, routeStops, selectedTargetId]);

  const routeOrderMap = useMemo(() => {
    const map = new Map<string, RouteStop>();
    for (const s of routeStops) map.set(s.evaluated.target.id, s);
    return map;
  }, [routeStops]);

  const projection = useMemo(() => {
    const pts = evaluatedTargets.map((ev) =>
      spaceMode === 'nether' ? ev.netherCoords : ev.overworldCoords
    );
    const origin =
      spaceMode === 'nether'
        ? { x: Math.trunc(startCoords.x / 8), z: Math.trunc(startCoords.z / 8) }
        : { x: startCoords.x, z: startCoords.z };

    const allX = [origin.x, 0, ...pts.map((p) => p.x)];
    const allZ = [origin.z, 0, ...pts.map((p) => p.z)];
    const maxAbs = Math.max(
      spaceMode === 'nether' ? 600 : 4000,
      ...allX.map((v) => Math.abs(v)),
      ...allZ.map((v) => Math.abs(v))
    );
    const bound = Math.ceil(maxAbs * 1.15);

    const project = (x: number, z: number) => ({
      px: PAD + ((x + bound) / (2 * bound)) * (SVG_W - PAD * 2),
      py: PAD + ((z + bound) / (2 * bound)) * (SVG_H - PAD * 2),
    });

    return { bound, origin, project };
  }, [evaluatedTargets, spaceMode, startCoords]);

  const routePolyline = useMemo(() => {
    const coords = [
      projection.project(projection.origin.x, projection.origin.z),
      ...routeStops.map((s) => {
        const pt =
          spaceMode === 'nether' ? s.evaluated.netherCoords : s.evaluated.overworldCoords;
        return projection.project(pt.x, pt.z);
      }),
    ];
    return coords.map((c) => `${c.px.toFixed(1)},${c.py.toFixed(1)}`).join(' ');
  }, [projection, routeStops, spaceMode]);

  const zero = projection.project(0, 0);
  const originPt = projection.project(projection.origin.x, projection.origin.z);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Cartographic plot panel */}
      <div className="lg:col-span-8 bg-surface border border-border-hairline rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border-hairline">
          <div>
            <h2 className="text-sm font-semibold text-ink font-display">
              {spaceMode === 'nether' ? 'Nether roof coordinate grid (8:1)' : 'Overworld coordinate grid'}
            </h2>
            <p className="text-xs text-ink-secondary">
              Cardinal & diagonal highways shown in dashed slate · Solid amber line follows greedy EV/hr order
            </p>
          </div>
          <div
            className="inline-flex items-center gap-1 p-1 bg-surface-muted border border-border-hairline rounded-lg"
            role="group"
            aria-label="Map projection space"
          >
            <button
              type="button"
              onClick={() => setSpaceMode('nether')}
              aria-pressed={spaceMode === 'nether'}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                spaceMode === 'nether' ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Nether 8:1
            </button>
            <button
              type="button"
              onClick={() => setSpaceMode('overworld')}
              aria-pressed={spaceMode === 'overworld'}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                spaceMode === 'overworld' ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Overworld
            </button>
          </div>
        </div>

        <div className="bg-[#fbfbfc] p-2 sm:p-4">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-auto block select-none"
            role="img"
            aria-label="Interactive structure route coordinate map"
            data-testid="route-map-svg"
          >
            {/* Outer subtle grid */}
            {[-1, -0.5, 0, 0.5, 1].map((frac) => {
              const v = Math.round(projection.bound * frac);
              const px = PAD + ((v + projection.bound) / (2 * projection.bound)) * (SVG_W - PAD * 2);
              const py = PAD + ((v + projection.bound) / (2 * projection.bound)) * (SVG_H - PAD * 2);
              return (
                <g key={frac}>
                  <line
                    x1={px}
                    y1={PAD}
                    x2={px}
                    y2={SVG_H - PAD}
                    stroke={frac === 0 ? '#cbd1d8' : '#eceef1'}
                    strokeWidth={frac === 0 ? 1.5 : 1}
                    strokeDasharray={frac === 0 ? '6 4' : undefined}
                  />
                  <line
                    x1={PAD}
                    y1={py}
                    x2={SVG_W - PAD}
                    y2={py}
                    stroke={frac === 0 ? '#cbd1d8' : '#eceef1'}
                    strokeWidth={frac === 0 ? 1.5 : 1}
                    strokeDasharray={frac === 0 ? '6 4' : undefined}
                  />
                  <text
                    x={px}
                    y={SVG_H - PAD + 18}
                    textAnchor="middle"
                    className="fill-[#687380] font-mono text-[10px]"
                  >
                    {v}
                  </text>
                  <text
                    x={PAD - 10}
                    y={py + 3}
                    textAnchor="end"
                    className="fill-[#687380] font-mono text-[10px]"
                  >
                    {v}
                  </text>
                </g>
              );
            })}

            {/* Diagonal Nether highways */}
            <line
              x1={PAD}
              y1={PAD}
              x2={SVG_W - PAD}
              y2={SVG_H - PAD}
              stroke="#d6dbe2"
              strokeWidth={1}
              strokeDasharray="4 6"
            />
            <line
              x1={SVG_W - PAD}
              y1={PAD}
              x2={PAD}
              y2={SVG_H - PAD}
              stroke="#d6dbe2"
              strokeWidth={1}
              strokeDasharray="4 6"
            />

            {/* Axis labels */}
            <text
              x={SVG_W - PAD + 8}
              y={zero.py + 4}
              className="fill-[#4a5460] font-mono text-[10px] font-medium"
            >
              +X
            </text>
            <text
              x={PAD - 8}
              y={zero.py + 4}
              textAnchor="end"
              className="fill-[#4a5460] font-mono text-[10px] font-medium"
            >
              -X
            </text>
            <text
              x={zero.px}
              y={PAD - 12}
              textAnchor="middle"
              className="fill-[#4a5460] font-mono text-[10px] font-medium"
            >
              -Z
            </text>
            <text
              x={zero.px}
              y={SVG_H - PAD + 36}
              textAnchor="middle"
              className="fill-[#4a5460] font-mono text-[10px] font-medium"
            >
              +Z
            </text>

            {/* Greedy highest-EV route path */}
            {routeStops.length > 0 && (
              <polyline
                fill="none"
                stroke="#b45309"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeOpacity={0.85}
                points={routePolyline}
              />
            )}

            {/* Origin marker */}
            <g transform={`translate(${originPt.px}, ${originPt.py})`}>
              <rect
                x={-5}
                y={-5}
                width={10}
                height={10}
                fill="#11161c"
                stroke="#ffffff"
                strokeWidth={2}
              />
              <text
                y={-10}
                textAnchor="middle"
                style={{ paintOrder: 'stroke' }}
                stroke="#fbfbfc"
                strokeWidth={3}
                className="fill-[#11161c] text-[10px] font-semibold"
              >
                Origin
              </text>
            </g>

            {/* Structure target markers */}
            {evaluatedTargets.map((ev) => {
              const pt = spaceMode === 'nether' ? ev.netherCoords : ev.overworldCoords;
              const { px, py } = projection.project(pt.x, pt.z);
              const stop = routeOrderMap.get(ev.target.id);
              const isSelected = selectedEval?.target.id === ev.target.id;
              const isSkipped =
                ev.state === 'cooldown' ||
                ev.state === 'blacklisted' ||
                ev.state === 'version_mismatch';
              const isFound = ev.state === 'scanned_found';

              const fill = isSkipped
                ? '#b91c1c'
                : isFound
                ? '#15803d'
                : STRUCTURE_META[ev.target.structureType].color;

              return (
                <g
                  key={ev.target.id}
                  transform={`translate(${px}, ${py})`}
                  onClick={() => onSelectTarget(ev.target.id)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  aria-label={`${ev.target.label}, ${STRUCTURE_META[ev.target.structureType].name}${stop ? `, stop ${stop.order}` : ''}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectTarget(ev.target.id);
                    }
                  }}
                >
                  {isSelected && (
                    <circle
                      r={14}
                      fill="#b45309"
                      fillOpacity={0.14}
                      stroke="#b45309"
                      strokeWidth={1.5}
                    />
                  )}
                  <circle
                    r={stop ? 8.5 : 6}
                    fill={fill}
                    fillOpacity={isSkipped ? 0.55 : 0.95}
                    stroke="#ffffff"
                    strokeWidth={1.75}
                  />
                  {stop && (
                    <text
                      y={3.5}
                      textAnchor="middle"
                      className="fill-white font-mono text-[9px] font-semibold"
                    >
                      {stop.order}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Top overlay: selected target label */}
            {selectedEval && (() => {
              const pt =
                spaceMode === 'nether' ? selectedEval.netherCoords : selectedEval.overworldCoords;
              const { px, py } = projection.project(pt.x, pt.z);
              return (
                <text
                  x={px}
                  y={py - 19}
                  textAnchor="middle"
                  style={{ paintOrder: 'stroke' }}
                  stroke="#fbfbfc"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  className="fill-[#11161c] text-[10.5px] font-semibold pointer-events-none"
                >
                  {selectedEval.target.label}
                </text>
              );
            })()}

            {/* Top overlay: Last log-off position marker with collision-free callout */}
            {(() => {
              const logPos =
                spaceMode === 'nether'
                  ? logoutSnapshot.dimension === 'nether'
                    ? logoutSnapshot.coords
                    : toNetherCoords(logoutSnapshot.coords)
                  : logoutSnapshot.dimension === 'overworld'
                  ? logoutSnapshot.coords
                  : toOverworldCoords(logoutSnapshot.coords);
              const lp = projection.project(logPos.x, logPos.z);

              // Pick the clearest label position around the log-off diamond,
              // avoiding both nearby markers and the selected target's text label.
              const occupiedPts = [
                originPt,
                ...evaluatedTargets.map((ev) => {
                  const pt = spaceMode === 'nether' ? ev.netherCoords : ev.overworldCoords;
                  return projection.project(pt.x, pt.z);
                }),
              ];
              const selectedLabelPt = selectedEval
                ? (() => {
                    const pt =
                      spaceMode === 'nether'
                        ? selectedEval.netherCoords
                        : selectedEval.overworldCoords;
                    const p = projection.project(pt.x, pt.z);
                    return { px: p.px, py: p.py - 22 };
                  })()
                : null;
              const candidates: Array<{
                dx: number;
                dy: number;
                anchor: 'start' | 'middle' | 'end';
                line?: boolean;
              }> = [
                { dx: -10, dy: 30, anchor: 'end', line: true },
                { dx: 10, dy: 30, anchor: 'start', line: true },
                { dx: 0, dy: 32, anchor: 'middle', line: true },
                { dx: 0, dy: 21, anchor: 'middle' },
                { dx: -16, dy: 4, anchor: 'end' },
                { dx: 16, dy: 4, anchor: 'start' },
                { dx: 0, dy: -16, anchor: 'middle' },
              ];
              const scoreCandidate = (c: {
                dx: number;
                dy: number;
                anchor: 'start' | 'middle' | 'end';
                line?: boolean;
              }) => {
                const lx =
                  lp.px + c.dx + (c.anchor === 'end' ? -20 : c.anchor === 'start' ? 20 : 0);
                const ly = lp.py + c.dy - 3;
                let minDist = Infinity;
                for (const op of occupiedPts) {
                  const d = Math.hypot(lx - op.px, ly - op.py);
                  if (d < minDist) minDist = d;
                }
                if (selectedLabelPt) {
                  // Approximate label box clearance so Log-off never overlaps the title above a dot
                  const dxLabel = Math.max(0, Math.abs(lx - selectedLabelPt.px) - 56);
                  const dyLabel = Math.abs(ly - selectedLabelPt.py);
                  const labelDist = Math.hypot(dxLabel, dyLabel * 1.4);
                  minDist = Math.min(minDist, labelDist);
                }
                // Slight preference for compact offsets without leader lines when clear
                return minDist - (c.line ? 4 : 0);
              };
              let best = candidates[0];
              let bestScore = scoreCandidate(best);
              for (const c of candidates.slice(1)) {
                const s = scoreCandidate(c);
                if (s > bestScore + 1) {
                  best = c;
                  bestScore = s;
                }
              }
              const nearTarget = occupiedPts.some((op) => Math.hypot(lp.px - op.px, lp.py - op.py) < 16);
              const diamondX = nearTarget ? lp.px - 9 : lp.px;
              const diamondY = nearTarget ? lp.py + 5 : lp.py;

              return (
                <g className="pointer-events-none">
                  <title>{`Last log-off: ${formatCoords(logPos)} (${logoutSnapshot.playerHealth}/20 HP)`}</title>
                  {best.line && (
                    <line
                      x1={diamondX}
                      y1={diamondY + 4}
                      x2={lp.px + best.dx + (best.anchor === 'end' ? -2 : best.anchor === 'start' ? 2 : 0)}
                      y2={lp.py + best.dy - 9}
                      stroke="#7c3aed"
                      strokeWidth={1.1}
                      strokeOpacity={0.75}
                      strokeDasharray="2 2"
                    />
                  )}
                  <g transform={`translate(${diamondX}, ${diamondY})`}>
                    <polygon
                      points="0,-6.5 6.5,0 0,6.5 -6.5,0"
                      fill="#7c3aed"
                      stroke="#ffffff"
                      strokeWidth={1.75}
                    />
                  </g>
                  <text
                    x={lp.px + best.dx}
                    y={lp.py + best.dy}
                    textAnchor={best.anchor}
                    style={{ paintOrder: 'stroke' }}
                    stroke="#fbfbfc"
                    strokeWidth={4}
                    strokeLinejoin="round"
                    className="fill-[#5b21b6] text-[10px] font-semibold"
                  >
                    Log-off
                  </text>
                </g>
              );
            })()}
          </svg>
        </div>

        {/* Compact map legend */}
        <div className="px-4 py-2.5 border-t border-border-hairline flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-secondary bg-surface">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1e3a5f]" aria-hidden="true" />
            Ancient City
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#7c2d12]" aria-hidden="true" />
            Bastion
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#5c4033]" aria-hidden="true" />
            Mansion
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#b45309]" aria-hidden="true" />
            Pyramid
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#15803d]" aria-hidden="true" />
            Found
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#b91c1c]/60" aria-hidden="true" />
            Skipped / cached
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rotate-45 bg-[#7c3aed] inline-block" aria-hidden="true" />
            Last log-off
          </span>
        </div>
      </div>

      {/* Selected stop inspector + ordered leg list */}
      <div className="lg:col-span-4 space-y-4">
        {selectedEval && (
          <div className="bg-surface border border-border-hairline rounded-lg p-5 space-y-4">
            <div>
              <p className="text-xs font-medium text-ink-muted">
                {STRUCTURE_META[selectedEval.target.structureType].name} ·{' '}
                {selectedEval.target.dimension}
              </p>
              <h3 className="mt-1 text-lg font-semibold text-ink font-display">
                {selectedEval.target.label}
              </h3>
              <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
                {selectedEval.target.notes || 'No field notes recorded.'}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 pt-3 border-t border-border-hairline text-xs">
              <div>
                <dt className="text-ink-muted">Overworld</dt>
                <dd className="mt-0.5 font-mono text-ink tabular-nums">
                  {formatCoords(selectedEval.overworldCoords)}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Nether roof</dt>
                <dd className="mt-0.5 font-mono text-ink tabular-nums">
                  {selectedEval.netherCoords.x}, {config.routing.netherRoofY},{' '}
                  {selectedEval.netherCoords.z}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Chunk hash</dt>
                <dd className="mt-0.5 font-mono text-ink tabular-nums">
                  #{selectedEval.target.chunkHash}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Version stamp</dt>
                <dd
                  className={`mt-0.5 font-mono tabular-nums ${
                    selectedEval.target.versionTag !== config.minecraftVersion
                      ? 'text-status-err font-medium'
                      : 'text-ink'
                  }`}
                >
                  {selectedEval.target.versionTag}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">EV score / rate</dt>
                <dd className="mt-0.5 font-mono text-ink tabular-nums">
                  {selectedEval.evScore.toFixed(1)} · {selectedEval.evPerHour.toFixed(1)}/hr
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Leg estimate</dt>
                <dd className="mt-0.5 font-mono text-ink tabular-nums">
                  {formatDuration(selectedEval.totalMinutes)} ({selectedEval.highwayAxis})
                </dd>
              </div>
            </dl>

            <div className="flex items-center gap-2 pt-3 border-t border-border-hairline">
              <button
                type="button"
                onClick={() => onMarkFound(selectedEval.target.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-surface border border-border-hairline rounded-lg text-ink hover:border-status-ok hover:text-status-ok transition-colors whitespace-nowrap cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Mark found
              </button>
              <button
                type="button"
                onClick={() => onOpenBlacklistModal(selectedEval)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-surface border border-border-hairline rounded-lg text-ink hover:border-status-warn hover:text-status-warn transition-colors whitespace-nowrap cursor-pointer"
              >
                <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                Blacklist
              </button>
            </div>
          </div>
        )}

        {/* Compact leg sequence */}
        <div className="bg-surface border border-border-hairline rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-border-hairline flex items-center justify-between">
            <h3 className="text-xs font-semibold text-ink font-display">
              Ordered route legs
            </h3>
            <span className="text-xs text-ink-muted tabular-nums">
              {routeStops.length} stops
            </span>
          </div>
          {routeStops.length === 0 ? (
            <p className="p-4 text-xs text-ink-secondary">
              All targets are currently excluded or completed.
            </p>
          ) : (
            <ul className="divide-y divide-border-hairline max-h-96 overflow-y-auto">
              {routeStops.map((stop) => {
                const active = selectedEval?.target.id === stop.evaluated.target.id;
                return (
                  <li key={stop.evaluated.target.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTarget(stop.evaluated.target.id)}
                      className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                        active ? 'bg-accent-soft/60' : 'hover:bg-surface-muted/60'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-ink-muted w-4 tabular-nums shrink-0">
                          {stop.order}.
                        </span>
                        <span className="truncate font-medium text-ink">
                          {stop.evaluated.target.label}
                        </span>
                      </span>
                      <span className="font-mono text-ink-secondary tabular-nums shrink-0">
                        {formatDuration(stop.cumulativeMinutes)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
