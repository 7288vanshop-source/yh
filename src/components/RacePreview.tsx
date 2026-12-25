import { Car, Flag, Home, Map as MapIcon, Play } from 'lucide-react';
import { useMemo } from 'react';
import { getCarById } from '../game/cars';
import { computeTrackSummary } from '../game/trackBuilder';
import { TRACKS } from '../game/tracks';
import { CarPreview3D } from './CarPreview3D';
import { TrackMinimap } from './TrackMinimap';
import { TrackPreview3D } from './TrackPreview3D';

interface RacePreviewProps {
  selectedCarId: string;
  selectedTrackId: string;
  laps: number;
  cameraSensitivity: number;
  onChangeLaps: (laps: number) => void;
  onChangeCar: () => void;
  onChangeTrack: () => void;
  onBackToMenu: () => void;
  onStartRace: () => void;
}

const LAP_OPTIONS = [1, 2, 3, 5];

export function RacePreview({
  selectedCarId,
  selectedTrackId,
  laps,
  cameraSensitivity,
  onChangeLaps,
  onChangeCar,
  onChangeTrack,
  onBackToMenu,
  onStartRace,
}: RacePreviewProps) {
  const car = getCarById(selectedCarId);
  const track = TRACKS.find((t) => t.id === selectedTrackId) ?? TRACKS[0];
  const summary = useMemo(() => computeTrackSummary(track), [track]);
  const totalDistanceKm = ((summary.stats.lengthMeters * laps) / 1000).toFixed(2);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#060a12] animate-page-enter overflow-y-auto lg:overflow-hidden">
      {/* Main Split Preview Content */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-4 p-4 md:p-5 overflow-hidden">
        {/* LEFT: Selected Vehicle Preview */}
        <section className="flex flex-col bg-[rgba(10,15,26,0.92)] border border-white/15 overflow-hidden min-h-[300px]">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono tracking-widest uppercase text-amber-400">
                Selected Vehicle · Class {car.classCode}
              </div>
              <h2 className="font-display italic font-bold text-xl text-white">
                {car.manufacturer} {car.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={onChangeCar}
              className="h-8 px-3 flex items-center gap-1.5 border border-white/20 hover:bg-amber-400 hover:text-slate-950 hover:border-amber-400 text-[11px] font-display font-semibold tracking-wider uppercase text-slate-200 transition-colors cursor-pointer shrink-0"
            >
              <Car className="w-3.5 h-3.5" />
              Change Car
            </button>
          </div>

          <div className="relative flex-1 min-h-[200px] bg-[#080d16]">
            <CarPreview3D
              car={car}
              cameraSensitivity={cameraSensitivity}
              showControls={false}
              className="w-full h-full"
            />
          </div>

          <div className="grid grid-cols-4 gap-2 p-3 border-t border-white/10 bg-white/[0.02] text-center font-mono">
            <div>
              <div className="text-[9px] text-slate-500 uppercase">Speed</div>
              <div className="text-sm font-bold text-amber-300 tabular-nums">
                {car.specs.topSpeedKmh}
              </div>
            </div>
            <div>
              <div className="text-[9px] text-slate-500 uppercase">0–100</div>
              <div className="text-sm font-bold text-cyan-300 tabular-nums">
                {car.specs.zeroToHundredSec}s
              </div>
            </div>
            <div>
              <div className="text-[9px] text-slate-500 uppercase">Power</div>
              <div className="text-sm font-bold text-white tabular-nums">{car.specs.powerKw}kW</div>
            </div>
            <div>
              <div className="text-[9px] text-slate-500 uppercase">Rank</div>
              <div className="text-sm font-bold text-emerald-300 tabular-nums">{car.rank}</div>
            </div>
          </div>
        </section>

        {/* RIGHT: Selected Track Preview + Minimap + Race Conditions */}
        <section className="flex flex-col bg-[rgba(10,15,26,0.92)] border border-white/15 overflow-hidden min-h-[300px]">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-mono tracking-widest uppercase text-cyan-400">
                Selected Circuit · {track.location}
              </div>
              <h2 className="font-display italic font-bold text-xl text-white truncate">
                {track.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={onChangeTrack}
              className="h-8 px-3 flex items-center gap-1.5 border border-white/20 hover:bg-cyan-400 hover:text-slate-950 hover:border-cyan-400 text-[11px] font-display font-semibold tracking-wider uppercase text-slate-200 transition-colors cursor-pointer shrink-0"
            >
              <MapIcon className="w-3.5 h-3.5" />
              Change Track
            </button>
          </div>

          <div className="relative flex-1 min-h-[200px] bg-[#080d16]">
            <TrackPreview3D
              track={track}
              cameraSensitivity={cameraSensitivity}
              className="w-full h-full"
            />
            <div className="absolute bottom-3 right-3 z-10 pointer-events-none">
              <TrackMinimap
                summary={summary}
                accentColor={track.palette.accent}
                trackName={track.name}
                compact
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 border-t border-white/10 bg-white/[0.02] text-center font-mono">
            <div>
              <div className="text-[9px] text-slate-500 uppercase">Difficulty</div>
              <div className="text-xs font-bold text-amber-300 mt-0.5">{track.difficulty}</div>
            </div>
            <div>
              <div className="text-[9px] text-slate-500 uppercase">Lap Length</div>
              <div className="text-xs font-bold text-white mt-0.5 tabular-nums">
                {(summary.stats.lengthMeters / 1000).toFixed(2)} km
              </div>
            </div>
            <div>
              <div className="text-[9px] text-slate-500 uppercase">Total Dist</div>
              <div className="text-xs font-bold text-cyan-300 mt-0.5 tabular-nums">
                {totalDistanceKm} km
              </div>
            </div>
            <div>
              <div className="text-[9px] text-slate-500 uppercase">Surface</div>
              <div className="text-xs font-bold text-white mt-0.5 capitalize truncate">
                {track.roadSurface.replace('-', ' ')}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="text-[9px] text-slate-500 uppercase">Time</div>
              <div className="text-xs font-bold text-white mt-0.5 capitalize">{track.timeOfDay}</div>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Launch Bar */}
      <div className="border-t border-white/15 bg-[rgba(5,9,17,0.97)] px-4 md:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBackToMenu}
            className="h-10 px-4 flex items-center gap-1.5 border border-white/20 hover:bg-white/10 text-slate-200 font-display font-semibold tracking-wider uppercase text-xs transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            Back to Menu
          </button>

          {/* Number of Laps Selector */}
          <div className="flex items-center gap-2 pl-2 border-l border-white/15">
            <Flag className="w-4 h-4 text-cyan-400" />
            <span className="text-[11px] font-mono uppercase text-slate-400">Laps</span>
            <div className="flex border border-white/20">
              {LAP_OPTIONS.map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onChangeLaps(count)}
                  className={`w-9 h-8 text-xs font-mono font-bold transition-colors cursor-pointer ${
                    laps === count
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onStartRace}
          className="h-12 px-8 flex items-center justify-center gap-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display italic font-bold text-lg tracking-wider uppercase transition-colors cursor-pointer border-2 border-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.28)]"
        >
          <Play className="w-5 h-5 fill-current" />
          Start Race
        </button>
      </div>
    </div>
  );
}
