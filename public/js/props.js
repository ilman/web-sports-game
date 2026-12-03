// Properti prosedural Motion Games (Rp0): raket, kok, bola, gawang, bangku, pohon, penonton, langit, papan skor.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const COLORS = {
  cobalt: 0x6b92ee,
  melon: 0xf28b92,
  sun: 0xffe38a,
  white: 0xffffff,
  court: 0x8eb0f2,
  courtDeep: 0x7a9ee6,
  paving: 0xe6ebf7,
  grassA: 0xa6e2a0,
  grassB: 0x98d993,
  sky: 0x9fd2ff,
  ink: 0x10224a,
};

const std = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const plastic = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.35 });

// ---------------------------------------------------------------- canvas textures
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

let _blobTex;
export function makeBlobShadow(radius = 0.8, opacity = 0.42) {
  if (!_blobTex) {
    _blobTex = canvasTex(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      gr.addColorStop(0, 'rgba(10,25,60,0.85)'); gr.addColorStop(0.55, 'rgba(10,25,60,0.38)'); gr.addColorStop(1, 'rgba(10,25,60,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: _blobTex, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.position.y = 0.025; m.renderOrder = 1;
  return m;
}

const gridTex = (() => {
  let t;
  return () => t || (t = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
    for (let i = 0; i <= 8; i++) { const p = (i / 8) * w; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  }));
})();

// ---------------------------------------------------------------- raket
export function makeRacket(frameColor = COLORS.sun) {
  const g = new THREE.Group();
  const frameM = plastic(frameColor);
  const dark = std(0x1a2540, 0.5);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.26, 12), dark);
  handle.position.y = -0.04; g.add(handle);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12), frameM); grip.position.y = -0.17; g.add(grip);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.3, 8), frameM); shaft.position.y = -0.31; g.add(shaft);
  const head = new THREE.Group(); head.position.y = -0.64; g.add(head);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 10, 40), frameM); ring.scale.set(0.82, 1.05, 1); head.add(ring);
  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.19, 28), new THREE.MeshBasicMaterial({ map: gridTex(), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  strings.scale.set(0.82, 1.05, 1); head.add(strings);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.head = head;
  return g;
}

// ---------------------------------------------------------------- kok
export function makeShuttle() {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(0.026 + t * 0.085, -0.02 - t * 0.2)); }
  // bulu: garis-garis gelap agar kontras dengan dinding & lapangan yang terang
  const featherTex = canvasTex(128, 16, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#3a4f86'; for (let i = 0; i < 16; i++) x.fillRect(i * 8, 0, 1.6, h);
    x.fillStyle = '#ff8a3d'; x.fillRect(0, h * 0.35, w, 2); // pita benang
  });
  const skirt = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), new THREE.MeshStandardMaterial({ map: featherTex, color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x666666 }));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 10), new THREE.MeshStandardMaterial({ color: 0xff6a1f, roughness: 0.4, emissive: 0xff4a00, emissiveIntensity: 0.35 }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.111, 0.01, 6, 20), std(0x1f2f5c, 0.5)); rim.rotation.x = Math.PI / 2; rim.position.y = -0.22;
  g.add(skirt, head, rim);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const wrap = new THREE.Group(); wrap.add(g); wrap.scale.setScalar(1.5);
  // halo lembut menghadap kamera: kok tetap terbaca dari jauh / di layar terbagi
  const haloTex = canvasTex(64, 64, (x) => {
    const gr = x.createRadialGradient(32, 32, 4, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,226,120,0.85)'); gr.addColorStop(0.55, 'rgba(255,200,80,0.35)'); gr.addColorStop(0.8, 'rgba(255,140,40,0.18)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  });
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, fog: false }));
  halo.scale.setScalar(0.42); halo.position.y = -0.08; halo.renderOrder = -1;
  wrap.add(halo);
  // g menunjuk ke sumbu +Y (kepala di atas, rok ke bawah); nanti diputar ke arah kecepatan, kepala di depan
  g.rotation.x = 0;
  wrap.userData.inner = g;
  return wrap;
}

// ---------------------------------------------------------------- bola
export function makeBall(r = 0.3) {
  const base = new THREE.IcosahedronGeometry(r, 0);
  const baseV = [];
  const pos0 = base.attributes.position;
  for (let i = 0; i < pos0.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pos0, i); if (!baseV.some((b) => b.distanceTo(v) < 1e-4)) baseV.push(v); }
  const geo = new THREE.IcosahedronGeometry(r, 1).toNonIndexed();
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  for (let t = 0; t < pos.count; t += 3) {
    let dark = false;
    for (let k = 0; k < 3; k++) { const v = new THREE.Vector3().fromBufferAttribute(pos, t + k); if (baseV.some((b) => b.distanceTo(v) < 1e-4)) dark = true; }
    for (let k = 0; k < 3; k++) { const c = dark ? [0.1, 0.16, 0.35] : [1, 1, 1]; col.set(c, (t + k) * 3); }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.5, flatShading: false }));
  m.castShadow = true;
  return m;
}

// ---------------------------------------------------------------- jaring
export function makeNet(width, height, texRepeat = 14) {
  const g = new THREE.Group();
  const tex = gridTex().clone(); tex.needsUpdate = true; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(texRepeat, Math.round(texRepeat * height / width));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
  g.add(mesh);
  return g;
}

// ---------------------------------------------------------------- gawang
export function makeGoal(w = 5, h = 2, d = 1.8) {
  const g = new THREE.Group();
  const post = plastic(0xffffff);
  const r = 0.09;
  const cap = (len) => new THREE.CapsuleGeometry(r, len, 6, 14);
  const l = new THREE.Mesh(cap(h - 2 * r), post); l.position.set(-w / 2, h / 2, 0);
  const rr = l.clone(); rr.position.x = w / 2;
  const bar = new THREE.Mesh(cap(w - 2 * r), post); bar.rotation.z = Math.PI / 2; bar.position.set(0, h, 0);
  g.add(l, rr, bar);
  // sudut atas melengkung
  for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.SphereGeometry(r * 1.02, 12, 10), post); c.position.set(sx * w / 2, h, 0); g.add(c); }
  // rangka belakang
  const backPost = plastic(0xdfe6f5);
  const bl = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, h, 8), backPost); bl.position.set(-w / 2, h / 2, -d); const br = bl.clone(); br.position.x = w / 2;
  const topSide = (x) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, d, 8), backPost); m.rotation.x = Math.PI / 2; m.position.set(x, h, -d / 2); return m; };
  g.add(bl, br, topSide(-w / 2), topSide(w / 2));
  const netMat = (tw, th) => { const t = gridTex().clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(tw, th); t.needsUpdate = true;
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }); };
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), netMat(w * 2.4, h * 2.4)); back.position.set(0, h / 2, -d);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(w, d), netMat(w * 2.4, d * 2.4)); top.rotation.x = Math.PI / 2; top.position.set(0, h, -d / 2);
  const side1 = new THREE.Mesh(new THREE.PlaneGeometry(d, h), netMat(d * 2.4, h * 2.4)); side1.rotation.y = Math.PI / 2; side1.position.set(-w / 2, h / 2, -d / 2);
  const side2 = side1.clone(); side2.position.x = w / 2;
  g.add(back, top, side1, side2);
  g.traverse((o) => { if (o.isMesh && o.material === post) o.castShadow = true; });
  return g;
}

// ---------------------------------------------------------------- bangku sudut membulat
export function makeBench(color, len = 3.2) {
  const g = new THREE.Group();
  const seatM = std(color, 0.55);
  const seat = new THREE.Mesh(new RoundedBoxGeometry(len, 0.14, 0.7, 3, 0.06), seatM); seat.position.y = 0.5;
  const back = new THREE.Mesh(new RoundedBoxGeometry(len, 0.55, 0.12, 3, 0.05), seatM); back.position.set(0, 0.88, -0.34);
  g.add(seat, back);
  for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.5, 0.6, 2, 0.04), std(0xf3f5fb, 0.5)); leg.position.set(sx * (len / 2 - 0.25), 0.25, 0); g.add(leg); }
  const roof = new THREE.Mesh(new RoundedBoxGeometry(len + 0.5, 0.1, 1.1, 3, 0.05), std(color, 0.5)); roof.position.set(0, 2.1, -0.15);
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.1, 8), std(0xf3f5fb)); p.position.set(sx * (len / 2 + 0.1), 1.05, -0.5); g.add(p); }
  g.add(roof);
  g.add(makeBlobShadow(Math.max(len * 0.6, 1.2), 0.3));
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------------------------------------------------------- pohon (instancing)
export function makeTrees(positions, scale = 1) {
  const trunkG = new THREE.CylinderGeometry(0.2, 0.28, 1.6, 8).translate(0, 0.8, 0);
  const leafG = new THREE.IcosahedronGeometry(1.5, 1).translate(0, 2.7, 0);
  const trunks = new THREE.InstancedMesh(trunkG, std(0xb89272, 0.9), positions.length);
  const leaves = new THREE.InstancedMesh(leafG, std(0x8fd493, 0.85), positions.length);
  const leaves2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.0, 1).translate(0.7, 3.3, 0.2), std(0xa4dea8, 0.85), positions.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  positions.forEach((p, i) => {
    const s = (p.s || 1) * scale;
    q.setFromEuler(new THREE.Euler(0, p.r || i * 1.7, 0));
    m.compose(new THREE.Vector3(p.x, 0, p.z), q, new THREE.Vector3(s, s, s));
    trunks.setMatrixAt(i, m); leaves.setMatrixAt(i, m); leaves2.setMatrixAt(i, m);
  });
  const g = new THREE.Group(); g.add(trunks, leaves, leaves2);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------------------------------------------------------- penonton (instancing)
export function makeCrowd(spots, seed = 1) {
  const rnd = mulberry(seed);
  const bodyG = new THREE.CapsuleGeometry(0.22, 0.35, 4, 8).translate(0, 0.45, 0);
  const headG = new THREE.SphereGeometry(0.17, 10, 8).translate(0, 1.05, 0);
  const pal = [COLORS.cobalt, COLORS.melon, COLORS.sun, 0xffffff, 0x8fdcd0, 0xffb7cf];
  const bodies = new THREE.InstancedMesh(bodyG, std(0xffffff, 0.8), spots.length);
  const heads = new THREE.InstancedMesh(headG, std(0xffffff, 0.8), spots.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  const skins = [0xf6c9a0, 0xd9a273, 0x9a6a47, 0xffdcc0];
  spots.forEach((p, i) => {
    const s = 0.85 + rnd() * 0.25;
    m.compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.ry || 0, 0)), new THREE.Vector3(s, s, s));
    bodies.setMatrixAt(i, m); heads.setMatrixAt(i, m);
    bodies.setColorAt(i, c.setHex(pal[Math.floor(rnd() * pal.length)]));
    heads.setColorAt(i, c.setHex(skins[Math.floor(rnd() * skins.length)]));
  });
  const g = new THREE.Group(); g.add(bodies, heads);
  return g;
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export { mulberry };

// ---------------------------------------------------------------- tribun kecil
export function makeStand(len, rows = 3) {
  const g = new THREE.Group();
  for (let i = 0; i < rows; i++) {
    const step = new THREE.Mesh(new RoundedBoxGeometry(len, 0.5, 1.0, 2, 0.08), std(i % 2 ? 0xe7edfb : 0xcdd9f4, 0.8));
    step.position.set(0, 0.25 + i * 0.5, -i * 1.0); g.add(step); step.castShadow = true; step.receiveShadow = true;
  }
  return g;
}

// ---------------------------------------------------------------- langit
export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x86bdf7) }, mid: { value: new THREE.Color(0xc4e3fb) }, bot: { value: new THREE.Color(0xf2f9ff) }, sun: { value: new THREE.Vector3(0.4, 0.55, -0.3).normalize() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sun;
      void main(){ float h = clamp(vP.y,-0.2,1.0);
        vec3 c = mix(bot, mid, smoothstep(-0.05,0.25,h)); c = mix(c, top, smoothstep(0.2,0.9,h));
        float s = max(dot(normalize(vP), sun),0.0); c += vec3(1.0,0.9,0.55)*pow(s,200.0)*1.4 + vec3(1.0,0.95,0.8)*pow(s,8.0)*0.18;
        gl_FragColor = vec4(c,1.0); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), mat);
  m.renderOrder = -10;
  // awan lembut
  const cl = new THREE.Group();
  const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false });
  const rnd = mulberry(7);
  for (let i = 0; i < 16; i++) {
    const c = new THREE.Group();
    const n = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(6 + rnd() * 6, 10, 8), cm); s.position.set(k * 7 - n * 3, rnd() * 3, rnd() * 4); s.scale.y = 0.55; c.add(s); }
    const a = rnd() * Math.PI * 2, r = 180 + rnd() * 60;
    c.position.set(Math.cos(a) * r, 55 + rnd() * 35, Math.sin(a) * r);
    cl.add(c);
  }
  m.add(cl);
  return m;
}

// ---------------------------------------------------------------- papan skor 3D
export function makeScoreboard() {
  const g = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const board = new THREE.Mesh(new RoundedBoxGeometry(5.2, 2, 0.35, 3, 0.15), std(0x5a6fa8, 0.5));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.84), new THREE.MeshBasicMaterial({ map: tex }));
  face.position.z = 0.19;
  const face2 = face.clone(); face2.rotation.y = Math.PI; face2.position.z = -0.19;
  g.add(board, face, face2);
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 8), std(0xf3f5fb)); p.position.set(sx * 2.2, -2.5, 0); g.add(p); }
  g.userData.draw = (s1, s2, label) => {
    const x = cv.getContext('2d');
    x.fillStyle = '#3a4f86'; x.fillRect(0, 0, 512, 192);
    x.fillStyle = '#6b92ee'; x.fillRect(8, 8, 244, 176); x.fillStyle = '#f28b92'; x.fillRect(260, 8, 244, 176);
    x.fillStyle = '#ffe38a'; x.font = '900 28px system-ui, sans-serif'; x.textAlign = 'center';
    x.fillText('P1', 130, 44); x.fillText('P2', 382, 44);
    x.fillStyle = '#fff'; x.font = '900 112px system-ui, sans-serif';
    x.fillText(String(s1), 130, 156); x.fillText(String(s2), 382, 156);
    tex.needsUpdate = true;
  };
  g.userData.draw(0, 0);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export { RoundedBoxGeometry, std, plastic, canvasTex };
