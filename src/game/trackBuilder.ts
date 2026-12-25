import * as THREE from 'three';
import {
  createBuildingTexture,
  createCurbTexture,
  createRoadRoughnessTexture,
  createRoadTexture,
  createSkyDomeTexture,
  createStartFinishTexture,
  createTerrainGridTexture,
} from './textures';
import { BuiltTrackStats, BuiltTrackSummary, MinimapPoint, TrackSpan, TrackSpec } from './types';

export const TRACK_SAMPLES = 520;

export interface TrackFrame {
  t: number;
  s: number;
  pos: THREE.Vector3;
  tan: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  bank: number;
  curvature: number;
  isBridge: boolean;
  isTunnel: boolean;
}

export type RampKind = 'flat' | 'barrel_left' | 'barrel_right';

export interface RampInstance {
  id: number;
  s: number;
  lateral: number;
  halfWidth: number;
  length: number;
  kind: RampKind;
  launchVy: number;
}

export interface BottleInstance {
  id: number;
  s: number;
  lateral: number;
  kind: 'small' | 'large';
  nitroAmount: number;
  basePos: THREE.Vector3;
  mesh: THREE.Group;
  collected: boolean;
  respawnTimer: number;
}

export interface BuiltTrackResult {
  group: THREE.Group;
  skyMesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  frames: TrackFrame[];
  totalLength: number;
  roadWidth: number;
  bounds: THREE.Box3;
  center: THREE.Vector3;
  summary: BuiltTrackSummary;
  ramps: RampInstance[];
  bottles: BottleInstance[];
  wrapS: (s: number) => number;
  sampleFrame: (
    s: number,
    outPos?: THREE.Vector3,
    outTan?: THREE.Vector3,
    outRight?: THREE.Vector3,
    outUp?: THREE.Vector3
  ) => TrackFrame;
  worldToMinimap: (pos: THREE.Vector3) => MinimapPoint;
  updateInteractables: (dt: number, elapsed: number) => void;
  resetInteractables: () => void;
  dispose: () => void;
}

function isInSpans(tNorm: number, spans: TrackSpan[]): boolean {
  for (const s of spans) {
    if (s.start <= s.end) {
      if (tNorm >= s.start && tNorm <= s.end) return true;
    } else {
      if (tNorm >= s.start || tNorm <= s.end) return true;
    }
  }
  return false;
}

function createRampTexture(kind: RampKind): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const isBarrel = kind !== 'flat';
  const accent = isBarrel ? '#f59e0b' : '#38bdf8';
  const accentGlow = isBarrel ? '#fbbf24' : '#7dd3fc';

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle side hazard stripes
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(242, 0, 14, 512);

  // Glowing directional chevrons pointing toward -Z / top of ramp
  ctx.strokeStyle = accentGlow;
  ctx.lineWidth = 20;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let y = 70; y < 500; y += 92) {
    ctx.globalAlpha = 0.45 + ((500 - y) / 460) * 0.55;
    ctx.beginPath();
    if (kind === 'barrel_left') {
      ctx.moveTo(52, y + 48);
      ctx.lineTo(118, y - 10);
      ctx.lineTo(204, y + 12);
    } else if (kind === 'barrel_right') {
      ctx.moveTo(204, y + 48);
      ctx.lineTo(138, y - 10);
      ctx.lineTo(52, y + 12);
    } else {
      ctx.moveTo(46, y + 42);
      ctx.lineTo(128, y - 16);
      ctx.lineTo(210, y + 42);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronSignTexture(accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0a0f1c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 18;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(36, 22);
  ctx.lineTo(92, 64);
  ctx.lineTo(36, 106);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRampMesh(
  width: number,
  length: number,
  height: number,
  kind: RampKind,
  tex: THREE.CanvasTexture,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): THREE.Mesh {
  const hw = width * 0.5;
  const hl = length * 0.5;
  const isBarrelL = kind === 'barrel_left';
  const isBarrelR = kind === 'barrel_right';

  // Curved wedge ramp facing -Z (front low edge at +hl, raised launch lip at -hl)
  const hLeft = isBarrelL ? height * 1.35 : isBarrelR ? height * 0.25 : height;
  const hRight = isBarrelR ? height * 1.35 : isBarrelL ? height * 0.25 : height;

  const segs = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Top deck strip
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const z = hl - f * length;
    const curveF = f * f;
    positions.push(-hw, hLeft * curveF, z);
    uvs.push(0, f);
    positions.push(hw, hRight * curveF, z);
    uvs.push(1, f);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  // Solid base skirts (back vertical face + left/right triangular sides)
  const baseStart = positions.length / 3;
  // Back face at z = -hl
  positions.push(-hw, 0, -hl, hw, 0, -hl, hw, hRight, -hl, -hw, hLeft, -hl);
  uvs.push(0, 0, 1, 0, 1, 0.2, 0, 0.2);
  indices.push(baseStart, baseStart + 1, baseStart + 2, baseStart, baseStart + 2, baseStart + 3);

  // Left side
  const lStart = positions.length / 3;
  positions.push(-hw, 0, hl, -hw, 0, -hl, -hw, hLeft, -hl);
  uvs.push(0, 0, 1, 0, 1, 0.2);
  indices.push(lStart, lStart + 2, lStart + 1);

  // Right side
  const rStart = positions.length / 3;
  positions.push(hw, 0, hl, hw, 0, -hl, hw, hRight, -hl);
  uvs.push(0, 0, 1, 0, 1, 0.2);
  indices.push(rStart, rStart + 1, rStart + 2);

  const geo = trackGeo(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.72,
      roughness: 0.35,
      metalness: 0.55,
      side: THREE.DoubleSide,
    })
  );
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function computeTrackSummary(track: TrackSpec): BuiltTrackSummary {
  const pts = track.waypoints.map((w) => new THREE.Vector3(w.x, w.y, w.z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
  const lengthMeters = Math.round(curve.getLength());

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let elevationGain = 0;
  let prevY = curve.getPointAt(0).y;

  const raw: THREE.Vector3[] = [];
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const p = curve.getPointAt(i / TRACK_SAMPLES);
    raw.push(p);
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    const dy = p.y - prevY;
    if (dy > 0) elevationGain += dy;
    prevY = p.y;
  }

  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const span = Math.max(spanX, spanZ) * 1.18;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  const toMini = (p: THREE.Vector3): MinimapPoint => ({
    x: 0.5 + (p.x - cx) / span,
    y: 0.5 + (p.z - cz) / span,
  });

  const minimapPoints: MinimapPoint[] = [];
  for (let i = 0; i < raw.length; i += 4) {
    minimapPoints.push(toMini(raw[i]));
  }

  const stats: BuiltTrackStats = {
    lengthMeters,
    minElevation: Math.round(minY),
    maxElevation: Math.round(maxY),
    elevationGain: Math.round(elevationGain),
    waypointCount: track.waypoints.length,
    bridgeCount: track.bridges.length,
    tunnelCount: track.tunnels.length,
    samples: TRACK_SAMPLES,
  };

  return {
    minimapPoints,
    startPoint: toMini(raw[0]),
    directionPoint: toMini(raw[16 % raw.length]),
    stats,
  };
}

export function buildTrackScene(track: TrackSpec, maxAniso: number): BuiltTrackResult {
  const group = new THREE.Group();
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];
  const texturesToDispose: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materialsToDispose.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texturesToDispose.push(t);
    return t;
  };

  // EXACT requested curve construction and sample count
  const points = track.waypoints.map((w) => new THREE.Vector3(w.x, w.y, w.z));
  const curve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.45);
  const totalLength = curve.getLength();

  const worldUp = new THREE.Vector3(0, 1, 0);
  const frames: TrackFrame[] = [];

  const bounds = new THREE.Box3();
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let elevationGain = 0;
  let prevY = curve.getPointAt(0).y;
  const wpBanks = track.waypoints.map((w) => w.bank ?? 0);

  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const t = i / TRACK_SAMPLES;
    const s = t * totalLength;
    const pos = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const baseRight = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
    if (baseRight.lengthSq() < 0.001) baseRight.set(1, 0, 0);

    const fIdx = t * wpBanks.length;
    const iA = Math.floor(fIdx) % wpBanks.length;
    const iB = (iA + 1) % wpBanks.length;
    const frac = fIdx - Math.floor(fIdx);
    const bank = THREE.MathUtils.lerp(wpBanks[iA], wpBanks[iB], frac * frac * (3 - 2 * frac));

    const right = baseRight.clone().applyAxisAngle(tan, bank).normalize();
    const up = new THREE.Vector3().crossVectors(right, tan).normalize();

    bounds.expandByPoint(pos);
    if (pos.x < minX) minX = pos.x;
    if (pos.x > maxX) maxX = pos.x;
    if (pos.z < minZ) minZ = pos.z;
    if (pos.z > maxZ) maxZ = pos.z;
    if (pos.y < minY) minY = pos.y;
    if (pos.y > maxY) maxY = pos.y;
    if (pos.y > prevY) elevationGain += pos.y - prevY;
    prevY = pos.y;

    frames.push({
      t,
      s,
      pos,
      tan,
      right,
      up,
      bank,
      curvature: 0,
      isBridge: track.showBridges && isInSpans(t, track.bridges),
      isTunnel: track.showTunnels && isInSpans(t, track.tunnels),
    });
  }

  // Signed horizontal curvature at each sample (positive = right turn, negative = left turn)
  const tmpCross = new THREE.Vector3();
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const prev = frames[(i - 2 + TRACK_SAMPLES) % TRACK_SAMPLES].tan;
    const next = frames[(i + 2) % TRACK_SAMPLES].tan;
    tmpCross.crossVectors(prev, next);
    frames[i].curvature = -tmpCross.y;
  }

  const center = bounds.getCenter(new THREE.Vector3());
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const miniSpan = Math.max(spanX, spanZ) * 1.18;
  const miniCx = (minX + maxX) * 0.5;
  const miniCz = (minZ + maxZ) * 0.5;

  const worldToMinimap = (pos: THREE.Vector3): MinimapPoint => ({
    x: 0.5 + (pos.x - miniCx) / miniSpan,
    y: 0.5 + (pos.z - miniCz) / miniSpan,
  });

  const wrapS = (s: number): number => {
    const m = s % totalLength;
    return m < 0 ? m + totalLength : m;
  };

  const sampleFrame = (
    s: number,
    outPos?: THREE.Vector3,
    outTan?: THREE.Vector3,
    outRight?: THREE.Vector3,
    outUp?: THREE.Vector3
  ): TrackFrame => {
    const ws = wrapS(s);
    const f = (ws / totalLength) * TRACK_SAMPLES;
    const i0 = Math.floor(f) % TRACK_SAMPLES;
    const i1 = (i0 + 1) % TRACK_SAMPLES;
    const alpha = f - Math.floor(f);
    const a = frames[i0];
    const b = frames[i1];
    if (outPos) outPos.lerpVectors(a.pos, b.pos, alpha);
    if (outTan) outTan.lerpVectors(a.tan, b.tan, alpha).normalize();
    if (outRight) outRight.lerpVectors(a.right, b.right, alpha).normalize();
    if (outUp) outUp.lerpVectors(a.up, b.up, alpha).normalize();
    return a;
  };

  // --- 1. Sky Dome + Sun / Moon ---
  const skyTex = trackTex(createSkyDomeTexture(track.palette, track.timeOfDay));
  const skyMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(1200, 32, 20)),
    trackMat(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }))
  );
  skyMesh.position.set(center.x, 0, center.z);
  group.add(skyMesh);

  const celestDist = 680;
  const celestHeight =
    track.timeOfDay === 'day' ? 320 : track.timeOfDay === 'morning' ? 210 : track.timeOfDay === 'night' ? 260 : 120;
  const celestMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(track.timeOfDay === 'night' ? 22 : 34, 20, 16)),
    trackMat(new THREE.MeshBasicMaterial({ color: track.palette.sun, fog: false }))
  );
  celestMesh.position.set(center.x - celestDist * 0.6, celestHeight, center.z - celestDist * 0.72);
  group.add(celestMesh);

  // --- 2. Terrain & Optional Water ---
  const terrainTex = trackTex(createTerrainGridTexture(track.palette.terrain, maxAniso));
  const terrain = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2600, 2600, 1, 1)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: terrainTex,
        roughness: 0.92,
        metalness: track.biome === 'futuristic' ? 0.32 : 0.05,
      })
    )
  );
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.set(center.x, track.terrainHeight, center.z);
  terrain.receiveShadow = true;
  group.add(terrain);

  if (track.hasWater && track.palette.water) {
    const isLava = track.biome === 'volcanic';
    const water = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2400, 2400)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(track.palette.water),
          emissive: isLava ? new THREE.Color(track.palette.water) : new THREE.Color(0x000000),
          emissiveIntensity: isLava ? 0.95 : 0,
          roughness: isLava ? 0.45 : 0.14,
          metalness: isLava ? 0.1 : 0.45,
          transparent: !isLava,
          opacity: isLava ? 1 : 0.88,
        })
      )
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(center.x, track.waterLevel, center.z);
    water.receiveShadow = true;
    group.add(water);
  }

  // --- 3. Continuous Closed Road Ribbon + Shoulders + Curbs + Guardrails ---
  const hw = track.roadWidth * 0.5;
  const shoulderW = 2.4;
  const curbW = 0.85;
  const railH = 1.1;
  const deckDepth = 1.5;

  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUv: number[] = [];
  const roadIdx: number[] = [];

  const shPos: number[] = [];
  const shNorm: number[] = [];
  const shIdx: number[] = [];

  const curbPos: number[] = [];
  const curbNorm: number[] = [];
  const curbUv: number[] = [];
  const curbIdx: number[] = [];

  const railPos: number[] = [];
  const railNorm: number[] = [];
  const railIdx: number[] = [];

  const deckPos: number[] = [];
  const deckNorm: number[] = [];
  const deckIdx: number[] = [];

  const glowPos: number[] = [];
  const glowIdx: number[] = [];

  const uvScale = totalLength / 18;
  for (let i = 0; i <= TRACK_SAMPLES; i++) {
    const f = frames[i % TRACK_SAMPLES];
    const v = (i / TRACK_SAMPLES) * uvScale;

    const rL = f.pos.clone().addScaledVector(f.right, -hw);
    const rR = f.pos.clone().addScaledVector(f.right, hw);
    roadPos.push(rL.x, rL.y, rL.z, rR.x, rR.y, rR.z);
    roadNorm.push(f.up.x, f.up.y, f.up.z, f.up.x, f.up.y, f.up.z);
    roadUv.push(0, v, 1, v);

    const cL1 = f.pos.clone().addScaledVector(f.right, -(hw + curbW)).addScaledVector(f.up, 0.04);
    const cL2 = rL.clone().addScaledVector(f.up, 0.04);
    const cR1 = rR.clone().addScaledVector(f.up, 0.04);
    const cR2 = f.pos.clone().addScaledVector(f.right, hw + curbW).addScaledVector(f.up, 0.04);
    curbPos.push(cL1.x, cL1.y, cL1.z, cL2.x, cL2.y, cL2.z, cR1.x, cR1.y, cR1.z, cR2.x, cR2.y, cR2.z);
    curbNorm.push(
      f.up.x, f.up.y, f.up.z, f.up.x, f.up.y, f.up.z,
      f.up.x, f.up.y, f.up.z, f.up.x, f.up.y, f.up.z
    );
    curbUv.push(0, v * 2.2, 1, v * 2.2, 0, v * 2.2, 1, v * 2.2);

    const sL1 = f.pos.clone().addScaledVector(f.right, -(hw + curbW + shoulderW)).addScaledVector(f.up, -0.02);
    const sL2 = f.pos.clone().addScaledVector(f.right, -(hw + curbW)).addScaledVector(f.up, -0.02);
    const sR1 = f.pos.clone().addScaledVector(f.right, hw + curbW).addScaledVector(f.up, -0.02);
    const sR2 = f.pos.clone().addScaledVector(f.right, hw + curbW + shoulderW).addScaledVector(f.up, -0.02);
    shPos.push(sL1.x, sL1.y, sL1.z, sL2.x, sL2.y, sL2.z, sR1.x, sR1.y, sR1.z, sR2.x, sR2.y, sR2.z);
    shNorm.push(
      f.up.x, f.up.y, f.up.z, f.up.x, f.up.y, f.up.z,
      f.up.x, f.up.y, f.up.z, f.up.x, f.up.y, f.up.z
    );

    const gLTop = sL1.clone().addScaledVector(f.up, railH).addScaledVector(f.right, -0.2);
    const gRTop = sR2.clone().addScaledVector(f.up, railH).addScaledVector(f.right, 0.2);
    railPos.push(sL1.x, sL1.y, sL1.z, gLTop.x, gLTop.y, gLTop.z, sR2.x, sR2.y, sR2.z, gRTop.x, gRTop.y, gRTop.z);
    railNorm.push(
      f.right.x, f.right.y, f.right.z, f.right.x, f.right.y, f.right.z,
      -f.right.x, -f.right.y, -f.right.z, -f.right.x, -f.right.y, -f.right.z
    );

    const aL1 = gLTop.clone().addScaledVector(f.up, 0.04).addScaledVector(f.right, -0.15);
    const aL2 = gLTop.clone().addScaledVector(f.up, 0.04).addScaledVector(f.right, 0.15);
    const aR1 = gRTop.clone().addScaledVector(f.up, 0.04).addScaledVector(f.right, -0.15);
    const aR2 = gRTop.clone().addScaledVector(f.up, 0.04).addScaledVector(f.right, 0.15);
    glowPos.push(aL1.x, aL1.y, aL1.z, aL2.x, aL2.y, aL2.z, aR1.x, aR1.y, aR1.z, aR2.x, aR2.y, aR2.z);

    const dL = sL1.clone().addScaledVector(f.up, -deckDepth);
    const dR = sR2.clone().addScaledVector(f.up, -deckDepth);
    deckPos.push(sL1.x, sL1.y, sL1.z, dL.x, dL.y, dL.z, sR2.x, sR2.y, sR2.z, dR.x, dR.y, dR.z);
    deckNorm.push(
      -f.right.x, -f.right.y, -f.right.z, -f.right.x, -f.right.y, -f.right.z,
      f.right.x, f.right.y, f.right.z, f.right.x, f.right.y, f.right.z
    );

    if (i < TRACK_SAMPLES) {
      const a = i * 2;
      roadIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);

      const q = i * 4;
      curbIdx.push(q, q + 1, q + 4, q + 1, q + 5, q + 4, q + 2, q + 3, q + 6, q + 3, q + 7, q + 6);
      shIdx.push(q, q + 1, q + 4, q + 1, q + 5, q + 4, q + 2, q + 3, q + 6, q + 3, q + 7, q + 6);
      railIdx.push(q, q + 4, q + 1, q + 1, q + 4, q + 5, q + 2, q + 3, q + 6, q + 3, q + 7, q + 6);
      glowIdx.push(q, q + 1, q + 4, q + 1, q + 5, q + 4, q + 2, q + 3, q + 6, q + 3, q + 7, q + 6);
      deckIdx.push(q, q + 1, q + 4, q + 1, q + 5, q + 4, q + 2, q + 6, q + 3, q + 3, q + 6, q + 7);
    }
  }

  const roadTex = trackTex(createRoadTexture(track.palette, track.roadSurface, maxAniso));
  const roadRough = trackTex(createRoadRoughnessTexture(track.roadSurface, maxAniso));
  const roadGeo = trackGeo(new THREE.BufferGeometry());
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNorm, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeo.setIndex(roadIdx);
  const roadMesh = new THREE.Mesh(
    roadGeo,
    trackMat(
      new THREE.MeshStandardMaterial({
        map: roadTex,
        roughnessMap: roadRough,
        roughness: 0.9,
        metalness: track.roadSurface === 'wet-asphalt' || track.roadSurface === 'composite' ? 0.35 : 0.1,
      })
    )
  );
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  const curbTex = trackTex(createCurbTexture(track.palette.accent, '#e2e8f0', maxAniso));
  const curbGeo = trackGeo(new THREE.BufferGeometry());
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
  curbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(curbNorm, 3));
  curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUv, 2));
  curbGeo.setIndex(curbIdx);
  const curbMesh = new THREE.Mesh(
    curbGeo,
    trackMat(new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.65, metalness: 0.12 }))
  );
  curbMesh.receiveShadow = true;
  group.add(curbMesh);

  const shGeo = trackGeo(new THREE.BufferGeometry());
  shGeo.setAttribute('position', new THREE.Float32BufferAttribute(shPos, 3));
  shGeo.setAttribute('normal', new THREE.Float32BufferAttribute(shNorm, 3));
  shGeo.setIndex(shIdx);
  group.add(
    new THREE.Mesh(
      shGeo,
      trackMat(new THREE.MeshStandardMaterial({ color: track.palette.shoulder, roughness: 0.85, metalness: 0.08 }))
    )
  );

  const railGeo = trackGeo(new THREE.BufferGeometry());
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setAttribute('normal', new THREE.Float32BufferAttribute(railNorm, 3));
  railGeo.setIndex(railIdx);
  group.add(
    new THREE.Mesh(
      railGeo,
      trackMat(
        new THREE.MeshStandardMaterial({
          color: track.timeOfDay === 'night' ? '#334155' : '#cbd5e1',
          roughness: 0.55,
          metalness: 0.35,
          side: THREE.DoubleSide,
        })
      )
    )
  );

  const glowGeo = trackGeo(new THREE.BufferGeometry());
  glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(glowPos, 3));
  glowGeo.setIndex(glowIdx);
  group.add(
    new THREE.Mesh(
      glowGeo,
      trackMat(new THREE.MeshBasicMaterial({ color: track.palette.accent, side: THREE.DoubleSide }))
    )
  );

  const deckGeo = trackGeo(new THREE.BufferGeometry());
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPos, 3));
  deckGeo.setAttribute('normal', new THREE.Float32BufferAttribute(deckNorm, 3));
  deckGeo.setIndex(deckIdx);
  group.add(
    new THREE.Mesh(
      deckGeo,
      trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.82, metalness: 0.28 }))
    )
  );

  // --- 4. Start / Finish Line & Gantry ---
  const sfFrame = frames[0];
  const sfBasis = new THREE.Matrix4().makeBasis(sfFrame.right, sfFrame.up, sfFrame.tan.clone().negate());
  const sfGroup = new THREE.Group();
  sfGroup.position.copy(sfFrame.pos);
  sfGroup.quaternion.setFromRotationMatrix(sfBasis);

  const sfTex = trackTex(createStartFinishTexture(track.palette.accent, maxAniso));
  const sfLine = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(track.roadWidth - 0.5, 4.2)),
    trackMat(new THREE.MeshBasicMaterial({ map: sfTex, polygonOffset: true, polygonOffsetFactor: -2 }))
  );
  sfLine.rotation.x = -Math.PI / 2;
  sfLine.position.y = 0.08;
  sfGroup.add(sfLine);

  const gantryMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.82, roughness: 0.28 }));
  const pylonGeo = trackGeo(new THREE.BoxGeometry(1.3, 10.5, 1.3));
  const spanW = hw + curbW + shoulderW + 0.5;
  const pL = new THREE.Mesh(pylonGeo, gantryMat);
  pL.position.set(-spanW, 5.25, 0);
  sfGroup.add(pL);
  const pR = pL.clone();
  pR.position.x = spanW;
  sfGroup.add(pR);

  const beam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(spanW * 2 + 1.4, 2.2, 1.2)),
    trackMat(new THREE.MeshStandardMaterial({ map: sfTex, roughness: 0.4, metalness: 0.2 }))
  );
  beam.position.set(0, 9.6, 0);
  sfGroup.add(beam);
  group.add(sfGroup);

  // --- 5. Turn Chevron Guide Boards on Sharp Curves ---
  const chevTex = trackTex(createChevronSignTexture(track.palette.accent));
  const chevGeo = trackGeo(new THREE.PlaneGeometry(2.6, 2.6));
  const chevMat = trackMat(
    new THREE.MeshBasicMaterial({ map: chevTex, side: THREE.DoubleSide })
  );
  for (let i = 0; i < TRACK_SAMPLES; i += 6) {
    const f = frames[i];
    if (f.isTunnel || Math.abs(f.curvature) < 0.085) continue;
    const outerSide = f.curvature > 0 ? -1 : 1; // outside of turn
    const sign = new THREE.Mesh(chevGeo, chevMat);
    sign.position
      .copy(f.pos)
      .addScaledVector(f.right, outerSide * (spanW + 0.35))
      .addScaledVector(f.up, 2.35);
    const basis = new THREE.Matrix4().makeBasis(f.right, f.up, f.tan.clone().negate());
    sign.quaternion.setFromRotationMatrix(basis);
    if (f.curvature < 0) sign.rotateZ(Math.PI);
    group.add(sign);
  }

  // --- 6. Bridge Decks & Support Pillars ---
  if (track.showBridges && track.bridges.length > 0) {
    const pillarGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.5, 1, 8));
    const pillarMat = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.82, metalness: 0.25 }));
    const pylonGeo2 = trackGeo(new THREE.BoxGeometry(1.2, 18, 1.2));
    const cableMat = trackMat(new THREE.MeshBasicMaterial({ color: track.palette.accent }));

    for (let i = 0; i < TRACK_SAMPLES; i += 8) {
      const f = frames[i];
      if (!f.isBridge) continue;
      const baseFloor = Math.min(track.terrainHeight, track.hasWater ? track.waterLevel - 4 : track.terrainHeight);
      const colH = Math.max(6, f.pos.y - baseFloor);
      for (const side of [-1, 1]) {
        const p = new THREE.Mesh(pillarGeo, pillarMat);
        p.scale.set(1, colH, 1);
        p.position.copy(f.pos).addScaledVector(f.right, side * (hw * 0.68));
        p.position.y -= colH * 0.5 + deckDepth * 0.7;
        group.add(p);
      }

      if (
        i % 24 === 0 &&
        (track.biome === 'bay' || track.biome === 'coastal' || track.biome === 'futuristic' || track.biome === 'marina')
      ) {
        for (const side of [-1, 1]) {
          const mast = new THREE.Mesh(pylonGeo2, pillarMat);
          mast.position.copy(f.pos).addScaledVector(f.right, side * (spanW + 0.3)).addScaledVector(f.up, 9);
          group.add(mast);
          const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.5, 1.4)), cableMat);
          cap.position.copy(mast.position).addScaledVector(f.up, 9.1);
          group.add(cap);
        }
      }
    }
  }

  // --- 7. Tunnel Arches ---
  if (track.showTunnels && track.tunnels.length > 0) {
    const archGeo = trackGeo(new THREE.TorusGeometry(spanW + 0.6, 1.25, 6, 18, Math.PI));
    const archMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: track.biome === 'desert' ? '#7c2d12' : track.biome === 'alpine' ? '#475569' : '#1f2937',
        roughness: 0.78,
        metalness: 0.25,
      })
    );
    const stripGeo = trackGeo(new THREE.BoxGeometry(5.5, 0.28, 0.45));
    const stripMat = trackMat(new THREE.MeshBasicMaterial({ color: track.palette.accent }));

    for (let i = 0; i < TRACK_SAMPLES; i += 3) {
      const f = frames[i];
      if (!f.isTunnel) continue;
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.position.copy(f.pos);
      arch.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.right, f.up, f.tan.clone().negate()));
      group.add(arch);

      if (i % 6 === 0) {
        const strip = new THREE.Mesh(stripGeo, stripMat);
        strip.position.copy(f.pos).addScaledVector(f.up, spanW - 1.2);
        strip.quaternion.copy(arch.quaternion);
        group.add(strip);
      }
    }
  }

  // --- 8. Biome-Specific Instanced Scenery ---
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const addInstanced = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    count: number,
    placer: (idx: number, f: TrackFrame) => boolean
  ) => {
    const mesh = new THREE.InstancedMesh(trackGeo(geo), trackMat(mat), count);
    let placed = 0;
    const step = Math.max(1, Math.floor(TRACK_SAMPLES / count));
    for (let i = 0; i < count; i++) {
      const f = frames[(i * step + 3) % TRACK_SAMPLES];
      if (!placer(i, f)) continue;
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      mesh.setColorAt(placed, col);
      placed++;
    }
    mesh.count = placed;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };

  const b = track.biome;
  if (b === 'urban' || b === 'futuristic' || b === 'marina') {
    const tex = trackTex(createBuildingTexture(track.palette.accent, track.palette.secondaryAccent, maxAniso));
    addInstanced(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: 0xffffff,
        emissiveIntensity: track.timeOfDay === 'night' ? 0.65 : 0.35,
        roughness: 0.32,
        metalness: 0.65,
      }),
      88,
      (i, f) => {
        if (f.isBridge && b === 'marina' && i % 2 === 0) return false;
        const side = i % 2 === 0 ? 1 : -1;
        const dist = spanW + 22 + (i % 5) * 12;
        const w = 12 + (i % 4) * 6;
        const d = 12 + ((i * 3) % 4) * 6;
        const h =
          b === 'futuristic' ? 52 + ((i * 19) % 95) : b === 'marina' ? 22 + ((i * 11) % 34) : 44 + ((i * 17) % 88);
        dummy.position.copy(f.pos).addScaledVector(f.right, side * dist);
        dummy.position.y = track.terrainHeight + h * 0.5;
        dummy.rotation.set(0, (i * 0.65) % Math.PI, 0);
        dummy.scale.set(w, h, d);
        col.setHSL(b === 'marina' ? 0.58 : 0.62, 0.25, 0.72 + (i % 3) * 0.08);
        return true;
      }
    );
  } else if (b === 'industrial') {
    addInstanced(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65, metalness: 0.35 }),
      72,
      (i, f) => {
        const side = i % 2 === 0 ? 1 : -1;
        const dist = spanW + 14 + (i % 4) * 8;
        const h = 4 + (i % 3) * 3.5;
        dummy.position.copy(f.pos).addScaledVector(f.right, side * dist);
        dummy.position.y = track.terrainHeight + h * 0.5;
        dummy.rotation.set(0, (i * 0.4) % Math.PI, 0);
        dummy.scale.set(10, h, 4.2);
        col.setHex(i % 4 === 0 ? 0xf59e0b : i % 4 === 1 ? 0x0ea5e9 : i % 4 === 2 ? 0xdc2626 : 0x334155);
        return true;
      }
    );
  } else if (b === 'desert' || b === 'volcanic') {
    addInstanced(
      new THREE.DodecahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({
        color: b === 'volcanic' ? '#292524' : '#b4532a',
        roughness: 0.9,
        metalness: b === 'volcanic' ? 0.22 : 0.04,
      }),
      74,
      (i, f) => {
        const side = i % 2 === 0 ? 1 : -1;
        const dist = spanW + 18 + (i % 5) * 14;
        const sx = 9 + (i % 4) * 8;
        const sy = 16 + ((i * 7) % 38);
        const sz = 9 + ((i * 3) % 4) * 7;
        dummy.position.copy(f.pos).addScaledVector(f.right, side * dist);
        dummy.position.y = track.terrainHeight + sy * 0.35;
        dummy.rotation.set(0.1 * (i % 4), i * 1.1, 0.08 * (i % 3));
        dummy.scale.set(sx, sy, sz);
        col.setHex(
          b === 'volcanic'
            ? i % 3 === 0
              ? 0x44403c
              : 0x1c1917
            : i % 3 === 0
              ? 0xc26a32
              : i % 3 === 1
                ? 0x9a3412
                : 0xd97706
        );
        return true;
      }
    );
  } else if (b === 'alpine') {
    addInstanced(
      new THREE.ConeGeometry(1, 1, 6),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85, metalness: 0.05 }),
      68,
      (i, f) => {
        const side = i % 2 === 0 ? 1 : -1;
        const dist = spanW + 26 + (i % 5) * 18;
        const r = 18 + (i % 5) * 12;
        const h = 48 + ((i * 13) % 72);
        dummy.position.copy(f.pos).addScaledVector(f.right, side * dist);
        dummy.position.y = track.terrainHeight + h * 0.4;
        dummy.rotation.set(0, i * 0.85, 0);
        dummy.scale.set(r, h, r);
        col.setHex(i % 3 === 0 ? 0xf1f5f9 : i % 3 === 1 ? 0x94a3b8 : 0x64748b);
        return true;
      }
    );
  } else {
    addInstanced(
      new THREE.CylinderGeometry(0.35, 0.6, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.92 }),
      78,
      (i, f) => {
        if (f.isBridge) return false;
        const side = i % 2 === 0 ? 1 : -1;
        const dist = spanW + 8 + (i % 4) * 9;
        const s = 0.8 + (i % 3) * 0.25;
        dummy.position.copy(f.pos).addScaledVector(f.right, side * dist);
        dummy.position.y = track.terrainHeight + 4 * s;
        dummy.rotation.set(0, i * 1.3, 0);
        dummy.scale.set(s, s, s);
        col.setHex(0x78350f);
        return true;
      }
    );
    addInstanced(
      b === 'savanna' ? new THREE.CylinderGeometry(5.5, 4.2, 1.4, 7) : new THREE.ConeGeometry(4.4, 6.2, 7),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78 }),
      78,
      (i, f) => {
        if (f.isBridge) return false;
        const side = i % 2 === 0 ? 1 : -1;
        const dist = spanW + 8 + (i % 4) * 9;
        const s = 0.8 + (i % 3) * 0.25;
        dummy.position.copy(f.pos).addScaledVector(f.right, side * dist);
        dummy.position.y = track.terrainHeight + (b === 'savanna' ? 8.2 : 9.4) * s;
        dummy.rotation.set(0, i * 1.3, 0);
        dummy.scale.set(s, s, s);
        col.setHex(b === 'savanna' ? (i % 2 === 0 ? 0x6b702a : 0x854d0e) : i % 2 === 0 ? 0x15803d : 0x22c55e);
        return true;
      }
    );
  }

  // --- 9. Gameplay Ramps (Flat & Barrel Roll) ---
  const rampTexFlat = trackTex(createRampTexture('flat'));
  const rampTexLeft = trackTex(createRampTexture('barrel_left'));
  const rampTexRight = trackTex(createRampTexture('barrel_right'));
  const ramps: RampInstance[] = [];
  const rampKinds: RampKind[] = ['flat', 'barrel_right', 'flat', 'barrel_left', 'barrel_right'];
  const rampCount = 5;
  for (let r = 0; r < rampCount; r++) {
    let tCand = (0.14 + (r / rampCount) * 0.78) % 1;
    // Nudge out of tunnel spans so players never jump into tunnel arches
    for (let attempt = 0; attempt < 16; attempt++) {
      const fCheck = frames[Math.floor(tCand * TRACK_SAMPLES) % TRACK_SAMPLES];
      if (!fCheck.isTunnel) break;
      tCand = (tCand + 0.025) % 1;
    }
    const fIdx = Math.floor(tCand * TRACK_SAMPLES) % TRACK_SAMPLES;
    const f = frames[fIdx];
    const kind = rampKinds[r % rampKinds.length];
    const rampWidth = Math.min(5.8, track.roadWidth * 0.32);
    const rampLength = 14;
    const rampHeight = kind === 'flat' ? 2.15 : 2.3;
    const lateralOptions = [-hw * 0.42, hw * 0.42, 0];
    const lateral = lateralOptions[r % lateralOptions.length];

    const tex = kind === 'flat' ? rampTexFlat : kind === 'barrel_left' ? rampTexLeft : rampTexRight;
    const mesh = buildRampMesh(rampWidth, rampLength, rampHeight, kind, tex, trackGeo, trackMat);
    mesh.position.copy(f.pos).addScaledVector(f.right, lateral).addScaledVector(f.up, 0.05);
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.right, f.up, f.tan.clone().negate()));
    group.add(mesh);

    ramps.push({
      id: r,
      s: f.s,
      lateral,
      halfWidth: rampWidth * 0.56,
      length: rampLength,
      kind,
      launchVy: kind === 'flat' ? 19.5 : 22.5,
    });
  }

  // --- 10. Collectible Nitro Cells (Small Cyan & Large Amber) ---
  const bottles: BottleInstance[] = [];
  const bottleBodyGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 1.35, 10));
  const bottleCapGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 0.25, 10));
  const ringGeo = trackGeo(new THREE.TorusGeometry(0.76, 0.06, 6, 18));
  const smallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 1.5,
      metalness: 0.65,
      roughness: 0.2,
    })
  );
  const largeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#d97706',
      emissiveIntensity: 1.6,
      metalness: 0.72,
      roughness: 0.18,
    })
  );
  const smallRingMat = trackMat(new THREE.MeshBasicMaterial({ color: '#7dd3fc' }));
  const largeRingMat = trackMat(new THREE.MeshBasicMaterial({ color: '#fde68a' }));

  const bottleCount = 10;
  for (let i = 0; i < bottleCount; i++) {
    const t = (0.07 + i / bottleCount) % 1;
    const fIdx = Math.floor(t * TRACK_SAMPLES) % TRACK_SAMPLES;
    const f = frames[fIdx];
    const kind: 'small' | 'large' = i % 3 === 0 ? 'large' : 'small';
    const lateral = i % 2 === 0 ? -hw * 0.45 : hw * 0.45;
    const basePos = f.pos.clone().addScaledVector(f.right, lateral).addScaledVector(f.up, 1.45);

    const bGroup = new THREE.Group();
    bGroup.position.copy(basePos);
    const scale = kind === 'large' ? 1.24 : 0.96;
    bGroup.scale.setScalar(scale);

    const mat = kind === 'large' ? largeMat : smallMat;
    const cyl = new THREE.Mesh(bottleBodyGeo, mat);
    cyl.rotation.z = Math.PI * 0.12;
    bGroup.add(cyl);

    const capTop = new THREE.Mesh(bottleCapGeo, mat);
    capTop.position.set(-0.28, 0.72, 0);
    capTop.rotation.z = Math.PI * 0.12;
    bGroup.add(capTop);

    const ring = new THREE.Mesh(ringGeo, kind === 'large' ? largeRingMat : smallRingMat);
    bGroup.add(ring);

    group.add(bGroup);

    bottles.push({
      id: i,
      s: f.s,
      lateral,
      kind,
      nitroAmount: kind === 'large' ? 38 : 22,
      basePos,
      mesh: bGroup,
      collected: false,
      respawnTimer: 0,
    });
  }

  const updateInteractables = (dt: number, elapsed: number) => {
    for (let i = 0; i < bottles.length; i++) {
      const bt = bottles[i];
      if (bt.collected) {
        bt.respawnTimer -= dt;
        if (bt.respawnTimer <= 0) {
          bt.collected = false;
          bt.mesh.visible = true;
        }
        continue;
      }
      bt.mesh.rotation.y = elapsed * 2.4 + bt.id * 0.8;
      bt.mesh.position.y = bt.basePos.y + Math.sin(elapsed * 3.8 + bt.id) * 0.25;
    }
  };

  const resetInteractables = () => {
    for (let i = 0; i < bottles.length; i++) {
      const bt = bottles[i];
      bt.collected = false;
      bt.respawnTimer = 0;
      bt.mesh.visible = true;
    }
  };

  // Compute minimapPoints directly from the 520-sample curve
  const summary = computeTrackSummary(track);
  summary.stats.minElevation = Math.round(minY);
  summary.stats.maxElevation = Math.round(maxY);
  summary.stats.elevationGain = Math.round(elevationGain);

  return {
    group,
    skyMesh,
    curve,
    frames,
    totalLength,
    roadWidth: track.roadWidth,
    bounds,
    center,
    summary,
    ramps,
    bottles,
    wrapS,
    sampleFrame,
    worldToMinimap,
    updateInteractables,
    resetInteractables,
    dispose: () => {
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
      texturesToDispose.forEach((t) => t.dispose());
    },
  };
}
