import { CarEntry } from '../game/carTypes';

interface CarCardProps {
  car: CarEntry;
  selected: boolean;
  onSelect: (id: string) => void;
  variant?: 'horizontal' | 'vertical';
}

export function CarSilhouetteSvg({ car, className = 'w-full h-11' }: { car: CarEntry; className?: string }) {
  const { bodyStyle, primaryColor, secondaryColor, accentColor } = car.visual;
  const wingPath =
    bodyStyle === 'proto'
      ? 'M 10,20 L 22,20 L 24,28 L 10,28 Z'
      : bodyStyle === 'gt' || bodyStyle === 'hyper'
        ? 'M 10,23 L 24,23 L 24,30 L 16,30 Z'
        : 'M 12,26 L 22,26 L 22,31 L 14,31 Z';

  return (
    <svg viewBox="0 0 120 46" className={className} aria-hidden="true">
      {/* Ground shadow */}
      <ellipse cx="60" cy="40" rx="48" ry="3.2" fill="rgba(0,0,0,0.65)" />
      {/* Rear wing */}
      <path d={wingPath} fill={secondaryColor} stroke={accentColor} strokeWidth="0.9" />
      {/* Main body silhouette */}
      <path
        d={
          bodyStyle === 'proto'
            ? 'M 12,35 L 14,26 Q 28,22 44,17 Q 60,13 78,20 Q 98,25 110,30 L 111,35 Z'
            : bodyStyle === 'hyper'
              ? 'M 12,35 L 14,25 Q 32,20 48,15 Q 64,13 80,21 Q 100,25 110,31 L 110,35 Z'
              : bodyStyle === 'wedge'
                ? 'M 13,35 L 14,25 L 40,21 L 58,15 L 82,22 L 109,30 L 109,35 Z'
                : 'M 13,35 L 15,24 Q 30,22 46,16 Q 66,14 82,22 Q 100,25 109,30 L 109,35 Z'
        }
        fill={primaryColor}
        stroke={secondaryColor}
        strokeWidth="1.2"
      />
      {/* Racing stripe accent */}
      <path d="M 16,31 L 106,31" stroke={accentColor} strokeWidth="2" strokeLinecap="round" opacity="0.9" />
      {/* Glass canopy */}
      <path d="M 42,22 Q 56,15 74,21 L 78,24 L 40,24 Z" fill="#0a1628" opacity="0.92" />
      {/* Headlight glow */}
      <path d="M 98,29 L 108,30.5" stroke="#e0f2fe" strokeWidth="2.1" strokeLinecap="round" />
      {/* Wheels */}
      <circle cx="31" cy="35" r="7.2" fill="#0f172a" stroke="#64748b" strokeWidth="1.6" />
      <circle cx="31" cy="35" r="3.4" fill="none" stroke={accentColor} strokeWidth="1.2" />
      <circle cx="88" cy="35" r="7.2" fill="#0f172a" stroke="#64748b" strokeWidth="1.6" />
      <circle cx="88" cy="35" r="3.4" fill="none" stroke={accentColor} strokeWidth="1.2" />
    </svg>
  );
}

export function CarCard({ car, selected, onSelect, variant = 'horizontal' }: CarCardProps) {
  if (variant === 'vertical') {
    return (
      <button
        type="button"
        onClick={() => onSelect(car.id)}
        className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-all cursor-pointer border-l-4 ${
          selected
            ? 'bg-amber-400/20 border-amber-400 text-white'
            : 'bg-white/[0.02] border-transparent hover:bg-white/[0.07] text-slate-200'
        }`}
      >
        <div className="w-16 shrink-0">
          <CarSilhouetteSvg car={car} className="w-full h-8" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-bold text-sm truncate">{car.name}</span>
            <span
              className={`text-[9px] font-mono font-bold px-1.5 py-0.5 shrink-0 ${
                selected ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-cyan-300'
              }`}
            >
              {car.classCode}
            </span>
          </div>
          <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
            {car.manufacturer} · {car.category}
          </div>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(car.id)}
      className={`shrink-0 w-[168px] p-2.5 text-left transition-all cursor-pointer border flex flex-col gap-1.5 ${
        selected
          ? 'bg-amber-400/15 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.25)] -translate-y-0.5'
          : 'bg-[rgba(12,18,30,0.86)] border-white/15 hover:border-cyan-400/60 hover:bg-[rgba(18,26,42,0.92)]'
      }`}
    >
      <div className="flex items-center justify-between gap-1 text-[9px] font-mono">
        <span className="text-slate-400 uppercase truncate">{car.category}</span>
        <span
          className={`px-1 py-0.5 font-bold ${
            selected ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-cyan-300'
          }`}
        >
          {car.classCode} {car.rank}
        </span>
      </div>
      <div className="bg-[rgba(4,7,14,0.65)] border border-white/[0.06] px-1 py-1">
        <CarSilhouetteSvg car={car} className="w-full h-10" />
      </div>
      <div className="font-display font-bold text-xs text-white truncate">{car.name}</div>
    </button>
  );
}
