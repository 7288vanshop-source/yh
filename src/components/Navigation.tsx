import { ChevronLeft } from 'lucide-react';
import { PageId } from '../game/types';

interface NavigationProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  onBack: () => void;
  selectedCarName?: string;
  selectedTrackName?: string;
}

const STEPS: Array<{ id: PageId; label: string; short: string }> = [
  { id: 'menu', label: 'MAIN MENU', short: 'MENU' },
  { id: 'cars', label: 'CAR SELECT', short: 'CAR' },
  { id: 'tracks', label: 'TRACK SELECT', short: 'TRACK' },
  { id: 'preview', label: 'RACE PREVIEW', short: 'PREVIEW' },
];

export function Navigation({
  currentPage,
  onNavigate,
  onBack,
  selectedCarName,
  selectedTrackName,
}: NavigationProps) {
  const currentIdx = STEPS.findIndex((s) => s.id === currentPage);

  return (
    <header className="relative z-30 h-14 px-4 md:px-6 flex items-center justify-between gap-4 bg-[rgba(6,10,18,0.88)] border-b border-white/10">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go Back"
          className="h-9 px-3 flex items-center gap-1.5 border border-white/15 bg-white/[0.04] hover:bg-cyan-400 hover:text-slate-950 hover:border-cyan-400 text-xs font-display font-semibold tracking-wider uppercase text-slate-100 transition-colors cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Back</span>
        </button>
        <div className="font-display italic font-bold tracking-wider text-sm md:text-base text-white truncate">
          PROJECT <span className="text-cyan-400">VELOCITY</span>
        </div>
      </div>

      {/* Step Indicator */}
      <nav aria-label="Setup Progress" className="hidden md:flex items-center gap-1">
        {STEPS.map((step, i) => {
          const active = step.id === currentPage;
          const reached = i <= currentIdx;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onNavigate(step.id)}
              className={`px-3 py-1.5 text-[11px] font-mono tracking-wider transition-colors cursor-pointer border-b-2 ${
                active
                  ? 'border-cyan-400 text-cyan-300 bg-cyan-400/10'
                  : reached
                    ? 'border-white/30 text-slate-200 hover:text-white hover:bg-white/5'
                    : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
            >
              {String(i + 1).padStart(2, '0')} · {step.label}
            </button>
          );
        })}
      </nav>

      {/* Active Selection Summary */}
      <div className="hidden lg:flex items-center gap-3 text-[10px] font-mono text-slate-400 shrink-0">
        {selectedCarName && (
          <div className="truncate max-w-[140px]">
            <span className="text-slate-500">CAR: </span>
            <span className="text-slate-200">{selectedCarName}</span>
          </div>
        )}
        {selectedTrackName && (
          <div className="truncate max-w-[160px]">
            <span className="text-slate-500">TRACK: </span>
            <span className="text-amber-300">{selectedTrackName}</span>
          </div>
        )}
      </div>

      {/* Compact mobile step pill */}
      <div className="md:hidden text-[10px] font-mono text-cyan-300 tracking-wider shrink-0">
        {STEPS[Math.max(0, currentIdx)]?.short} ({Math.max(1, currentIdx + 1)}/4)
      </div>
    </header>
  );
}
