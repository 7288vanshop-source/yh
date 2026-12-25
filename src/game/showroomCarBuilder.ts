import * as THREE from 'three';
import { CarEntry } from './carTypes';

export interface ShowroomCarBuild {
  group: THREE.Group;
  dispose: () => void;
}

function createShadowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 256, 20, 128, 256, 120);
  g.addColorStop(0, 'rgba(0,0,0,0.9)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSilhouette(v: CarEntry['visual']): THREE.Shape {
  const halfL = v.length * 0.5;
  const H = v.height;
  const s = new THREE.Shape();

  if (v.bodyStyle === 'proto') {
    // Low-slung endurance prototype with sculpted front fenders & shark tail
    s.moveTo(-halfL, 0.2);
    s.lineTo(halfL - 0.08, 0.16);
    s.quadraticCurveTo(halfL + 0.08, 0.24, halfL - 0.12, 0.42);
    s.quadraticCurveTo(halfL * 0.52, 0.56, halfL * 0.34, 0.72);
    s.quadraticCurveTo(halfL * 0.08, H * 1.12, -halfL * 0.28, H * 1.0);
    s.quadraticCurveTo(-halfL * 0.65, H * 0.68, -halfL * 0.96, 0.6);
    s.lineTo(-halfL, 0.46);
    s.closePath();
  } else if (v.bodyStyle === 'hyper') {
    // Dramatic teardrop hypercar
    s.moveTo(-halfL, 0.21);
    s.lineTo(halfL - 0.1, 0.18);
    s.quadraticCurveTo(halfL + 0.08, 0.28, halfL - 0.06, 0.46);
    s.quadraticCurveTo(halfL * 0.54, 0.62, halfL * 0.32, 0.68);
    s.quadraticCurveTo(halfL * 0.06, H * 1.08, -halfL * 0.3, H * 0.96);
    s.quadraticCurveTo(-halfL * 0.72, H * 0.74, -halfL * 0.96, 0.62);
    s.lineTo(-halfL, 0.48);
    s.closePath();
  } else if (v.bodyStyle === 'wedge') {
    // Razor-sharp mid-engine wedge supercar
    s.moveTo(-halfL, 0.22);
    s.lineTo(halfL - 0.06, 0.19);
    s.lineTo(halfL + 0.03, 0.42);
    s.lineTo(halfL * 0.48, 0.6);
    s.lineTo(halfL * 0.14, H * 1.02);
    s.lineTo(-halfL * 0.28, H * 0.96);
    s.lineTo(-halfL * 0.94, 0.66);
    s.lineTo(-halfL, 0.52);
    s.closePath();
  } else if (v.bodyStyle === 'gt') {
    // Widebody GT3 race silhouette
    s.moveTo(-halfL, 0.22);
    s.lineTo(halfL - 0.08, 0.2);
    s.quadraticCurveTo(halfL + 0.06, 0.32, halfL - 0.08, 0.54);
    s.quadraticCurveTo(halfL * 0.58, 0.66, halfL * 0.34, 0.72);
    s.quadraticCurveTo(halfL * 0.1, H * 1.05, -halfL * 0.34, H * 0.96);
    s.quadraticCurveTo(-halfL * 0.72, H * 0.84, -halfL * 0.95, 0.72);
    s.lineTo(-halfL, 0.56);
    s.closePath();
  } else {
    // Clean street coupe
    s.moveTo(-halfL, 0.24);
    s.lineTo(halfL - 0.08, 0.22);
    s.quadraticCurveTo(halfL + 0.05, 0.36, halfL - 0.06, 0.58);
    s.quadraticCurveTo(halfL * 0.56, 0.68, halfL * 0.3, 0.72);
    s.quadraticCurveTo(halfL * 0.08, H * 1.04, -halfL * 0.34, H * 0.98);
    s.quadraticCurveTo(-halfL * 0.74, H * 0.88, -halfL * 0.95, 0.74);
    s.lineTo(-halfL, 0.56);
    s.closePath();
  }
  return s;
}

function buildShowroomWheel(
  radius: number,
  width: number,
  caliperHex: string,
  accentHex: string,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[]
): THREE.Group {
  const g = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.86, metalness: 0.06 });
  geos.push(tireGeo);
  mats.push(tireMat);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  g.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.71, radius * 0.71, width + 0.02, 20);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.24, metalness: 0.92 });
  geos.push(rimGeo);
  mats.push(rimMat);
  g.add(new THREE.Mesh(rimGeo, rimMat));

  const ringGeo = new THREE.TorusGeometry(radius * 0.7, 0.016, 8, 28);
  ringGeo.rotateY(Math.PI / 2);
  const ringMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.25, metalness: 0.85 });
  geos.push(ringGeo);
  mats.push(ringMat);
  for (const sx of [-1, 1]) {
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.x = sx * (width * 0.5 + 0.008);
    g.add(ring);
  }

  const spokeGeo = new THREE.BoxGeometry(width + 0.032, radius * 0.66, radius * 0.075);
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.94 });
  geos.push(spokeGeo);
  mats.push(spokeMat);
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(spokeGeo, spokeMat);
    sp.rotation.x = (i / 6) * Math.PI * 2;
    g.add(sp);
  }

  const discGeo = new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width * 0.4, 20);
  discGeo.rotateZ(Math.PI / 2);
  const discMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.9 });
  geos.push(discGeo);
  mats.push(discMat);
  g.add(new THREE.Mesh(discGeo, discMat));

  const calGeo = new THREE.BoxGeometry(width * 0.55, radius * 0.28, radius * 0.34);
  const calMat = new THREE.MeshStandardMaterial({ color: caliperHex, roughness: 0.3, metalness: 0.45 });
  geos.push(calGeo);
  mats.push(calMat);
  const cal = new THREE.Mesh(calGeo, calMat);
  cal.position.set(0, radius * 0.12, radius * 0.34);
  g.add(cal);

  return g;
}

export function buildShowroomCar(car: CarEntry): ShowroomCarBuild {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const root = new THREE.Group();
  const v = car.visual;
  const L = v.length;
  const W = v.width;
  const H = v.height;
  const halfL = L * 0.5;
  const halfW = W * 0.5;
  const wr = v.bodyStyle === 'proto' ? 0.34 : 0.355;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(v.primaryColor),
    metalness: 0.82,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.45,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(v.secondaryColor),
    metalness: 0.55,
    roughness: 0.38,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(v.accentColor),
    emissive: new THREE.Color(v.accentColor),
    emissiveIntensity: 0.38,
    metalness: 0.5,
    roughness: 0.28,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x07111f,
    metalness: 0.2,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.9,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.8,
    roughness: 0.08,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2233,
    emissive: 0xff1122,
    emissiveIntensity: 2.6,
    roughness: 0.12,
  });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.96, roughness: 0.18 });
  mats.push(paintMat, secondaryMat, accentMat, glassMat, headMat, tailMat, pipeMat);

  // Main sculpted extruded chassis (facing -Z)
  const bodyW = W * 0.84;
  const shape = makeSilhouette(v);
  const chassisGeo = new THREE.ExtrudeGeometry(shape, {
    depth: bodyW,
    bevelEnabled: true,
    bevelThickness: 0.13,
    bevelSize: 0.06,
    bevelSegments: 4,
    curveSegments: 14,
  });
  chassisGeo.translate(0, 0, -bodyW * 0.5);
  chassisGeo.rotateY(Math.PI / 2);
  geos.push(chassisGeo);
  const chassis = new THREE.Mesh(chassisGeo, paintMat);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  root.add(chassis);

  // Flared side haunches / aero fenders
  const fenderGeo = new THREE.BoxGeometry(0.18, 0.34, L * 0.27);
  geos.push(fenderGeo);
  for (const sx of [-1, 1]) {
    for (const sz of [-L * 0.3, L * 0.29]) {
      const f = new THREE.Mesh(fenderGeo, paintMat);
      f.position.set(sx * (halfW - 0.11), 0.44, sz);
      f.castShadow = true;
      root.add(f);
    }
  }

  // Side accent racing stripe & carbon skirt
  const skirtGeo = new THREE.BoxGeometry(0.16, 0.13, L * 0.56);
  const stripeGeo = new THREE.BoxGeometry(0.03, 0.07, L * 0.72);
  geos.push(skirtGeo, stripeGeo);
  for (const sx of [-1, 1]) {
    const sk = new THREE.Mesh(skirtGeo, secondaryMat);
    sk.position.set(sx * (halfW - 0.06), 0.22, 0);
    root.add(sk);
    const st = new THREE.Mesh(stripeGeo, accentMat);
    st.position.set(sx * (bodyW * 0.5 + 0.135), 0.46, 0);
    root.add(st);
  }

  // Center hood racing stripe
  const hoodStripeGeo = new THREE.BoxGeometry(0.18, 0.025, L * 0.34);
  geos.push(hoodStripeGeo);
  const hoodStripe = new THREE.Mesh(hoodStripeGeo, accentMat);
  hoodStripe.position.set(0, 0.62, -L * 0.26);
  hoodStripe.rotation.x = 0.16;
  root.add(hoodStripe);

  // Tinted cockpit canopy
  const canopyGeo = new THREE.BoxGeometry(W * 0.7, H * 0.36, L * (v.bodyStyle === 'proto' ? 0.4 : 0.44));
  geos.push(canopyGeo);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, H * 0.82, v.bodyStyle === 'proto' ? -0.05 : 0.1);
  canopy.rotation.x = 0.08;
  root.add(canopy);

  // Roof cap
  const roofGeo = new THREE.BoxGeometry(W * 0.6, 0.06, L * 0.24);
  geos.push(roofGeo);
  const roof = new THREE.Mesh(roofGeo, secondaryMat);
  roof.position.set(0, H * 1.0, 0.12);
  root.add(roof);

  // Optional roof scoop / prototype dorsal shark fin
  if (v.hasRoofScoop) {
    const scoopGeo = new THREE.BoxGeometry(0.24, 0.14, 0.52);
    geos.push(scoopGeo);
    const scoop = new THREE.Mesh(scoopGeo, secondaryMat);
    scoop.position.set(0, H * 1.08, 0.32);
    root.add(scoop);

    if (v.bodyStyle === 'proto') {
      const finGeo = new THREE.BoxGeometry(0.04, 0.34, L * 0.28);
      geos.push(finGeo);
      const fin = new THREE.Mesh(finGeo, accentMat);
      fin.position.set(0, H * 0.92, halfL - 0.82);
      root.add(fin);
    }
  }

  // Front splitter & optional dive-plane canards
  const splitGeo = new THREE.BoxGeometry(W * 1.02, 0.065, 0.52);
  geos.push(splitGeo);
  const splitter = new THREE.Mesh(splitGeo, secondaryMat);
  splitter.position.set(0, 0.18, -halfL + 0.08);
  root.add(splitter);

  const lipGeo = new THREE.BoxGeometry(W * 1.03, 0.025, 0.14);
  geos.push(lipGeo);
  const lip = new THREE.Mesh(lipGeo, accentMat);
  lip.position.set(0, 0.19, -halfL - 0.14);
  root.add(lip);

  if (v.hasCanards) {
    const canGeo = new THREE.BoxGeometry(0.18, 0.03, 0.28);
    geos.push(canGeo);
    for (const sx of [-1, 1]) {
      const c1 = new THREE.Mesh(canGeo, secondaryMat);
      c1.position.set(sx * (halfW - 0.02), 0.34, -halfL + 0.38);
      c1.rotation.z = sx * 0.25;
      root.add(c1);
    }
  }

  // Rear diffuser
  const diffGeo = new THREE.BoxGeometry(W * 0.92, 0.26, 0.4);
  geos.push(diffGeo);
  const diffuser = new THREE.Mesh(diffGeo, secondaryMat);
  diffuser.position.set(0, 0.27, halfL - 0.04);
  root.add(diffuser);

  // Rear GT / Hyper / Prototype wing scaled by profile
  if (v.wingScale > 0.2) {
    const ws = v.wingScale;
    const strutGeo = new THREE.BoxGeometry(0.065, 0.38 * Math.min(1.25, ws), 0.22);
    const bladeGeo = new THREE.BoxGeometry(W * Math.min(1.06, 0.72 + ws * 0.22), 0.055, 0.3 + ws * 0.08);
    const epGeo = new THREE.BoxGeometry(0.04, 0.22 + ws * 0.06, 0.42);
    geos.push(strutGeo, bladeGeo, epGeo);

    const wingY = 0.74 + Math.min(0.45, ws * 0.28);
    const wingZ = halfL - 0.16;
    for (const sx of [-1, 1]) {
      const st = new THREE.Mesh(strutGeo, secondaryMat);
      st.position.set(sx * W * 0.28, wingY - 0.18, wingZ - 0.06);
      st.rotation.x = 0.16;
      root.add(st);
      const ep = new THREE.Mesh(epGeo, accentMat);
      ep.position.set(sx * W * Math.min(0.53, 0.36 + ws * 0.11), wingY, wingZ);
      root.add(ep);
    }
    const blade = new THREE.Mesh(bladeGeo, secondaryMat);
    blade.position.set(0, wingY + 0.02, wingZ);
    blade.rotation.x = 0.09;
    blade.castShadow = true;
    root.add(blade);
  }

  // Headlights & Taillights
  const hlGeo = new THREE.BoxGeometry(W * 0.23, 0.06, 0.14);
  const tailGeo = new THREE.BoxGeometry(W * 0.88, 0.065, 0.08);
  geos.push(hlGeo, tailGeo);
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(hlGeo, headMat);
    hl.position.set(sx * W * 0.3, 0.46, -halfL + 0.14);
    hl.rotation.y = -sx * 0.22;
    root.add(hl);
  }
  const tailBar = new THREE.Mesh(tailGeo, tailMat);
  tailBar.position.set(0, 0.54, halfL + 0.05);
  root.add(tailBar);

  // Exhaust tips
  const pipeGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.2, 12);
  pipeGeo.rotateX(Math.PI / 2);
  geos.push(pipeGeo);
  const exhaustXs = v.bodyStyle === 'hyper' || v.bodyStyle === 'proto' ? [-0.36, -0.14, 0.14, 0.36] : [-0.28, 0.28];
  for (const ex of exhaustXs) {
    const pipe = new THREE.Mesh(pipeGeo, pipeMat);
    pipe.position.set(ex, 0.29, halfL + 0.08);
    root.add(pipe);
  }

  // Side mirrors
  const mirGeo = new THREE.BoxGeometry(0.22, 0.08, 0.14);
  geos.push(mirGeo);
  for (const sx of [-1, 1]) {
    const mir = new THREE.Mesh(mirGeo, secondaryMat);
    mir.position.set(sx * (halfW - 0.02), 0.72, -0.42);
    root.add(mir);
  }

  // Wheels
  const wheelZFront = -L * 0.3;
  const wheelZRear = L * 0.295;
  const wheelX = W * 0.47;

  const fl = buildShowroomWheel(wr, 0.29, v.caliperColor, v.accentColor, geos, mats);
  fl.position.set(-wheelX, wr, wheelZFront);
  fl.rotation.y = -0.16; // slight aggressive showroom wheel turn
  root.add(fl);

  const fr = buildShowroomWheel(wr, 0.29, v.caliperColor, v.accentColor, geos, mats);
  fr.position.set(wheelX, wr, wheelZFront);
  fr.rotation.y = -0.16;
  root.add(fr);

  const rl = buildShowroomWheel(wr * 1.04, 0.34, v.caliperColor, v.accentColor, geos, mats);
  rl.position.set(-wheelX, wr * 1.04, wheelZRear);
  root.add(rl);

  const rr = buildShowroomWheel(wr * 1.04, 0.34, v.caliperColor, v.accentColor, geos, mats);
  rr.position.set(wheelX, wr * 1.04, wheelZRear);
  root.add(rr);

  // Ground contact shadow
  const shTex = createShadowTex();
  texs.push(shTex);
  const shGeo = new THREE.PlaneGeometry(W * 1.45, L * 1.3);
  shGeo.rotateX(-Math.PI / 2);
  const shMat = new THREE.MeshBasicMaterial({
    map: shTex,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  geos.push(shGeo);
  mats.push(shMat);
  const shadow = new THREE.Mesh(shGeo, shMat);
  shadow.position.y = 0.015;
  root.add(shadow);

  return {
    group: root,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
