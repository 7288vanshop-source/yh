import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RaceAudio } from './audio';
import { ParticlePool } from './particles';
import { buildTrackScene, BuiltTrackResult } from './trackBuilder';
import { getOriginalTrackById, ORIGINAL_TRACKS } from './tracks';
import {
  AppScreen,
  CameraMode,
  HudNotification,
  HudSnapshot,
  MinimapBlip,
  RacePhase,
  RaceResultsData,
  TrackSpec,
} from './types';
import { buildSupercar, CarRig } from './vehicleBuilder';

const BEST_TIMES_STORAGE_KEY = 'track_race_best_times_v1';

const RIVAL_ROSTER = [
  { name: 'Valkyrie', color: '#38bdf8', skill: 0.96 },
  { name: 'Kaze', color: '#f43f5e', skill: 0.92 },
  { name: 'Raptor', color: '#10b981', skill: 0.89 },
  { name: 'Zephyr', color: '#a855f7', skill: 0.85 },
  { name: 'Nova', color: '#f97316', skill: 0.82 },
];

export interface RaceEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onResults: (results: RaceResultsData) => void;
  onScreenChange: (screen: AppScreen) => void;
  onTrackLoaded: (track: TrackSpec, summary: BuiltTrackResult['summary'], bestTimeSec: number | null) => void;
}

interface RacerState {
  id: number;
  name: string;
  color: string;
  isPlayer: boolean;
  skill: number;
  rig: CarRig;
  s: number;
  totalS: number;
  lateral: number;
  lateralVel: number;
  yOffset: number;
  vy: number;
  speed: number;
  steerAngle: number;
  driftDir: number;
  driftAngle: number;
  isDrifting: boolean;
  driftMetersAccum: number;
  totalDriftMeters: number;
  isAirborne: boolean;
  airStartTotalS: number;
  totalAirMeters: number;
  barrelRollActive: boolean;
  barrelRollDir: number;
  barrelRollAngle: number;
  barrelRollCount: number;
  flatSpinActive: boolean;
  flatSpinAngle: number;
  nitro: number;
  nitroStage: 0 | 1 | 2 | 3;
  nitroTimer: number;
  perfectWindowTimer: number;
  perfectUsedInBurst: boolean;
  wreckTimer: number;
  finished: boolean;
  finishTimeSec: number;
  topSpeedKmh: number;
  knockdowns: number;
  wheelSpin: number;
  bodyPitch: number;
  bodyRoll: number;
  suspensionHeave: number;
  wrongWay: boolean;
  aiTargetLat: number;
  aiLatTimer: number;
  worldPos: THREE.Vector3;
  worldTan: THREE.Vector3;
  worldRight: THREE.Vector3;
  worldUp: THREE.Vector3;
  lastRampId: number;
  rampCooldown: number;
}

function loadBestTimes(): Record<string, number> {
  try {
    const raw = localStorage.getItem(BEST_TIMES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveBestTime(trackId: string, timeSec: number): { best: number; isNew: boolean } {
  const map = loadBestTimes();
  const prev = map[trackId];
  const isNew = typeof prev !== 'number' || timeSec < prev;
  if (isNew) {
    map[trackId] = timeSec;
    try {
      localStorage.setItem(BEST_TIMES_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore storage quota errors
    }
    return { best: timeSec, isNew: true };
  }
  return { best: prev, isNew: false };
}

export function getSavedBestTimes(): Record<string, number> {
  return loadBestTimes();
}

export class RaceEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: RaceEngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly envTarget: THREE.WebGLRenderTarget;
  private readonly particles: ParticlePool;
  private readonly audio: RaceAudio;
  private readonly isSoftwareGl: boolean;
  private readonly maxAniso: number;
  private readonly resizeObserver: ResizeObserver;

  private trackSpec: TrackSpec = ORIGINAL_TRACKS[0];
  private trackResult: BuiltTrackResult | null = null;
  private racers: RacerState[] = [];
  private playerColor = '#f5b014';

  private screen: AppScreen = 'SELECT';
  private phase: RacePhase = 'IDLE';
  private cameraMode: CameraMode = 'chase';
  private totalLaps = 2;
  private countdownTimer = 0;
  private lastCountdownInt = 0;
  private raceTimeSec = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private elapsed = 0;
  private previewOrbitAngle = 0.55;
  private hudEmitAccum = 0;
  private smokeAccum = 0;
  private nitroEmitAccum = 0;

  private notifications: Array<HudNotification & { ttl: number }> = [];
  private nextNotifId = 1;

  // Input state
  private keys = new Set<string>();
  private touch = {
    left: false,
    right: false,
    brake: false,
    drift: false,
    nitro: false,
  };
  private nitroTapQueued = false;
  private prevGamepadNitro = false;

  // Camera smoothing state
  private camPos = new THREE.Vector3(0, 10, 20);
  private camLook = new THREE.Vector3();
  private camFov = 62;
  private camInit = false;

  // Reusable math objects (zero GC per frame)
  private readonly _tmpPos = new THREE.Vector3();
  private readonly _tmpTan = new THREE.Vector3();
  private readonly _tmpRight = new THREE.Vector3();
  private readonly _tmpUp = new THREE.Vector3();
  private readonly _tmpTarget = new THREE.Vector3();
  private readonly _tmpCamPos = new THREE.Vector3();
  private readonly _tmpLook = new THREE.Vector3();
  private readonly _tmpBasis = new THREE.Matrix4();
  private readonly _tmpQuat = new THREE.Quaternion();
  private readonly _tmpSmokePos = new THREE.Vector3();
  private readonly _tmpSparkPos = new THREE.Vector3();

  // Loop management
  private disposed = false;
  private rafId = 0;
  private pollTimer = 0;
  private lastFrameMs = performance.now();

  constructor(container: HTMLElement, initialTrackId: string, callbacks: RaceEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const gl = renderer.getContext();
    let rendererStr = '';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    }
    this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);

    renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.maxAniso = this.isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.25, 2200);

    // Mandatory PBR Studio Reflections via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Three-point outdoor racing lights
    this.hemiLight = new THREE.HemisphereLight(0xbfdfff, 0x1e293b, 0.85);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffffff, 2.2);
    this.dirLight.position.set(120, 220, 80);
    if (!this.isSoftwareGl) {
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.set(2048, 2048);
      this.dirLight.shadow.camera.near = 20;
      this.dirLight.shadow.camera.far = 520;
      const d = 140;
      this.dirLight.shadow.camera.left = -d;
      this.dirLight.shadow.camera.right = d;
      this.dirLight.shadow.camera.top = d;
      this.dirLight.shadow.camera.bottom = -d;
      this.dirLight.shadow.bias = -0.0005;
    }
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    this.particles = new ParticlePool();
    this.scene.add(this.particles.mesh);

    this.audio = new RaceAudio();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.selectTrack(initialTrackId);
    this.lastFrameMs = performance.now();
    this.scheduleNextTick();
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private handleBlur = (): void => {
    this.keys.clear();
    this.touch.left = false;
    this.touch.right = false;
    this.touch.brake = false;
    this.touch.drift = false;
    this.touch.nitro = false;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    this.audio.unlock();

    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }
    if (code === 'KeyV' && !e.repeat && (this.screen === 'RACING' || this.screen === 'PAUSED')) {
      this.cycleCamera();
      return;
    }
    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      if (this.screen === 'RACING' || this.screen === 'PAUSED') {
        this.togglePause();
      }
      return;
    }
    if (code === 'Enter' && !e.repeat && this.screen === 'SELECT') {
      this.startRace(this.totalLaps);
      return;
    }

    if ((code === 'Space' || code === 'KeyN' || code === 'KeyX') && !e.repeat) {
      this.nitroTapQueued = true;
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!this.isSoftwareGl || typeof gl.fenceSync !== 'function') {
      this.rafId = requestAnimationFrame(cb);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.rafId = requestAnimationFrame(cb);
      return;
    }
    gl.flush();
    const start = performance.now();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const status = gl.clientWaitSync(sync, 0, 0);
      if (
        status === gl.ALREADY_SIGNALED ||
        status === gl.CONDITION_SATISFIED ||
        performance.now() - start > 80
      ) {
        gl.deleteSync(sync);
        this.rafId = requestAnimationFrame(cb);
      } else {
        this.pollTimer = window.setTimeout(poll, 5);
      }
    };
    this.pollTimer = window.setTimeout(poll, 5);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    this.afterDraw(this.tick);
  }

  private clearRacers(): void {
    for (const r of this.racers) {
      this.scene.remove(r.rig.root);
      r.rig.dispose();
    }
    this.racers = [];
  }

  private buildRacers(): void {
    this.clearRacers();
    const tr = this.trackResult;
    if (!tr) return;

    const specs = [
      ...RIVAL_ROSTER.map((rv, i) => ({
        id: i + 1,
        name: rv.name,
        color: rv.color,
        isPlayer: false,
        skill: rv.skill,
      })),
      {
        id: 0,
        name: 'YOU',
        color: this.playerColor,
        isPlayer: true,
        skill: 1.0,
      },
    ];

    const startGridBack = 8;
    const laneOffset = Math.min(3.4, tr.roadWidth * 0.22);

    specs.forEach((sp, idx) => {
      const row = Math.floor(idx / 2);
      const col = idx % 2 === 0 ? -1 : 1;
      const startS = tr.wrapS(tr.totalLength - startGridBack - row * 7.2);
      const rig = buildSupercar(sp.color, sp.isPlayer);
      this.scene.add(rig.root);

      const racer: RacerState = {
        id: sp.id,
        name: sp.name,
        color: sp.color,
        isPlayer: sp.isPlayer,
        skill: sp.skill,
        rig,
        s: startS,
        totalS: -startGridBack - row * 7.2,
        lateral: col * laneOffset,
        lateralVel: 0,
        yOffset: 0,
        vy: 0,
        speed: 0,
        steerAngle: 0,
        driftDir: 0,
        driftAngle: 0,
        isDrifting: false,
        driftMetersAccum: 0,
        totalDriftMeters: 0,
        isAirborne: false,
        airStartTotalS: 0,
        totalAirMeters: 0,
        barrelRollActive: false,
        barrelRollDir: 1,
        barrelRollAngle: 0,
        barrelRollCount: 0,
        flatSpinActive: false,
        flatSpinAngle: 0,
        nitro: 35,
        nitroStage: 0,
        nitroTimer: 0,
        perfectWindowTimer: 0,
        perfectUsedInBurst: false,
        wreckTimer: 0,
        finished: false,
        finishTimeSec: 0,
        topSpeedKmh: 0,
        knockdowns: 0,
        wheelSpin: 0,
        bodyPitch: 0,
        bodyRoll: 0,
        suspensionHeave: 0,
        wrongWay: false,
        aiTargetLat: col * laneOffset,
        aiLatTimer: 0.8 + idx * 0.35,
        worldPos: new THREE.Vector3(),
        worldTan: new THREE.Vector3(0, 0, -1),
        worldRight: new THREE.Vector3(1, 0, 0),
        worldUp: new THREE.Vector3(0, 1, 0),
        lastRampId: -1,
        rampCooldown: 0,
      };
      this.syncRacerTransform(racer);
      this.racers.push(racer);
    });
  }

  public selectTrack(trackId: string): void {
    const spec = getOriginalTrackById(trackId) ?? ORIGINAL_TRACKS[0];
    this.trackSpec = spec;

    if (this.trackResult) {
      this.scene.remove(this.trackResult.group);
      this.trackResult.dispose();
      this.trackResult = null;
    }

    const built = buildTrackScene(spec, this.maxAniso);
    this.trackResult = built;
    this.scene.add(built.group);

    // Apply palette lighting & fog
    this.scene.fog = new THREE.FogExp2(spec.palette.fog, spec.fogDensity);
    this.hemiLight.color.set(spec.palette.hemiSky);
    this.hemiLight.groundColor.set(spec.palette.hemiGround);
    this.hemiLight.intensity =
      spec.timeOfDay === 'night' ? 0.68 : spec.timeOfDay === 'dusk' || spec.timeOfDay === 'sunset' ? 0.85 : 0.95;

    this.dirLight.color.set(spec.palette.sun);
    this.dirLight.intensity = spec.lightIntensity;

    this.particles.clear();
    this.notifications = [];
    this.buildRacers();
    this.camInit = false;
    this.previewOrbitAngle = 0.52;

    const bestMap = loadBestTimes();
    const bestTimeSec = typeof bestMap[spec.id] === 'number' ? bestMap[spec.id] : null;
    this.callbacks.onTrackLoaded(spec, built.summary, bestTimeSec);
    this.emitHud();
  }

  public setPlayerColor(hex: string): void {
    this.playerColor = hex;
    const player = this.racers.find((r) => r.isPlayer);
    if (player) {
      player.color = hex;
      player.rig.paintMat.color.set(hex);
    }
  }

  public setTotalLaps(laps: number): void {
    this.totalLaps = Math.max(1, Math.min(5, Math.round(laps)));
  }

  public startRace(laps?: number): void {
    if (typeof laps === 'number') this.totalLaps = Math.max(1, Math.min(5, Math.round(laps)));
    if (!this.trackResult) return;

    this.audio.unlock();
    this.trackResult.resetInteractables();
    this.particles.clear();
    this.notifications = [];
    this.buildRacers();

    this.screen = 'RACING';
    this.phase = 'COUNTDOWN';
    this.countdownTimer = 3.2;
    this.lastCountdownInt = 4;
    this.raceTimeSec = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.camInit = false;
    this.nitroTapQueued = false;

    this.callbacks.onScreenChange('RACING');
    this.emitHud();
  }

  public restartRace(): void {
    this.startRace(this.totalLaps);
  }

  public returnToSelect(): void {
    this.screen = 'SELECT';
    this.phase = 'IDLE';
    this.audio.update(false, 0, 1, 0, false);
    this.trackResult?.resetInteractables();
    this.particles.clear();
    this.notifications = [];
    this.buildRacers();
    this.camInit = false;
    this.callbacks.onScreenChange('SELECT');
    this.emitHud();
  }

  public togglePause(): void {
    if (this.screen === 'RACING') {
      this.screen = 'PAUSED';
      this.audio.update(false, 0, 1, 0, false);
      this.callbacks.onScreenChange('PAUSED');
    } else if (this.screen === 'PAUSED') {
      this.screen = 'RACING';
      this.lastFrameMs = performance.now();
      this.callbacks.onScreenChange('RACING');
    }
    this.emitHud();
  }

  public cycleCamera(): void {
    this.cameraMode = this.cameraMode === 'chase' ? 'far' : this.cameraMode === 'far' ? 'hood' : 'chase';
    this.pushNotification('CAMERA', this.cameraMode.toUpperCase(), 'cyan');
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  public setTouchControl(control: 'left' | 'right' | 'brake' | 'drift' | 'nitro', active: boolean): void {
    this.audio.unlock();
    if (control === 'nitro' && active && !this.touch.nitro) {
      this.nitroTapQueued = true;
    }
    this.touch[control] = active;
  }

  private pushNotification(title: string, value: string, tone: HudNotification['tone']): void {
    this.notifications.unshift({
      id: this.nextNotifId++,
      title,
      value,
      tone,
      ttl: 2.0,
    });
    if (this.notifications.length > 4) {
      this.notifications.length = 4;
    }
  }

  private pollGamepad(): { steer: number; brake: boolean; drift: boolean } {
    const pads = navigator.getGamepads?.();
    if (!pads) return { steer: 0, brake: false, drift: false };
    const pad = Array.from(pads).find((p) => p && p.connected);
    if (!pad) return { steer: 0, brake: false, drift: false };

    const ax = pad.axes[0] ?? 0;
    const steer = Math.abs(ax) > 0.14 ? ax : 0;
    const brake = Boolean(pad.buttons[6]?.pressed || pad.buttons[1]?.pressed);
    const drift = Boolean(pad.buttons[4]?.pressed || pad.buttons[2]?.pressed);
    const nitroPressed = Boolean(pad.buttons[0]?.pressed || pad.buttons[5]?.pressed);
    if (nitroPressed && !this.prevGamepadNitro) this.nitroTapQueued = true;
    this.prevGamepadNitro = nitroPressed;
    return { steer, brake, drift };
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameMs) / 1000);
    this.lastFrameMs = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    if (this.trackResult) {
      if (this.screen === 'RACING') {
        if (this.hitstopTimer > 0) {
          this.hitstopTimer -= dt;
        } else {
          this.stepRace(dt);
        }
      } else if (this.screen === 'SELECT') {
        this.previewOrbitAngle += dt * 0.2;
        this.trackResult.updateInteractables(dt, this.elapsed);
      }

      this.updateCamera(dt);
      this.trackResult.skyMesh.position.set(this.camera.position.x, 0, this.camera.position.z);

      // Keep shadow light focused near camera / player for crisp shadows everywhere
      const focus = this.racers.find((r) => r.isPlayer)?.worldPos ?? this.trackResult.center;
      this.dirLight.position.set(focus.x + 85, focus.y + 150, focus.z + 60);
      this.dirLight.target.position.copy(focus);
      this.dirLight.target.updateMatrixWorld();
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  };

  private stepRace(dt: number): void {
    const tr = this.trackResult!;
    tr.updateInteractables(dt, this.elapsed);
    this.particles.update(dt);

    // Update notification TTLs
    for (let i = this.notifications.length - 1; i >= 0; i--) {
      this.notifications[i].ttl -= dt;
      if (this.notifications[i].ttl <= 0) this.notifications.splice(i, 1);
    }

    if (this.phase === 'COUNTDOWN') {
      this.countdownTimer -= dt;
      const curInt = Math.ceil(this.countdownTimer);
      if (curInt < this.lastCountdownInt && curInt >= 1 && curInt <= 3) {
        this.lastCountdownInt = curInt;
        this.audio.playTone(440, 420, 0.14, 'triangle', 0.12);
      }
      if (this.countdownTimer <= 0) {
        this.phase = 'RACING';
        this.audio.playTone(880, 960, 0.28, 'sawtooth', 0.12);
        this.pushNotification('GO!', 'FULL THROTTLE', 'emerald');
      }
      this.audio.update(true, 0.08, 1, 0, false);
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.04) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
      return;
    }

    if (this.phase === 'RACING') {
      this.raceTimeSec += dt;
    }

    const gp = this.pollGamepad();
    const kbSteer =
      (this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.touch.right ? 1 : 0) -
      (this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.touch.left ? 1 : 0);
    const steerInput = Math.abs(kbSteer) > 0 ? kbSteer : gp.steer;
    const brakeInput = this.keys.has('ArrowDown') || this.keys.has('KeyS') || this.touch.brake || gp.brake;
    const driftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyC') || this.touch.drift || gp.drift;
    const nitroTap = this.nitroTapQueued;
    this.nitroTapQueued = false;

    const player = this.racers.find((r) => r.isPlayer)!;
    const roadHalfLimit = tr.roadWidth * 0.5 - 1.35;
    const raceLength = tr.totalLength * this.totalLaps;

    // Step every racer
    for (const r of this.racers) {
      if (r.rampCooldown > 0) r.rampCooldown -= dt;

      if (r.wreckTimer > 0) {
        r.wreckTimer -= dt;
        r.speed = Math.max(0, r.speed - 45 * dt);
        r.nitroStage = 0;
        r.rig.setNitroVisual(0, this.elapsed);
        r.rig.stuntGroup.rotation.y += dt * 11;
        r.s = tr.wrapS(r.s + r.speed * dt);
        r.totalS += r.speed * dt;
        this.syncRacerTransform(r);
        if (r.wreckTimer <= 0) {
          r.rig.stuntGroup.rotation.set(0, 0, 0);
          r.lateral *= 0.35;
          r.speed = 32;
        }
        continue;
      }

      if (r.isPlayer && !r.finished && this.phase === 'RACING') {
        this.stepPlayerInput(r, steerInput, brakeInput, driftHeld, nitroTap, dt);
      } else {
        this.stepAiInput(r, player, dt);
      }

      // Curvature drift/cornering feel
      const frame = tr.sampleFrame(r.s);
      const baseMaxSpeed = r.isPlayer ? 82 : 76 * r.skill;
      const nitroBonus = r.nitroStage === 3 ? 34 : r.nitroStage === 2 ? 26 : r.nitroStage === 1 ? 18 : 0;
      const maxSpeed = baseMaxSpeed + nitroBonus;

      if (r.speed > maxSpeed) {
        r.speed = Math.max(maxSpeed, r.speed - 28 * dt);
      }

      // Track speed stat
      const kmh = Math.round(r.speed * 3.6);
      if (kmh > r.topSpeedKmh) r.topSpeedKmh = kmh;

      // Lateral movement & drift handling
      const steerStrength = r.isDrifting ? 15.5 : 19.5;
      const turnRate = r.steerAngle * steerStrength * Math.min(1, r.speed / 28);
      const curvePull = frame.curvature * r.speed * (r.isDrifting ? 1.55 : 1.05);
      const targetLatVel = turnRate - curvePull * 0.42;
      r.lateralVel = THREE.MathUtils.lerp(r.lateralVel, targetLatVel, Math.min(1, dt * (r.isDrifting ? 5.2 : 8.5)));
      r.lateral += r.lateralVel * dt;

      // Guardrail clamp & deflection
      if (Math.abs(r.lateral) > roadHalfLimit) {
        const hitSign = Math.sign(r.lateral);
        r.lateral = hitSign * roadHalfLimit;
        if (Math.abs(r.lateralVel) > 4.5) {
          r.speed *= 0.94;
          r.lateralVel = -hitSign * Math.abs(r.lateralVel) * 0.35;
          this._tmpSparkPos.copy(r.worldPos).addScaledVector(r.worldRight, hitSign * 1.1).addScaledVector(r.worldUp, 0.5);
          this.particles.emitSparks(this._tmpSparkPos, 6, 0xfbbf24);
          if (r.isPlayer) {
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.45);
            this.audio.playCrash(0.45);
          }
        } else {
          r.lateralVel = 0;
        }
      }

      // Forward advance along spline
      const ds = r.speed * dt;
      r.s = tr.wrapS(r.s + ds);
      r.totalS += ds;
      r.wheelSpin += ds * 2.2;
      r.wrongWay = r.speed < -2;

      // Drift distance & nitro recharge
      if (r.isDrifting && !r.isAirborne && r.speed > 18) {
        r.driftMetersAccum += ds;
        r.totalDriftMeters += ds;
        r.nitro = Math.min(100, r.nitro + dt * 16.5);
        this.smokeAccum += dt;
        if (r.isPlayer && this.smokeAccum >= 0.03) {
          this.smokeAccum = 0;
          for (const side of [-0.95, 0.95]) {
            this._tmpSmokePos
              .copy(r.worldPos)
              .addScaledVector(r.worldRight, side)
              .addScaledVector(r.worldTan, -1.6)
              .addScaledVector(r.worldUp, 0.2);
            this.particles.emitSmoke(this._tmpSmokePos);
          }
        }
      } else if (!r.isDrifting && r.driftMetersAccum > 12) {
        if (r.isPlayer) {
          const bonus = Math.min(25, Math.round(r.driftMetersAccum * 0.32));
          r.nitro = Math.min(100, r.nitro + bonus);
          this.pushNotification('DRIFT', `${r.driftMetersAccum.toFixed(0)} m`, 'amber');
        }
        r.driftMetersAccum = 0;
      }

      // Nitro exhaust particles
      const activeNitroStage = r.nitroStage;
      if (activeNitroStage !== 0) {
        this.nitroEmitAccum += dt;
        if (r.isPlayer && this.nitroEmitAccum >= 0.025) {
          this.nitroEmitAccum = 0;
          this._tmpSmokePos
            .copy(r.worldPos)
            .addScaledVector(r.worldTan, -2.6)
            .addScaledVector(r.worldUp, 0.35);
          this.particles.emitNitro(this._tmpSmokePos, activeNitroStage);
        }
      }

      // Ramps & Airborne Physics
      if (!r.isAirborne && r.rampCooldown <= 0) {
        for (let i = 0; i < tr.ramps.length; i++) {
          const rm = tr.ramps[i];
          const dsRamp = this.signedSplineDelta(r.s, rm.s, tr.totalLength);
          if (Math.abs(dsRamp) < rm.length * 0.45 && Math.abs(r.lateral - rm.lateral) < rm.halfWidth) {
            r.isAirborne = true;
            r.airStartTotalS = r.totalS;
            r.vy = rm.launchVy * (0.68 + 0.38 * Math.min(1.2, r.speed / 75));
            r.rampCooldown = 0.9;
            r.lastRampId = rm.id;
            if (rm.kind === 'barrel_left' || rm.kind === 'barrel_right') {
              r.barrelRollActive = true;
              r.barrelRollDir = rm.kind === 'barrel_left' ? 1 : -1;
              r.barrelRollAngle = 0;
              if (r.isPlayer) {
                this.pushNotification('BARREL ROLL', 'AIRBORNE!', 'amber');
                this.audio.playTone(340, 720, 0.24, 'triangle', 0.13);
              }
            } else if (r.isDrifting) {
              r.flatSpinActive = true;
              r.flatSpinAngle = 0;
              if (r.isPlayer) {
                this.pushNotification('FLAT SPIN', '360°!', 'violet');
                this.audio.playTone(300, 620, 0.22, 'triangle', 0.12);
              }
            } else if (r.isPlayer) {
              this.audio.playTone(260, 520, 0.18, 'triangle', 0.11);
            }
            break;
          }
        }
      }

      if (r.isAirborne) {
        r.vy -= 38 * dt;
        r.yOffset += r.vy * dt;
        if (r.barrelRollActive) {
          r.barrelRollAngle += r.barrelRollDir * dt * Math.PI * 3.1;
          r.rig.stuntGroup.rotation.z = r.barrelRollAngle;
        } else if (r.flatSpinActive) {
          r.flatSpinAngle += dt * Math.PI * 3.2;
          r.rig.stuntGroup.rotation.y = r.flatSpinAngle;
        }
        if (r.yOffset <= 0) {
          r.yOffset = 0;
          r.vy = 0;
          r.isAirborne = false;
          const airDist = Math.max(0, r.totalS - r.airStartTotalS);
          r.totalAirMeters += airDist;
          if (r.barrelRollActive) {
            const rolls = Math.max(1, Math.round(Math.abs(r.barrelRollAngle) / (Math.PI * 2)));
            r.barrelRollCount += rolls;
            r.nitro = Math.min(100, r.nitro + 22 * rolls);
            if (r.isPlayer) this.pushNotification('ROLL BONUS', `+${22 * rolls}% NITRO`, 'amber');
          } else if (r.flatSpinActive) {
            r.nitro = Math.min(100, r.nitro + 18);
            if (r.isPlayer) this.pushNotification('SPIN BONUS', '+18% NITRO', 'violet');
          } else if (airDist > 12 && r.isPlayer) {
            const nb = Math.min(20, Math.round(airDist * 0.4));
            r.nitro = Math.min(100, r.nitro + nb);
            this.pushNotification('AIR TIME', `${Math.round(airDist)} m`, 'cyan');
          }
          r.barrelRollActive = false;
          r.flatSpinActive = false;
          r.rig.stuntGroup.rotation.set(0, 0, 0);
          r.suspensionHeave = -0.24;
          if (r.isPlayer) {
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
            this.audio.playCrash(0.32);
          }
        }
      }

      // Nitro bottle pickups
      for (let i = 0; i < tr.bottles.length; i++) {
        const bt = tr.bottles[i];
        if (bt.collected || r.yOffset > 2.6) continue;
        const dsB = this.signedSplineDelta(r.s, bt.s, tr.totalLength);
        if (Math.abs(dsB) < 2.8 && Math.abs(r.lateral - bt.lateral) < 2.2) {
          bt.collected = true;
          bt.respawnTimer = 6.5;
          bt.mesh.visible = false;
          r.nitro = Math.min(100, r.nitro + bt.nitroAmount);
          if (r.isPlayer) {
            this.pushNotification(
              bt.kind === 'large' ? 'NITRO CELL+' : 'NITRO CELL',
              `+${bt.nitroAmount}%`,
              bt.kind === 'large' ? 'amber' : 'cyan'
            );
            this.audio.playTone(bt.kind === 'large' ? 620 : 520, 1080, 0.16, 'sine', 0.12);
          }
        }
      }

      // Check lap/race completion
      if (!r.finished && r.totalS >= raceLength) {
        r.finished = true;
        r.finishTimeSec = this.raceTimeSec;
        if (r.isPlayer) {
          this.finishPlayerRace();
        }
      }

      // Suspension / body attitude spring
      r.suspensionHeave = THREE.MathUtils.lerp(r.suspensionHeave, 0, Math.min(1, dt * 10));
      const targetRoll = -r.steerAngle * 0.08 + (r.isDrifting ? r.driftDir * 0.06 : 0);
      const targetPitch = r.nitroStage > 0 ? -0.045 : brakeInput && r.isPlayer ? 0.04 : 0;
      r.bodyRoll = THREE.MathUtils.lerp(r.bodyRoll, targetRoll, Math.min(1, dt * 9));
      r.bodyPitch = THREE.MathUtils.lerp(r.bodyPitch, targetPitch, Math.min(1, dt * 8));

      r.rig.setNitroVisual(r.nitroStage, this.elapsed);
      r.rig.setBrakeVisual(r.isPlayer ? brakeInput : false);
      this.syncRacerTransform(r);
    }

    // Car-to-car collisions & Knockdowns
    this.resolveCollisions(tr.totalLength);

    // Update audio for player
    const gear = Math.min(6, Math.max(1, Math.floor((player.speed / 84) * 6) + 1));
    this.audio.update(
      this.phase === 'RACING',
      Math.min(1.3, Math.max(0, player.speed / 82)),
      gear,
      player.nitroStage,
      player.isDrifting && !player.isAirborne
    );

    // Throttled HUD updates (~24Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.04) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private stepPlayerInput(
    r: RacerState,
    steerInput: number,
    brakeInput: boolean,
    driftHeld: boolean,
    nitroTap: boolean,
    dt: number
  ): void {
    // Handle nitro activation / Perfect Nitro tap
    if (nitroTap) {
      if (r.nitroStage === 0 && r.nitro >= 14) {
        if (r.nitro >= 92) {
          r.nitroStage = 3; // Shockwave
          r.nitroTimer = 0;
          r.perfectWindowTimer = 0;
          r.perfectUsedInBurst = true;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
          this.pushNotification('SHOCKWAVE', 'MAX OVERDRIVE', 'violet');
          this.audio.playTone(220, 880, 0.3, 'sawtooth', 0.14);
        } else {
          r.nitroStage = 1;
          r.nitroTimer = 0;
          r.perfectWindowTimer = 1.25;
          r.perfectUsedInBurst = false;
          this.audio.playTone(190, 560, 0.2, 'sawtooth', 0.11);
        }
      } else if (r.nitroStage === 1 && !r.perfectUsedInBurst) {
        const prog = 1 - r.perfectWindowTimer / 1.25;
        if (prog >= 0.32 && prog <= 0.96) {
          r.nitroStage = 2; // Perfect Nitro!
          r.perfectUsedInBurst = true;
          r.perfectWindowTimer = 0;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.4);
          this.pushNotification('PERFECT NITRO', 'STAGE 2 BOOST', 'amber');
          this.audio.playTone(480, 960, 0.25, 'sawtooth', 0.13);
        } else {
          r.nitroStage = 0;
          r.perfectWindowTimer = 0;
        }
      } else if (r.nitroStage > 0) {
        r.nitroStage = 0;
        r.perfectWindowTimer = 0;
      }
    }

    if (r.nitroStage > 0) {
      r.nitroTimer += dt;
      if (r.nitroStage === 1 && !r.perfectUsedInBurst) {
        r.perfectWindowTimer = Math.max(0, r.perfectWindowTimer - dt);
      }
      const drain = r.nitroStage === 3 ? 28 : r.nitroStage === 2 ? 20 : 16;
      r.nitro = Math.max(0, r.nitro - drain * dt);
      if (r.nitro <= 0.5) {
        r.nitro = 0;
        r.nitroStage = 0;
        r.perfectWindowTimer = 0;
      }
    } else {
      // Gentle passive nitro trickle
      r.nitro = Math.min(100, r.nitro + dt * 1.4);
    }

    // Acceleration / Braking (auto-throttle arcade style unless braking)
    const accel = r.nitroStage === 3 ? 52 : r.nitroStage === 2 ? 42 : r.nitroStage === 1 ? 34 : 24;
    if (brakeInput) {
      r.speed = Math.max(0, r.speed - 48 * dt);
    } else {
      r.speed += accel * dt;
    }

    // Drift engagement
    if (driftHeld && Math.abs(steerInput) > 0.15 && r.speed > 20 && !r.isAirborne) {
      if (!r.isDrifting) {
        r.isDrifting = true;
        r.driftDir = Math.sign(steerInput);
      }
    } else if (!driftHeld || r.speed < 16) {
      r.isDrifting = false;
      r.driftDir = 0;
    }

    const targetSteer = r.isDrifting ? r.driftDir * 0.55 + steerInput * 0.55 : steerInput * 0.72;
    r.steerAngle = THREE.MathUtils.lerp(r.steerAngle, targetSteer, Math.min(1, dt * 10));
    const targetDriftAngle = r.isDrifting ? r.driftDir * 0.34 : 0;
    r.driftAngle = THREE.MathUtils.lerp(r.driftAngle, targetDriftAngle, Math.min(1, dt * 8));
  }

  private stepAiInput(r: RacerState, player: RacerState, dt: number): void {
    const tr = this.trackResult!;
    const hw = tr.roadWidth * 0.5 - 2.6;

    // Gentle rubber banding relative to player
    const gap = player.totalS - r.totalS;
    const rubber = THREE.MathUtils.clamp(gap / 140, -0.14, 0.18);
    const targetSpeed = (70 * r.skill + rubber * 24) * (r.nitroStage > 0 ? 1.24 : 1.0);

    if (r.speed < targetSpeed) {
      r.speed += (21 + r.skill * 6) * dt;
    } else {
      r.speed -= 14 * dt;
    }

    // AI nitro management
    if (r.nitroStage > 0) {
      r.nitro = Math.max(0, r.nitro - 19 * dt);
      if (r.nitro <= 2) r.nitroStage = 0;
    } else {
      r.nitro = Math.min(100, r.nitro + dt * 3.5);
      if (r.nitro > 68 && Math.random() < dt * 0.35 && !r.finished) {
        r.nitroStage = r.nitro > 90 ? 2 : 1;
      }
    }

    // AI lane selection
    r.aiLatTimer -= dt;
    if (r.aiLatTimer <= 0) {
      r.aiLatTimer = 1.6 + Math.random() * 2.2;
      r.aiTargetLat = (Math.random() * 2 - 1) * hw;
    }

    const latErr = r.aiTargetLat - r.lateral;
    r.steerAngle = THREE.MathUtils.clamp(latErr * 0.14, -0.65, 0.65);

    const frame = tr.sampleFrame(r.s);
    r.isDrifting = Math.abs(frame.curvature) > 0.11 && r.speed > 38;
    r.driftDir = r.isDrifting ? Math.sign(frame.curvature) : 0;
    r.driftAngle = THREE.MathUtils.lerp(r.driftAngle, r.isDrifting ? r.driftDir * 0.28 : 0, Math.min(1, dt * 6));
  }

  private resolveCollisions(totalLength: number): void {
    for (let i = 0; i < this.racers.length; i++) {
      const a = this.racers[i];
      if (a.wreckTimer > 0) continue;
      for (let j = i + 1; j < this.racers.length; j++) {
        const b = this.racers[j];
        if (b.wreckTimer > 0) continue;
        if (Math.abs(a.yOffset - b.yOffset) > 1.8) continue;

        const ds = this.signedSplineDelta(a.s, b.s, totalLength);
        const dl = a.lateral - b.lateral;
        if (Math.abs(ds) < 4.5 && Math.abs(dl) < 2.25) {
          const pushSign = dl >= 0 ? 1 : -1;
          const overlap = (2.25 - Math.abs(dl)) * 0.52;
          a.lateral += pushSign * overlap;
          b.lateral -= pushSign * overlap;

          this._tmpSparkPos.addVectors(a.worldPos, b.worldPos).multiplyScalar(0.5);
          this._tmpSparkPos.y += 0.6;
          this.particles.emitSparks(this._tmpSparkPos, 10, 0xfbbf24);

          const playerInvolved = a.isPlayer || b.isPlayer;
          if (playerInvolved) {
            const p = a.isPlayer ? a : b;
            const opp = a.isPlayer ? b : a;
            const isKnockdown = p.nitroStage > 0 || p.speed - opp.speed > 12;
            if (isKnockdown && opp.wreckTimer <= 0) {
              opp.wreckTimer = 2.0;
              opp.vy = 9;
              p.knockdowns++;
              p.nitro = Math.min(100, p.nitro + 35);
              this.hitstopTimer = 0.05;
              this.shakeIntensity = 0.9;
              this.audio.playCrash(1.0);
              this.pushNotification('KNOCKDOWN!', `${opp.name.toUpperCase()} +35%`, 'red');
            } else {
              this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
              this.audio.playCrash(0.5);
            }
          }
        }
      }
    }
  }

  private signedSplineDelta(sFrom: number, sTo: number, len: number): number {
    let d = sTo - sFrom;
    if (d > len * 0.5) d -= len;
    if (d < -len * 0.5) d += len;
    return d;
  }

  private syncRacerTransform(r: RacerState): void {
    const tr = this.trackResult;
    if (!tr) return;

    tr.sampleFrame(r.s, this._tmpPos, this._tmpTan, this._tmpRight, this._tmpUp);
    r.worldPos
      .copy(this._tmpPos)
      .addScaledVector(this._tmpRight, r.lateral)
      .addScaledVector(this._tmpUp, r.yOffset);
    r.worldTan.copy(this._tmpTan);
    r.worldRight.copy(this._tmpRight);
    r.worldUp.copy(this._tmpUp);

    r.rig.root.position.copy(r.worldPos);
    this._tmpBasis.makeBasis(this._tmpRight, this._tmpUp, this._tmpTan.clone().negate());
    this._tmpQuat.setFromRotationMatrix(this._tmpBasis);
    r.rig.root.quaternion.copy(this._tmpQuat);
    // Apply drift slip yaw (right turn steerAngle > 0 rotates counter-clockwise around Y with -)
    r.rig.root.rotateY(-r.driftAngle);

    // Body suspension & lean
    r.rig.bodyGroup.position.y = -0.62 + r.suspensionHeave;
    r.rig.bodyGroup.rotation.x = r.bodyPitch;
    r.rig.bodyGroup.rotation.z = r.bodyRoll;

    // Wheel steer & spin
    r.rig.frontLeftSteer.rotation.y = -r.steerAngle * 0.55;
    r.rig.frontRightSteer.rotation.y = -r.steerAngle * 0.55;
    for (let i = 0; i < r.rig.wheels.length; i++) {
      r.rig.wheels[i].rotation.x = -r.wheelSpin;
    }

    // Contact shadow stays flat on track surface beneath car
    r.rig.contactShadow.position.y = Math.max(0.04, 0.04 - r.yOffset);
    const shScale = Math.max(0.45, 1 - r.yOffset * 0.08);
    r.rig.contactShadow.scale.set(shScale, 1, shScale);
    (r.rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.15, 0.62 - r.yOffset * 0.06);
  }

  private getStandings(): RacerState[] {
    return [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTimeSec - b.finishTimeSec;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalS - a.totalS;
    });
  }

  private finishPlayerRace(): void {
    const tr = this.trackResult!;
    this.phase = 'FINISHED';
    this.screen = 'RESULTS';
    this.audio.update(false, 0, 1, 0, false);
    this.audio.playTone(523, 784, 0.4, 'triangle', 0.14);

    // Estimate finish times for AI racers still running
    const raceLen = tr.totalLength * this.totalLaps;
    const sorted = this.getStandings();
    const standings = sorted.map((r, i) => {
      let timeSec = r.finishTimeSec;
      if (!r.finished) {
        const rem = Math.max(0, raceLen - r.totalS);
        timeSec = this.raceTimeSec + rem / Math.max(40, r.speed);
      }
      return {
        name: r.name,
        color: r.color,
        position: i + 1,
        timeSec,
        isPlayer: r.isPlayer,
      };
    });

    const player = this.racers.find((r) => r.isPlayer)!;
    const playerStanding = standings.find((s) => s.isPlayer)!;
    const { best, isNew } = saveBestTime(this.trackSpec.id, playerStanding.timeSec);

    this.callbacks.onScreenChange('RESULTS');
    this.callbacks.onResults({
      trackId: this.trackSpec.id,
      trackName: this.trackSpec.name,
      position: playerStanding.position,
      totalRacers: this.racers.length,
      raceTimeSec: playerStanding.timeSec,
      bestTimeSec: best,
      isNewBest: isNew,
      topSpeedKmh: player.topSpeedKmh,
      driftMeters: Math.round(player.totalDriftMeters),
      airMeters: Math.round(player.totalAirMeters),
      barrelRolls: player.barrelRollCount,
      knockdowns: player.knockdowns,
      standings,
    });
    this.emitHud();
  }

  private updateCamera(dt: number): void {
    const player = this.racers.find((r) => r.isPlayer);
    if (!player) return;

    if (this.screen === 'SELECT') {
      const dist = 20;
      const height = 8.5;
      const focus = this._tmpTarget.copy(player.worldPos).addScaledVector(player.worldTan, 8);
      this._tmpCamPos.set(
        focus.x + Math.cos(this.previewOrbitAngle) * dist,
        focus.y + height,
        focus.z + Math.sin(this.previewOrbitAngle) * dist
      );
      if (!this.camInit) {
        this.camPos.copy(this._tmpCamPos);
        this.camLook.copy(focus);
        this.camInit = true;
      } else {
        this.camPos.lerp(this._tmpCamPos, Math.min(1, dt * 6));
        this.camLook.lerp(focus, Math.min(1, dt * 6));
      }
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 54, Math.min(1, dt * 4));
      this.camera.updateProjectionMatrix();
      return;
    }

    const speedRatio = Math.min(1.3, player.speed / 82);
    const nitroExtra = player.nitroStage === 3 ? 16 : player.nitroStage === 2 ? 12 : player.nitroStage === 1 ? 8 : 0;

    if (this.cameraMode === 'hood') {
      this._tmpCamPos
        .copy(player.worldPos)
        .addScaledVector(player.worldUp, 1.48)
        .addScaledVector(player.worldTan, 0.45);
      this._tmpLook
        .copy(player.worldPos)
        .addScaledVector(player.worldUp, 1.15)
        .addScaledVector(player.worldTan, 30);
      this.camPos.copy(this._tmpCamPos);
      this.camLook.copy(this._tmpLook);
    } else {
      const dist = this.cameraMode === 'far' ? 11.4 : 8.2;
      const height = this.cameraMode === 'far' ? 4.4 : 3.25;
      const latLag = player.driftAngle * -2.2 + player.steerAngle * -0.9;
      this._tmpCamPos
        .copy(player.worldPos)
        .addScaledVector(player.worldTan, -(dist + (player.nitroStage > 0 ? 1.1 : 0)))
        .addScaledVector(player.worldRight, latLag)
        .addScaledVector(player.worldUp, height);
      this._tmpLook
        .copy(player.worldPos)
        .addScaledVector(player.worldTan, 16)
        .addScaledVector(player.worldUp, 1.1);

      if (!this.camInit) {
        this.camPos.copy(this._tmpCamPos);
        this.camLook.copy(this._tmpLook);
        this.camInit = true;
      } else {
        const damp = 1 - Math.exp(-11 * dt);
        this.camPos.lerp(this._tmpCamPos, damp);
        this.camLook.lerp(this._tmpLook, 1 - Math.exp(-14 * dt));
      }
    }

    // Impact / nitro camera shake
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);
    const shakeMag = this.shakeIntensity + (player.nitroStage === 3 ? 0.09 : player.nitroStage > 0 ? 0.04 : 0);
    const sx = (Math.random() - 0.5) * shakeMag * 0.65;
    const sy = (Math.random() - 0.5) * shakeMag * 0.45;

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);

    const targetFov = 60 + speedRatio * 14 + nitroExtra;
    this.camFov = THREE.MathUtils.lerp(this.camFov, targetFov, Math.min(1, dt * 6));
    if (Math.abs(this.camera.fov - this.camFov) > 0.05) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHud(): void {
    const tr = this.trackResult;
    const player = this.racers.find((r) => r.isPlayer);
    if (!tr || !player) return;

    const sorted = this.getStandings();
    const posIdx = sorted.findIndex((r) => r.isPlayer);
    const lap = Math.min(this.totalLaps, Math.max(1, Math.floor(Math.max(0, player.totalS) / tr.totalLength) + 1));
    const blips: MinimapBlip[] = this.racers.map((r) => {
      const mp = tr.worldToMinimap(r.worldPos);
      return {
        x: mp.x,
        y: mp.y,
        isPlayer: r.isPlayer,
        color: r.color,
      };
    });

    const isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches);

    const perfectActive = player.nitroStage === 1 && !player.perfectUsedInBurst && player.perfectWindowTimer > 0;
    const perfectProgress = perfectActive ? Math.min(1, Math.max(0, 1 - player.perfectWindowTimer / 1.25)) : 0;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      speedKmh: Math.max(0, Math.round(player.speed * 3.6)),
      gear: Math.min(6, Math.max(1, Math.floor((Math.max(0, player.speed) / 84) * 6) + 1)),
      nitro: Math.round(player.nitro),
      nitroActive: player.nitroStage > 0,
      nitroStage: player.nitroStage,
      perfectWindowActive: perfectActive,
      perfectWindowProgress: perfectProgress,
      position: posIdx >= 0 ? posIdx + 1 : this.racers.length,
      totalRacers: this.racers.length,
      lap,
      totalLaps: this.totalLaps,
      raceTimeSec: this.raceTimeSec,
      isDrifting: player.isDrifting && !player.isAirborne,
      driftMeters: Math.round(player.driftMetersAccum),
      isAirborne: player.isAirborne,
      airMeters: player.isAirborne ? Math.max(0, Math.round(player.totalS - player.airStartTotalS)) : 0,
      knockdowns: player.knockdowns,
      wrongWay: player.wrongWay,
      notifications: this.notifications.map(({ id, title, value, tone }) => ({ id, title, value, tone })),
      blips,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      isTouchDevice,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.pollTimer);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);

    this.clearRacers();
    if (this.trackResult) {
      this.trackResult.dispose();
      this.trackResult = null;
    }
    this.particles.dispose();
    this.audio.dispose();
    this.envTarget.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
