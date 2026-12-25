import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { computeTrackSummary } from '../game/trackBuilder';
import { generateAllTrackPreviews, getCachedTrackPreview } from '../game/trackPreviewCapture';
import { TRACKS } from '../game/tracks';
import { TrackCard } from './TrackCard';
import { TrackMinimap } from './TrackMinimap';
import { TrackPreview3D } from './TrackPreview3D';

interface TrackSelectionProps {
  selectedTrackId: string;
  cameraSensitivity: number;
  onSelectTrack: (id: string) => void;
  onContinueToPreview: () => void;
}

export function TrackSelection({
  selectedTrackId,
  cameraSensitivity,
  onSelectTrack,
  onContinueToPreview,
}: TrackSelectionProps) {
  const stripRef = useRef<HTMLDivElement | null>(null);
  const [previews, setPreviews] = useState<Map<string, string>>(() => {
    const init = new Map<string, string>();
    for (const t of TRACKS) {
      const hit = getCachedTrackPreview(t.id);
      if (hit) init.set(t.id, hit);
    }
    return init;
  });

  useEffect(() => {
    let active = true;
    void generateAllTrackPreviews(TRACKS).then((map) => {
      if (active) setPreviews(new Map(map));
    });
    return () => {
      active = false;
    };
  }, []);

  const summaries = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeTrackSummary>>();
    for (const t of TRACKS) {
      map.set(t.id, computeTrackSummary(t));
    }
    return map;
  }, []);

  const selectedTrack = TRACKS.find((t) => t.id === selectedTrackId) ?? TRACKS[0];
  const selectedSummary = summaries.get(selectedTrack.id)!;

  const stepTrack = (dir: -1 | 1) => {
    const idx = TRACKS.findIndex((t) => t.id === selectedTrack.id);
    const nextIdx = (idx + dir + TRACKS.length) % TRACKS.length;
    onSelectTrack(TRACKS[nextIdx].id);
  };

  const scrollStrip = (delta: number) => {
    stripRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#060a12] animate-page-enter overflow-hidden">
      {/* Upper Live 3D Map Preview + Info Panel */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_320px] overflow-hidden">
        {/* Live 3D Environment Preview */}
        <section className="relative min-h-[220px] bg-[#080d16] overflow-hidden">
          <TrackPreview3D
            track={selectedTrack}
            cameraSensitivity={cameraSensitivity}
            className="w-full h-full"
          />

          <div className="pointer-events-none absolute top-4 left-5 right-5 flex items-start justify-between gap-4">
            <div className="bg-[rgba(6,10,18,0.72)] border-l-4 px-4 py-2.5" style={{ borderColor: selectedTrack.palette.accent }}>
              <div className="text-[10px] font-mono tracking-widest uppercase text-cyan-300">
                {selectedTrack.location} · {selectedTrack.biome}
              </div>
              <h1 className="font-display italic font-bold text-2xl sm:text-3xl text-white leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                {selectedTrack.name}
              </h1>
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-3 left-5 text-[10px] font-mono text-slate-300/80 uppercase tracking-wider bg-[rgba(6,10,18,0.55)] px-2 py-1">
            Live 3D Circuit · Drag to orbit
          </div>
        </section>

        {/* Track Information Panel + Accurate SVG Minimap */}
        <aside className="border-t lg:border-t-0 lg:border-l border-white/10 bg-[rgba(8,12,22,0.95)] p-4 flex flex-col justify-between gap-4 overflow-y-auto">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-center">
              <TrackMinimap
                summary={selectedSummary}
                accentColor={selectedTrack.palette.accent}
                trackName={selectedTrack.name}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-[11px] font-mono bg-white/[0.03] border border-white/10 p-3">
              <div>
                <div className="text-[9px] text-slate-500 uppercase">Length</div>
                <div className="text-white font-semibold tabular-nums">
                  {(selectedSummary.stats.lengthMeters / 1000).toFixed(2)} km
                </div>
              </div>
              <div>
                <div className="text-[9px] text-slate-500 uppercase">Difficulty</div>
                <div className="text-amber-300 font-semibold">{selectedTrack.difficulty}</div>
              </div>
              <div>
                <div className="text-[9px] text-slate-500 uppercase">Surface</div>
                <div className="text-white capitalize">
                  {selectedTrack.roadSurface.replace('-', ' ')}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-slate-500 uppercase">Time</div>
                <div className="text-cyan-300 capitalize">{selectedTrack.timeOfDay}</div>
              </div>
              <div>
                <div className="text-[9px] text-slate-500 uppercase">Elevation Gain</div>
                <div className="text-white tabular-nums">
                  {selectedSummary.stats.elevationGain} m
                </div>
              </div>
              <div>
                <div className="text-[9px] text-slate-500 uppercase">Road Width</div>
                <div className="text-white tabular-nums">{selectedTrack.roadWidth} m</div>
              </div>
              <div>
                <div className="text-[9px] text-slate-500 uppercase">Bridges</div>
                <div className="text-white tabular-nums">{selectedTrack.bridges.length}</div>
              </div>
              <div>
                <div className="text-[9px] text-slate-500 uppercase">Tunnels</div>
                <div className="text-white tabular-nums">{selectedTrack.tunnels.length}</div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onContinueToPreview}
            className="h-12 w-full flex items-center justify-center gap-2 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-display italic font-bold text-base tracking-wider uppercase transition-colors cursor-pointer"
          >
            <span>Continue</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </aside>
      </div>

      {/* BOTTOM: Horizontal Scrollable 10-Track Card Collection */}
      <div className="border-t border-white/15 bg-[rgba(5,9,17,0.97)] px-3 md:px-5 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            stepTrack(-1);
            scrollStrip(-300);
          }}
          aria-label="Previous Track"
          className="w-10 h-28 shrink-0 flex items-center justify-center bg-white/[0.05] hover:bg-cyan-400 hover:text-slate-950 border border-white/15 text-slate-200 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div ref={stripRef} className="flex-1 overflow-x-auto flex items-stretch gap-3 pb-1">
          {TRACKS.map((track) => (
            <TrackCard
              key={track.id}
              track={track}
              lengthMeters={summaries.get(track.id)?.stats.lengthMeters ?? 0}
              previewImageUrl={previews.get(track.id) ?? null}
              selected={track.id === selectedTrack.id}
              onSelect={onSelectTrack}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            stepTrack(1);
            scrollStrip(300);
          }}
          aria-label="Next Track"
          className="w-10 h-28 shrink-0 flex items-center justify-center bg-white/[0.05] hover:bg-cyan-400 hover:text-slate-950 border border-white/15 text-slate-200 transition-colors cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
