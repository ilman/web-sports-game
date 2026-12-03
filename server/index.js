// Motion Games - server: file statis, HTTPS (self-signed), signaling WebRTC + relay WebSocket, QR.
import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import QRCode from 'qrcode';
import selfsigned from 'selfsigned';
import * as esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const THREE = path.join(ROOT, 'node_modules', 'three');
const HTTP_PORT = +process.env.HTTP_PORT || 3000;
const HTTPS_PORT = +process.env.HTTPS_PORT || 3443;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.wasm': 'application/wasm',
};

function lanIPs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) out.push(i.address);
  }
  // utamakan alamat LAN rumahan
  const score = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('172.') ? 2 : 3);
  return out.sort((a, b) => score(a) - score(b));
}

function safeJoin(base, rel) {
  const p = path.normalize(path.join(base, rel));
  return p.startsWith(base) ? p : null;
}

function serveFile(res, file, req) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end('Not found'); return; }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': ext === '.glb' ? 'public, max-age=3600' : 'no-cache',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);
  if (p === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ips: lanIPs(), httpPort: HTTP_PORT, httpsPort: HTTPS_PORT, publicUrl: process.env.PUBLIC_URL || null }));
  }
  if (p === '/api/qr') {
    const text = url.searchParams.get('text') || '';
    if (!text || text.length > 300) { res.writeHead(400); return res.end('bad'); }
    try {
      const svg = await QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#10224a', light: '#ffffff' } });
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-cache' });
      return res.end(svg);
    } catch { res.writeHead(500); return res.end('qr error'); }
  }
  if (p === '/vendor/qrcode.js') { esbuild.build({ entryPoints: [path.join(ROOT, 'node_modules/qrcode/lib/browser.js')], bundle: true, minify: true, format: 'iife', globalName: 'QRCode', write: false, logLevel: 'error' }).then((r) => { res.writeHead(200, { 'Content-Type': MIME['.js'] }); res.end(r.outputFiles[0].text); }).catch(() => { res.writeHead(500); res.end('qr lib'); }); return; }
  if (p === '/c' || p === '/controller') p = '/controller.html';
  if (p === '/') p = '/index.html';
  if (p.startsWith('/vendor/three/build/')) return serveFile(res, safeJoin(path.join(THREE, 'build'), p.slice('/vendor/three/build/'.length)) || '', req);
  if (p.startsWith('/vendor/three/addons/')) return serveFile(res, safeJoin(path.join(THREE, 'examples', 'jsm'), p.slice('/vendor/three/addons/'.length)) || '', req);
  const f = safeJoin(PUBLIC, p);
  if (!f) { res.writeHead(403); return res.end('Forbidden'); }
  serveFile(res, f, req);
}

// ---------------------------------------------------------------- Rooms / signaling
const rooms = new Map(); // code -> { host, slots: {1: ws, 2: ws}, closeTimer }
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() {
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    if (!rooms.has(c)) return c;
  }
}
const send = (ws, obj) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); };

function onConnection(ws) {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.role = null;

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch { return; }
    if (m.t === 'ping') return send(ws, { t: 'pong' });

    if (m.t === 'host') {
      let code = typeof m.room === 'string' ? m.room.toUpperCase() : '';
      let room = rooms.get(code);
      if (!room) { if (!/^[A-Z0-9]{4}$/.test(code)) code = newCode(); room = { host: null, slots: {} }; rooms.set(code, room); }
      if (room.closeTimer) { clearTimeout(room.closeTimer); room.closeTimer = null; }
      if (room.host && room.host !== ws) { try { room.host.close(); } catch {} }
      room.host = ws; ws.role = 'host'; ws.room = code;
      send(ws, { t: 'hosted', room: code });
      for (const [slot, c] of Object.entries(room.slots)) send(ws, { t: 'peer', slot: +slot, state: 'joined' }), send(c, { t: 'host-back' });
      return;
    }

    if (m.t === 'join') {
      const code = String(m.room || '').toUpperCase().trim();
      const room = rooms.get(code);
      if (!room || !room.host) return send(ws, { t: 'err', code: 'no-room', msg: 'Kode arena tidak ditemukan' });
      let slot = +m.slot;
      if (slot !== 1 && slot !== 2) slot = !room.slots[1] ? 1 : !room.slots[2] ? 2 : 0;
      if (!slot) return send(ws, { t: 'err', code: 'full', msg: 'Arena penuh' });
      const old = room.slots[slot];
      if (old && old !== ws) { old.replaced = true; send(old, { t: 'err', code: 'replaced', msg: 'Digantikan oleh HP lain' }); try { old.close(); } catch {} }
      room.slots[slot] = ws; ws.role = 'ctrl'; ws.room = code; ws.slot = slot;
      send(ws, { t: 'joined', slot, room: code });
      send(room.host, { t: 'peer', slot, state: 'joined' });
      return;
    }

    const room = rooms.get(ws.room);
    if (!room) return;
    if (ws.role === 'ctrl') {
      // controller -> host (signal, input, event)
      send(room.host, { ...m, slot: ws.slot });
    } else if (ws.role === 'host' && m.t === 'to') {
      send(room.slots[m.slot], m.msg);
    }
  });

  ws.on('close', () => {
    const room = rooms.get(ws.room);
    if (!room) return;
    if (ws.role === 'ctrl' && room.slots[ws.slot] === ws) {
      delete room.slots[ws.slot];
      send(room.host, { t: 'peer', slot: ws.slot, state: 'left' });
    } else if (ws.role === 'host' && room.host === ws) {
      room.host = null;
      for (const c of Object.values(room.slots)) send(c, { t: 'host-left' });
      room.closeTimer = setTimeout(() => rooms.delete(ws.room), 60000);
    }
  });
}

function attachWS(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', onConnection);
  setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false; ws.ping();
    }
  }, 10000);
}

// ---------------------------------------------------------------- Start
function getCert(ips) {
  const dir = path.join(ROOT, '.certs');
  const keyF = path.join(dir, 'key.pem'), crtF = path.join(dir, 'cert.pem'), metaF = path.join(dir, 'ips.json');
  const sig = JSON.stringify(ips);
  try {
    if (fs.existsSync(keyF) && fs.existsSync(crtF) && fs.readFileSync(metaF, 'utf8') === sig) {
      return { key: fs.readFileSync(keyF), cert: fs.readFileSync(crtF) };
    }
  } catch {}
  const altNames = [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }, ...ips.map((ip) => ({ type: 7, ip }))];
  const pems = selfsigned.generate([{ name: 'commonName', value: 'Motion Games' }], {
    days: 825, keySize: 2048, algorithm: 'sha256', extensions: [{ name: 'subjectAltName', altNames }],
  });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(keyF, pems.private); fs.writeFileSync(crtF, pems.cert); fs.writeFileSync(metaF, sig);
  return { key: pems.private, cert: pems.cert };
}

const ips = lanIPs();
const httpServer = http.createServer(handler);
attachWS(httpServer);
httpServer.listen(HTTP_PORT, '0.0.0.0');

const httpsServer = https.createServer(getCert(ips), handler);
attachWS(httpsServer);
httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => {
  console.log('\n  MOTION GAMES siap dimainkan!\n');
  console.log(`  Layar utama (laptop/PC/TV):  https://localhost:${HTTPS_PORT}   atau   http://localhost:${HTTP_PORT}`);
  for (const ip of ips) console.log(`  Dari perangkat lain:         https://${ip}:${HTTPS_PORT}`);
  console.log('\n  Buka lobi, pilih "Hubungkan HP", lalu scan QR dengan HP (satu jaringan Wi-Fi).');
  console.log('  Pertama kali: terima peringatan sertifikat (self-signed) di browser HP.\n');
});
