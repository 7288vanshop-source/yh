import { MapPin, Route } from 'lucide-react';
import { TrackSpec } from '../game/types';

interface TrackCardProps {
  track: TrackSpec;
  lengthMeters: number;
  previewImageUrl: string | null;
  selected: boolean;
  onSelect: (id: string) => void;
}

const DIFF_COLORS: Record<TrackSpec['difficulty'], string> = {
  Easy: 'bg-emerald-500/90 text-slate-950',
  Medium: 'bg-sky-400/90 text-slate-950',
  Hard: 'bg-amber-400/90 text-slate-950',
  Extreme: 'bg-rose-500/90 text-white',
};

export function TrackCard({
  track,
  lengthMeters,
  previewImageUrl,
  selected,
  onSelect,
}: TrackCardProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(track.id)}
      className={`group shrink-0 w-[264px] sm:w-[288px] aspect-video relative overflow-hidden text-left transition-all duration-200 cursor-pointer border-2 ${
        selected
          ? 'border-cyan-400 shadow-[0_0_24px_rgba(34,211,238,0.4)] -translate-y-1'
          : 'border-white/15 hover:border-amber-400/70 hover:-translate-y-0.5'
      }`}
    >
      {/* Matching 16:9 Three.js Screenshot Background */}
      {previewImageUrl ? (
        <img
          src={previewImageUrl}
          alt={`${track.name} 3D environment preview`}
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          draggable={false}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(160deg, ${track.palette.skyTop} 0%, ${track.palette.skyBottom} 52%, ${track.palette.terrain} 100%)`,
          }}
        />
      )}

      {/* Dark Gradient Overlay for high-contrast legibility */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#05080f] via-[#05080f]/35 to-[#05080f]/25" />

      {/* Top Row: Difficulty & Time of Day */}
      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
        <span
          className={`text-[9px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 ${DIFF_COLORS[track.difficulty]}`}
        >
          {track.difficulty}
        </span>
        <span className="text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 bg-[rgba(5,8,15,0.72)] border border-white/15 text-slate-200">
          {track.biome} · {track.timeOfDay}
        </span>
      </div>

      {/* Bottom Info */}
      <div className="absolute bottom-2.5 left-3 right-3">
        <div
          className={`font-display italic font-bold text-base leading-tight truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
            selected ? 'text-cyan-300' : 'text-white'
          }`}
        >
          {track.name}
        </div>
        <div className="flex items-center justify-between gap-2 mt-1 text-[10px] font-mono text-slate-200/90">
          <span className="flex items-center gap-1 truncate">
            <MapPin className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="truncate">{track.location}</span>
          </span>
          <span className="flex items-center gap-1 shrink-0 tabular-nums text-cyan-200">
            <Route className="w-3 h-3 shrink-0" />
            {(lengthMeters / 1000).toFixed(2)}km
          </span>
        </div>
      </div>

      {/* Bottom Accent Selection Strip */}
      <div
        className="absolute bottom-0 left-0 right-0 h-1"
        style={{ backgroundColor: selected ? '#22d3ee' : track.palette.accent }}
      />
    </button>
  );
}
