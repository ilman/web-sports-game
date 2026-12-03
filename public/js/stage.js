// Stage: satu renderer, 1 atau 2 kamera orang ketiga (layar terbagi vertikal), kamera mengikuti atlet dengan halus.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const V = new THREE.Vector3();
const CAM = {
  badminton: { dist: 5.8, height: 3.1, lead: 2.4, lookY: 0.9, minHFov: 58, follow: 5.5 },
  football: { dist: 6.4, height: 4.0, lead: 3.6, lookY: 0.7, minHFov: 62, follow: 4.5 },
};

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.cams = { 1: new THREE.PerspectiveCamera(60, 1, 0.1, 600), 2: new THREE.PerspectiveCamera(60, 1, 0.1, 600) };
    this.lookAt = { 1: new THREE.Vector3(), 2: new THREE.Vector3() };
    this.arena = null; this.sport = 'badminton'; this.split = false; this.mode = 'lobby'; this.orbit = 0;
    this.lobbyCam = new THREE.PerspectiveCamera(50, 1, 0.1, 600);
    this._resize(); window.addEventListener('resize', () => this._resize());
    this.shake = { 1: 0, 2: 0 }; this.punch = { 1: 0, 2: 0 };
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.split ? 1.25 : 1.6);
    const w = Math.max(2, window.innerWidth || this.canvas.clientWidth || 960), h = Math.max(2, window.innerHeight || this.canvas.clientHeight || 600);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.W = w; this.H = h;
  }

  setArena(arena, sport) {
    this.arena = arena; this.sport = sport;
    // pantulan lingkungan (IBL) lembut: memberi kilap pada lantai kayu, raket, dan volume pada karakter
    if (!arena.scene.environment) {
      if (!this._env) { const pm = new THREE.PMREMGenerator(this.renderer); this._env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
      arena.scene.environment = this._env; arena.scene.environmentIntensity = 0.42;
    }
  }
  setSplit(split) { this.split = split; this._resize(); }

  viewAspect() { return this.split ? (this.W / 2) / this.H : this.W / this.H; }

  _fov(cam, aspect, minH) {
    // pertahankan sudut pandang horizontal minimum agar layar sempit tetap lega
    const hf = THREE.MathUtils.degToRad(minH);
    let vf = 2 * Math.atan(Math.tan(hf / 2) / aspect);
    vf = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(vf), 48, 82);
    cam.fov = vf; cam.aspect = aspect; cam.updateProjectionMatrix();
  }

  /** arah pandang kamera pemain (datar). P1 menghadap -Z, P2 menghadap +Z. */
  static viewDir(slot) { return new THREE.Vector3(0, 0, slot === 1 ? -1 : 1); }

  snapCameras(players) { this._follow(0, players, true); }

  _follow(dt, players, snap = false) {
    const C = CAM[this.sport];
    const aspect = this.viewAspect();
    for (const slot of [1, 2]) {
      if (slot === 2 && !this.split) continue;
      const p = players[slot - 1]; if (!p) continue;
      const cam = this.cams[slot];
      this._fov(cam, aspect, C.minHFov);
      if (this.punch[slot] > 0.01) { cam.fov += this.punch[slot]; cam.updateProjectionMatrix(); this.punch[slot] *= Math.exp(-7 * dt); }
      const dir = Stage.viewDir(slot);
      const pos = p.pos;
      const tx = pos.x - dir.x * C.dist, tz = pos.z - dir.z * C.dist;
      const lim = this.sport === 'football' ? 25 : 11.3;
      const target = V.set(tx, C.height, THREE.MathUtils.clamp(tz, -lim, lim));
      const k = snap ? 1 : 1 - Math.exp(-C.follow * dt);
      cam.position.lerp(target, k);
      const lt = new THREE.Vector3(pos.x + dir.x * C.lead, C.lookY, pos.z + dir.z * C.lead);
      this.lookAt[slot].lerp(lt, snap ? 1 : 1 - Math.exp(-(C.follow + 1.5) * dt));
      const sh = this.shake[slot]; this.shake[slot] = Math.max(0, sh - dt * 3);
      cam.position.y += (Math.random() - 0.5) * sh * 0.08;
      cam.lookAt(this.lookAt[slot]);
    }
  }

  render(dt, players) {
    const r = this.renderer;
    if (!this.arena) return;
    if (this.arena.update) this.arena.update(dt);
    r.shadowMap.needsUpdate = true;
    r.setScissorTest(true);
    if (this.mode === 'lobby') {
      this.orbit += dt * 0.12;
      const c = this.lobbyCam, R = this.sport === 'football' ? 14 : 9.5;
      c.aspect = this.W / this.H; c.fov = 50; c.updateProjectionMatrix();
      c.position.set(Math.sin(this.orbit) * R, 3.4, Math.cos(this.orbit) * R);
      c.lookAt(0, 1.1, 0);
      r.setViewport(0, 0, this.W, this.H); r.setScissor(0, 0, this.W, this.H);
      r.render(this.arena.scene, c);
      return;
    }
    this._follow(dt, players);
    if (!this.split) {
      r.setViewport(0, 0, this.W, this.H); r.setScissor(0, 0, this.W, this.H);
      r.render(this.arena.scene, this.cams[1]);
    } else {
      const hw = Math.floor(this.W / 2);
      r.setViewport(0, 0, hw, this.H); r.setScissor(0, 0, hw, this.H); r.render(this.arena.scene, this.cams[1]);
      r.shadowMap.needsUpdate = false;
      r.setViewport(hw, 0, this.W - hw, this.H); r.setScissor(hw, 0, this.W - hw, this.H); r.render(this.arena.scene, this.cams[2]);
    }
  }
}
