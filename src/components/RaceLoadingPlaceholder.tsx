import { ArrowLeft, Construction, Home } from 'lucide-react';
import { getCarById } from '../game/cars';
import { getCachedTrackPreview } from '../game/trackPreviewCapture';
import { TRACKS } from '../game/tracks';

interface RaceLoadingPlaceholderProps {
  selectedCarId: string;
  selectedTrackId: string;
  laps: number;
  onBackToPreview: () => void;
  onBackToMenu: () => void;
}

export function RaceLoadingPlaceholder({
  selectedCarId,
  selectedTrackId,
  laps,
  onBackToPreview,
  onBackToMenu,
}: RaceLoadingPlaceholderProps) {
  const car = getCarById(selectedCarId);
  const track = TRACKS.find((t) => t.id === selectedTrackId) ?? TRACKS[0];
  const bgUrl = getCachedTrackPreview(track.id);

  return (
    <div className="relative flex-1 min-h-0 flex items-center justify-center bg-[#05080f] p-6 overflow-hidden animate-page-enter">
      {/* Subtle track backdrop */}
      {bgUrl ? (
        <div
          className="absolute inset-0 bg-cover bg-center opacity-25"
          style={{ backgroundImage: `url('${bgUrl}')` }}
        />
      ) : (
        <div
          className="absolute inset-0 opacity-30"
          style={{
            background: `linear-gradient(150deg, ${track.palette.skyTop}, ${track.palette.fog}, ${track.palette.terrain})`,
          }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#05080f] via-[#05080f]/80 to-[#05080f]/85" />

      <div className="relative z-10 w-full max-w-xl bg-[rgba(8,13,22,0.94)] border border-cyan-400/40 p-7 flex flex-col gap-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 shrink-0 flex items-center justify-center bg-amber-400/15 border border-amber-400/60 text-amber-400">
            <Construction className="w-6 h-6" />
          </div>
          <div>
            <div className="text-[10px] font-mono tracking-[0.22em] uppercase text-cyan-400">
              Race Loading Placeholder
            </div>
            <h1 className="font-display italic font-bold text-3xl text-white mt-0.5">
              Gameplay Coming Next Phase
            </h1>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">
          Your selection is locked in and ready. Per this build phase, live driving physics, AI
          opponents, traffic, and racing audio are intentionally not active yet.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white/[0.03] border border-white/10 p-4 font-mono text-xs">
          <div>
            <div className="text-[9px] text-slate-500 uppercase">Vehicle</div>
            <div className="text-amber-300 font-semibold mt-0.5">{car.name}</div>
            <div className="text-[10px] text-slate-400">{car.manufacturer}</div>
          </div>
          <div>
            <div className="text-[9px] text-slate-500 uppercase">Circuit</div>
            <div className="text-cyan-300 font-semibold mt-0.5">{track.name}</div>
            <div className="text-[10px] text-slate-400">{track.location}</div>
          </div>
          <div>
            <div className="text-[9px] text-slate-500 uppercase">Event Setup</div>
            <div className="text-white font-semibold mt-0.5">{laps} {laps === 1 ? 'Lap' : 'Laps'}</div>
            <div className="text-[10px] text-slate-400 capitalize">
              {track.difficulty} · {track.timeOfDay}
            </div>
          </div>
        </div>

        {/* Visual staging bar (no fake gameplay claim) */}
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-[10px] font-mono text-slate-400 uppercase">
            <span>Pre-Race Setup Complete</span>
            <span className="text-cyan-300">Waiting for Race Engine Phase</span>
          </div>
          <div className="w-full h-1.5 bg-white/10 overflow-hidden">
            <div className="h-full w-3/4 bg-gradient-to-r from-cyan-400 to-amber-400" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onBackToPreview}
            className="h-11 flex items-center justify-center gap-2 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-display font-bold tracking-wider uppercase text-xs transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Race Preview
          </button>
          <button
            type="button"
            onClick={onBackToMenu}
            className="h-11 flex items-center justify-center gap-2 border border-white/25 hover:bg-white/10 text-white font-display font-semibold tracking-wider uppercase text-xs transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
