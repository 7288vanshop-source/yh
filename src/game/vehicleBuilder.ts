import * as THREE from 'three';

export interface CarRig {
  root: THREE.Group;
  stuntGroup: THREE.Group;
  bodyGroup: THREE.Group;
  frontLeftSteer: THREE.Group;
  frontRightSteer: THREE.Group;
  wheels: THREE.Group[];
  nitroFlames: THREE.Mesh[];
  nitroCores: THREE.Mesh[];
  contactShadow: THREE.Mesh;
  nitroLight: THREE.PointLight | null;
  paintMat: THREE.MeshPhysicalMaterial;
  setNitroVisual: (stage: 0 | 1 | 2 | 3, time: number) => void;
  setBrakeVisual: (braking: boolean) => void;
  dispose: () => void;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 128, 12, 64, 128, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.82)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.42)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildWheel(radius: number, width: number, accentHex: string, geos: THREE.BufferGeometry[], mats: THREE.Material[]): THREE.Group {
  const g = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.88, metalness: 0.08 });
  geos.push(tireGeo);
  mats.push(tireMat);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  g.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width + 0.015, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.92 });
  geos.push(rimGeo);
  mats.push(rimMat);
  g.add(new THREE.Mesh(rimGeo, rimMat));

  const spokeGeo = new THREE.BoxGeometry(width + 0.025, radius * 0.62, radius * 0.08);
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.92 });
  geos.push(spokeGeo);
  mats.push(spokeMat);
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Mesh(spokeGeo, spokeMat);
    sp.rotation.x = (i / 5) * Math.PI * 2;
    g.add(sp);
  }

  const calGeo = new THREE.BoxGeometry(width * 0.45, radius * 0.26, radius * 0.3);
  const calMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.32, metalness: 0.5 });
  geos.push(calGeo);
  mats.push(calMat);
  const cal = new THREE.Mesh(calGeo, calMat);
  cal.position.set(0, radius * 0.14, radius * 0.3);
  g.add(cal);

  return g;
}

export function buildSupercar(colorHex: string, includeLight = false): CarRig {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const root = new THREE.Group();
  const stuntGroup = new THREE.Group();
  stuntGroup.position.y = 0.62;
  root.add(stuntGroup);

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = -0.62;
  stuntGroup.add(bodyGroup);

  const L = 4.6;
  const W = 2.04;
  const H = 1.18;
  const halfL = L * 0.5;
  const halfW = W * 0.5;
  const wr = 0.35;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    metalness: 0.78,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
  });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.42, metalness: 0.48 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a1322,
    metalness: 0.18,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.8,
  });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdbeafe, emissiveIntensity: 2.2, roughness: 0.1 });
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0xff2233, emissive: 0xff1122, emissiveIntensity: 1.9, roughness: 0.15 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.94, roughness: 0.22 });
  mats.push(paintMat, carbonMat, glassMat, headMat, brakeMat, pipeMat);

  // Extruded supercar silhouette facing -Z
  const shape = new THREE.Shape();
  shape.moveTo(-halfL, 0.24);
  shape.lineTo(halfL - 0.1, 0.2);
  shape.quadraticCurveTo(halfL + 0.06, 0.3, halfL - 0.06, 0.5);
  shape.quadraticCurveTo(halfL * 0.55, 0.65, halfL * 0.32, 0.7);
  shape.quadraticCurveTo(halfL * 0.04, H * 1.04, -halfL * 0.32, H * 0.95);
  shape.quadraticCurveTo(-halfL * 0.68, H * 0.78, -halfL * 0.96, 0.68);
  shape.lineTo(-halfL, 0.56);
  shape.closePath();

  const bodyW = W * 0.84;
  const chassisGeo = new THREE.ExtrudeGeometry(shape, {
    depth: bodyW,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.06,
    bevelSegments: 3,
    curveSegments: 12,
  });
  chassisGeo.translate(0, 0, -bodyW * 0.5);
  chassisGeo.rotateY(Math.PI / 2);
  geos.push(chassisGeo);
  const chassis = new THREE.Mesh(chassisGeo, paintMat);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Canopy glass
  const canopyGeo = new THREE.BoxGeometry(W * 0.72, H * 0.35, L * 0.44);
  geos.push(canopyGeo);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, H * 0.83, 0.12);
  canopy.rotation.x = 0.07;
  bodyGroup.add(canopy);

  // Roof cap
  const roofGeo = new THREE.BoxGeometry(W * 0.64, 0.06, L * 0.24);
  geos.push(roofGeo);
  const roof = new THREE.Mesh(roofGeo, paintMat);
  roof.position.set(0, H * 1.0, 0.16);
  bodyGroup.add(roof);

  // Side skirts & front splitter & rear diffuser
  const skirtGeo = new THREE.BoxGeometry(0.14, 0.16, L * 0.52);
  const splitGeo = new THREE.BoxGeometry(W * 0.96, 0.07, 0.45);
  const diffGeo = new THREE.BoxGeometry(W * 0.92, 0.24, 0.35);
  geos.push(skirtGeo, splitGeo, diffGeo);
  const sL = new THREE.Mesh(skirtGeo, carbonMat);
  sL.position.set(-halfW + 0.08, 0.24, 0);
  bodyGroup.add(sL);
  const sR = sL.clone();
  sR.position.x = halfW - 0.08;
  bodyGroup.add(sR);

  const splitter = new THREE.Mesh(splitGeo, carbonMat);
  splitter.position.set(0, 0.21, -halfL + 0.06);
  bodyGroup.add(splitter);

  const diffuser = new THREE.Mesh(diffGeo, carbonMat);
  diffuser.position.set(0, 0.28, halfL - 0.04);
  bodyGroup.add(diffuser);

  // GT Rear wing
  const strutGeo = new THREE.BoxGeometry(0.06, 0.42, 0.18);
  const bladeGeo = new THREE.BoxGeometry(W * 0.98, 0.055, 0.34);
  const epGeo = new THREE.BoxGeometry(0.04, 0.24, 0.42);
  geos.push(strutGeo, bladeGeo, epGeo);
  for (const sx of [-1, 1]) {
    const st = new THREE.Mesh(strutGeo, carbonMat);
    st.position.set(sx * W * 0.28, 0.84, halfL - 0.26);
    st.rotation.x = 0.12;
    bodyGroup.add(st);
    const ep = new THREE.Mesh(epGeo, paintMat);
    ep.position.set(sx * W * 0.49, 1.02, halfL - 0.18);
    bodyGroup.add(ep);
  }
  const blade = new THREE.Mesh(bladeGeo, carbonMat);
  blade.position.set(0, 1.04, halfL - 0.18);
  blade.rotation.x = 0.08;
  blade.castShadow = true;
  bodyGroup.add(blade);

  // Headlights & Taillights
  const hlGeo = new THREE.BoxGeometry(W * 0.22, 0.065, 0.14);
  const tailGeo = new THREE.BoxGeometry(W * 0.86, 0.065, 0.08);
  geos.push(hlGeo, tailGeo);
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(hlGeo, headMat);
    hl.position.set(sx * W * 0.3, 0.5, -halfL + 0.12);
    hl.rotation.y = -sx * 0.22;
    bodyGroup.add(hl);
  }
  const tailBar = new THREE.Mesh(tailGeo, brakeMat);
  tailBar.position.set(0, 0.58, halfL + 0.05);
  bodyGroup.add(tailBar);

  // Exhaust pipes & nitro flames
  const pipeGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.18, 10);
  pipeGeo.rotateX(Math.PI / 2);
  const flameOuterGeo = new THREE.ConeGeometry(0.16, 1.85, 10, 1, true);
  flameOuterGeo.rotateX(Math.PI / 2);
  flameOuterGeo.translate(0, 0, 0.92);
  const flameCoreGeo = new THREE.ConeGeometry(0.08, 1.15, 8, 1, true);
  flameCoreGeo.rotateX(Math.PI / 2);
  flameCoreGeo.translate(0, 0, 0.57);
  geos.push(pipeGeo, flameOuterGeo, flameCoreGeo);

  const nitroFlames: THREE.Mesh[] = [];
  const nitroCores: THREE.Mesh[] = [];
  for (const ex of [-0.26, 0.26]) {
    const pipe = new THREE.Mesh(pipeGeo, pipeMat);
    pipe.position.set(ex, 0.3, halfL + 0.06);
    bodyGroup.add(pipe);

    const fm = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const cm = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    mats.push(fm, cm);
    const f = new THREE.Mesh(flameOuterGeo, fm);
    f.position.set(ex, 0.3, halfL + 0.1);
    f.visible = false;
    bodyGroup.add(f);
    nitroFlames.push(f);

    const c = new THREE.Mesh(flameCoreGeo, cm);
    c.position.set(ex, 0.3, halfL + 0.1);
    c.visible = false;
    bodyGroup.add(c);
    nitroCores.push(c);
  }

  let nitroLight: THREE.PointLight | null = null;
  if (includeLight) {
    nitroLight = new THREE.PointLight(0x38bdf8, 0, 14, 2);
    nitroLight.position.set(0, 0.45, halfL + 0.8);
    bodyGroup.add(nitroLight);
  }

  // Wheels
  const wheelZFront = -L * 0.31;
  const wheelZRear = L * 0.3;
  const wheelX = W * 0.48;

  const frontLeftSteer = new THREE.Group();
  frontLeftSteer.position.set(-wheelX, wr, wheelZFront);
  const fl = buildWheel(wr, 0.28, colorHex, geos, mats);
  frontLeftSteer.add(fl);
  root.add(frontLeftSteer);

  const frontRightSteer = new THREE.Group();
  frontRightSteer.position.set(wheelX, wr, wheelZFront);
  const fr = buildWheel(wr, 0.28, colorHex, geos, mats);
  frontRightSteer.add(fr);
  root.add(frontRightSteer);

  const rl = buildWheel(wr * 1.04, 0.33, colorHex, geos, mats);
  rl.position.set(-wheelX, wr * 1.04, wheelZRear);
  root.add(rl);

  const rr = buildWheel(wr * 1.04, 0.33, colorHex, geos, mats);
  rr.position.set(wheelX, wr * 1.04, wheelZRear);
  root.add(rr);

  // Contact shadow
  const shTex = createContactShadowTexture();
  texs.push(shTex);
  const shGeo = new THREE.PlaneGeometry(W * 1.4, L * 1.25);
  shGeo.rotateX(-Math.PI / 2);
  const shMat = new THREE.MeshBasicMaterial({
    map: shTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  geos.push(shGeo);
  mats.push(shMat);
  const contactShadow = new THREE.Mesh(shGeo, shMat);
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  const flameColors: Record<1 | 2 | 3, number> = {
    1: 0x38bdf8,
    2: 0xf59e0b,
    3: 0xc084fc,
  };

  return {
    root,
    stuntGroup,
    bodyGroup,
    frontLeftSteer,
    frontRightSteer,
    wheels: [fl, fr, rl, rr],
    nitroFlames,
    nitroCores,
    contactShadow,
    nitroLight,
    paintMat,
    setNitroVisual(stage: 0 | 1 | 2 | 3, time: number) {
      const visible = stage > 0;
      const flicker = 0.88 + Math.sin(time * 52) * 0.16;
      const len = stage === 3 ? 1.85 : stage === 2 ? 1.4 : 1.0;
      const rad = stage === 3 ? 1.35 : stage === 2 ? 1.15 : 0.95;
      const col = stage === 0 ? 0x38bdf8 : flameColors[stage];
      for (let i = 0; i < nitroFlames.length; i++) {
        nitroFlames[i].visible = visible;
        nitroCores[i].visible = visible;
        if (visible) {
          (nitroFlames[i].material as THREE.MeshBasicMaterial).color.setHex(col);
          nitroFlames[i].scale.set(rad, rad, len * flicker);
          nitroCores[i].scale.set(rad * 0.9, rad * 0.9, len * 0.86 * flicker);
        }
      }
      if (nitroLight) {
        nitroLight.color.setHex(col);
        nitroLight.intensity = visible ? stage * 2.2 * flicker : 0;
      }
    },
    setBrakeVisual(braking: boolean) {
      brakeMat.emissiveIntensity = braking ? 4.4 : 1.9;
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
