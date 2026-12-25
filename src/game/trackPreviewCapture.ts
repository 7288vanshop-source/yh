import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildTrackScene } from './trackBuilder';
import { TrackSpec } from './types';

const cache = new Map<string, string>();
let inflight: Promise<Map<string, string>> | null = null;

/**
 * Generates real 16:9 preview screenshots directly from each track's actual
 * Three.js buildTrackScene(...) environment using a single shared offscreen renderer
 * that is disposed immediately after capture. Never leaks GPU contexts.
 */
export function generateAllTrackPreviews(tracks: TrackSpec[]): Promise<Map<string, string>> {
  if (tracks.every((t) => cache.has(t.id))) {
    return Promise.resolve(new Map(cache));
  }
  if (inflight) return inflight;

  inflight = new Promise<Map<string, string>>((resolve) => {
    const w = 480;
    const h = 270;
    let renderer: THREE.WebGLRenderer | null = null;
    let pmrem: THREE.PMREMGenerator | null = null;
    let envTarget: THREE.WebGLRenderTarget | null = null;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        preserveDrawingBuffer: true,
        powerPreference: 'default',
      });
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;

      pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      roomEnv.dispose();
    } catch {
      inflight = null;
      resolve(new Map(cache));
      return;
    }

    const r = renderer;
    const envTex = envTarget.texture;
    const camera = new THREE.PerspectiveCamera(56, w / h, 0.5, 2200);
    let idx = 0;

    const captureNext = () => {
      if (idx >= tracks.length) {
        envTarget?.dispose();
        pmrem?.dispose();
        r.dispose();
        inflight = null;
        resolve(new Map(cache));
        return;
      }

      const track = tracks[idx++];
      if (cache.has(track.id)) {
        window.setTimeout(captureNext, 0);
        return;
      }

      const scene = new THREE.Scene();
      scene.environment = envTex;
      scene.fog = new THREE.FogExp2(track.palette.fog, track.fogDensity * 0.9);

      const hemi = new THREE.HemisphereLight(
        track.palette.hemiSky,
        track.palette.hemiGround,
        track.timeOfDay === 'night' ? 0.72 : 0.98
      );
      scene.add(hemi);

      const dir = new THREE.DirectionalLight(track.palette.sun, track.lightIntensity * 1.1);
      dir.position.set(160, 220, 90);
      scene.add(dir);

      const built = buildTrackScene(track, 1);
      scene.add(built.group);

      // Scenic elevated 3/4 view down a curved section of the actual circuit
      const sampleIdx = Math.floor(built.frames.length * 0.14) % built.frames.length;
      const lookIdx = Math.floor(built.frames.length * 0.25) % built.frames.length;
      const f = built.frames[sampleIdx];
      const fLook = built.frames[lookIdx];

      const camPos = f.pos
        .clone()
        .addScaledVector(f.tan, -34)
        .addScaledVector(f.right, 16)
        .addScaledVector(f.up, 20);
      const lookTarget = fLook.pos.clone().addScaledVector(fLook.up, 4);

      camera.position.copy(camPos);
      camera.lookAt(lookTarget);
      built.skyMesh.position.set(camera.position.x, 0, camera.position.z);

      r.render(scene, camera);
      try {
        cache.set(track.id, r.domElement.toDataURL('image/jpeg', 0.84));
      } catch {
        // ignore canvas export errors
      }

      scene.remove(built.group);
      built.dispose();

      // Yield briefly to keep UI smooth while capturing all 10 tracks
      window.setTimeout(captureNext, 16);
    };

    window.setTimeout(captureNext, 20);
  });

  return inflight;
}

export function getCachedTrackPreview(trackId: string): string | null {
  return cache.get(trackId) ?? null;
}
