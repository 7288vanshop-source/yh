import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CarEntry } from '../game/carTypes';
import { buildShowroomCar, ShowroomCarBuild } from '../game/showroomCarBuilder';

interface CarPreview3DProps {
  car: CarEntry;
  cameraSensitivity?: number;
  showControls?: boolean;
  className?: string;
}

function createShowroomFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0e141f';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle dark garage rubber mat / diamond tile grid
  ctx.strokeStyle = 'rgba(148,163,184,0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let x = 16; x < 512; x += 64) {
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(x, y, 8, 8);
      ctx.fillRect(x + 28, y + 28, 8, 8);
    }
  }

  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 8);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function CarPreview3D({
  car,
  cameraSensitivity = 1,
  showControls = true,
  className = 'w-full h-full',
}: CarPreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const carBuildRef = useRef<ShowroomCarBuild | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const turntableRef = useRef<THREE.Group | null>(null);
  const rimLightRef = useRef<THREE.PointLight | null>(null);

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
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090e18');
    scene.fog = new THREE.FogExp2('#090e18', 0.042);
    sceneRef.current = scene;

    // Mandatory studio PBR reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 80);
    camera.position.set(-5.4, 2.35, -5.2);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.65, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 4.2;
    controls.maxDistance = 12.5;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.rotateSpeed = 0.75 * cameraSensitivity;
    controls.zoomSpeed = 0.9 * cameraSensitivity;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.65;
    controls.update();
    controlsRef.current = controls;

    // Studio Lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(-6, 9, -7);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    fillLight.position.set(7, 5, 5);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xf59e0b, 14, 16, 1.6);
    rimLight.position.set(3.5, 2.4, -3.5);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    // Dark Premium Showroom Floor + Turntable Ring
    const floorTex = createShowroomFloorTexture();
    const floorGeo = new THREE.PlaneGeometry(46, 46);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.42,
      metalness: 0.35,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const podiumGeo = new THREE.CylinderGeometry(3.45, 3.6, 0.08, 48);
    const podiumMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.28, metalness: 0.62 });
    const podium = new THREE.Mesh(podiumGeo, podiumMat);
    podium.position.y = 0.04;
    podium.receiveShadow = true;
    scene.add(podium);

    const ringGeo = new THREE.TorusGeometry(3.52, 0.028, 10, 64);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.075;
    scene.add(ring);

    // Overhead studio light panels
    const panelGeo = new THREE.PlaneGeometry(5.6, 1.0);
    const panelMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, side: THREE.DoubleSide });
    for (const px of [-2.2, 2.2]) {
      const panel = new THREE.Mesh(panelGeo, panelMat);
      panel.position.set(px, 4.9, 0);
      panel.rotation.x = Math.PI / 2;
      panel.rotation.z = Math.PI / 2;
      scene.add(panel);
    }

    // Subtle dark showroom backdrop walls with illuminated accent strips
    const backWallGeo = new THREE.PlaneGeometry(24, 9);
    const backWallMat = new THREE.MeshStandardMaterial({ color: 0x0d1422, roughness: 0.78, metalness: 0.2 });
    const wallA = new THREE.Mesh(backWallGeo, backWallMat);
    wallA.position.set(0, 4.5, 9.5);
    wallA.rotation.y = Math.PI;
    scene.add(wallA);

    const turntable = new THREE.Group();
    turntable.position.y = 0.08;
    scene.add(turntable);
    turntableRef.current = turntable;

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
      if (carBuildRef.current) {
        turntable.remove(carBuildRef.current.group);
        carBuildRef.current.dispose();
        carBuildRef.current = null;
      }
      floorTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      podiumGeo.dispose();
      podiumMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      panelGeo.dispose();
      panelMat.dispose();
      backWallGeo.dispose();
      backWallMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [cameraSensitivity]);

  // Swap 3D vehicle model whenever selected car changes
  useEffect(() => {
    const turntable = turntableRef.current;
    if (!turntable) return;

    if (carBuildRef.current) {
      turntable.remove(carBuildRef.current.group);
      carBuildRef.current.dispose();
      carBuildRef.current = null;
    }

    const built = buildShowroomCar(car);
    turntable.add(built.group);
    carBuildRef.current = built;

    if (rimLightRef.current) {
      rimLightRef.current.color.set(car.visual.accentColor);
    }
  }, [car]);

  const handleZoom = (delta: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const dir = cam.position.clone().sub(ctrl.target);
    const nextDist = THREE.MathUtils.clamp(dir.length() + delta, ctrl.minDistance, ctrl.maxDistance);
    dir.setLength(nextDist);
    cam.position.copy(ctrl.target).add(dir);
    ctrl.update();
  };

  const handleResetView = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    cam.position.set(-5.4, 2.35, -5.2);
    ctrl.target.set(0, 0.65, 0);
    ctrl.update();
  };

  return (
    <div className={`relative ${className}`}>
      <div ref={hostRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      {showControls && (
        <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleZoom(-1.2)}
            aria-label="Zoom In"
            className="w-9 h-9 flex items-center justify-center bg-[rgba(6,10,18,0.82)] border border-white/20 text-slate-200 hover:bg-cyan-400 hover:text-slate-950 transition-colors cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(1.2)}
            aria-label="Zoom Out"
            className="w-9 h-9 flex items-center justify-center bg-[rgba(6,10,18,0.82)] border border-white/20 text-slate-200 hover:bg-cyan-400 hover:text-slate-950 transition-colors cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset Camera"
            className="w-9 h-9 flex items-center justify-center bg-[rgba(6,10,18,0.82)] border border-white/20 text-slate-200 hover:bg-cyan-400 hover:text-slate-950 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
