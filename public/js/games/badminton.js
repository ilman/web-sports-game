// Badminton tunggal: servis, reli, net, penanda jatuh kok, CPU.
import * as THREE from 'three';
import { BAD } from '../arenas.js';
import { makeShuttle } from '../props.js';
import { WIN_SCORE, clamp, lerpAngle, angDiff, fwdOf, rightOf, makePlayer, movePlayer } from './common.js';

const GRAV = 9.8, K = 0.2;           // gravitasi & hambatan kuadratik kok
const REACH = 1.6;                   // jangkauan dari bahu raket
const SPEED_WALK = 4.3, SPEED_RUN = 6.6;
const { halfL, halfW, netH } = BAD;

function stepShuttle(pos, vel, dt) {
  const sp = vel.length();
  vel.x -= K * sp * vel.x * dt;
  vel.y -= (GRAV + K * sp * vel.y) * dt;
  vel.z -= K * sp * vel.z * dt;
  pos.addScaledVector(vel, dt);
}

/** simulasi lintasan: kembalikan {x,z,t,netY} saat menyentuh lantai */
function simulate(pos0, vel0, maxT = 6) {
  const p = pos0.clone(), v = vel0.clone();
  let t = 0, netY = null, maxY = p.y; const dt = 1 / 120;
  while (t < maxT) {
    const pz = p.z;
    stepShuttle(p, v, dt); t += dt;
    if (p.y > maxY) maxY = p.y;
    if ((pz > 0) !== (p.z > 0) && netY === null) netY = p.y;
    if (p.y <= 0.03 && v.y < 0) return { x: p.x, z: p.z, t, netY, maxY };
  }
  return { x: p.x, z: p.z, t, netY, maxY };
}

// Puncak lambungan maksimum: kamera (tinggi 3.1, menunduk ~15°) masih melihat kok sampai ±4.5 m
const MAX_APEX = 4.3;

/** kecepatan awal pada sudut tertentu agar kok mendarat sejauh dist */
function shotAt(from, ux, uz, dist, ang) {
  const a = THREE.MathUtils.degToRad(ang);
  let lo = 4, hi = 80, best = null;
  for (let i = 0; i < 18; i++) {
    const s = (lo + hi) / 2;
    const v = new THREE.Vector3(ux * Math.cos(a) * s, Math.sin(a) * s, uz * Math.cos(a) * s);
    const r = simulate(from, v);
    best = { v, r };
    if (Math.hypot(r.x - from.x, r.z - from.z) < dist) lo = s; else hi = s;
  }
  return best;
}

/** cari kecepatan awal agar kok mendarat di (tx,tz), melewati net, tanpa melambung keluar layar */
function solveShot(from, tx, tz, angle0, minNet = netH + 0.28) {
  const dx = tx - from.x, dz = tz - from.z, dist = Math.hypot(dx, dz) || 0.001;
  const ux = dx / dist, uz = dz / dist;
  const netOk = (r) => r.netY === null || r.netY >= minNet;
  // 1) turunkan sudut sampai puncaknya di bawah MAX_APEX (selama masih lewat net)
  let found = null;
  for (let ang = angle0; ang >= -12; ang -= 3) {
    const b = shotAt(from, ux, uz, dist, ang);
    if (!netOk(b.r)) break;
    found = b;
    if (b.r.maxY <= MAX_APEX) break;
  }
  if (found) return found.v;
  // 2) sudut awal tidak lewat net: naikkan sedikit demi sedikit
  for (let ang = angle0 + 4; ang <= 78; ang += 4) {
    const b = shotAt(from, ux, uz, dist, ang);
    if (netOk(b.r)) return b.v;
  }
  const a = THREE.MathUtils.degToRad(78);
  return new THREE.Vector3(ux * Math.cos(a) * 20, Math.sin(a) * 20, uz * Math.cos(a) * 20);
}

export class BadmintonGame {
  constructor(ctx) {
    this.ctx = ctx; // {scene, arena, athletes:[a1,a2], hub, mode, sfx, banner(text,kind,ms), rumble(slot,ms), onScore(), onEnd(winner), stage}
    this.sport = 'badminton';
    this.score = [0, 0];
    this.players = [makePlayer(1, ctx.athletes[0], false), makePlayer(2, ctx.athletes[1], ctx.mode === 'solo')];
    this.server = 1;
    this.state = 'serve';
    this.stateT = 0;
    this.lastHitter = 0;
    this.hints = { 1: '', 2: '' };
    this.paused = false;
    this.finished = false;
    this.shuttle = { obj: makeShuttle(), pos: new THREE.Vector3(), vel: new THREE.Vector3(), state: 'held', q: new THREE.Quaternion() };
    ctx.scene.add(this.shuttle.obj);
    this.shadow = null;
    this._buildMarkers();
    for (const p of this.players) {
      ctx.scene.add(p.athlete.root);
      p.athlete.onContact = (a) => this._contact(p, a);
    }
    this.predT = 0;
    this.resetServe(false);
  }

  dispose() {
    const s = this.ctx.scene;
    s.remove(this.shuttle.obj, this.landMark, this.predMark, this.shShadow);
    for (const p of this.players) { s.remove(p.athlete.root); p.athlete.onContact = null; }
  }

  _buildMarkers() {
    const s = this.ctx.scene;
    const ringG = new THREE.RingGeometry(0.28, 0.4, 32).rotateX(-Math.PI / 2);
    this.predMark = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: 0xffe38a, transparent: true, opacity: 0.9, depthWrite: false }));
    this.predMark.position.y = 0.04; this.predMark.renderOrder = 3; this.predMark.visible = false;
    this.landMark = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.55, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x41e07a, transparent: true, opacity: 0.95, depthWrite: false }));
    this.landMark.position.y = 0.045; this.landMark.renderOrder = 3; this.landMark.visible = false;
    const tick = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false }));
    tick.position.y = 0.01; this.landMark.add(tick);
    this.shShadow = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a1c4a, transparent: true, opacity: 0.35, depthWrite: false }));
    this.shShadow.position.y = 0.03;
    s.add(this.predMark, this.landMark, this.shShadow);
  }

  // ------------------------------------------------------------------ alur
  resetMatch() {
    this.score = [0, 0]; this.server = 1; this.finished = false;
    this.ctx.onScore(this.score);
    for (const p of this.players) p.athlete.setMood(null);
    this.resetServe(false);
  }

  resetServe(announce = true) {
    this.state = 'serve'; this.stateT = 0; this.lastHitter = 0;
    const sv = this.server, rc = sv === 1 ? 2 : 1;
    const parity = (this.score[sv - 1] % 2 === 0) ? 1 : -1;
    const ps = this.players[sv - 1], pr = this.players[rc - 1];
    const zs = sv === 1 ? 1 : -1;
    const sx = parity * 1.1 * (sv === 1 ? 1 : -1);   // servis dari petak kanan/kiri sesuai skor
    ps.pos.set(sx, 0, zs * 3.7);
    pr.pos.set(-sx, 0, -zs * 4.2);                    // penerima menyilang (diagonal)
    for (const p of this.players) { p.vel.set(0, 0, 0); p.yaw = p.slot === 1 ? Math.PI : 0; p.athlete.setMood(null); p.athlete.action = null; p.cpu = { t: 0, plan: null, cool: 0 }; }
    this.shuttle.state = 'held';
    this.landMark.visible = false; this.predMark.visible = false;
    this.ctx.stage.snapCameras(this.players);
    this.serveWait = 0;
    this.cpuServeAt = 1.1 + Math.random() * 0.7;
    this.ctx.sfx.whistle();
  }

  // ------------------------------------------------------------------ input
  _readInputs(dt) {
    for (const p of this.players) {
      if (p.isCpu) { p.inp = this._cpu(p, dt); continue; }
      p.inp = this.ctx.hub.read(p.slot);
      // mode gerak: sempurnakan vektor ayunan yang datang terlambat, dan kejar kok otomatis
      if (p.inp.refine && p.athlete.action && !p.athlete.contacted && p.athlete.action.inp) p.athlete.action.inp.sw = p.inp.refine;
      if (this.ctx.motionOn(p.slot) && Math.hypot(p.inp.mx, p.inp.my) < 0.15 && !this.finished && this.state !== 'point') {
        const m = this._assistMove(p, dt); p.inp.mx = m.mx; p.inp.my = m.my; p.inp.run = m.run;
      }
    }
  }

  /** mode gerak: karakter bergerak sendiri ke titik pukul kok; pemain hanya mengayunkan tangan */
  _assistMove(p, dt) {
    const out = { mx: 0, my: 0, run: false };
    const side = p.slot === 1 ? 1 : -1, sh = this.shuttle;
    if (this.state === 'serve') return out;
    let goal = new THREE.Vector3(0, 0, side * 3.4);
    if (this.state === 'rally' && sh.state === 'flight' && this.lastHitter !== p.slot) {
      p.asT = (p.asT || 0) - dt;
      if (p.asT <= 0 || !p.asPlan) { p.asT = 0.08; p.asPlan = this._predictHit(side); }
      if (p.asPlan) {
        goal.set(clamp(p.asPlan.pos.x, -halfW - 0.3, halfW + 0.3), 0, p.asPlan.pos.z + side * 0.25);
        goal.z = side > 0 ? clamp(goal.z, 0.8, halfL + 1) : clamp(goal.z, -halfL - 1, -0.8);
      }
    } else p.asPlan = null;
    const dx = goal.x - p.pos.x, dz = goal.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.15) {
      const sp = d > 1.2 ? 1 : d / 1.2, f = fwdOf(p.slot), r = rightOf(p.slot);
      const nx = dx / d * sp, nz = dz / d * sp;
      out.mx = nx * r.x + nz * r.z; out.my = nx * f.x + nz * f.z; out.run = d > 2.2;
    }
    return out;
  }

  _predictHit(side) {
    const sh = this.shuttle, pp = sh.pos.clone(), vv = sh.vel.clone();
    let t = 0; const h = 1 / 60;
    while (t < 4) {
      stepShuttle(pp, vv, h); t += h;
      if ((pp.z * side > 0 && pp.y < 1.9 && vv.y < 0.5) || pp.y < 0.05) return { pos: pp.clone(), t };
    }
    return null;
  }

  _heldPos(p, out = new THREE.Vector3()) {
    const f = fwdOf(p.slot), r = rightOf(p.slot);
    return out.set(p.pos.x + f.x * 0.45 - r.x * 0.12, 1.15, p.pos.z + f.z * 0.45 - r.z * 0.12);
  }

  // ------------------------------------------------------------------ update
  update(dt) {
    if (this.paused) { this._animateOnly(dt); return; }
    this.stateT += dt;
    this._readInputs(dt);
    const sh = this.shuttle;

    for (const p of this.players) {
      const side = p.slot === 1 ? 1 : -1;
      const bounds = (pos) => {
        pos.x = clamp(pos.x, -halfW - 0.5, halfW + 0.5);
        pos.z = side > 0 ? clamp(pos.z, 0.55, halfL + 1.4) : clamp(pos.z, -halfL - 1.4, -0.55);
      };
      const frozen = this.state === 'point' || this.finished;
      if (frozen) { p.inp = { mx: 0, my: 0, run: false, act: false, acts: 0, power: 0.8 }; }
      const sm = p.isCpu ? [0.85, 1, 1.1][this.ctx.level ?? 1] : 1;
      movePlayer(p, dt, SPEED_WALK * sm, SPEED_RUN * sm, bounds, 0.3);
      // tombol aksi
      if (p.inp.acts > 0 && !p.athlete.busy && !frozen) this._tryAct(p);
      this._facing(p, dt);
      // arahkan lengan ke titik kontak selama ancang-ancang
      if (p.athlete.action && !p.athlete.contacted) this._aimArm(p);
      const holding = this.state === 'serve' && p.slot === this.server && sh.state === 'held';
      p.athlete.holding = holding;
      p.athlete.lookTarget = holding && !p.athlete.busy ? null : sh.pos;
      p.athlete.update(dt, p.vel, p.yaw);
      p.athlete.root.position.set(p.pos.x, 0, p.pos.z);
    }

    // kok
    if (this.state === 'serve' || sh.state === 'held') {
      const sv = this.players[this.server - 1];
      if (!sv.athlete.busy || !sv.athlete.contacted) {
        const held = sv.athlete.leftHandWorld(new THREE.Vector3()); held.y -= 0.28; // dijepit di ujung bulu, gabus menghadap bawah
        if (sv.athlete.action && sv.athlete.action.kind === 'serve' && !sv.athlete.contacted) {
          const a = sv.athlete, d = a.action.def, w = clamp(a.actionT / (d.wind + d.snap), 0, 1);
          const head = a.headWorld(new THREE.Vector3());
          sh.pos.copy(held).lerp(head, w * w);
          sh.pos.y += Math.sin(Math.min(1, a.actionT / (d.wind + d.snap)) * Math.PI) * 0.28 * (1 - w);
        } else sh.pos.copy(held);
      }
      sh.vel.set(0, 0, 0);
      this._orient(sh, new THREE.Vector3(0, -1, 0), dt, true);
    } else if (sh.state === 'flight') {
      const steps = Math.ceil(dt / (1 / 120)), h = dt / steps;
      for (let i = 0; i < steps && sh.state === 'flight'; i++) this._flight(h);
      this._orient(sh, sh.vel, dt, false);
    } else if (sh.state === 'dead') {
      // kok jatuh ke lantai & menggelinding sedikit
      sh.vel.multiplyScalar(Math.exp(-5 * dt)); sh.pos.addScaledVector(sh.vel, dt);
    }
    sh.obj.position.copy(sh.pos);
    this.shShadow.position.set(sh.pos.x, 0.03, sh.pos.z);
    const hh = clamp(1 - sh.pos.y / 8, 0.25, 1); this.shShadow.scale.setScalar(0.7 + hh * 0.7); this.shShadow.material.opacity = 0.18 + hh * 0.22;
    this._updatePrediction(dt);

    // transisi keadaan
    if (this.state === 'point' && this.stateT > 2.1 && !this.finished) { this.resetServe(true); }
    this._hints();
  }

  _animateOnly(dt) {
    for (const p of this.players) p.athlete.update(dt, new THREE.Vector3(), p.yaw);
  }

  _facing(p, dt) {
    const base = p.slot === 1 ? Math.PI : 0;
    let target = base;
    const sh = this.shuttle;
    if (p.athlete.busy && sh.state === 'flight') {
      const dx = sh.pos.x - p.pos.x, dz = sh.pos.z - p.pos.z;
      target = base + clamp(angDiff(base, Math.atan2(dx, dz)), -1.0, 1.0);
    } else {
      target = base + clamp((p.slot === 1 ? 1 : -1) * p.vel.x * -0.05, -0.35, 0.35); // sedikit condong ke arah gerak
    }
    p.yaw = lerpAngle(p.yaw, target, 1 - Math.exp(-12 * dt));
  }

  // ------------------------------------------------------------------ aksi pemukul
  _tryAct(p) {
    const sh = this.shuttle;
    const ath = p.athlete;
    if (this.state === 'serve') {
      if (p.slot !== this.server) return;
      ath.startAction('serve', { power: p.inp.power, inp: { ...p.inp } });
      this.ctx.sfx.swish();
      return;
    }
    if (this.state !== 'rally') return;
    const high = sh.pos.y > 1.65;
    ath.startAction(high ? 'swingHigh' : 'swingMid', { power: p.inp.power, inp: { ...p.inp } });
    this.ctx.sfx.swish();
  }

  _aimArm(p) {
    const ath = p.athlete, a = ath.action; if (!a) return;
    const d = a.def, tC = d.wind + d.snap, rem = Math.max(0, tC - ath.actionT);
    let target;
    if (a.kind === 'serve') target = this._heldPos(p).add(new THREE.Vector3(0, 0.1, 0));
    else {
      const pp = this.shuttle.pos.clone(), vv = this.shuttle.vel.clone();
      let t = 0; const h = 1 / 90;
      while (t < rem) { stepShuttle(pp, vv, h); t += h; }
      target = pp;
    }
    const loc = ath.root.worldToLocal(target.clone().sub(new THREE.Vector3(0, 0, 0)));
    const sh = ath.root.worldToLocal(ath.shoulderWorld(new THREE.Vector3()));
    const dx = loc.x - sh.x, dy = loc.y - sh.y, dz = loc.z - sh.z;
    ath.aim = {
      az: clamp(Math.atan2(dx, Math.max(dz, 0.05)), -1.4, 1.4),
      el: clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.7, 1.45),
    };
  }

  _contact(p, a) {
    const ctx = this.ctx, sh = this.shuttle, ath = p.athlete;
    const head = ath.headWorld(new THREE.Vector3());
    if (a.kind === 'serve') {
      if (this.state !== 'serve' || p.slot !== this.server) return;
      const sgn = p.slot === 1 ? -1 : 1;           // arah ke lawan (z)
      const inp = a.inp || p.inp;
      const r = rightOf(p.slot);
      let tz = sgn * (3.6 + (inp.my > 0.4 ? -1.4 : inp.my < -0.4 ? 1.8 : 0.5));
      let tx = r.x * clamp(inp.mx, -1, 1) * 1.9;
      if (Math.abs(inp.mx) < 0.2) tx = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 1.2);
      if (inp.sw) { tz = sgn * (2.6 + inp.sw.p * 3.4); if (Math.abs(inp.sw.dx) > 0.2) tx = r.x * inp.sw.dx * 2.2; }
      if (p.isCpu) tx = (Math.random() - 0.5) * 3.4;
      sh.pos.copy(head);
      sh.vel.copy(solveShot(sh.pos, tx, tz, 52));
      sh.state = 'flight'; this.state = 'rally'; this.stateT = 0; this.lastHitter = p.slot; this.hitCount = 1;
      ctx.sfx.hit(0.6); ctx.rumble(p.slot, 40);
      ctx.fx.burst(head, 8, 0xffffff, 2, 0.35, 4);
      return;
    }
    if (this.state !== 'rally' || sh.state !== 'flight') return;
    // validasi: kok di sisi pemain, bukan pemukul terakhir, dalam jangkauan bahu
    const side = p.slot === 1 ? 1 : -1;
    const shoulder = ath.shoulderWorld(new THREE.Vector3());
    const dist = sh.pos.distanceTo(shoulder);
    const onSide = sh.pos.z * side > -0.7;
    const reach = ctx.motionOn(p.slot) ? REACH * 1.2 : REACH; // mode gerak: toleransi lebih longgar
    if (!onSide || this.lastHitter === p.slot || dist > reach) { ctx.rumble(p.slot, 15); return; }
    const quality = 1 - clamp((dist - 0.6) / (reach - 0.6), 0, 1) * 0.6;
    const high = a.kind === 'swingHigh' && sh.pos.y > 1.7;
    const inp = a.inp || p.inp;
    const sw0 = inp.sw;
    const smash = high && (inp.run || (sw0 && sw0.dy < -0.3 && sw0.p > 0.65));
    const opp = this.players[p.slot === 1 ? 1 : 0];
    this._launch(p, opp, inp, smash, quality, head);
  }

  _launch(p, opp, inp, smash, quality, head) {
    const ctx = this.ctx, sh = this.shuttle;
    const sgn = p.slot === 1 ? -1 : 1;
    const r = rightOf(p.slot);
    // pilih target: joystick kiri/kanan = x, maju = dropshot, mundur = clear dalam
    let tz, ang;
    const sw = inp.sw;
    if (sw) {
      // arah ayunan -> sisi lapangan; kecepatan ayunan -> kedalaman/kekuatan (pelan = dropshot, kencang = clear dalam / smash)
      if (smash) { tz = sgn * (2.6 + (1 - sw.p) * 1.6 + Math.random() * 0.6); ang = -9; }
      else { tz = sgn * (1.2 + sw.p * 4.9); ang = sw.p > 0.7 ? 50 : 38; }
    } else if (smash) { tz = sgn * (2.8 + (1 - Math.abs(inp.my)) * 0.8 + Math.random() * 0.8); ang = -9; }
    else if (inp.my > 0.45) { tz = sgn * (1.3 + Math.random() * 0.5); ang = 38; }
    else if (inp.my < -0.45) { tz = sgn * (5.7 + Math.random() * 0.4); ang = 50; }
    else { tz = sgn * (4.2 + Math.random() * 0.9); ang = 34; }
    let tx;
    if (sw && Math.abs(sw.dx) > 0.22) tx = r.x * clamp(sw.dx, -1, 1) * (halfW - 0.4);
    else if (p.isCpu || Math.hypot(inp.mx, inp.my) < 0.2) {
      // bantuan arah: menjauhi posisi lawan
      tx = clamp(-opp.pos.x * 0.9 + (Math.random() - 0.5) * 1.6, -halfW + 0.5, halfW - 0.5);
    } else tx = r.x * clamp(inp.mx, -1, 1) * (halfW - 0.45);
    // ketidaktepatan bila kontak buruk
    const err = (1 - quality) * 2.2 + (p.isCpu ? this.cpuErr() : 0);
    tx += (Math.random() - 0.5) * err * 1.4; tz += (Math.random() - 0.5) * err * 1.8 * sgn;
    sh.pos.copy(head);
    sh.vel.copy(solveShot(sh.pos, tx, tz, ang, smash ? netH + 0.12 : netH + 0.28));
    if (smash) sh.vel.multiplyScalar(sw ? 1.0 + sw.p * 0.2 : 1.12);
    this.lastHitter = p.slot; this.hitCount = (this.hitCount || 0) + 1;
    if (smash) { ctx.sfx.smash(); ctx.stage.shake[p.slot === 1 ? 2 : 1] = 0.5; }
    else ctx.sfx.hit(quality);
    ctx.rumble(p.slot, smash ? 90 : 55);
    ctx.fx.burst(head, smash ? 26 : 12, smash ? 0xff8a1f : 0xfff2a8, smash ? 5 : 3, 0.45, 5);
    ctx.stage.punch[p.slot] += smash ? 7 : 3;
  }

  cpuErr() { return 0.35; }

  // ------------------------------------------------------------------ fisika kok
  _flight(dt) {
    const sh = this.shuttle;
    const pz = sh.pos.z;
    stepShuttle(sh.pos, sh.vel, dt);
    this._trailT = (this._trailT || 0) - dt;
    if (this._trailT <= 0 && sh.vel.length() > 5) { this._trailT = 0.018; this.ctx.fx.trail(sh.pos, sh.vel.length() > 20 ? 0xff6a3d : 0xffb347, 0.42); }
    // jaring
    if ((pz > 0) !== (sh.pos.z > 0) && sh.pos.y < netH && Math.abs(sh.pos.x) < halfW + 0.2) {
      sh.pos.z = pz > 0 ? 0.06 : -0.06; sh.vel.z *= -0.12; sh.vel.x *= 0.3; sh.vel.y = Math.min(sh.vel.y, 0.5);
      this.ctx.sfx.bounce();
    }
    if (sh.pos.y <= 0.03 && sh.vel.y < 0) { sh.pos.y = 0.03; this._landed(); }
  }

  _landed() {
    const sh = this.shuttle;
    sh.state = 'dead';
    sh.vel.multiplyScalar(0.05);
    const x = sh.pos.x, z = sh.pos.z;
    const inCourt = Math.abs(x) <= halfW + 0.04 && Math.abs(z) <= halfL + 0.04;
    const landSide = z > 0 ? 1 : 2;               // sisi lapangan tempat kok jatuh (P1 di z>0)
    const hitter = this.lastHitter || this.server;
    const opp = hitter === 1 ? 2 : 1;
    let winner, reason;
    if (inCourt && landSide === opp) { winner = hitter; reason = 'IN'; }
    else if (!inCourt && landSide === opp) { winner = opp; reason = 'OUT'; }
    else { winner = opp; reason = inCourt ? 'JATUH DI SISI SENDIRI' : 'OUT'; }
    this.ctx.fx.burst(new THREE.Vector3(x, 0.05, z), 14, reason === 'IN' ? 0xdfffe9 : 0xffb0a8, 2.2, 0.5, 6);
    this.landMark.visible = true; this.landMark.position.set(x, 0.045, z);
    this.landMark.material.color.set(reason === 'IN' ? 0x41e07a : 0xff4b4b);
    this.predMark.visible = false;
    this._awardPoint(winner, reason);
  }

  _awardPoint(winner, reason) {
    if (this.state === 'point') return;
    this.state = 'point'; this.stateT = 0;
    this.score[winner - 1]++;
    this.server = winner;
    this.ctx.onScore(this.score);
    const loser = winner === 1 ? 2 : 1;
    this.players[winner - 1].athlete.setMood('cheer');
    this.players[loser - 1].athlete.setMood('sad');
    this.ctx.sfx.point();
    this.ctx.fx.confetti(new THREE.Vector3(this.players[winner - 1].pos.x, 1.6, this.players[winner - 1].pos.z), 50);
    if (this.score[winner - 1] >= WIN_SCORE) {
      this.finished = true;
      setTimeout(() => { if (this.finished) this.ctx.onEnd(winner); }, 1700);
    }
  }

  _updatePrediction(dt) {
    const sh = this.shuttle;
    if (sh.state !== 'flight') { if (sh.state === 'held') this.predMark.visible = false; return; }
    this.predT -= dt;
    if (this.predT <= 0) {
      this.predT = 0.06;
      const r = simulate(sh.pos, sh.vel, 5);
      this.predMark.position.set(r.x, 0.04, r.z);
      this.predMark.visible = true;
      const inC = Math.abs(r.x) <= halfW && Math.abs(r.z) <= halfL;
      this.predMark.material.color.set(inC ? 0xffe38a : 0xff6a4a);
      this._predLand = r;
    }
    const s = 1 + Math.sin(performance.now() * 0.012) * 0.12; this.predMark.scale.set(s, 1, s);
  }

  _orient(sh, dir, dt, snap) {
    const d = dir.clone();
    if (d.lengthSq() < 0.5) return;
    d.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    if (snap) sh.q.copy(q); else sh.q.slerp(q, 1 - Math.exp(-18 * dt));
    sh.obj.quaternion.copy(sh.q);
  }

  // ------------------------------------------------------------------ CPU
  _cpu(p, dt) {
    const inp = { mx: 0, my: 0, run: false, act: false, acts: 0, power: 0.8 };
    const c = p.cpu, sh = this.shuttle;
    if (this.state === 'point' || this.finished) return inp;
    const side = p.slot === 1 ? 1 : -1;
    if (this.state === 'serve') {
      c.t += dt;
      if (p.slot === this.server && c.t > this.cpuServeAt && !p.athlete.busy) { inp.acts = 1; }
      // kembali ke posisi
      return inp;
    }
    // reli
    c.cool -= dt; c.plan = c.plan || null;
    c.t += dt;
    const incoming = sh.state === 'flight' && this.lastHitter !== p.slot;
    let goal = new THREE.Vector3(0, 0, side * 3.4); // posisi tengah
    if (incoming) {
      if (c.t > (c.nextPlan || 0)) {
        c.nextPlan = c.t + 0.12;
        c.react = c.react ?? 0;
        // cari titik pukul: saat kok turun ke ketinggian ~1.5 di sisi CPU
        const pp = sh.pos.clone(), vv = sh.vel.clone();
        let t = 0, hit = null; const h = 1 / 60;
        while (t < 4) {
          stepShuttle(pp, vv, h); t += h;
          if (pp.z * side > 0 && pp.y < 1.9 && vv.y < 0.5) { hit = { pos: pp.clone(), t }; break; }
          if (pp.y < 0.05) { hit = { pos: pp.clone(), t }; break; }
        }
        c.plan = hit;
        if (hit && c.errorOffset === undefined) c.errorOffset = 0;
        if (hit && !c.decided) {
          // keputusan bisa/gagal: kok keras dan jauh lebih sulit
          const dFar = Math.hypot(hit.pos.x - p.pos.x, hit.pos.z - p.pos.z);
          const hard = clamp((dFar - 2.5) / 5, 0, 1) + (vv.length() > 20 ? 0.15 : 0);
          c.willMiss = Math.random() < clamp((0.12 + hard * 0.5 + (this.hitCount || 0) * 0.012) * [1.8, 1, 0.5][this.ctx.level ?? 1], 0, 0.8);
          c.missMode = Math.random() < 0.55 ? 'skip' : 'late';
          c.offX = (Math.random() - 0.5) * (c.willMiss ? 2.6 : 0.5);
          c.decided = true;
        }
      }
      if (c.plan) {
        goal.set(c.plan.pos.x + (c.offX || 0), 0, c.plan.pos.z + side * 0.25);
        goal.x = clamp(goal.x, -halfW - 0.3, halfW + 0.3);
        goal.z = side > 0 ? clamp(goal.z, 0.8, halfL + 1) : clamp(goal.z, -halfL - 1, -0.8);
      }
    } else { c.decided = false; c.plan = null; }
    // gerak menuju tujuan (konversi ke joystick relatif kamera)
    const dx = goal.x - p.pos.x, dz = goal.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.18) {
      const sp = d > 1.2 ? 1 : d / 1.2;
      const f = fwdOf(p.slot), r = rightOf(p.slot);
      const nx = dx / d * sp, nz = dz / d * sp;
      inp.mx = nx * r.x + nz * r.z; inp.my = nx * f.x + nz * f.z;
      inp.run = d > 2.4 && incoming;
    }
    // ayunan: mulai bila kok akan masuk jangkauan dalam waktu ancang-ancang
    if (incoming && c.plan && !p.athlete.busy && c.cool <= 0) {
      const lead = (c.plan.pos.y > 1.65 ? 0.23 : 0.21);
      const shoulder = p.athlete.shoulderWorld(new THREE.Vector3());
      const near = c.plan.pos.distanceTo(shoulder) < REACH * 1.15;
      // CPU bisa gagal: tidak mengayun sama sekali, atau mengayun terlambat
      const startAt = c.willMiss ? (c.missMode === 'skip' ? -1 : 0.02) : lead + 0.02;
      if (c.plan.t <= startAt && near) {
        inp.acts = 1; c.cool = 0.5;
        inp.my = Math.random() < 0.18 ? 1 : Math.random() < 0.3 ? -1 : 0; // variasi dropshot / clear
        inp.run = c.plan.pos.y > 1.75 && Math.random() < 0.45;
        inp.mx = (Math.random() - 0.5) * 1.4;
      }
    }
    return inp;
  }

  // ------------------------------------------------------------------ petunjuk
  _hints() {
    const h = { 1: '', 2: '' };
    const ctx = this.ctx;
    const ph = (slot) => (ctx.motionOn && ctx.motionOn(slot)) ? 'ayunkan tangan' : (ctx.hasPhone && ctx.hasPhone(slot)) ? 'ayunkan HP / tekan AKSI' : 'tekan AKSI';
    if (this.state === 'serve') {
      for (const slot of [1, 2]) {
        if (slot === this.server) h[slot] = this.players[slot - 1].isCpu ? '' : `P${slot} melakukan servis — ${ph(slot)}`;
        else h[slot] = `P${this.server} melakukan servis · bersiap menerima`;
      }
      if (this.players[this.server - 1].isCpu) h[1] = `P${this.server} (CPU) melakukan servis`;
    } else if (this.state === 'rally') {
      for (const slot of [1, 2]) {
        const p = this.players[slot - 1]; if (p.isCpu) continue;
        const side = slot === 1 ? 1 : -1;
        const sh = this.shuttle;
        if (sh.state === 'flight' && this.lastHitter !== slot && sh.pos.z * side > -0.5) {
          const shoulder = p.athlete.shoulderWorld(new THREE.Vector3());
          const d = sh.pos.distanceTo(shoulder);
          const mo = ctx.motionOn && ctx.motionOn(slot);
          h[slot] = d < REACH + 1.2 ? `Kok dekat! ${ph(slot)} untuk memukul${mo ? ' · pelan = dropshot, kencang = clear' : ''}` : (mo ? 'Karakter mengejar kok…' : 'Dekati kok (joystick) lalu pukul');
          if (sh.pos.y > 1.7 && d < REACH + 1.2) h[slot] += ' · LARI+AKSI = smash';
        }
      }
    }
    this.hints = h;
  }
}
