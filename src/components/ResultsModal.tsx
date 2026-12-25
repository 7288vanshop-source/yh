import { Map, RotateCcw, Trophy } from 'lucide-react';
import { RaceResultsData } from '../game/types';

interface ResultsModalProps {
  results: RaceResultsData;
  onRaceAgain: () => void;
  onSelectTrack: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec - Math.floor(sec)) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function ordinal(n: number): string {
  if (n === 1) return 'ST';
  if (n === 2) return 'ND';
  if (n === 3) return 'RD';
  return 'TH';
}

export function ResultsModal({ results, onRaceAgain, onSelectTrack }: ResultsModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[rgba(4,7,14,0.78)] p-4">
      <div className="w-full max-w-lg bg-[rgba(10,16,28,0.96)] border border-white/20 p-6 flex flex-col gap-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="text-[10px] font-mono tracking-widest text-slate-400 uppercase">
              {results.trackName}
            </div>
            <div className="flex items-baseline gap-1 font-display italic font-bold -skew-x-6 mt-1">
              <span className="text-5xl text-amber-400 leading-none tabular-nums">
                {results.position}
              </span>
              <span className="text-2xl text-amber-300">{ordinal(results.position)}</span>
              <span className="ml-2 text-lg text-slate-300">PLACE</span>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[10px] font-mono text-slate-400 uppercase">Finish Time</div>
            <div className="font-mono text-xl font-semibold text-white tabular-nums mt-0.5">
              {formatTime(results.raceTimeSec)}
            </div>
            <div className="text-[11px] font-mono mt-1 flex items-center justify-end gap-1 text-amber-300">
              <Trophy className="w-3 h-3" />
              {results.isNewBest ? 'NEW BEST!' : `Best ${formatTime(results.bestTimeSec)}`}
            </div>
          </div>
        </div>

        {/* Performance Stats */}
        <div className="grid grid-cols-5 gap-2 text-center bg-white/[0.03] border border-white/10 p-3">
          <div>
            <div className="text-[9px] font-mono text-slate-400 uppercase">Top Speed</div>
            <div className="font-display font-bold text-sm text-white tabular-nums mt-0.5">
              {results.topSpeedKmh}
            </div>
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-400 uppercase">Drift</div>
            <div className="font-display font-bold text-sm text-amber-300 tabular-nums mt-0.5">
              {results.driftMeters}m
            </div>
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-400 uppercase">Air</div>
            <div className="font-display font-bold text-sm text-sky-300 tabular-nums mt-0.5">
              {results.airMeters}m
            </div>
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-400 uppercase">Rolls</div>
            <div className="font-display font-bold text-sm text-white tabular-nums mt-0.5">
              {results.barrelRolls}
            </div>
          </div>
          <div>
            <div className="text-[9px] font-mono text-slate-400 uppercase">KO</div>
            <div className="font-display font-bold text-sm text-rose-300 tabular-nums mt-0.5">
              {results.knockdowns}
            </div>
          </div>
        </div>

        {/* Standings Table */}
        <div className="flex flex-col divide-y divide-white/[0.07] border border-white/10">
          {results.standings.map((row) => (
            <div
              key={`${row.position}-${row.name}`}
              className={`flex items-center justify-between px-3 py-2 text-xs ${
                row.isPlayer ? 'bg-amber-400/15 text-amber-200 font-semibold' : 'text-slate-200'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="font-mono w-5 text-slate-400 tabular-nums">#{row.position}</span>
                <span
                  className="inline-block w-2.5 h-2.5 shrink-0"
                  style={{ backgroundColor: row.color }}
                />
                <span className="font-display tracking-wide">{row.name}</span>
              </div>
              <span className="font-mono tabular-nums">{formatTime(row.timeSec)}</span>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onSelectTrack}
            className="h-11 flex items-center justify-center gap-2 border border-white/25 hover:bg-white/10 text-white font-display font-semibold tracking-wider uppercase text-xs transition-colors cursor-pointer"
          >
            <Map className="w-4 h-4" />
            Select Track
          </button>
          <button
            type="button"
            onClick={onRaceAgain}
            className="h-11 flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold tracking-wider uppercase text-sm transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Race Again
          </button>
        </div>
      </div>
    </div>
  );
}
