import { Camera, Map, Play, RotateCcw } from 'lucide-react';
import { CameraMode } from '../game/types';

interface PauseModalProps {
  trackName: string;
  cameraMode: CameraMode;
  onResume: () => void;
  onRestart: () => void;
  onCycleCamera: () => void;
  onChangeTrack: () => void;
}

export function PauseModal({
  trackName,
  cameraMode,
  onResume,
  onRestart,
  onCycleCamera,
  onChangeTrack,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[rgba(4,7,14,0.72)] p-4">
      <div className="w-full max-w-sm bg-[rgba(10,16,28,0.95)] border border-white/20 p-6 flex flex-col gap-5">
        <div>
          <div className="text-[10px] font-mono tracking-widest text-amber-400 uppercase">
            Race Paused
          </div>
          <h2 className="font-display italic font-bold text-2xl text-white mt-0.5 truncate">
            {trackName}
          </h2>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full h-11 flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold tracking-wider uppercase text-sm transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Resume Race
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full h-10 flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white font-display font-semibold tracking-wider uppercase text-xs transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Restart Race
          </button>

          <button
            type="button"
            onClick={onCycleCamera}
            className="w-full h-10 flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white font-display font-semibold tracking-wider uppercase text-xs transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            Camera: {cameraMode.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={onChangeTrack}
            className="w-full h-10 flex items-center justify-center gap-2 border border-white/20 hover:bg-white/10 text-slate-200 font-display font-semibold tracking-wider uppercase text-xs transition-colors cursor-pointer"
          >
            <Map className="w-4 h-4" />
            Change Track
          </button>
        </div>
      </div>
    </div>
  );
}
