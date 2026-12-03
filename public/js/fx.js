// Efek partikel ringan (satu THREE.Points berpool): benturan, jejak kok/bola, debu, konfeti.
import * as THREE from 'three';

const N = 480;
export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3);
    this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.max = new Float32Array(N);
    this.grav = new Float32Array(N); this.size = new Float32Array(N);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 1, 16, 16, 15);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    this.mat = new THREE.PointsMaterial({ size: 0.28, map: tex, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 5;
    for (let i = 0; i < N; i++) this.pos[i * 3 + 1] = -100;
    this.head = 0;
    scene.add(this.points);
  }
  dispose() { this.scene.remove(this.points); this.points.geometry.dispose(); this.mat.map.dispose(); this.mat.dispose(); }

  _emit(p, v, color, life, grav) {
    const i = this.head; this.head = (this.head + 1) % N;
    this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set(v, i * 3);
    this.col.set([color.r, color.g, color.b], i * 3);
    this.life[i] = this.max[i] = life; this.grav[i] = grav;
  }
  burst(p, n, hex, speed = 3, life = 0.5, grav = 6, up = 0.5) {
    const c = new THREE.Color(hex);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, e = (Math.random() - 0.3) * 2, s = speed * (0.4 + Math.random() * 0.8);
      this._emit(p, [Math.cos(a) * s, Math.abs(e) * s * up + Math.random() * speed * 0.3, Math.sin(a) * s], c, life * (0.6 + Math.random() * 0.6), grav);
    }
  }
  trail(p, hex = 0xffffff, life = 0.35) { this._emit(p, [(Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3], new THREE.Color(hex), life, 0); }
  confetti(p, n = 60) {
    const cols = [0x6b92ee, 0xf28b92, 0xffe38a, 0xffffff];
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, s = 2 + Math.random() * 4;
      this._emit(p, [Math.cos(a) * s, 4 + Math.random() * 5, Math.sin(a) * s], new THREE.Color(cols[k % 4]), 1.6 + Math.random() * 0.8, 7);
    }
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) { if (this.pos[i * 3 + 1] > -50) { this.pos[i * 3 + 1] = -100; any = true; } continue; }
      any = true;
      this.life[i] -= dt;
      const k = i * 3;
      this.vel[k + 1] -= this.grav[i] * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      if (this.pos[k + 1] < 0.03 && this.grav[i] > 0) { this.pos[k + 1] = 0.03; this.vel[k + 1] *= -0.3; this.vel[k] *= 0.6; this.vel[k + 2] *= 0.6; }
    }
    if (any) { this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true; }
  }
}
