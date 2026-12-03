// Sepak bola arcade 1v1: dribel, tendang, gol, kick-off, CPU.
import * as THREE from 'three';
import { FB } from '../arenas.js';
import { makeBall, makeBlobShadow } from '../props.js';
import { WIN_SCORE, clamp, lerpAngle, angDiff, fwdOf, rightOf, makePlayer, movePlayer } from './common.js';

const { halfL, halfW, goalW, goalH, goalD, wallZ, wallX, ballR } = FB;
const SPEED_WALK = 4.6, SPEED_RUN = 7.0, CPU_WALK = 4.0, CPU_RUN = 5.3;

export class FootballGame {
  constructor(ctx) {
    this.ctx = ctx;
    this.sport = 'football';
    this.score = [0, 0];
    this.players = [makePlayer(1, ctx.athletes[0], false), makePlayer(2, ctx.athletes[1], ctx.mode === 'solo')];
    this.state = 'kickoff'; this.stateT = 0;
    this.hints = { 1: '', 2: '' };
    this.paused = false; this.finished = false;
    this.ball = { mesh: makeBall(ballR), pos: new THREE.Vector3(), vel: new THREE.Vector3(), owner: 0, lock: [0, 0], lastTouch: 0, spin: new THREE.Vector3() };
    this.ballShadow = makeBlobShadow(0.55, 0.5);
    this.locator = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xffe38a }));
    this.locator.add(new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.5, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0x10224a, side: THREE.BackSide })));
    ctx.scene.add(this.ball.mesh, this.ballShadow, this.locator);
    for (const p of this.players) {
      ctx.scene.add(p.athlete.root);
      p.athlete.onContact = (a) => this._kickContact(p, a);
      p.athlete.stance = 'relaxed';
    }
    this.kickoffTeam = 1;
    this._buildAim();
    this.resetKickoff(false);
  }

  _buildAim() {
    // panah arah tendangan di lantai untuk pemain yang menguasai bola
    const shape = new THREE.Shape(); shape.moveTo(-0.22, 0); shape.lineTo(-0.22, 1.1); shape.lineTo(-0.5, 1.1); shape.lineTo(0, 1.8); shape.lineTo(0.5, 1.1); shape.lineTo(0.22, 1.1); shape.lineTo(0.22, 0); shape.closePath();
    this.aim = [1, 2].map((slot) => {
      const m = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: slot === 1 ? 0x7fa4ff : 0xff8e93, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
      m.position.y = 0.05; m.renderOrder = 3; m.visible = false; this.ctx.scene.add(m); return m;
    });
  }

  _aim(dt) {
    for (const p of this.players) {
      const m = this.aim[p.slot - 1];
      const show = this.ball.owner === p.slot && !p.isCpu && this.state === 'play';
      m.visible = show; if (!show) continue;
      const f = fwdOf(p.slot), r = rightOf(p.slot), i = p.inp;
      let dx = Math.sin(p.yaw), dz = Math.cos(p.yaw);
      if (Math.hypot(i.mx, i.my) > 0.35) { dx = r.x * i.mx + f.x * i.my; dz = r.z * i.mx + f.z * i.my; }
      m.position.set(this.ball.pos.x, 0.05, this.ball.pos.z); m.rotation.y = Math.atan2(dx, dz) + Math.PI;
      m.material.opacity = 0.55 + Math.sin(performance.now() * 0.008) * 0.2;
    }
  }

  dispose() {
    const s = this.ctx.scene;
    s.remove(this.ball.mesh, this.ballShadow, this.locator, ...this.aim);
    for (const p of this.players) { s.remove(p.athlete.root); p.athlete.onContact = null; }
  }

  resetMatch() {
    this.score = [0, 0]; this.finished = false; this.kickoffTeam = 1;
    this.ctx.onScore(this.score);
    this.resetKickoff(false);
  }

  resetKickoff(announce = true) {
    const [a, b] = this.players;
    a.pos.set(-1.7, 0, 4.6); b.pos.set(1.7, 0, -4.6);
    for (const p of this.players) { p.vel.set(0, 0, 0); p.yaw = p.slot === 1 ? Math.PI : 0; p.athlete.setMood(null); p.athlete.action = null; p.cpu = { t: 0, plan: null, cool: 0 }; }
    const ball = this.ball;
    ball.pos.set(0, ballR, 0); ball.vel.set(0, 0, 0); ball.owner = 0; ball.lock = [0, 0];
    this.state = 'kickoff'; this.stateT = 0;
    this.ctx.stage.snapCameras(this.players);
    this.ctx.sfx.whistle();
    if (announce) this.ctx.banner('Kick-off!', 'info', 1400);
  }

  _readInputs(dt) {
    for (const p of this.players) {
      if (p.isCpu) { p.inp = this._cpu(p, dt); continue; }
      p.inp = this.ctx.hub.read(p.slot);
      if (p.inp.refine && p.athlete.action && !p.athlete.contacted && p.athlete.action.inp) p.athlete.action.inp.sw = p.inp.refine;
      if (this.ctx.motionOn(p.slot) && Math.hypot(p.inp.mx, p.inp.my) < 0.15 && this.state === 'play') {
        const m = this._assistMove(p); p.inp.mx = m.mx; p.inp.my = m.my; p.inp.run = m.run;
      }
    }
  }

  /** mode gerak: kejar bola otomatis; saat menguasai bola giring ke gawang lalu berhenti di jarak tembak */
  _assistMove(p) {
    const out = { mx: 0, my: 0, run: false }, ball = this.ball;
    const atkZ = p.slot === 1 ? -halfL : halfL;
    let tx, tz;
    if (ball.owner === p.slot) {
      if (Math.abs(atkZ - p.pos.z) < 9) return out;
      tx = 0; tz = atkZ;
    } else { tx = ball.pos.x + ball.vel.x * 0.2; tz = ball.pos.z + ball.vel.z * 0.2; }
    const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.2) {
      const sp = d > 1.5 ? 1 : d / 1.5, f = fwdOf(p.slot), r = rightOf(p.slot);
      const nx = dx / d * sp, nz = dz / d * sp;
      out.mx = nx * r.x + nz * r.z; out.my = nx * f.x + nz * f.z; out.run = ball.owner !== p.slot && d > 4;
    }
    return out;
  }

  update(dt) {
    if (this.paused) { for (const p of this.players) p.athlete.update(dt, new THREE.Vector3(), p.yaw); return; }
    this.stateT += dt;
    if (this.state === 'kickoff' && this.stateT > 1.4) { this.state = 'play'; this.stateT = 0; }
    this._readInputs(dt);
    const frozen = this.state === 'goal' || this.finished || this.state === 'kickoff';
    for (const p of this.players) {
      if (frozen) p.inp = { mx: 0, my: 0, run: false, act: false, acts: 0, power: 0.8 };
      const walk = p.isCpu ? CPU_WALK : SPEED_WALK, run = p.isCpu ? CPU_RUN : SPEED_RUN;
      const sm = p.isCpu ? [0.85, 1, 1.12][this.ctx.level ?? 1] : 1;
      movePlayer(p, dt, walk * sm, run * sm, (pos) => { pos.x = clamp(pos.x, -wallX + 0.8, wallX - 0.8); pos.z = clamp(pos.z, -wallZ + 0.8, wallZ - 0.8); }, 0.45);
      // sinkronkan lock kontrol
      if (p.inp.acts > 0 && !p.athlete.busy && this.state === 'play') {
        p.athlete.startAction('kick', { power: p.inp.power, inp: { ...p.inp } });
        this.ctx.sfx.swish();
      }
      // arah hadap
      const sp = Math.hypot(p.vel.x, p.vel.z);
      if (this.state === 'goal') { /* selebrasi: hadap kamera pemenang */ }
      else if (p.athlete.busy && p.athlete.action.kind === 'kick') { /* tetap */ }
      else if (sp > 0.7) p.yaw = lerpAngle(p.yaw, Math.atan2(p.vel.x, p.vel.z), 1 - Math.exp(-14 * dt));
      p.athlete.lookTarget = this.ball.pos;
      p.athlete.update(dt, p.vel, p.yaw);
      p.athlete.root.position.set(p.pos.x, 0, p.pos.z);
    }
    // pemisahan antar pemain
    const [a, b] = this.players;
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.9 && d > 0.001) { const push = (0.9 - d) / 2; a.pos.x -= dx / d * push; a.pos.z -= dz / d * push; b.pos.x += dx / d * push; b.pos.z += dz / d * push; }

    // bola: 2 sub-langkah
    for (let i = 0; i < 2; i++) this._ball(dt / 2);
    this.ball.mesh.position.copy(this.ball.pos);
    // gulir bola
    const bv = this.ball.vel; const sp2 = Math.hypot(bv.x, bv.z);
    if (sp2 > 0.05) { const ax = new THREE.Vector3(bv.z, 0, -bv.x).normalize(); this.ball.mesh.rotateOnWorldAxis(ax, (sp2 * dt) / ballR); }
    this._trailT = (this._trailT || 0) - dt;
    if (this._trailT <= 0 && Math.hypot(bv.x, bv.z) > 12) { this._trailT = 0.03; this.ctx.fx.trail(this.ball.pos, 0xffffff, 0.3); }
    this._aim(dt);
    this.ballShadow.position.set(this.ball.pos.x, 0.03, this.ball.pos.z);
    this.locator.position.set(this.ball.pos.x, this.ball.pos.y + 1.05 + Math.sin(performance.now() * 0.006) * 0.1, this.ball.pos.z);
    this.locator.rotation.y += dt * 2.5;
    const s = clamp(1 - this.ball.pos.y / 6, 0.4, 1); this.ballShadow.scale.setScalar(s); this.ballShadow.material.opacity = 0.2 + 0.35 * s;

    if (this.state === 'goal' && this.stateT > 2.4 && !this.finished) { this.kickoffTeam = this.kickoffTeam === 1 ? 2 : 1; this.resetKickoff(true); }
    this._hints();
  }

  // ------------------------------------------------------------------ bola
  _footPoint(p) { const f = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)); return { x: p.pos.x + f.x * 0.55, z: p.pos.z + f.z * 0.55, f }; }

  _ball(dt) {
    const ball = this.ball, pos = ball.pos, vel = ball.vel;
    const t = performance.now() / 1000;
    ball.lock[0] = Math.max(0, ball.lock[0] - dt); ball.lock[1] = Math.max(0, ball.lock[1] - dt);

    if (this.state !== 'goal') this._control(dt);

    // gravitasi & hambatan
    vel.y -= 9.8 * dt;
    const sp = vel.length(); vel.multiplyScalar(1 - 0.05 * dt * Math.min(sp, 25) / 10);
    pos.addScaledVector(vel, dt);
    // lantai
    if (pos.y <= ballR) {
      pos.y = ballR;
      if (vel.y < -1.2) { vel.y *= -0.52; if (vel.y > 1.4) { this.ctx.sfx.bounce(); this.ctx.fx.burst(pos, 5, 0xe8f6d0, 1.2, 0.35, 5); } vel.x *= 0.96; vel.z *= 0.96; }
      else vel.y = 0;
      const f = Math.exp(-(this.state === 'goal' ? 2.2 : 1.05) * dt);
      vel.x *= f; vel.z *= f;
    }
    this._goalAndWalls();
  }

  _control(dt) {
    const ball = this.ball, pos = ball.pos, vel = ball.vel;
    // siapa yang paling dekat dengan bola (kontrol / rebut)
    let best = 0, bestD = 1.05;
    for (const p of this.players) {
      if (ball.lock[p.slot - 1] > 0) continue;
      const fp = this._footPoint(p);
      const d = Math.hypot(pos.x - (p.pos.x + (fp.x - p.pos.x) * 0.6), pos.z - (p.pos.z + (fp.z - p.pos.z) * 0.6));
      if (pos.y > 0.75) continue;
      if (d < bestD) { bestD = d; best = p.slot; }
    }
    if (ball.owner && best && best !== ball.owner) {
      // rebut hanya bila lebih dekat dengan selisih jelas
      const cur = this.players[ball.owner - 1], fp = this._footPoint(cur);
      const dCur = Math.hypot(pos.x - fp.x, pos.z - fp.z);
      if (bestD > dCur - 0.18 && dCur < 1.0) best = ball.owner;
    }
    if (best !== ball.owner) { if (best && ball.owner) this.ctx.sfx.bounce(); ball.owner = best; }
    if (!ball.owner) return;
    const p = this.players[ball.owner - 1];
    if (p.athlete.busy && p.athlete.action.kind === 'kick') return;
    const sp = Math.hypot(p.vel.x, p.vel.z);
    const dir = sp > 0.6 ? new THREE.Vector3(p.vel.x / sp, 0, p.vel.z / sp) : new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const off = 0.7 + Math.min(sp, 7) * 0.035;
    const tx = p.pos.x + dir.x * off - dir.z * 0.26, tz = p.pos.z + dir.z * off + dir.x * 0.26; // bola di depan kaki kanan agar terlihat
    // pegas ke kaki: kecepatan bola mengikuti pemain + tarikan ke titik dribel
    const k = 11;
    let ax = p.vel.x + (tx - pos.x) * k, az = p.vel.z + (tz - pos.z) * k;
    const max = Math.max(6, sp * 1.25 + 2);
    const l = Math.hypot(ax, az); if (l > max) { ax = ax / l * max; az = az / l * max; }
    const w = 1 - Math.exp(-14 * dt);
    vel.x += (ax - vel.x) * w; vel.z += (az - vel.z) * w;
    ball.lastTouch = p.slot;
  }

  _goalAndWalls() {
    const ball = this.ball, pos = ball.pos, vel = ball.vel;
    const gw = goalW / 2;
    const inMouthX = Math.abs(pos.x) < gw;
    // tiang & mistar gawang
    for (const gz of [-halfL, halfL]) {
      for (const sx of [-1, 1]) {
        const px = sx * gw, dx = pos.x - px, dz = pos.z - gz, d = Math.hypot(dx, dz);
        if (d < ballR + 0.09 && pos.y < goalH) {
          const nx = dx / (d || 1), nz = dz / (d || 1);
          pos.x = px + nx * (ballR + 0.09); pos.z = gz + nz * (ballR + 0.09);
          const vn = vel.x * nx + vel.z * nz;
          if (vn < 0) { vel.x -= 1.7 * vn * nx; vel.z -= 1.7 * vn * nz; if (Math.abs(vn) > 2) this.ctx.sfx.post(); }
        }
      }
      if (inMouthX && Math.abs(pos.z - gz) < ballR + 0.09 && Math.abs(pos.y - goalH) < ballR + 0.09) {
        const dy = pos.y - goalH, dz = pos.z - gz, d = Math.hypot(dy, dz) || 1;
        pos.y = goalH + dy / d * (ballR + 0.09); pos.z = gz + dz / d * (ballR + 0.09);
        const vn = vel.y * (dy / d) + vel.z * (dz / d);
        if (vn < 0) { vel.y -= 1.6 * vn * (dy / d); vel.z -= 1.6 * vn * (dz / d); this.ctx.sfx.post(); }
      }
    }
    // gol: bola melewati garis di antara tiang dan di bawah mistar
    if (this.state === 'play') {
      if (pos.z < -halfL - ballR * 0.2 && inMouthX && pos.y < goalH) this._goal(1);
      else if (pos.z > halfL + ballR * 0.2 && inMouthX && pos.y < goalH) this._goal(2);
    }
    // jaring gawang (setelah melewati garis)
    for (const s of [-1, 1]) {
      if (s * pos.z > halfL && inMouthX && this.state === 'goal') {
        if (s * pos.z > halfL + goalD - ballR) { pos.z = s * (halfL + goalD - ballR); vel.z *= -0.15; vel.x *= 0.5; }
        if (Math.abs(pos.x) > gw - ballR) { pos.x = Math.sign(pos.x) * (gw - ballR); vel.x *= -0.2; }
        if (pos.y > goalH - ballR) { pos.y = goalH - ballR; vel.y *= -0.2; }
      }
    }
    // dinding pembatas
    const wx = wallX - 0.25 - ballR, wz = wallZ - 0.25 - ballR;
    if (Math.abs(pos.x) > wx && !(Math.abs(pos.z) > halfL && inMouthX)) { pos.x = Math.sign(pos.x) * wx; vel.x *= -0.65; }
    if (Math.abs(pos.z) > wz) { pos.z = Math.sign(pos.z) * wz; vel.z *= -0.65; }
  }

  _goal(scorer) {
    if (this.state === 'goal') return;
    this.state = 'goal'; this.stateT = 0;
    this.score[scorer - 1]++;
    this.ctx.onScore(this.score);
    this.ball.owner = 0;
    this.kickoffTeam = scorer === 1 ? 2 : 1;
    const other = scorer === 1 ? 2 : 1;
    this.players[scorer - 1].athlete.setMood('cheer');
    this.players[other - 1].athlete.setMood('sad');
    this.ctx.sfx.goal();
    this.ctx.fx.confetti(new THREE.Vector3(this.ball.pos.x, 1.5, this.ball.pos.z + (scorer === 1 ? 1 : -1) * -0.5), 90);
    this.ctx.banner(`GOOOL! P${scorer}`, scorer === 1 ? 'p1' : 'p2', 2200);
    this.ctx.stage.shake[1] = this.ctx.stage.shake[2] = 0.6;
    if (this.score[scorer - 1] >= WIN_SCORE) {
      this.finished = true;
      setTimeout(() => { if (this.finished) this.ctx.onEnd(scorer); }, 1900);
    }
    // arahkan pemain ke kamera masing-masing agar selebrasi terlihat
    this.players[scorer - 1].yaw = scorer === 1 ? 0 : Math.PI;
  }

  _kickContact(p, a) {
    const ball = this.ball, ctx = this.ctx;
    if (this.state !== 'play') return;
    const fp = this._footPoint(p);
    const d = Math.hypot(ball.pos.x - fp.x, ball.pos.z - fp.z);
    if (d > 1.35 || ball.pos.y > 1.3) { ctx.rumble(p.slot, 15); return; }
    const inp = a.inp || p.inp;
    // arah: joystick bila ada, kalau tidak arah hadap; bantuan arah ke gawang lawan
    let dir;
    const f = fwdOf(p.slot), r = rightOf(p.slot);
    const sw = inp.sw;
    if (sw) {
      // ayunan: arah kiri/kanan membelokkan tendangan dari garis ke gawang lawan
      const base = new THREE.Vector3(0, 0, p.slot === 1 ? -halfL : halfL).sub(new THREE.Vector3(ball.pos.x, 0, ball.pos.z)).normalize();
      dir = base.clone().addScaledVector(r, sw.dx * 0.9).normalize();
    } else if (Math.hypot(inp.mx, inp.my) > 0.35) dir = new THREE.Vector3(r.x * inp.mx + f.x * inp.my, 0, r.z * inp.mx + f.z * inp.my).normalize();
    else dir = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const goalZ = p.slot === 1 ? -halfL : halfL;
    const toGoal = new THREE.Vector3(0, 0, goalZ).sub(new THREE.Vector3(ball.pos.x, 0, ball.pos.z));
    const ga = Math.atan2(toGoal.x, toGoal.z), da = Math.atan2(dir.x, dir.z);
    const diff = angDiff(da, ga);
    if (!sw && Math.abs(diff) < 0.75) {
      // bidik ke dalam mulut gawang
      const aim = new THREE.Vector3(clamp(ball.pos.x + dir.x * 8, -goalW / 2 + 0.5, goalW / 2 - 0.5), 0, goalZ).sub(new THREE.Vector3(ball.pos.x, 0, ball.pos.z));
      const aa = Math.atan2(aim.x, aim.z);
      const na = da + angDiff(da, aa) * 0.7;
      dir.set(Math.sin(na), 0, Math.cos(na));
    }
    const power = sw ? sw.p : clamp(a.power ?? inp.power ?? 0.8, 0.5, 1);
    const speed = sw ? 7 + power * 15 : 10.5 + power * 11 + (inp.run ? 1.5 : 0);
    const lift = sw ? 0.8 + power * 1.6 + Math.max(0, sw.dy) * 5 : 1.1 + power * 2.6;
    ball.vel.set(dir.x * speed + p.vel.x * 0.3, lift, dir.z * speed + p.vel.z * 0.3);
    ball.pos.y = Math.max(ball.pos.y, ballR + 0.05);
    ball.owner = 0; ball.lock[p.slot - 1] = 0.45; ball.lastTouch = p.slot;
    ctx.sfx.kick(power); ctx.rumble(p.slot, 70);
    ctx.fx.burst(new THREE.Vector3(ball.pos.x, 0.15, ball.pos.z), 14, 0xe8f6d0, 3, 0.5, 6);
    ctx.stage.punch[p.slot] += 3 + power * 3;
  }

  // ------------------------------------------------------------------ CPU
  _cpu(p, dt) {
    const inp = { mx: 0, my: 0, run: false, act: false, acts: 0, power: 0.85 };
    const c = p.cpu, ball = this.ball;
    if (this.state !== 'play' || this.stateT < [1.0, 0.55, 0.3][this.ctx.level ?? 1]) return inp; // CPU butuh waktu bereaksi saat kick-off
    c.cool = Math.max(0, c.cool - dt);
    const f = fwdOf(p.slot), r = rightOf(p.slot);
    const opp = this.players[p.slot === 1 ? 1 : 0];
    const myGoalZ = p.slot === 1 ? halfL : -halfL;
    const atkGoalZ = -myGoalZ;
    const hasBall = ball.owner === p.slot;
    let tx, tz;
    c.t += dt;
    if (hasBall) {
      // serang: menggiring ke gawang lawan, sedikit zig-zag, tembak saat dekat
      const dGoal = Math.abs(atkGoalZ - p.pos.z);
      tx = Math.sin(c.t * 1.3) * 3.2; tz = atkGoalZ;
      if (dGoal < 3) tx = Math.sin(c.t * 2) * 1.2;
      const shootRange = 11;
      const toOpp = Math.hypot(opp.pos.x - p.pos.x, opp.pos.z - p.pos.z);
      if (dGoal < shootRange && !p.athlete.busy && c.cool <= 0 && (Math.abs(p.pos.x) < 6)) {
        // hadapkan ke sudut gawang yang jauh dari lawan lalu tendang
        c.shoot = (c.shoot || 0) + dt;
        if (c.shoot > 0.25 + Math.random() * 0.2) {
          const side = opp.pos.x > 0 ? -1 : 1;
          const aimX = side * (goalW / 2 - 0.8) + (Math.random() - 0.5) * 1.8;
          const dx = aimX - p.pos.x, dz = atkGoalZ - p.pos.z, l = Math.hypot(dx, dz);
          // ubah arah ke joystick relatif kamera
          const nx = dx / l, nz = dz / l;
          inp.mx = nx * r.x + nz * r.z; inp.my = nx * f.x + nz * f.z;
          inp.acts = 1; inp.power = 0.75 + Math.random() * 0.25;
          c.cool = 1.2; c.shoot = 0;
          // jangan bergerak saat membidik
          return inp;
        }
      } else c.shoot = 0;
    } else {
      // kejar & rebut bola (prediksi singkat); bertahan bila lawan menyerang
      const lead = clamp(Math.hypot(ball.vel.x, ball.vel.z) * 0.25, 0, 3);
      tx = ball.pos.x + ball.vel.x * 0.25;
      tz = ball.pos.z + ball.vel.z * 0.25;
      if (ball.owner === opp.slot) {
        // posisi di antara bola & gawang sendiri bila lawan di dekat gawang CPU
        const distOppGoal = Math.abs(myGoalZ - ball.pos.z);
        if (distOppGoal < 9) { tx = ball.pos.x * 0.6; tz = ball.pos.z + (myGoalZ - ball.pos.z) * 0.18; }
      }
    }
    const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 0.12) {
      const nx = dx / d, nz = dz / d, sp = d > 1.5 ? 1 : d / 1.5;
      inp.mx = (nx * r.x + nz * r.z) * sp; inp.my = (nx * f.x + nz * f.z) * sp;
      inp.run = d > 5 && !hasBall;
    }
    // tendangan bebas bila bola dekat & mengarah ke gawang lawan
    if (!hasBall && !p.athlete.busy && c.cool <= 0 && ball.pos.y < 0.9) {
      const fp = this._footPoint(p);
      if (Math.hypot(ball.pos.x - fp.x, ball.pos.z - fp.z) < 0.7 && Math.abs(atkGoalZ - ball.pos.z) < 14 && Math.random() < dt * 2.5) {
        inp.acts = 1; c.cool = 1.0;
        const ddx = (Math.random() - 0.5) * 3 - ball.pos.x, ddz = atkGoalZ - ball.pos.z, l = Math.hypot(ddx, ddz);
        inp.mx = (ddx / l) * r.x + (ddz / l) * r.z; inp.my = (ddx / l) * f.x + (ddz / l) * f.z;
      }
    }
    return inp;
  }

  _hints() {
    const h = { 1: '', 2: '' };
    const ph = (slot) => (this.ctx.motionOn && this.ctx.motionOn(slot)) ? 'ayunkan tangan (kencang = kuat, kiri/kanan = arah)' : (this.ctx.hasPhone && this.ctx.hasPhone(slot)) ? 'ayunkan HP / tekan AKSI' : 'tekan AKSI';
    if (this.state === 'kickoff') { h[1] = h[2] = 'Kick-off! Rebut bola lebih dulu'; }
    else if (this.state === 'play') {
      for (const slot of [1, 2]) {
        const p = this.players[slot - 1]; if (p.isCpu) continue;
        const d = Math.hypot(this.ball.pos.x - p.pos.x, this.ball.pos.z - p.pos.z);
        if (this.ball.owner === slot) h[slot] = `Giring ke gawang · ${ph(slot)} untuk menendang`;
        else if (this.ctx.motionOn && this.ctx.motionOn(slot)) h[slot] = 'Karakter mengejar bola…';
        else if (d < 4) h[slot] = 'Dekati bola untuk menggiring';
        else h[slot] = 'Kejar bola (LARI untuk ngebut)';
      }
    }
    this.hints = h;
  }
}
