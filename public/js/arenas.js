// Arena: stadion indoor (badminton & futsal mini), tanpa penonton.
import * as THREE from 'three';
import { COLORS, std, plastic, RoundedBoxGeometry, makeBlobShadow, makeNet, makeGoal, makeBench, makeScoreboard, canvasTex, mulberry } from './props.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BAD = { halfL: 6.7, halfW: 3.05, netH: 1.55, netTop: 1.55 };
export const FB = { halfL: 17, halfW: 11, goalW: 5.2, goalH: 2.0, goalD: 1.8, wallZ: 21.5, wallX: 11.9, ballR: 0.3 };

// objek statis tidak perlu menghitung ulang matriks tiap frame
function freezeStatic(scene) {
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o !== scene && !o.isLight && !o.isCamera) o.matrixAutoUpdate = false; });
}

// ---------------------------------------------------------------- tekstur & dekorasi bersama
// lantai parket kayu (kanvas, diulang)
let _woodTex;
function woodTex() {
  if (_woodTex) return _woodTex;
  const rnd = mulberry(11);
  _woodTex = canvasTex(512, 512, (g, w, h) => {
    const pw = w / 8; // 8 papan
    for (let i = 0; i < 8; i++) {
      let y = -rnd() * 300;
      while (y < h) {
        const len = 180 + rnd() * 260, t = rnd();
        const r = 214 + t * 22, gg = 170 + t * 22, b = 118 + t * 20;
        g.fillStyle = `rgb(${r|0},${gg|0},${b|0})`; g.fillRect(i * pw, y, pw, len);
        // serat kayu
        g.globalAlpha = 0.07;
        for (let k = 0; k < 7; k++) { g.fillStyle = rnd() > 0.5 ? '#6b4a26' : '#fff4dc'; g.fillRect(i * pw + rnd() * pw, y, 1 + rnd() * 2, len); }
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(90,60,30,0.35)'; g.fillRect(i * pw, y, pw, 1.5);
        y += len;
      }
      g.fillStyle = 'rgba(90,60,30,0.3)'; g.fillRect(i * pw, 0, 1.5, h);
    }
  });
  _woodTex.wrapS = _woodTex.wrapT = THREE.RepeatWrapping; _woodTex.anisotropy = 8;
  return _woodTex;
}

// tribun + penonton berinstans; animasi (goyang, sorak, tangan terangkat) sepenuhnya di shader → 0 biaya CPU per frame
function buildStands(scene, { side, x0, z0, z1, rows = 5, depth = 1.05, rise = 0.48, seed = 1, fill = 0.72 }) {
  const rnd = mulberry(seed);
  const len = z1 - z0, zc = (z0 + z1) / 2;
  const stepM = std(0xd7e0f2, 0.85), seatM = [std(COLORS.cobalt, 0.6), std(COLORS.melon, 0.6)];
  for (let i = 0; i < rows; i++) {
    const x = side * (x0 + i * depth + depth / 2);
    const step = new THREE.Mesh(new THREE.BoxGeometry(depth, rise * (i + 1), len), stepM);
    step.position.set(x, rise * (i + 1) / 2, zc); step.receiveShadow = true; scene.add(step);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, len), seatM[i % 2]);
    seat.position.set(x + side * (depth / 2 - 0.12), rise * (i + 1) + 0.06, zc); scene.add(seat);
  }
  // pagar kaca depan tribun
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.9, len), new THREE.MeshStandardMaterial({ color: 0xcfe6ff, roughness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }));
  rail.position.set(side * (x0 - 0.05), 0.45, zc); scene.add(rail);
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, len), std(0xf3f5fb, 0.4)); railTop.position.set(side * (x0 - 0.05), 0.92, zc); scene.add(railTop);

  const spots = [];
  for (let i = 0; i < rows; i++) for (let z = z0 + 0.45; z < z1 - 0.3; z += 0.72) {
    if (rnd() > fill) continue;
    spots.push({ x: side * (x0 + i * depth + depth * 0.62), y: rise * (i + 1), z: z + (rnd() - 0.5) * 0.12 });
  }
  const n = spots.length;
  const bodyG = new THREE.CapsuleGeometry(0.21, 0.34, 4, 10).translate(0, 0.42, 0);
  const headG = new THREE.SphereGeometry(0.16, 12, 10).translate(0, 0.98, 0);
  const hairG = new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).translate(0, 1.0, -0.025);
  const armG = mergeGeometries([
    new THREE.CapsuleGeometry(0.055, 0.42, 3, 6).rotateZ(0.35).translate(0.27, 0.98, 0),
    new THREE.CapsuleGeometry(0.055, 0.42, 3, 6).rotateZ(-0.35).translate(-0.27, 0.98, 0),
  ]);
  const eyesG = mergeGeometries([0.055, -0.055].map((x) => new THREE.SphereGeometry(0.026, 6, 5).scale(1, 1.3, 0.6).translate(x, 0.985, 0.148)));
  const uni = { uTime: { value: 0 }, uHype: { value: 0 } };
  const crowdMat = (kind) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uHype;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float id = float(gl_InstanceID); float ph = fract(sin(id * 12.9898) * 43758.5453);
          float hype = clamp(uHype * 1.6 - ph * 0.6, 0.0, 1.0);
          ${kind === 'arm' ? `transformed.y = 0.62 + (transformed.y - 0.62) * hype; transformed.xz *= mix(0.2, 1.0, hype); transformed.x += sin(uTime * 9.0 + ph * 6.28) * 0.08 * hype * step(0.7, transformed.y);` : ''}
          float bob = sin(uTime * (1.3 + ph) + ph * 6.28) * 0.015 + abs(sin(uTime * 8.0 + ph * 6.28)) * 0.2 * hype;
          transformed.y += bob; transformed.x += sin(uTime * 0.7 + ph * 9.0) * 0.02 * step(0.7, transformed.y);`);
    };
    m.customProgramCacheKey = () => 'crowd-' + kind;
    return m;
  };
  const bodies = new THREE.InstancedMesh(bodyG, crowdMat('body'), n);
  const heads = new THREE.InstancedMesh(headG, crowdMat('body'), n);
  const hair = new THREE.InstancedMesh(hairG, crowdMat('body'), n);
  const arms = new THREE.InstancedMesh(armG, crowdMat('arm'), n);
  const eyesM = crowdMat('body'); eyesM.color.set(0x1a1410); eyesM.roughness = 0.3;
  const eyes = new THREE.InstancedMesh(eyesG, eyesM, n);
  const pal = [COLORS.cobalt, COLORS.melon, COLORS.sun, 0xffffff, 0x8fdcd0, 0xffb7cf, 0x9fb4e8, 0xf6a96b];
  const skins = [0xf6c9a0, 0xd9a273, 0x9a6a47, 0xffdcc0, 0xc68b5e];
  const hairs = [0x2a1d14, 0x4a2f1c, 0x14110f, 0x7a4a24, 0xe0b26a];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  spots.forEach((p, i) => {
    const s = 0.88 + rnd() * 0.22;
    q.setFromEuler(new THREE.Euler(0, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0)); // menghadap lapangan
    m4.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(s, s, s));
    for (const im of [bodies, heads, hair, arms, eyes]) im.setMatrixAt(i, m4);
    // tiap penonton mendukung salah satu tim (setengah kiri biru, setengah kanan merah, dengan campuran)
    const fan = (p.z < 0) !== (rnd() < 0.2) ? COLORS.cobalt : COLORS.melon;
    const shirt = rnd() < 0.55 ? fan : pal[Math.floor(rnd() * pal.length)];
    bodies.setColorAt(i, c.setHex(shirt)); arms.setColorAt(i, c.setHex(shirt));
    const sk = skins[Math.floor(rnd() * skins.length)];
    heads.setColorAt(i, c.setHex(sk));
    hair.setColorAt(i, c.setHex(hairs[Math.floor(rnd() * hairs.length)]));
  });
  const g = new THREE.Group(); g.add(bodies, heads, hair, arms, eyes);
  for (const im of [bodies, heads, hair, arms, eyes]) im.frustumCulled = false;
  scene.add(g);
  return uni;
}

// papan iklan LED rendah di sisi lapangan
const AD_W = 2048, AD_H = 112, AD_TILE = 0.7 * AD_W / AD_H; // panjang satu ulangan tekstur (m) agar teks tidak gepeng
function adBoardTex(lines) {
  return canvasTex(AD_W, AD_H, (g, w, h) => {
    const cols = ['#3a5fd0', '#e0646f', '#2f3f7a'];
    const seg = w / lines.length;
    lines.forEach((t, i) => {
      g.fillStyle = cols[i % cols.length]; g.fillRect(i * seg, 0, seg, h);
      g.fillStyle = i % 3 === 2 ? '#ffe38a' : '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = 64; g.font = `900 ${fs}px system-ui,sans-serif`;
      const tw = g.measureText(t).width; if (tw > seg * 0.86) { fs = Math.floor(fs * seg * 0.86 / tw); g.font = `900 ${fs}px system-ui,sans-serif`; }
      g.fillText(t, i * seg + seg / 2, h / 2 + 3);
    });
    g.fillStyle = 'rgba(255,255,255,0.12)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1); // garis piksel LED
  });
}
function addAdBoard(scene, x, z, len, ry, lines) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
  const body = new THREE.Mesh(new THREE.BoxGeometry(len, 0.8, 0.18), std(0x223060, 0.5)); body.position.y = 0.4; body.castShadow = true; g.add(body);
  const tex = adBoardTex(lines); tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(Math.max(1, Math.round(len / AD_TILE)), 1);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.08, 0.7), new THREE.MeshBasicMaterial({ map: tex }));
  face.position.set(0, 0.4, 0.095); g.add(face);
  const back = face.clone(); back.rotation.y = Math.PI; back.position.z = -0.095; g.add(back);
  scene.add(g);
}

// banner kain menggantung dari plafon
function addBanners(scene, { xs, z, top, colors }) {
  xs.forEach((x, i) => {
    const col = colors[i % colors.length];
    const tex = canvasTex(128, 384, (g, w, h) => {
      g.fillStyle = '#' + new THREE.Color(col).getHexString(); g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, h + 1); g.lineTo(w / 2, h - 40); g.lineTo(w, h + 1); g.fill(); g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#ffe38a'; g.fillRect(0, 18, w, 10); g.fillRect(0, h - 70, w, 6);
      g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = '#fff'; g.font = '900 46px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(i % 2 ? 'GAMES' : 'MOTION', 0, 0); g.restore();
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 3.9), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.5 }));
    m.position.set(x, top - 2.1, z); scene.add(m);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6).rotateZ(Math.PI / 2), std(0xcdd6e8, 0.4)); bar.position.set(x, top - 0.12, z); scene.add(bar);
  });
}

function lights(scene, extent, center = new THREE.Vector3()) {
  const hemi = new THREE.HemisphereLight(0xf4f8ff, 0xe9dfcf, 0.95);
  // cahaya isi hangat dari arah berlawanan (tanpa bayangan) agar sisi gelap karakter tidak datar
  const fill = new THREE.DirectionalLight(0xffe6cf, 0.55); fill.position.set(center.x - 9, 12, center.z - 6);
  scene.add(fill);
  const sun = new THREE.DirectionalLight(0xfffaf0, 2.0);
  sun.position.set(center.x + 7, 26, center.z + 4);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera; c.left = -extent.x; c.right = extent.x; c.top = extent.z; c.bottom = -extent.z; c.near = 1; c.far = 80;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 4;
  scene.add(hemi, sun, sun.target);
  return { hemi, sun };
}

// Hall indoor: lantai, dinding pastel, plafon dengan panel lampu & rangka baja, jendela atas.
function buildHall(scene, { hx, hz, h, floor = 0xece5d8, wood = false, wall = 0xbfd2f4, dado = 0xdde7fa, ceil = 0xf4f7fc }) {
  let floorM = std(floor, 0.8);
  if (wood) { const t = woodTex().clone(); t.needsUpdate = true; t.repeat.set(hx / 2.5, hz / 2.5); floorM = new THREE.MeshStandardMaterial({ map: t, roughness: 0.38 }); }
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2, hz * 2).rotateX(-Math.PI / 2), floorM);
  fl.position.y = -0.01; fl.receiveShadow = true; scene.add(fl);
  const ce = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2, hz * 2).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: ceil }));
  ce.position.y = h; scene.add(ce);
  const lit = (c, r) => { const m = std(c, r); m.emissive = new THREE.Color(c); m.emissiveIntensity = 0.5; return m; }; // dinding terang merata seperti hall berlampu
  const wallM = lit(wall, 0.95), dadoM = lit(dado, 0.9), stripeM = std(COLORS.sun, 0.6);
  const glow = new THREE.MeshBasicMaterial({ color: 0xe9f5ff });
  const mkWall = (len, x, z, ry) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const w = new THREE.Mesh(new THREE.BoxGeometry(len, h, 0.5), wallM); w.position.y = h / 2; w.receiveShadow = true; g.add(w);
    const d = new THREE.Mesh(new THREE.BoxGeometry(len, 1.8, 0.56), dadoM); d.position.set(0, 0.9, 0.03); d.receiveShadow = true; g.add(d);
    const st = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.6), stripeM); st.position.set(0, 1.9, 0.03); g.add(st);
    // jendela atas memanjang (cahaya siang lembut)
    const win = new THREE.Mesh(new THREE.BoxGeometry(len * 0.86, 1.4, 0.04), glow); win.position.set(0, h - 2.2, 0.27); g.add(win);
    scene.add(g);
  };
  mkWall(hx * 2, 0, -hz, 0); mkWall(hx * 2, 0, hz, Math.PI);
  mkWall(hz * 2, -hx, 0, Math.PI / 2); mkWall(hz * 2, hx, 0, -Math.PI / 2);
  // rangka baja & panel lampu
  const beamM = std(0xcdd6e8, 0.6), lampM = new THREE.MeshBasicMaterial({ color: 0xfffbea });
  const nb = Math.round(hz / 4);
  for (let i = -nb + 1; i < nb; i++) {
    const z = (i / nb) * hz;
    const b = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, 0.35, 0.35), beamM); b.position.set(0, h - 0.5, z); scene.add(b);
    for (const x of [-hx * 0.55, 0, hx * 0.55]) { const l = new THREE.Mesh(new THREE.BoxGeometry(hx * 0.34, 0.08, 1.1), lampM); l.position.set(x, h - 0.75, z + hz / nb * 0.5); scene.add(l); }
  }
}

// ================================================================ BADMINTON
export function buildBadmintonArena() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdde8f8);
  scene.fog = new THREE.Fog(0xe4ecf8, 38, 80);
  const { sun } = lights(scene, { x: 14, z: 16 });
  const { halfL, halfW, netH } = BAD;
  buildHall(scene, { hx: 12.5, hz: 13.2, h: 11, wood: true });
  // banner kain di dinding ujung (tanpa tribun/penonton/papan iklan)
  addBanners(scene, { xs: [-9, -6, -3, 3, 6, 9], z: -12.9, top: 11, colors: [COLORS.cobalt, COLORS.melon] });
  addBanners(scene, { xs: [-9, -6, -3, 3, 6, 9], z: 12.9, top: 11, colors: [COLORS.melon, COLORS.cobalt] });

  // lapangan (tekstur kanvas)
  const pxm = 100, cw = (halfW * 2 + 2.2) * pxm, ch = (halfL * 2 + 2.2) * pxm;
  const tex = canvasTex(Math.round(cw), Math.round(ch), (g, w, h) => {
    g.fillStyle = '#8fb3f3'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7ca3ec'; g.fillRect(pxm * 0.5, pxm * 0.5, w - pxm, h - pxm); // zona luar sedikit lebih tua
    g.fillStyle = '#3d74e8'; g.fillRect(pxm * 1.1 - pxm * halfW + (w / 2 - pxm * 0), 0, 0, 0);
    // lapangan utama
    const x0 = w / 2 - halfW * pxm, y0 = h / 2 - halfL * pxm;
    g.fillStyle = '#9fbff6'; g.fillRect(x0, y0, halfW * 2 * pxm, halfL * 2 * pxm);
    g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.lineJoin = 'miter';
    g.strokeRect(x0, y0, halfW * 2 * pxm, halfL * 2 * pxm);
    const sx = (x) => w / 2 + x * pxm, sz = (z) => h / 2 + z * pxm;
    const ln = (x1, z1, x2, z2) => { g.beginPath(); g.moveTo(sx(x1), sz(z1)); g.lineTo(sx(x2), sz(z2)); g.stroke(); };
    ln(-2.59, -halfL, -2.59, halfL); ln(2.59, -halfL, 2.59, halfL);
    ln(-halfW, -1.98, halfW, -1.98); ln(-halfW, 1.98, halfW, 1.98);
    ln(0, -halfL, 0, -1.98); ln(0, 1.98, 0, halfL);
    ln(-halfW, -halfL + 0.76, halfW, -halfL + 0.76); ln(-halfW, halfL - 0.76, halfW, halfL - 0.76);
    // logo klub di tengah tiap sisi
    g.save(); g.fillStyle = 'rgba(255,226,130,0.95)'; g.font = '900 54px system-ui,sans-serif'; g.textAlign = 'center';
    g.restore();
  });
  tex.anisotropy = 8;
  const court = new THREE.Mesh(new THREE.PlaneGeometry(cw / pxm, ch / pxm).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
  court.position.y = 0.0; court.receiveShadow = true; scene.add(court);

  // net + tiang kuning
  const net = makeNet(halfW * 2 + 0.3, 0.76, 22); net.position.set(0, netH - 0.38, 0); scene.add(net);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.3, 0.08, 0.04), std(0xffffff, 0.5)); tape.position.set(0, netH, 0); scene.add(tape);
  const postM = plastic(COLORS.sun);
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 1.55, 6, 12), postM); p.position.set(sx * (halfW + 0.15), 0.9, 0); p.castShadow = true; scene.add(p);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.12, 20), std(0x25356b, 0.6)); base.position.set(sx * (halfW + 0.15), 0.06, 0); scene.add(base);
  }
  const netShadow = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2 + 0.3, 0.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a1c4a, transparent: true, opacity: 0.18, depthWrite: false }));
  netShadow.position.set(0, 0.03, 0); scene.add(netShadow);

  // papan skor di dinding ujung, menghadap lapangan
  const scoreboards = [];
  for (const sgn of [-1, 1]) {
    const sb = makeScoreboard(); sb.position.set(0, 5.3, sgn * 12.7); sb.scale.setScalar(1.15); sb.rotation.y = sgn > 0 ? Math.PI : 0; scene.add(sb); scoreboards.push(sb);
  }

  freezeStatic(scene);
  return crowdArena({ scene, sun, scoreboards, crowd: [] });
}

// skor + penonton: sorak saat ada poin, mereda perlahan
function crowdArena({ scene, sun, scoreboards, crowd }) {
  let hype = 0, t = 0, last = '0:0';
  return {
    scene, sun,
    setScore(a, b) {
      for (const sb of scoreboards) sb.userData.draw(a, b);
      const k = a + ':' + b; if (k !== last && a + b > 0) hype = 1; last = k;
    },
    update(dt) {
      t += dt; hype = Math.max(0, hype - dt * 0.33);
      for (const u of crowd) { u.uTime.value = t; u.uHype.value = hype; }
    },
    surfaceY: 0,
  };
}

// ================================================================ SEPAK BOLA
export function buildFootballArena() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdde8f8);
  scene.fog = new THREE.Fog(0xe4ecf8, 50, 110);
  const { sun } = lights(scene, { x: 20, z: 32 });
  buildHall(scene, { hx: 17.5, hz: 27.5, h: 13, floor: 0xe3e6dc });
  const { halfL, halfW, goalW, goalH, goalD, wallZ, wallX } = FB;

  // rumput bergaris lebar + garis lapangan
  const pxm = 36, W = (halfW * 2 + 6) * pxm, H = (halfL * 2 + 10) * pxm;
  const tex = canvasTex(Math.round(W), Math.round(H), (g, w, h) => {
    g.fillStyle = '#a8e3a0'; g.fillRect(0, 0, w, h);
    const sx = (x) => w / 2 + x * pxm, sz = (z) => h / 2 + z * pxm;
    const stripes = 8, sh = (halfL * 2) / stripes;
    for (let i = 0; i < stripes; i++) { g.fillStyle = i % 2 ? '#9bdc93' : '#a4e19c'; g.fillRect(sx(-halfW), sz(-halfL + i * sh), halfW * 2 * pxm, sh * pxm + 1); }
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.lineJoin = 'round';
    g.strokeRect(sx(-halfW), sz(-halfL), halfW * 2 * pxm, halfL * 2 * pxm);
    g.beginPath(); g.moveTo(sx(-halfW), sz(0)); g.lineTo(sx(halfW), sz(0)); g.stroke();
    g.beginPath(); g.arc(sx(0), sz(0), 3 * pxm, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(sx(0), sz(0), 0.18 * pxm, 0, Math.PI * 2); g.fill();
    for (const s of [-1, 1]) {
      g.strokeRect(sx(-5.5), s > 0 ? sz(halfL - 5.5) : sz(-halfL), 11 * pxm, 5.5 * pxm);
      g.strokeRect(sx(-goalW / 2 - 1), s > 0 ? sz(halfL - 2.2) : sz(-halfL), (goalW + 2) * pxm, 2.2 * pxm);
    }
    g.save(); g.fillStyle = 'rgba(255,255,255,0.28)'; g.font = '900 78px system-ui,sans-serif'; g.textAlign = 'center';
  });
  tex.anisotropy = 8;
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(W / pxm, H / pxm).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  pitch.receiveShadow = true; scene.add(pitch);

  // gawang membulat: P2 menyerang gawang z=+17 (milik P1); P1 menyerang gawang z=-17
  const goalNeg = makeGoal(goalW, goalH, goalD); goalNeg.position.set(0, 0, -halfL); scene.add(goalNeg);
  const goalPos = makeGoal(goalW, goalH, goalD); goalPos.position.set(0, 0, halfL); goalPos.rotation.y = Math.PI; scene.add(goalPos);
  for (const s of [-1, 1]) { const sh = makeBlobShadow(goalW * 0.62, 0.22); sh.scale.set(1, 1, 0.5); sh.position.set(0, 0.03, s * (halfL + goalD / 2)); scene.add(sh); }

  // pembatas rendah membulat (ruang kosong di belakang gawang tetap lega)
  const wallCols = [COLORS.cobalt, 0xffffff, COLORS.melon, 0xffffff];
  const addWall = (cx, cz, lx, lz, i) => { const m = new THREE.Mesh(new RoundedBoxGeometry(lx, 0.7, lz, 3, 0.12), std(wallCols[i % 4], 0.6)); m.position.set(cx, 0.35, cz); m.castShadow = true; m.receiveShadow = true; scene.add(m); };
  const segsX = 11, segsZ = 8;
  for (let i = 0; i < segsX; i++) { const L = (wallX * 2) / segsX; const x = -wallX + L * (i + 0.5); addWall(x, -wallZ, L - 0.05, 0.5, i); addWall(x, wallZ, L - 0.05, 0.5, i + 1); }
  for (let i = 0; i < segsZ; i++) { const L = (wallZ * 2) / segsZ; const z = -wallZ + L * (i + 0.5); addWall(-wallX, z, 0.5, L - 0.05, i); addWall(wallX, z, 0.5, L - 0.05, i + 1); }

  // bangku tim biru & merah di sisi lapangan
  const benchB = makeBench(COLORS.cobalt); benchB.position.set(-wallX - 2.0, 0, 5); benchB.rotation.y = Math.PI / 2; scene.add(benchB);
  const benchR = makeBench(COLORS.melon); benchR.position.set(-wallX - 2.0, 0, -5); benchR.rotation.y = Math.PI / 2; scene.add(benchR);
  // papan skor di belakang gawang (jauh di luar pembatas)
  const scoreboards = [];
  for (const s of [-1, 1]) { const sb = makeScoreboard(); sb.position.set(0, 4.6, s * (wallZ + 3.2)); sb.rotation.y = s > 0 ? Math.PI : 0; sb.scale.setScalar(1.25); scene.add(sb); scoreboards.push(sb); }

  // banner kain di dinding ujung
  addBanners(scene, { xs: [-12, -8, -4, 4, 8, 12], z: -27.2, top: 13, colors: [COLORS.cobalt, COLORS.melon] });
  addBanners(scene, { xs: [-12, -8, -4, 4, 8, 12], z: 27.2, top: 13, colors: [COLORS.melon, COLORS.cobalt] });

  freezeStatic(scene);
  return crowdArena({ scene, sun, scoreboards, crowd: [] });
}
