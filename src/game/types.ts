export type TrackBiome =
  | 'urban'
  | 'coastal'
  | 'desert'
  | 'alpine'
  | 'marina'
  | 'volcanic'
  | 'bay'
  | 'industrial'
  | 'savanna'
  | 'futuristic';

export type TimeOfDay = 'day' | 'morning' | 'sunset' | 'dusk' | 'night';

export type RoadSurface =
  | 'wet-asphalt'
  | 'asphalt'
  | 'frost-asphalt'
  | 'basalt'
  | 'dirt-packed'
  | 'composite';

export type TrackDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Extreme';

export interface Waypoint {
  x: number;
  y: number;
  z: number;
  bank?: number; // radians
}

export interface TrackSpan {
  start: number; // normalized 0..1 along circuit
  end: number;   // normalized 0..1 along circuit
}

export interface TrackPalette {
  skyTop: string;
  skyBottom: string;
  fog: string;
  terrain: string;
  road: string;
  shoulder: string;
  accent: string;
  secondaryAccent: string;
  sun: string;
  hemiSky: string;
  hemiGround: string;
  water?: string;
}

export interface TrackSpec {
  id: string;
  name: string;
  location: string;
  biome: TrackBiome;
  timeOfDay: TimeOfDay;
  roadSurface: RoadSurface;
  roadWidth: number;
  difficulty: TrackDifficulty;
  terrainHeight: number;
  fogDensity: number;
  lightIntensity: number;
  hasWater: boolean;
  waterLevel: number;
  palette: TrackPalette;
  waypoints: Waypoint[];
  bridges: TrackSpan[];
  tunnels: TrackSpan[];
  showBridges: boolean;
  showTunnels: boolean;
}

export interface MinimapPoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface BuiltTrackStats {
  lengthMeters: number;
  minElevation: number;
  maxElevation: number;
  elevationGain: number;
  waypointCount: number;
  bridgeCount: number;
  tunnelCount: number;
  samples: number;
}

export interface BuiltTrackSummary {
  minimapPoints: MinimapPoint[];
  startPoint: MinimapPoint;
  directionPoint: MinimapPoint;
  stats: BuiltTrackStats;
}

export type PageId = 'menu' | 'cars' | 'tracks' | 'preview' | 'loading';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  resolutionScale: 0.75 | 1 | 1.25;
  cameraSensitivity: number; // 0.5..2.0
  masterVolume: number; // 0..100 (stored for future use)
  sfxVolume: number; // 0..100 (stored for future use)
  musicVolume: number; // 0..100 (stored for future use)
}

export type AppScreen = 'SELECT' | 'RACING' | 'PAUSED' | 'RESULTS';

export type RacePhase = 'IDLE' | 'COUNTDOWN' | 'RACING' | 'FINISHED';

export type CameraMode = 'chase' | 'far' | 'hood';

export interface MinimapBlip {
  x: number;
  y: number;
  isPlayer: boolean;
  color: string;
}

export interface HudNotification {
  id: number;
  title: string;
  value: string;
  tone: 'cyan' | 'amber' | 'violet' | 'red' | 'emerald';
}

export interface HudSnapshot {
  phase: RacePhase;
  countdownValue: number;
  speedKmh: number;
  gear: number;
  nitro: number;
  nitroActive: boolean;
  nitroStage: 0 | 1 | 2 | 3;
  perfectWindowActive: boolean;
  perfectWindowProgress: number;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  raceTimeSec: number;
  isDrifting: boolean;
  driftMeters: number;
  isAirborne: boolean;
  airMeters: number;
  knockdowns: number;
  wrongWay: boolean;
  notifications: HudNotification[];
  blips: MinimapBlip[];
  cameraMode: CameraMode;
  muted: boolean;
  isTouchDevice: boolean;
}

export interface RaceResultsData {
  trackId: string;
  trackName: string;
  position: number;
  totalRacers: number;
  raceTimeSec: number;
  bestTimeSec: number;
  isNewBest: boolean;
  topSpeedKmh: number;
  driftMeters: number;
  airMeters: number;
  barrelRolls: number;
  knockdowns: number;
  standings: Array<{
    name: string;
    color: string;
    position: number;
    timeSec: number;
    isPlayer: boolean;
  }>;
}

