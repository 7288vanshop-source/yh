import * as THREE from 'three';
import { RoadSurface, TimeOfDay, TrackPalette } from './types';

function makeAniso(tex: THREE.CanvasTexture, maxAniso: number, isColor: boolean): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

export function createRoadTexture(
  palette: TrackPalette,
  surface: RoadSurface,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = palette.road;
  ctx.fillRect(0, 0, 512, 512);

  // Surface aggregate noise
  const grainCount = surface === 'dirt-packed' ? 8500 : 5200;
  for (let i = 0; i < grainCount; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const bright = Math.random() > 0.48;
    if (surface === 'frost-asphalt') {
      ctx.fillStyle = bright ? 'rgba(226,238,255,0.08)' : 'rgba(15,23,42,0.08)';
    } else if (surface === 'dirt-packed') {
      ctx.fillStyle = bright ? 'rgba(245,208,138,0.09)' : 'rgba(62,38,18,0.11)';
    } else if (surface === 'basalt') {
      ctx.fillStyle = bright ? 'rgba(255,140,80,0.045)' : 'rgba(0,0,0,0.16)';
    } else {
      ctx.fillStyle = bright ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.085)';
    }
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle composite grid lines for futuristic surface
  if (surface === 'composite') {
    ctx.strokeStyle = 'rgba(56,189,248,0.18)';
    ctx.lineWidth = 2;
    for (let y = 0; y < 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  }

  // Subtle tire grooves
  for (const cx of [136, 376]) {
    const g = ctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 48, 0, 96, 512);
  }

  // Edge shoulder lines
  ctx.fillStyle = surface === 'dirt-packed' ? 'rgba(254,243,199,0.55)' : 'rgba(248,250,252,0.88)';
  ctx.fillRect(28, 0, 8, 512);
  ctx.fillRect(476, 0, 8, 512);

  // Double center divider
  ctx.fillStyle = surface === 'dirt-packed' ? '#fde68a' : palette.accent;
  ctx.fillRect(247, 0, 6, 512);
  ctx.fillRect(259, 0, 6, 512);

  // Dashed lane markings
  ctx.fillStyle = surface === 'dirt-packed' ? 'rgba(254,243,199,0.35)' : 'rgba(255,255,255,0.62)';
  for (let y = 20; y < 512; y += 96) {
    ctx.fillRect(140, y, 5, 48);
    ctx.fillRect(367, y, 5, 48);
  }

  return makeAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

export function createRoadRoughnessTexture(surface: RoadSurface, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const baseVal =
    surface === 'wet-asphalt'
      ? 68
      : surface === 'composite'
      ? 78
      : surface === 'frost-asphalt'
      ? 105
      : surface === 'basalt'
      ? 168
      : surface === 'dirt-packed'
      ? 235
      : 165;

  ctx.fillStyle = `rgb(${baseVal},${baseVal},${baseVal})`;
  ctx.fillRect(0, 0, 256, 256);

  if (surface === 'wet-asphalt' || surface === 'frost-asphalt') {
    for (let i = 0; i < 42; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = 10 + Math.random() * 34;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const low = Math.max(18, Math.round(baseVal * 0.3));
      g.addColorStop(0, `rgba(${low},${low},${low},0.75)`);
      g.addColorStop(1, `rgba(${baseVal},${baseVal},${baseVal},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return makeAniso(new THREE.CanvasTexture(c), maxAniso, false);
}

export function createCurbTexture(accentHex: string, secondaryHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const step = 32;
  for (let y = 0; y < 256; y += step) {
    ctx.fillStyle = (y / step) % 2 === 0 ? accentHex : secondaryHex;
    ctx.fillRect(0, y, 128, step);
  }
  return makeAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

export function createStartFinishTexture(accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      ctx.fillStyle = ((x / sq) + (y / sq)) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 6);
  ctx.fillRect(0, 122, 512, 6);
  return makeAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

export function createSkyDomeTexture(palette: TrackPalette, timeOfDay: TimeOfDay): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, palette.skyTop);
  g.addColorStop(0.55, palette.skyBottom);
  g.addColorStop(1, palette.fog);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  if (timeOfDay === 'night') {
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.7})`;
      const s = Math.random() > 0.88 ? 2 : 1;
      ctx.fillRect(Math.random() * 512, Math.random() * 130, s, s);
    }
  } else {
    const cloudOpacity = timeOfDay === 'morning' ? 0.3 : 0.2;
    for (let i = 0; i < 28; i++) {
      const cx = Math.random() * 512;
      const cy = 52 + Math.random() * 82;
      const rw = 36 + Math.random() * 85;
      const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rw);
      cg.addColorStop(0, `rgba(255,255,255,${cloudOpacity})`);
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      ctx.fillRect(cx - rw, cy - 22, rw * 2, 44);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBuildingTexture(accent: string, secondary: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 512);
  for (let y = 10; y < 502; y += 22) {
    for (let x = 10; x < 246; x += 26) {
      const r = Math.random();
      if (r > 0.4) {
        ctx.fillStyle = r > 0.86 ? accent : r > 0.74 ? secondary : '#e2e8f0';
        ctx.globalAlpha = 0.28 + Math.random() * 0.55;
        ctx.fillRect(x, y, 16, 12);
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = accent;
  ctx.fillRect(2, 0, 4, 512);
  ctx.fillRect(250, 0, 4, 512);
  return makeAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

export function createTerrainGridTexture(baseHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Organic micro-variation
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
  }
  // Subtle topographic grid lines for map editor orientation
  ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, 256, 256);

  const tex = makeAniso(new THREE.CanvasTexture(c), maxAniso, true);
  tex.repeat.set(36, 36);
  return tex;
}
