import { BuiltTrackSummary, MinimapBlip } from '../game/types';

interface TrackMinimapProps {
  summary: BuiltTrackSummary;
  accentColor: string;
  trackName: string;
  blips?: MinimapBlip[];
  compact?: boolean;
}

export function TrackMinimap({
  summary,
  accentColor,
  trackName,
  blips,
  compact = false,
}: TrackMinimapProps) {
  const { minimapPoints, startPoint, directionPoint } = summary;
  const pts = minimapPoints
    .map((p) => `${(p.x * 160).toFixed(1)},${(p.y * 160).toFixed(1)}`)
    .join(' ');

  const sx = startPoint.x * 160;
  const sy = startPoint.y * 160;
  const dx = directionPoint.x * 160 - sx;
  const dy = directionPoint.y * 160 - sy;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

  const sizeClass = compact ? 'w-[126px] h-[126px]' : 'w-[164px] h-[164px]';

  return (
    <div
      className={
        compact
          ? 'bg-[rgba(6,10,18,0.62)] border border-white/15 p-2 flex flex-col gap-1'
          : 'bg-[rgba(8,13,22,0.88)] border border-white/15 p-3 w-[190px] flex flex-col gap-2'
      }
    >
      {!compact && (
        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 tracking-wider">
          <span>CIRCUIT MAP</span>
          <span>520 PTS</span>
        </div>
      )}

      <div className={`${sizeClass} bg-[rgba(4,7,14,0.72)] border border-white/10`}>
        <svg
          viewBox="0 0 160 160"
          className="w-full h-full"
          role="img"
          aria-label={`2D minimap of ${trackName}`}
        >
          <polygon
            points={pts}
            fill="none"
            stroke="rgba(148,163,184,0.34)"
            strokeWidth="7.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <polygon
            points={pts}
            fill="none"
            stroke={accentColor}
            strokeWidth="2.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle cx={sx} cy={sy} r="4.8" fill="#10b981" stroke="#f8fafc" strokeWidth="1.4" />
          <g transform={`translate(${directionPoint.x * 160}, ${directionPoint.y * 160}) rotate(${angleDeg})`}>
            <polygon points="7,0 -4,-4.5 -2,0 -4,4.5" fill="#f8fafc" />
          </g>
          {blips &&
            blips
              .filter((b) => !b.isPlayer)
              .map((b, i) => (
                <circle
                  key={`ai-${i}`}
                  cx={b.x * 160}
                  cy={b.y * 160}
                  r="4.2"
                  fill={b.color}
                  stroke="#0f172a"
                  strokeWidth="1.2"
                />
              ))}
          {blips &&
            blips
              .filter((b) => b.isPlayer)
              .map((b, i) => (
                <circle
                  key={`pl-${i}`}
                  cx={b.x * 160}
                  cy={b.y * 160}
                  r="6"
                  fill="#fbbf24"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              ))}
        </svg>
      </div>

      {!compact && (
        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
            Start
          </span>
          <span className="flex items-center gap-1">
            <span className="text-slate-200">▸</span>
            Direction
          </span>
        </div>
      )}
    </div>
  );
}
