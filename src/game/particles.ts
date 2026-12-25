import * as THREE from 'three';

interface Particle {
  active: boolean;
  age: number;
  life: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  growth: number;
  gravity: number;
}

export class ParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly count = 200;
  private readonly list: Particle[] = [];
  private cursor = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly zero = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly tmpCol = new THREE.Color();

  constructor() {
    const geo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.count);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < this.count; i++) {
      this.list.push({
        active: false,
        age: 0,
        life: 0.4,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 1,
        growth: 1,
        gravity: 0,
      });
      this.mesh.setMatrixAt(i, this.zero);
      this.mesh.setColorAt(i, this.tmpCol.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private spawn(pos: THREE.Vector3, vel: THREE.Vector3, hex: number, life: number, scale: number, growth: number, gravity = 0): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    const p = this.list[idx];
    p.active = true;
    p.age = 0;
    p.life = life;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.scale = scale;
    p.growth = growth;
    p.gravity = gravity;
    this.mesh.setColorAt(idx, this.tmpCol.setHex(hex));
  }

  public emitSmoke(pos: THREE.Vector3): void {
    this.spawn(
      pos,
      new THREE.Vector3((Math.random() - 0.5) * 2.2, 1.3 + Math.random() * 1.2, (Math.random() - 0.5) * 2.2),
      0xe2e8f0,
      0.46,
      1.0,
      2.6,
      0.4
    );
  }

  public emitSparks(pos: THREE.Vector3, n = 8, hex = 0xfbbf24): void {
    for (let i = 0; i < n; i++) {
      this.spawn(
        pos,
        new THREE.Vector3((Math.random() - 0.5) * 14, 3 + Math.random() * 8, (Math.random() - 0.5) * 14),
        hex,
        0.3,
        0.55,
        -1.2,
        -24
      );
    }
  }

  public emitNitro(pos: THREE.Vector3, stage: 1 | 2 | 3): void {
    const hex = stage === 3 ? 0xc084fc : stage === 2 ? 0xf59e0b : 0x38bdf8;
    this.spawn(
      pos,
      new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.6),
      hex,
      0.22,
      stage === 3 ? 1.1 : 0.78,
      -2.4,
      0
    );
  }

  public update(dt: number): void {
    let dirtyColor = false;
    for (let i = 0; i < this.count; i++) {
      const p = this.list[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.mesh.setMatrixAt(i, this.zero);
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = p.age / p.life;
      const s = Math.max(0.05, p.scale * (1 + p.growth * t));
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(p.age * 3, p.age * 2, 0);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      dirtyColor = true;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (dirtyColor && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public clear(): void {
    for (let i = 0; i < this.count; i++) {
      this.list[i].active = false;
      this.mesh.setMatrixAt(i, this.zero);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
