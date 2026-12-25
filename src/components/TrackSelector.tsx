import { ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import { useMemo } from 'react';
import { computeTrackSummary } from '../game/trackBuilder';
import { TrackSpec } from '../game/types';

interface TrackSelectorProps {
  tracks: TrackSpec[];
  selectedId: string;
  bestTimes: Record<string, number>;
  open: boolean;
  onToggleOpen: () => void;
  onSelect: (id: string) => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec - Math.floor(sec)) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

export function TrackSelector({
  tracks,
  selectedId,
  bestTimes,
  open,
  onToggleOpen,
  onSelect,
}: TrackSelectorProps) {
  const lengths = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tracks) {
      map.set(t.id, computeTrackSummary(t).stats.lengthMeters);
    }
    return map;
  }, [tracks]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label="Open Track List"
        className="flex items-center gap-1.5 px-3 py-2 bg-[rgba(8,13,22,0.9)] border border-white/15 text-xs font-display font-semibold text-slate-100 hover:bg-amber-400 hover:text-slate-950 transition-colors cursor-pointer"
      >
        <ChevronRight className="w-4 h-4" />
        Tracks ({tracks.length})
      </button>
    );
  }

  return (
    <aside className="w-[300px] max-h-[calc(100vh-32px)] flex flex-col bg-[rgba(8,13,22,0.92)] border border-white/15 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div>
          <div className="font-display font-bold text-sm text-white tracking-wider uppercase">
            Select Circuit
          </div>
          <div className="text-[10px] font-mono text-slate-400">
            {tracks.length} playable tracks
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Collapse Track List"
          className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
        {tracks.map((t, idx) => {
          const active = t.id === selectedId;
          const lenMeters = lengths.get(t.id) ?? 0;
          const best = bestTimes[t.id];

          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t.id)}
              className={`w-full text-left px-4 py-3 transition-colors cursor-pointer flex gap-3 items-start ${
                active ? 'bg-amber-400/15' : 'hover:bg-white/[0.05]'
              }`}
            >
              <div
                className="w-1.5 min-h-[46px] shrink-0 mt-0.5"
                style={{ backgroundColor: t.palette.accent }}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`font-display font-semibold text-sm truncate ${
                      active ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}. {t.name}
                  </span>
                </div>

                <div className="text-[11px] text-slate-400 truncate mt-0.5">{t.location}</div>

                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] font-mono text-slate-300/85 mt-1 tabular-nums">
                  <span className="capitalize">{t.biome}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t.difficulty}</span>
                  <span aria-hidden="true">·</span>
                  <span>{(lenMeters / 1000).toFixed(2)}km</span>
                </div>

                <div className="text-[10px] font-mono text-slate-500 mt-0.5 flex items-center justify-between gap-2">
                  <span className="truncate">
                    <span className="capitalize">{t.roadSurface.replace('-', ' ')}</span>
                    {' · '}
                    <span className="capitalize">{t.timeOfDay}</span>
                  </span>
                  {typeof best === 'number' && (
                    <span className="inline-flex items-center gap-1 text-amber-300/90 shrink-0 tabular-nums">
                      <Trophy className="w-2.5 h-2.5" />
                      {formatTime(best)}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
