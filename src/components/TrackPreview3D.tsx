import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildTrackScene, BuiltTrackResult } from '../game/trackBuilder';
import { TrackSpec } from '../game/types';

interface TrackPreview3DProps {
  track: TrackSpec;
  cameraSensitivity?: number;
  className?: string;
}

export function TrackPreview3D({
  track,
  cameraSensitivity = 1,
  className = 'w-full h-full',
}: TrackPreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const trackRef = useRef<BuiltTrackResult | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const hemiRef = useRef<THREE.HemisphereLight | null>(null);
  const dirRef = useRef<THREE.DirectionalLight | null>(null);
  const maxAnisoRef = useRef(1);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const gl = renderer.getContext();
    let rendererStr = '';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    maxAnisoRef.current = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xbfdfff, 0x1e293b, 0.9);
    scene.add(hemi);
    hemiRef.current = hemi;

    const dir = new THREE.DirectionalLight(0xffffff, 2.1);
    dir.position.set(160, 220, 90);
    scene.add(dir);
    dirRef.current = dir;

    const camera = new THREE.PerspectiveCamera(52, w / h, 0.5, 2400);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 45;
    controls.maxDistance = 850;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.rotateSpeed = 0.65 * cameraSensitivity;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.4;
    controlsRef.current = controls;

    const ro = new ResizeObserver(() => {
      const nw = Math.max(1, host.clientWidth);
      const nh = Math.max(1, host.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    });
    ro.observe(host);

    let disposed = false;
    let rafId = 0;
    let pollTimer = 0;

    const tick = () => {
      if (disposed) return;
      controls.update();
      if (trackRef.current) {
        trackRef.current.skyMesh.position.set(camera.position.x, 0, camera.position.z);
      }
      renderer.render(scene, camera);

      const glCtx = renderer.getContext() as WebGL2RenderingContext;
      if (isSoftwareGl && typeof glCtx.fenceSync === 'function') {
        const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          glCtx.flush();
          const start = performance.now();
          const poll = () => {
            if (disposed) {
              glCtx.deleteSync(sync);
              return;
            }
            const status = glCtx.clientWaitSync(sync, 0, 0);
            if (
              status === glCtx.ALREADY_SIGNALED ||
              status === glCtx.CONDITION_SATISFIED ||
              performance.now() - start > 80
            ) {
              glCtx.deleteSync(sync);
              rafId = requestAnimationFrame(tick);
            } else {
              pollTimer = window.setTimeout(poll, 5);
            }
          };
          pollTimer = window.setTimeout(poll, 5);
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(pollTimer);
      ro.disconnect();
      controls.dispose();
      if (trackRef.current) {
        scene.remove(trackRef.current.group);
        trackRef.current.dispose();
        trackRef.current = null;
      }
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [cameraSensitivity]);

  // Swap actual 3D track environment when selected track changes
  useEffect(() => {
    const scene = sceneRef.current;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!scene || !cam || !ctrl) return;

    if (trackRef.current) {
      scene.remove(trackRef.current.group);
      trackRef.current.dispose();
      trackRef.current = null;
    }

    const built = buildTrackScene(track, maxAnisoRef.current);
    scene.add(built.group);
    trackRef.current = built;

    scene.fog = new THREE.FogExp2(track.palette.fog, track.fogDensity * 0.72);
    hemiRef.current?.color.set(track.palette.hemiSky);
    hemiRef.current?.groundColor.set(track.palette.hemiGround);
    if (hemiRef.current) {
      hemiRef.current.intensity = track.timeOfDay === 'night' ? 0.7 : 0.95;
    }
    dirRef.current?.color.set(track.palette.sun);
    if (dirRef.current) {
      dirRef.current.intensity = track.lightIntensity * 1.1;
    }

    const size = built.bounds.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.z) * 0.62;
    ctrl.target.copy(built.center);
    cam.position.set(built.center.x - radius * 0.75, built.center.y + radius * 0.42, built.center.z + radius * 0.65);
    ctrl.update();
  }, [track]);

  return <div ref={hostRef} className={`cursor-grab active:cursor-grabbing ${className}`} />;
}
