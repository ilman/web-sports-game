// Athlete: karakter skinned (rig Mixamo-style) + animasi prosedural bersama (satu rig, satu set animasi).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { COLORS, makeRacket, makeBlobShadow } from './props.js';

export const ATHLETE_SCALE = 1.6;
const cache = {};
const loader = new GLTFLoader();

export function loadCharacterModel(name) {
  if (!cache[name]) {
    cache[name] = new Promise((res, rej) => loader.load(`/models/${name}.glb`, res, undefined, rej));
  }
  return cache[name];
}

const ease = (t) => t * t * (3 - 2 * t);
const D = Math.PI / 180;

// pose: nama tulang -> [rx, ry, rz] derajat, dalam sumbu karakter (X kiri, Y atas, Z depan)
const P = {
  // siap (badminton / umum)
  ready: {
    Hips: [6, 0, 0], Spine: [4, 0, 0], Spine1: [4, 0, 0], Head: [-8, 0, 0],
    LeftUpLeg: [-20, 0, -6], LeftLeg: [34, 0, 0], LeftFoot: [-14, 0, 0],
    RightUpLeg: [-20, 0, 6], RightLeg: [34, 0, 0], RightFoot: [-14, 0, 0],
    RightArm: [-55, 10, -14], RightForeArm: [-65, 0, 0], RightHand: [-20, 0, 0],
    LeftArm: [-30, 0, 24], LeftForeArm: [-50, 0, 0],
  },
  // badminton: ancang-ancang di atas kepala (raket ke belakang)
  windHigh: {
    Hips: [4, -14, 0], Spine: [-10, -16, 0], Spine1: [-14, -12, 0], Spine2: [-8, -10, 0], Head: [-10, 8, 0],
    RightArm: [-150, 0, -50], RightForeArm: [-120, 0, 0], RightHand: [-40, 0, 0],
    LeftArm: [-80, 0, 50], LeftForeArm: [-30, 0, 0],
    LeftUpLeg: [-28, 0, 0], LeftLeg: [30, 0, 0], RightUpLeg: [20, 0, 0], RightLeg: [30, 0, 0],
  },
  windMid: {
    Hips: [4, -22, 0], Spine: [0, -24, 0], Spine1: [0, -20, 0], Head: [-4, 14, 0],
    RightArm: [-40, 0, -85], RightForeArm: [-95, 0, 0], RightHand: [-10, 0, 0],
    LeftArm: [-50, 0, 40], LeftForeArm: [-30, 0, 0],
    LeftUpLeg: [-20, 0, 0], LeftLeg: [30, 0, 0], RightUpLeg: [-10, 0, 6], RightLeg: [28, 0, 0],
  },
  windServe: {
    Hips: [6, 6, 0], Spine: [4, 8, 0], Head: [-14, 0, 0],
    RightArm: [10, 0, -30], RightForeArm: [-40, 0, 0], RightHand: [10, 0, 0],
    LeftArm: [-70, 0, 20], LeftForeArm: [-80, 0, 0],
    LeftUpLeg: [-20, 0, 0], LeftLeg: [28, 0, 0], RightUpLeg: [-12, 0, 0], RightLeg: [30, 0, 0],
  },
  followHigh: {
    Hips: [10, 18, 0], Spine: [14, 20, 0], Spine1: [14, 16, 0], Spine2: [8, 12, 0], Head: [6, -10, 0],
    RightArm: [-35, -35, -25], RightForeArm: [-25, 0, 0], RightHand: [20, 0, 0],
    LeftArm: [30, 0, 40], LeftForeArm: [-40, 0, 0],
    LeftUpLeg: [25, 0, 0], LeftLeg: [20, 0, 0], RightUpLeg: [-18, 0, 0], RightLeg: [45, 0, 0], RightFoot: [30, 0, 0],
  },
  followMid: {
    Hips: [6, 26, 0], Spine: [4, 30, 0], Spine1: [4, 22, 0], Head: [0, -16, 0],
    RightArm: [-60, 45, 30], RightForeArm: [-30, 0, 0], RightHand: [10, 0, 0],
    LeftArm: [10, 0, 50], LeftForeArm: [-30, 0, 0],
    LeftUpLeg: [10, 0, 0], LeftLeg: [24, 0, 0], RightUpLeg: [-12, 0, 0], RightLeg: [40, 0, 0],
  },
  followServe: {
    Hips: [8, -8, 0], Spine: [6, -10, 0], Head: [-8, 0, 0],
    RightArm: [-95, 0, -10], RightForeArm: [-25, 0, 0], RightHand: [10, 0, 0],
    LeftArm: [-20, 0, 40], LeftForeArm: [-40, 0, 0],
    LeftUpLeg: [-22, 0, 0], LeftLeg: [26, 0, 0], RightUpLeg: [-5, 0, 0], RightLeg: [22, 0, 0],
  },
  // sepak bola: tendangan
  windKick: {
    Hips: [-4, 0, 0], Spine: [-10, -12, 0], Spine1: [-6, -10, 0], Head: [10, 0, 0],
    RightUpLeg: [48, 0, 0], RightLeg: [88, 0, 0], RightFoot: [30, 0, 0],
    LeftUpLeg: [-12, 0, 0], LeftLeg: [22, 0, 0],
    LeftArm: [-45, 0, 55], LeftForeArm: [-40, 0, 0], RightArm: [-30, 0, -40], RightForeArm: [-40, 0, 0],
  },
  contactKick: {
    Hips: [10, 6, 0], Spine: [12, 10, 0], Spine1: [8, 6, 0], Head: [18, 0, 0],
    RightUpLeg: [-62, 0, 0], RightLeg: [12, 0, 0], RightFoot: [-30, 0, 0],
    LeftUpLeg: [-14, 0, 0], LeftLeg: [34, 0, 0],
    LeftArm: [-40, 0, 60], LeftForeArm: [-30, 0, 0], RightArm: [30, 0, -50], RightForeArm: [-40, 0, 0],
  },
  followKick: {
    Hips: [16, 12, 0], Spine: [18, 16, 0], Spine1: [10, 8, 0], Head: [14, 0, 0],
    RightUpLeg: [-92, 0, 0], RightLeg: [26, 0, 0], RightFoot: [-20, 0, 0],
    LeftUpLeg: [-22, 0, 0], LeftLeg: [46, 0, 0],
    LeftArm: [-35, 0, 70], LeftForeArm: [-30, 0, 0], RightArm: [40, 0, -60], RightForeArm: [-40, 0, 0],
  },
  cheer: {
    Spine: [-6, 0, 0], Head: [-12, 0, 0],
    LeftArm: [-165, 0, 25], LeftForeArm: [-10, 0, 0], RightArm: [-165, 0, -25], RightForeArm: [-10, 0, 0],
    LeftUpLeg: [-8, 0, 0], RightUpLeg: [-8, 0, 0],
  },
  sad: {
    Spine: [16, 0, 0], Spine1: [10, 0, 0], Head: [28, 0, 0],
    LeftArm: [8, 0, 8], RightArm: [8, 0, -8], LeftForeArm: [-14, 0, 0], RightForeArm: [-14, 0, 0],
  },
};
for (const k in P) for (const b in P[k]) P[k][b] = P[k][b].map((v) => v * D);

const ACTIONS = {
  // wind = lama ancang-ancang, snap = menuju kontak, follow = gerak lanjut, rec = kembali siap
  swingHigh: { wind: 0.17, snap: 0.06, follow: 0.24, rec: 0.2, a: 'windHigh', c: null, f: 'followHigh' },
  swingMid: { wind: 0.15, snap: 0.06, follow: 0.22, rec: 0.2, a: 'windMid', c: null, f: 'followMid' },
  serve: { wind: 0.22, snap: 0.07, follow: 0.26, rec: 0.25, a: 'windServe', c: null, f: 'followServe' },
  kick: { wind: 0.16, snap: 0.06, follow: 0.26, rec: 0.2, a: 'windKick', c: 'contactKick', f: 'followKick' },
};

const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm',
  'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];

// Bobot "badan" per verteks (Hips..Spine2) agar motif jersey hanya tercetak di torso, bukan lengan.
const TORSO_BONES = ['Hips', 'Spine', 'Spine1', 'Spine2'];
function ensureTorsoAttr(mesh) {
  const g = mesh.geometry;
  if (g.attributes.aTorso || !g.attributes.skinIndex) return;
  const ids = new Set(mesh.skeleton.bones.map((b, i) => (TORSO_BONES.includes(b.name.replace(/^mixamorig:?/, '')) ? i : -1)).filter((i) => i >= 0));
  const SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, a = new Float32Array(SI.count);
  for (let i = 0; i < SI.count; i++) for (let k = 0; k < 4; k++) if (ids.has(SI.getComponent(i, k))) a[i] += SW.getComponent(i, k);
  g.setAttribute('aTorso', new THREE.BufferAttribute(a, 1));
}

// Tekstur atlas bersifat pastel: geser rona baju/sepatu ke warna identitas tim dan jenuhkan.
// Motif jersey (selempang kuning P1 / dua garis putih P2) dicat langsung di kain, plus rim light lembut agar karakter "pop".
function teamRecolor(mat, kind) {
  mat.onBeforeCompile = (sh) => {
    // posisi istirahat (sebelum skinning) dipakai untuk menandai area badan/baju
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP;\nattribute float aTorso;\nvarying float vTorso;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP = position; vTorso = aTorso;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRP; varying float vTorso;
      vec3 mcRgb2Hsv(vec3 c){ float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn, hh = 0.0;
        if (d > 1e-5) { if (mx == c.r) hh = (c.g - c.b) / d; else if (mx == c.g) hh = (c.b - c.r) / d + 2.0; else hh = (c.r - c.g) / d + 4.0; hh = fract(hh / 6.0 + 1.0); }
        return vec3(hh, mx > 1e-5 ? d / mx : 0.0, mx); }
      vec3 mcHsv2Rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }`);
    // m = kekuatan motif (0..1), mc = warna motif (linear)
    const cobalt = `bool shirt = h > 0.5 && h < 0.7 && hsv.y > 0.1;
      if (shirt) { hit = true; hsv.x = 0.615; hsv.y = clamp(hsv.y * 0.6 + 0.27, 0.0, 0.56); hsv.z = clamp(hsv.z * 0.8 + 0.2, 0.0, 0.97); }
      float sash = abs(1.04 * vRP.x + (vRP.y - 0.585)) / 1.44;
      if (shirt && vTorso > 0.5 && vRP.y > 0.44) m = 1.0 - smoothstep(0.019, 0.025, sash);
      mc = vec3(1.0, 0.76, 0.26);`;
    const melon = `bool torso = abs(vRP.x) < 0.17 && vRP.y > 0.5 && vRP.y < 0.74;
      bool warm = (h > 0.88 || h < 0.02) && hsv.y > 0.06 && hsv.z > 0.38;
      bool peach = torso && (h > 0.88 || h < 0.11) && hsv.y > 0.05 && hsv.z > 0.45;
      bool mint = vRP.y > 0.44 && vRP.y < 0.74 && h > 0.12 && h < 0.56 && hsv.y > 0.04 && hsv.z > 0.4; // sisa warna atlas di sisi polo
      if (warm || peach || mint) { hit = true; hsv.x = 0.99; hsv.y = clamp(hsv.y * 0.9 + 0.22, 0.0, 0.5); hsv.z = clamp(hsv.z * 0.8 + 0.2, 0.0, 0.98); }
      if ((warm || peach || mint) && vTorso > 0.5) { float s1 = abs(vRP.y - 0.668), s2 = abs(vRP.y - 0.636); m = 1.0 - smoothstep(0.006, 0.0095, min(s1, s2)); }
      mc = vec3(1.0);`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 lin = diffuseColor.rgb; vec3 hsv = mcRgb2Hsv(lin); float h = hsv.x; float shade = clamp(hsv.z / 0.8, 0.55, 1.05); float m = 0.0; vec3 mc = vec3(1.0); bool hit = false;
        ${kind === 'cobalt' ? cobalt : melon}
        // hanya tulis ulang piksel yang memang diwarnai ulang (round-trip HSV pada kulit bisa bergeser di sebagian GPU)
        if (hit || m > 0.0) diffuseColor.rgb = mix(mcHsv2Rgb(hsv), mc * shade, m); }`)
      .replace('#include <opaque_fragment>', `{ float fr = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0); outgoingLight += vec3(1.0, 0.95, 0.88) * fr * 0.3; }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'teamrecolor6-' + kind;
}

// Ikat kepala yang mengikuti kontur kepala/rambut: iris verteks kepala pada bidang miring (dahi lebih rendah),
// ambil jari-jari per sudut, haluskan, lalu buat pita "bantal" yang menempel.
function headbandGeometry(pts, { y0, tilt = 0.16, height = 0.05, thick = 0.014, seg = 72 }) {
  const slice = pts.filter((p) => Math.abs(p[1] + p[2] * tilt - y0) < 0.03);
  let cx = 0, cz = 0; for (const p of slice) { cx += p[0]; cz += p[2]; } cx /= slice.length || 1; cz /= slice.length || 1;
  const bins = Array.from({ length: seg }, () => []);
  for (const p of slice) { const a = Math.atan2(p[0] - cx, p[2] - cz); bins[((Math.round((a / (Math.PI * 2)) * seg) % seg) + seg) % seg].push(Math.hypot(p[0] - cx, p[2] - cz)); }
  // persentil 80% per sudut (jambul/rambut runcing dibiarkan menembus pita)
  let r = bins.map((b) => { if (!b.length) return NaN; b.sort((x, y) => x - y); return b[Math.floor(b.length * 0.8)]; });
  const med = r.filter((v) => !isNaN(v)).sort((x, y) => x - y)[Math.floor(r.filter((v) => !isNaN(v)).length / 2)] || 0.2;
  r = r.map((v) => (isNaN(v) ? med : Math.min(v, med * 1.18)));
  for (let it = 0; it < 3; it++) r = r.map((v, i) => Math.max(v, (r[(i + seg - 1) % seg] + 2 * v + r[(i + 1) % seg]) / 4)); // isi cekungan
  for (let it = 0; it < 2; it++) r = r.map((v, i) => (r[(i + seg - 2) % seg] + r[(i + seg - 1) % seg] + 2 * v + r[(i + 1) % seg] + r[(i + 2) % seg]) / 6);
  const rows = 7, pos = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, rr = r[i % seg] + 0.006, sx = Math.sin(a), cz2 = Math.cos(a);
    for (let j = 0; j < rows; j++) {
      const v = (j / (rows - 1)) * 2 - 1, bulge = thick * Math.sqrt(1 - v * v * 0.92);
      const x = cx + sx * (rr + bulge), z = cz + cz2 * (rr + bulge);
      pos.push(x, y0 - z * tilt + v * height / 2, z);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rows - 1; j++) { const a = i * rows + j, b = a + rows; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3();

export class Athlete {
  /**
   * @param {string} model nama berkas glb (boy/girl/bald)
   * @param {{color:number, accent:number, label:string}} team
   * @param {'badminton'|'football'} sport
   */
  constructor(modelGltf, team, sport) {
    this.team = team;
    this.sport = sport;
    this.root = new THREE.Group(); // posisi dunia + yaw
    this.body = new THREE.Group(); // bob & lean
    this.root.add(this.body);
    this.model = cloneSkinned(modelGltf.scene);
    this.model.scale.setScalar(ATHLETE_SCALE);
    this.body.add(this.model);
    this.model.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
        const m = o.material.clone();
        m.roughness = 0.82; m.metalness = 0; // jersey matte seperti clay
        if (m.normalScale) m.normalScale.set(0.6, 0.6);
        if (o.isSkinnedMesh) { ensureTorsoAttr(o); this.skinned = o; }
        teamRecolor(m, team.hue);
        o.material = m;
      }
    });
    this.bones = {};
    this.model.traverse((o) => {
      if (o.isBone) { const n = o.name.replace(/^mixamorig:?/, ''); this.bones[n] = o; }
    });
    this.root.updateMatrixWorld(true);
    this.rest = {};
    for (const n of BONES) {
      const b = this.bones[n]; if (!b) continue;
      const parentW = new THREE.Quaternion();
      if (b.parent) b.parent.getWorldQuaternion(parentW);
      // ke sumbu karakter (model tanpa rotasi): world rest = parentW
      this.rest[n] = { q: b.quaternion.clone(), pInv: parentW.clone().invert(), p: parentW.clone() };
    }
    this.shadow = makeBlobShadow(0.95);
    this.root.add(this.shadow);
    this.ring = this._makeRing(team.color);
    this.root.add(this.ring);
    this._attachTeamGear(team);
    if (sport === 'badminton') this._attachRacket();

    // keadaan animasi
    this.phase = 0;
    this.speed = 0; this.localVel = new THREE.Vector2(); // x kanan(+ karakter kiri), y depan
    this.action = null; this.actionT = 0; this.onContact = null; this.contacted = false;
    this.mood = null; this.moodT = 0;
    this.stance = 'ready';
    this.aim = null; // {az, el} untuk arah lengan saat kontak
    this.curPose = {};
    this.holding = false;      // badminton: memegang kok di tangan kiri menjelang servis
    this.lookTarget = null;    // THREE.Vector3 dunia: kepala menoleh ke kok/bola
    this.lookW = 0; this.look = { yaw: 0, pitch: 0 };
    this.accel = new THREE.Vector2(); this._prevLV = new THREE.Vector2();
    this.lean = new THREE.Vector2();
    this.idleT = Math.random() * 10;
    this._tq = new THREE.Quaternion();
    this._snapPose = true;     // frame pertama: langsung ke pose tanpa pelembutan
  }

  dispose() {
    this.root.parent && this.root.parent.remove(this.root);
    this.root.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && o.isSkinnedMesh) o.material.dispose(); });
    this.ring.geometry.dispose(); this.ring.material.dispose();
  }

  _makeRing(color) {
    const g = new THREE.RingGeometry(0.62, 0.74, 40);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false });
    const r = new THREE.Mesh(g, m); r.position.y = 0.03; r.renderOrder = 2;
    return r;
  }

  _socket(boneName, parentWorldAtRest = true) {
    // soket yang sejajar dengan sumbu karakter saat pose istirahat
    const s = new THREE.Object3D();
    this.bones[boneName].add(s);
    // world rest quat of bone = parentW * q ; soket local quat = inverse(world rest quat)
    const wr = this.rest[boneName].p.clone().multiply(this.rest[boneName].q);
    s.quaternion.copy(wr.invert());
    // soket di dalam model berskala; kompensasi skala
    s.scale.setScalar(1 / ATHLETE_SCALE);
    return s;
  }

  /** verteks (pose istirahat) yang dominan digerakkan tulang ini, dalam ruang soket (meter, sumbu karakter) */
  _bonePoints(boneName, socket, minW = 0.5) {
    const mesh = this.skinned; if (!mesh) return [];
    const bi = mesh.skeleton.bones.findIndex((b) => b.name.replace(/^mixamorig:?/, '') === boneName);
    const g = mesh.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    this.root.updateMatrixWorld(true);
    const inv = socket.matrixWorld.clone().invert(), m = inv.multiply(mesh.matrixWorld), out = [];
    for (let i = 0; i < P.count; i++) {
      let w = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === bi) w += SW.getComponent(i, k);
      if (w >= minW) { _v.fromBufferAttribute(P, i).applyMatrix4(m); out.push([_v.x, _v.y, _v.z]); }
    }
    return out;
  }

  _attachTeamGear(team) {
    const mat = new THREE.MeshStandardMaterial({ color: team.color, roughness: 0.75 });
    const matAcc = new THREE.MeshStandardMaterial({ color: team.accent, roughness: 0.75 });
    const sH = this._socket('Head');
    this.headSocket = sH;
    // ikat kepala yang menempel di dahi & rambut (kontur diambil dari mesh kepala)
    const pts = this._bonePoints('Head', sH);
    if (pts.length > 100) {
      let lo = Infinity, hi = -Infinity; for (const p of pts) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
      const band = new THREE.Mesh(headbandGeometry(pts, { y0: lo + (hi - lo) * 0.64 }), mat);
      band.castShadow = true; sH.add(band); this.headBand = band;
      // garis aksen tipis di tengah pita
      const stripe = new THREE.Mesh(headbandGeometry(pts, { y0: lo + (hi - lo) * 0.64, height: 0.012, thick: 0.017 }), matAcc);
      sH.add(stripe);
    }
    // wristbands (sedikit di atas pergelangan, mengikuti lengan bawah)
    for (const side of ['Left', 'Right']) {
      const s = this._socket(side + 'Hand');
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.05, 0.06, 18), matAcc);
      w.position.y = 0.035; w.castShadow = true; s.add(w);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.006, 6, 18), mat); lip.rotation.x = Math.PI / 2; lip.position.y = 0.035; s.add(lip);
    }
    // titik pegang kok di tangan kiri (ujung jari, sumbu karakter saat istirahat: tangan menunjuk ke bawah)
    this.leftGrip = new THREE.Object3D(); this.leftGrip.position.set(0.02, -0.1, 0.03);
    this._socket('LeftHand').add(this.leftGrip);
  }

  leftHandWorld(out = new THREE.Vector3()) { return this.leftGrip.getWorldPosition(out); }

  _attachRacket() {
    const s = this._socket('RightHand');
    this.handSocket = s;
    const r = makeRacket();
    r.position.set(0, -0.05, 0.02);
    s.add(r);
    this.racket = r;
    this.racketHead = r.userData.head;
  }

  /** posisi dunia titik kontak raket / kaki */
  headWorld(out = new THREE.Vector3()) { return this.racketHead.getWorldPosition(out); }
  footWorld(out = new THREE.Vector3()) { return this.bones.RightFoot.getWorldPosition(out); }
  shoulderWorld(out = new THREE.Vector3()) { return this.bones.RightArm.getWorldPosition(out); }

  startAction(kind, opts = {}) {
    if (this.action) return false;
    const def = ACTIONS[kind];
    this.action = { kind, def, ...opts };
    this.actionT = 0; this.contacted = false;
    this.aim = opts.aim || null;
    return true;
  }

  get busy() { return !!this.action; }

  setMood(m) { this.mood = m; this.moodT = 0; }

  update(dt, vel /* kecepatan dunia THREE.Vector3 */, yaw) {
    this.root.rotation.y = yaw;
    // kecepatan lokal terhadap arah hadap karakter (karakter menghadap +Z lokal)
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const lx = vel.x * c - vel.z * s; // sumbu X lokal
    const lz = vel.x * s + vel.z * c; // sumbu Z lokal (depan)
    const sp = Math.hypot(vel.x, vel.z);
    this.localVel.set(THREE.MathUtils.damp(this.localVel.x, lx, 14, dt), THREE.MathUtils.damp(this.localVel.y, lz, 14, dt));
    this.speed = THREE.MathUtils.damp(this.speed, sp, 12, dt);
    // percepatan lokal (untuk condong badan saat mulai lari, mengerem, dan berbelok)
    if (dt > 0) {
      const ax = (this.localVel.x - this._prevLV.x) / dt, ay = (this.localVel.y - this._prevLV.y) / dt;
      this.accel.set(THREE.MathUtils.damp(this.accel.x, ax, 10, dt), THREE.MathUtils.damp(this.accel.y, ay, 10, dt));
    }
    this._prevLV.copy(this.localVel);
    const stepRate = 1.1 + this.speed * 0.42;
    this.phase += dt * stepRate * Math.PI * 2 * Math.min(1, this.speed / 1.2);

    const pose = {};
    const add = (n, x, y, z) => { const p = pose[n] || (pose[n] = [0, 0, 0]); p[0] += x; p[1] += y; p[2] += z; };
    const addPose = (src, w = 1) => { for (const n in src) add(n, src[n][0] * w, src[n][1] * w, src[n][2] * w); };

    const moving = Math.min(1, this.speed / 1.5);
    const sprint = Math.min(1, this.speed / 7);
    // basis: siap
    const base = this.stance === 'relaxed' ? 0.35 : 1;
    addPose(P.ready, base * (1 - moving * 0.7));
    // siklus lari / langkah menyamping
    if (moving > 0.02) {
      const t = this.phase;
      const fwd = THREE.MathUtils.clamp(this.localVel.y / Math.max(this.speed, 0.001), -1, 1) * moving;
      const side = THREE.MathUtils.clamp(this.localVel.x / Math.max(this.speed, 0.001), -1, 1) * moving;
      const amp = 28 + sprint * 30;
      const sw = Math.sin(t), sw2 = Math.sin(t + Math.PI);
      const kneeL = Math.max(0, Math.sin(t + Math.PI / 2)) , kneeR = Math.max(0, Math.sin(t + Math.PI / 2 + Math.PI));
      // maju/mundur
      add('LeftUpLeg', -sw * amp * fwd * D, 0, 0); add('RightUpLeg', -sw2 * amp * fwd * D, 0, 0);
      add('LeftLeg', (kneeL * (30 + sprint * 40) * Math.abs(fwd) + 16 * moving) * D, 0, 0);
      add('RightLeg', (kneeR * (30 + sprint * 40) * Math.abs(fwd) + 16 * moving) * D, 0, 0);
      add('LeftFoot', -kneeL * 10 * D * Math.abs(fwd), 0, 0); add('RightFoot', -kneeR * 10 * D * Math.abs(fwd), 0, 0);
      // menyamping (langkah silang)
      const sa = 24 * side;
      add('LeftUpLeg', 0, 0, (-sw * sa) * D * 1.0 + (side > 0 ? 6 : -6) * D * Math.abs(side));
      add('RightUpLeg', 0, 0, (-sw2 * sa) * D * 1.0 + (side > 0 ? 6 : -6) * D * Math.abs(side));
      // lengan mengayun berlawanan
      const armAmp = (24 + sprint * 24) * Math.abs(fwd);
      add('LeftArm', sw2 * armAmp * D, 0, 10 * D); add('RightArm', sw * armAmp * D, 0, -10 * D);
      add('LeftForeArm', -(40 + sprint * 30) * Math.abs(fwd) * D * moving, 0, 0);
      add('RightForeArm', -(40 + sprint * 30) * Math.abs(fwd) * D * moving, 0, 0);
      add('Spine', (6 + sprint * 12) * fwd * D, Math.sin(t) * 6 * D * Math.abs(fwd), 0);
      add('Hips', 0, -Math.sin(t) * 8 * D * Math.abs(fwd), 0);
      add('Spine1', 0, 0, -side * 6 * D);
      this.body.position.y = Math.abs(Math.sin(t)) * (0.03 + sprint * 0.05) * ATHLETE_SCALE;
    } else {
      this.body.position.y = 0;
    }
    // diam: napas + (badminton) memantul ringan di ujung kaki / (bola) memindah tumpuan berat badan
    const still = 1 - moving;
    if (still > 0.01) {
      this.idleT += dt;
      const t = this.idleT, br = Math.sin(t * 2.1);
      add('Spine1', br * 1.4 * D * still, 0, 0); add('Spine2', br * 1.2 * D * still, 0, 0);
      add('LeftShoulder', 0, 0, -br * 1.5 * D * still); add('RightShoulder', 0, 0, br * 1.5 * D * still);
      if (this.stance === 'ready') {
        const b = (Math.sin(t * 9.0) * 0.5 + 0.5) * still; // siap menerima: lutut memantul kecil
        add('LeftUpLeg', -4 * b * D, 0, 0); add('RightUpLeg', -4 * b * D, 0, 0);
        add('LeftLeg', 8 * b * D, 0, 0); add('RightLeg', 8 * b * D, 0, 0);
        add('LeftFoot', -4 * b * D, 0, 0); add('RightFoot', -4 * b * D, 0, 0);
        this.body.position.y -= b * 0.022;
      } else {
        const s = Math.sin(t * 0.9) * still; // geser tumpuan kiri-kanan
        add('Hips', 0, s * 4 * D, s * 3 * D); add('Spine', 0, -s * 2 * D, -s * 3 * D);
        add('LeftUpLeg', 0, 0, -s * 3 * D); add('RightUpLeg', 0, 0, -s * 3 * D);
        add('LeftLeg', Math.max(0, -s) * 8 * D, 0, 0); add('RightLeg', Math.max(0, s) * 8 * D, 0, 0);
        add('Head', 0, Math.sin(t * 0.37) * 8 * D * still, 0);
      }
    }
    // pegang kok (menjelang servis): tangan kiri di depan dada
    this.holdW = THREE.MathUtils.damp(this.holdW || 0, this.holding && !this.action ? 1 : 0, 10, dt);
    if (this.holdW > 0.01) {
      const w = this.holdW;
      for (const n of ['LeftArm', 'LeftForeArm', 'LeftHand']) if (pose[n]) pose[n] = pose[n].map((v) => v * (1 - w));
      add('LeftArm', -52 * D * w, -18 * D * w, 6 * D * w); add('LeftForeArm', -62 * D * w, 0, 0); add('LeftHand', 12 * D * w, 0, 0);
    }

    // aksi (3 fase: ancang-ancang, kontak, gerak lanjut)
    let actionWeight = 0;
    if (this.action) {
      const a = this.action, d = a.def;
      this.actionT += dt;
      const t = this.actionT;
      const tC = d.wind + d.snap;
      const contactPose = this._contactPose(a, d);
      const windPose = P[d.a], followPose = P[d.f];
      let blend; // peta pose
      const mix = (A, B, w) => { const o = {}; const keys = new Set([...Object.keys(A || {}), ...Object.keys(B || {})]);
        for (const k of keys) { const x = A[k] || [0, 0, 0], y = B[k] || [0, 0, 0]; o[k] = [x[0] + (y[0] - x[0]) * w, x[1] + (y[1] - x[1]) * w, x[2] + (y[2] - x[2]) * w]; } return o; };
      if (t < d.wind) { blend = mix(P.ready, windPose, ease(t / d.wind)); actionWeight = ease(Math.min(1, t / (d.wind * 0.6))); }
      else if (t < tC) { blend = mix(windPose, contactPose, (t - d.wind) / d.snap); actionWeight = 1; }
      else if (t < tC + d.follow) { blend = mix(contactPose, followPose, ease((t - tC) / d.follow)); actionWeight = 1; }
      else if (t < tC + d.follow + d.rec) { const w = (t - tC - d.follow) / d.rec; blend = followPose; actionWeight = 1 - ease(w); }
      else { this.action = null; blend = null; }
      if (!this.contacted && t >= tC) { this.contacted = true; if (this.onContact) this.onContact(a); }
      if (blend) {
        // gantikan pose dasar untuk tulang yang diatur aksi
        for (const n in pose) { if (blend[n]) { pose[n] = pose[n].map((v) => v * (1 - actionWeight)); } else if (a.def.a === 'windKick' || true) { pose[n] = pose[n].map((v) => v * (1 - actionWeight * 0.6)); } }
        for (const n in blend) add(n, blend[n][0] * actionWeight, blend[n][1] * actionWeight, blend[n][2] * actionWeight);
        // lompatan kecil saat smash / tendang
        const k = a.kind;
        if (k === 'swingHigh' && t > d.wind && t < tC + 0.2) this.body.position.y += Math.sin((t - d.wind) / 0.26 * Math.PI) * 0.18;
      }
    }

    // suasana (selebrasi / sedih)
    if (this.mood) {
      this.moodT += dt;
      const w = ease(Math.min(1, this.moodT / 0.25));
      const src = this.mood === 'cheer' ? P.cheer : P.sad;
      for (const n in pose) pose[n] = pose[n].map((v) => v * (1 - w * 0.9));
      addPose(src, w);
      if (this.mood === 'cheer') {
        const j = Math.abs(Math.sin(this.moodT * 7));
        this.body.position.y = j * 0.28 * w;
        add('LeftArm', 0, 0, Math.sin(this.moodT * 14) * 0.18 * w); add('RightArm', 0, 0, -Math.sin(this.moodT * 14) * 0.18 * w);
      }
    }

    // kepala & leher menoleh ke kok/bola (dibatasi, berbagi antara leher dan kepala)
    let lyaw = 0, lpitch = 0, want = 0;
    if (this.lookTarget && this.mood !== 'sad') {
      const tx = this.lookTarget.x - this.root.position.x, tz = this.lookTarget.z - this.root.position.z;
      const c2 = Math.cos(-yaw), s2 = Math.sin(-yaw);
      const lx2 = tx * c2 + tz * s2, lz2 = -tx * s2 + tz * c2; // ke sumbu lokal karakter
      const eyeY = 1.45 + this.body.position.y;
      lyaw = Math.atan2(lx2, lz2);
      lpitch = -Math.atan2(this.lookTarget.y - eyeY, Math.max(0.3, Math.hypot(lx2, lz2)));
      want = Math.abs(lyaw) < 2.0 ? 1 : 0; // jangan memutar kepala ke belakang
    }
    this.lookW = THREE.MathUtils.damp(this.lookW, want * (this.mood === 'cheer' ? 0.3 : 1), 6, dt);
    this.look.yaw = THREE.MathUtils.damp(this.look.yaw, THREE.MathUtils.clamp(lyaw, -1.1, 1.1), 9, dt);
    this.look.pitch = THREE.MathUtils.damp(this.look.pitch, THREE.MathUtils.clamp(lpitch, -0.7, 0.5), 9, dt);
    if (this.lookW > 0.01) {
      const w = this.lookW, ly = this.look.yaw * w, lp = this.look.pitch * w;
      add('Neck', lp * 0.35, ly * 0.4, 0); add('Head', lp * 0.55, ly * 0.45, 0);
      add('Spine2', 0, ly * 0.15, 0);
    }

    // condong badan: ke depan saat sprint/akselerasi, ke samping saat berbelok
    const bank = THREE.MathUtils.clamp(-this.accel.x * 0.018, -0.2, 0.2) + THREE.MathUtils.clamp(-this.localVel.x * 0.012, -0.08, 0.08);
    const pitchLean = THREE.MathUtils.clamp(this.accel.y * 0.012 + this.localVel.y * 0.012, -0.12, 0.2);
    const quiet = this.mood ? 0.2 : 1;
    this.lean.set(THREE.MathUtils.damp(this.lean.x, pitchLean * quiet, 8, dt), THREE.MathUtils.damp(this.lean.y, bank * quiet, 8, dt));
    this.body.rotation.set(this.lean.x, 0, this.lean.y);

    this._applyPose(pose, dt);
    // cincin pemain berdenyut
    this.ring.material.opacity = 0.75 + Math.sin(performance.now() * 0.006) * 0.2;
  }

  _contactPose(a, d) {
    // pose kontak: lengan raket diarahkan ke titik kontak (aim) bila ada
    const kind = a.kind;
    if (kind === 'kick') return P.contactKick;
    const A = this.aim;
    const high = kind === 'swingHigh';
    const base = high
      ? { RightArm: [-165, 0, -10], RightForeArm: [-8, 0, 0], RightHand: [10, 0, 0] }
      : kind === 'serve'
        ? { RightArm: [-70, 0, -5], RightForeArm: [-15, 0, 0], RightHand: [8, 0, 0] }
        : { RightArm: [-90, 0, -10], RightForeArm: [-12, 0, 0], RightHand: [8, 0, 0] };
    const pose = {
      Hips: [high ? 6 : 8, high ? 8 : 14, 0], Spine: [high ? 6 : 4, high ? 10 : 18, 0], Spine1: [4, high ? 8 : 10, 0], Head: [high ? -6 : 4, -6, 0],
      LeftArm: [-30, 0, 55], LeftForeArm: [-30, 0, 0],
      LeftUpLeg: [high ? 4 : -4, 0, 0], LeftLeg: [24, 0, 0], RightUpLeg: [-14, 0, 0], RightLeg: [30, 0, 0],
    };
    for (const k in pose) pose[k] = pose[k].map((v) => v * D);
    for (const k in base) pose[k] = base[k].map((v) => v * D);
    if (A) {
      // arahkan lengan: el = elevasi dari bahu (rad), az = azimuth (+ ke kiri karakter)
      const x = -(A.el + Math.PI / 2); // 0 = lurus ke bawah
      pose.RightArm = [x, A.az, Math.min(0, -0.15)];
    }
    return pose;
  }

  _applyPose(pose, dt = 0) {
    // pelembutan per tulang: menghaluskan perpindahan pose (mulai/akhir aksi, selebrasi) tanpa menunda kontak
    const rate = this.action ? 45 : 20;
    const k = this._snapPose || !dt ? 1 : 1 - Math.exp(-rate * dt);
    this._snapPose = false;
    const tq = this._tq;
    for (const n of BONES) {
      const b = this.bones[n]; if (!b) continue;
      const r = this.rest[n];
      const d = pose[n];
      if (!d) tq.copy(r.q);
      else {
        _e.set(d[0], d[1], d[2], 'YXZ');
        _q.setFromEuler(_e);
        // q_local = pInv * delta * p * q_rest
        tq.copy(r.pInv).multiply(_q).multiply(r.p).multiply(r.q);
      }
      if (k >= 1) b.quaternion.copy(tq); else b.quaternion.slerp(tq, k);
    }
  }
}

export const TEAMS = {
  P1: { color: COLORS.cobalt, accent: COLORS.sun, label: 'P1', hue: 'cobalt', model: 'boy' },
  P2: { color: COLORS.melon, accent: 0xffffff, label: 'P2', hue: 'melon', model: 'girl' },
};
