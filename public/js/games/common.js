import * as THREE from 'three';

export const WIN_SCORE = 5;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };
export const angDiff = (a, b) => ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;

/** arah "maju" kamera pemain: P1 menghadap -Z, P2 menghadap +Z */
export const fwdOf = (slot) => new THREE.Vector3(0, 0, slot === 1 ? -1 : 1);
export const rightOf = (slot) => new THREE.Vector3(slot === 1 ? 1 : -1, 0, 0); // fwd x up

export function makePlayer(slot, athlete, isCpu) {
  return {
    slot, athlete, isCpu,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(),
    yaw: slot === 1 ? Math.PI : 0,
    inp: { mx: 0, my: 0, run: false, act: false, acts: 0, power: 0.8, swing: false },
    cpu: { t: 0, plan: null, cool: 0 },
  };
}

/** gerak pemain: joystick (x kanan layar, y maju kamera) -> bidang dunia */
export function movePlayer(p, dt, speedWalk, speedRun, bounds, busyFactor = 0.35) {
  const f = fwdOf(p.slot), r = rightOf(p.slot);
  const { mx, my, run } = p.inp;
  const mag = Math.min(1, Math.hypot(mx, my));
  const sp = (run ? speedRun : speedWalk) * (p.athlete.busy ? busyFactor : 1);
  const dx = (r.x * mx + f.x * my), dz = (r.z * mx + f.z * my);
  const tvx = dx * sp, tvz = dz * sp;
  const k = 1 - Math.exp(-(mag > 0.05 ? 13 : 16) * dt);
  p.vel.x += (tvx - p.vel.x) * k; p.vel.z += (tvz - p.vel.z) * k;
  p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
  bounds(p.pos);
  return mag;
}
