// Menyusun ./dist untuk Cloudflare: public/ + three.js (hanya berkas yang dipakai) + pustaka QR.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const three = path.join(root, 'node_modules', 'three');
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), dist, { recursive: true, filter: (s) => !s.endsWith('bald.glb') });

const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
copy(path.join(three, 'build', 'three.module.js'), path.join(dist, 'vendor/three/build/three.module.js'));
for (const f of fs.readdirSync(path.join(three, 'build'))) if (/^three\.core.*\.js$/.test(f)) copy(path.join(three, 'build', f), path.join(dist, 'vendor/three/build', f));

// addon + impor relatifnya
const seen = new Set();
const addon = (rel) => {
  if (seen.has(rel)) return; seen.add(rel);
  const src = path.join(three, 'examples/jsm', rel);
  copy(src, path.join(dist, 'vendor/three/addons', rel));
  for (const m of fs.readFileSync(src, 'utf8').matchAll(/from\s+'(\.[^']+)'/g)) addon(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])));
};
['loaders/GLTFLoader.js', 'utils/SkeletonUtils.js', 'geometries/RoundedBoxGeometry.js', 'utils/BufferGeometryUtils.js', 'environments/RoomEnvironment.js'].forEach(addon);

await build({ entryPoints: [path.join(root, 'node_modules/qrcode/lib/browser.js')], bundle: true, minify: true, format: 'iife', globalName: 'QRCode', outfile: path.join(dist, 'vendor/qrcode.js'), logLevel: 'error' });
const size = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
console.log(`dist siap: ${(size(dist) / 1048576).toFixed(1)} MB, addon: ${[...seen].join(', ')}`);
