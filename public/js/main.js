// Motion Games — layar utama: lobi, pemasangan HP, pertandingan, hasil.
import * as THREE from 'three';
import { Stage } from './stage.js';
import { buildBadmintonArena, buildFootballArena } from './arenas.js';
import { Athlete, loadCharacterModel, TEAMS } from './athlete.js';
import { InputHub } from './input.js';
import { HostNet } from './net.js';
import { sfx } from './audio.js';
import { BadmintonGame } from './games/badminton.js';
import { FootballGame } from './games/football.js';
import { Fx } from './fx.js';

const $ = (id) => document.getElementById(id);
const stage = new Stage($('gl'));
const hub = new InputHub();
const net = new HostNet();
window.__mc = { stage, hub, net, get S() { return S; } }; // debugging

const S = { sport: 'badminton', mode: 'solo', phase: 'lobby', game: null, arenas: {}, models: {}, preview: [], level: 1, fx: null, phoneSeen: { 1: false, 2: false }, paused: false };

// ------------------------------------------------------------------ util UI
let toastT;
function toast(msg, ms = 2200) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
let bannerT;
function banner(text, kind = 'info', ms = 1500) {
  const b = $('banner'); b.className = ''; b.textContent = text; void b.offsetWidth; b.className = `show ${kind}`;
  clearTimeout(bannerT); bannerT = setTimeout(() => { b.classList.add('hide'); }, ms);
}
const phoneCount = () => (net.joined[1] ? 1 : 0) + (net.joined[2] && S.mode === 'two' ? 1 : 0);
function refreshKeysHelp() {
  const two = S.mode === 'two';
  $('keysHelp').innerHTML = two
    ? `<b style="color:#6b92ee">P1</b> <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> gerak · <kbd>Shift</kbd> lari · <kbd>Spasi</kbd> aksi<br><b style="color:#f28b92">P2</b> <kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> gerak · <kbd>Shift kanan</kbd> lari · <kbd>Enter</kbd> aksi`
    : `<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / panah gerak · <kbd>Shift</kbd> lari · <kbd>Spasi</kbd>/<kbd>Enter</kbd> aksi<br>Atau pakai HP sebagai controller.`;
  const need = two ? 2 : 1;
  const have = (net.joined[1] ? 1 : 0) + (two && net.joined[2] ? 1 : 0);
  const pill = $('pairPill'); pill.textContent = `${have}/${need}`; pill.classList.toggle('ok', have >= need);
}
function refreshPhoneIcons() {
  for (const s of [1, 2]) {
    const el = $('ph' + s); if (!el) continue;
    const on = net.joined[s];
    el.className = 'phone ' + (on ? 'on' : 'off');
    el.title = on ? `HP P${s} terhubung (${net.transport(s) || ''})` : `HP P${s} belum terhubung`;
    el.hidden = (s === 2 && S.mode === 'solo');
  }
  refreshKeysHelp();
}

// ------------------------------------------------------------------ aset & arena
async function loadAll() {
  const [boy, girl] = await Promise.all([loadCharacterModel('boy'), loadCharacterModel('girl')]);
  S.models = { boy, girl };
  S.arenas.badminton = buildBadmintonArena();
  S.arenas.football = buildFootballArena();
  try { await stage.renderer.compileAsync(S.arenas.badminton.scene, stage.lobbyCam); await stage.renderer.compileAsync(S.arenas.football.scene, stage.lobbyCam); } catch {} // hindari tersendat saat pertama kali tampil
}

function makeAthletes(sport) {
  return [new Athlete(S.models.boy, TEAMS.P1, sport), new Athlete(S.models.girl, TEAMS.P2, sport)];
}

function showLobbyScene() {
  // pratinjau: dua atlet berdiri di arena yang dipilih
  for (const a of S.preview) a.root.parent && a.root.parent.remove(a.root);
  const arena = S.arenas[S.sport];
  stage.setArena(arena, S.sport); stage.mode = 'lobby';
  S.preview = makeAthletes(S.sport);
  S.preview[0].root.position.set(-1.4, 0, 1.2); S.preview[1].root.position.set(1.4, 0, 1.2);
  S.preview[0].setMood('cheer'); S.preview[0].moodT = 0;
  for (const a of S.preview) { arena.scene.add(a.root); a.stance = S.sport === 'football' ? 'relaxed' : 'ready'; }
  S.preview[0].setMood(null);
  arena.setScore(0, 0);
}

// ------------------------------------------------------------------ lobi
function setSport(s) {
  S.sport = s; sfx.click();
  document.querySelectorAll('#sportCards .card').forEach((c) => c.classList.toggle('selected', c.dataset.sport === s));
  showLobbyScene();
}
function setMode(m) {
  S.mode = m; sfx.click();
  document.querySelectorAll('#modeSeg button').forEach((c) => c.classList.toggle('selected', c.dataset.mode === m));
  hub.solo = m === 'solo';
  document.body.classList.toggle('two', m === 'two');
  refreshPhoneIcons();
  if (!$('pair').hidden) renderQrs();
}
document.querySelectorAll('#levelSeg button').forEach((c) => c.addEventListener('click', () => {
  S.level = +c.dataset.level; sfx.click();
  document.querySelectorAll('#levelSeg button').forEach((b) => b.classList.toggle('selected', b === c));
}));
document.querySelectorAll('#sportCards .card').forEach((c) => c.addEventListener('click', () => setSport(c.dataset.sport)));
document.querySelectorAll('#modeSeg button').forEach((c) => c.addEventListener('click', () => setMode(c.dataset.mode)));

// ------------------------------------------------------------------ pemasangan HP
function qrCard(slot, label) {
  const url = net.controllerUrl(slot);
  const div = document.createElement('div');
  div.className = `qr p${slot}` + (net.joined[slot] ? ' on' : '');
  div.dataset.slot = slot;
  div.innerHTML = `<img alt="QR ${label}"><div class="lbl">${label}</div><div class="st">${net.joined[slot] ? '✔ Terhubung' : 'Menunggu HP…'}</div>`;
  div.title = url;
  net.qrData(slot).then((u) => { div.querySelector('img').src = u; }).catch(() => {});
  return div;
}
function renderQrs() {
  const wrap = $('qrs'); wrap.innerHTML = '';
  if (!net.room) { wrap.textContent = 'Menghubungkan ke server…'; return; }
  $('roomCode').textContent = net.room;
  $('manualUrl').textContent = `${net.baseUrl()}/c`;
  if (S.mode === 'solo') wrap.append(qrCard(1, 'Controller HP (P1)'));
  else wrap.append(qrCard(1, 'HP Pemain 1 (biru)'), qrCard(2, 'HP Pemain 2 (merah)'));
}
function updateQrStatus() {
  document.querySelectorAll('#qrs .qr, #pauseQr .qr').forEach((q) => {
    const s = +q.dataset.slot; const on = net.joined[s];
    q.classList.toggle('on', !!on);
    q.querySelector('.st').textContent = on ? `✔ Terhubung${net.transport(s) === 'webrtc' ? ' · WebRTC' : ' · relay'}` : 'Menunggu HP…';
  });
}
$('btnPair').addEventListener('click', () => { sfx.click(); renderQrs(); $('pair').hidden = false; });
$('pairClose').addEventListener('click', () => { $('pair').hidden = true; });
$('pairDone').addEventListener('click', () => { $('pair').hidden = true; });

net.addEventListener('room', () => { if (!$('pair').hidden) renderQrs(); });
net.addEventListener('transport', () => { updateQrStatus(); refreshPhoneIcons(); });
net.addEventListener('input', (e) => { const { slot, msg } = e.detail; hub.remoteMsg(slot, msg); });
net.addEventListener('peer', (e) => {
  const { slot, state } = e.detail;
  if (state === 'joined') {
    toast(`📱 HP P${slot} terhubung`); sfx.click();
    S.phoneSeen[slot] = true;
    net.send(slot, { t: 'status', slot, sport: S.sport, mode: S.mode, phase: S.phase });
    if (S.paused && S.pausedFor === slot) resumeMatch();
  } else {
    hub.clearRemote(slot);
    toast(`HP P${slot} terputus`);
    if (S.phase === 'play' && S.game && S.phoneSeen[slot] && (slot === 1 || S.mode === 'two')) pauseForDisconnect(slot);
  }
  updateQrStatus(); refreshPhoneIcons();
});

// ------------------------------------------------------------------ jeda / HP terputus
function showPause(title, sub, buttons, qrSlot) {
  $('pauseTitle').textContent = title; $('pauseSub').textContent = sub;
  const q = $('pauseQr'); q.innerHTML = '';
  if (qrSlot) q.append(qrCard(qrSlot, `Scan ulang · P${qrSlot}`));
  const b = $('pauseBtns'); b.innerHTML = '';
  for (const [label, cls, fn] of buttons) { const el = document.createElement('button'); el.className = `btn ${cls}`; el.textContent = label; el.onclick = fn; b.append(el); }
  $('pause').hidden = false; S.paused = true; if (S.game) S.game.paused = true;
}
function resumeMatch() { $('pause').hidden = true; S.paused = false; S.pausedFor = 0; if (S.game) S.game.paused = false; hub.flush(); }
function pauseForDisconnect(slot) {
  S.pausedFor = slot;
  showPause(`HP P${slot} terputus`, 'Skor tetap aman. Scan ulang QR di HP, atau lanjutkan dengan keyboard.', [
    ['Lanjut dengan keyboard', 'ghost', () => { S.phoneSeen[slot] = false; resumeMatch(); }],
    ['Kembali ke lobi', 'ghost', () => toLobby()],
  ], slot);
}
function pauseMenu() {
  if (S.phase !== 'play' || S.paused) return;
  showPause('Jeda', 'Pertandingan dihentikan sementara.', [
    ['Lanjutkan', 'primary', resumeMatch],
    ['Main ulang', 'ghost', () => { resumeMatch(); playAgain(); }],
    ['Kembali ke lobi', 'ghost', () => toLobby()],
  ]);
}
$('btnPause').addEventListener('click', pauseMenu);

// ------------------------------------------------------------------ pertandingan
function hudScores(score) {
  const arena = S.arenas[S.sport]; arena.setScore(score[0], score[1]);
}

function startMatch() {
  sfx.unlock(); sfx.click();
  for (const a of S.preview) a.root.parent && a.root.parent.remove(a.root);
  S.preview = [];
  const arena = S.arenas[S.sport];
  const athletes = makeAthletes(S.sport);
  const split = S.mode === 'two';
  document.body.classList.toggle('split', split);
  stage.setArena(arena, S.sport); stage.setSplit(split); stage.mode = 'play';
  hub.solo = !split; hub.enabled = true; hub.flush();
  if (S.fx) S.fx.dispose();
  S.fx = new Fx(arena.scene);
  const ctx = {
    scene: arena.scene, arena, athletes, hub, mode: S.mode, sfx, stage, fx: S.fx, level: S.level,
    banner, onScore: hudScores, onEnd: showResult,
    rumble: (slot, ms) => { if (net.joined[slot]) net.send(slot, { t: 'rumble', ms }); },
    hasPhone: (slot) => !!net.joined[slot],
    motionOn: (slot) => hub.motionOn(slot),
  };
  S.game = S.sport === 'badminton' ? new BadmintonGame(ctx) : new FootballGame(ctx);
  hudScores(S.game.score);
  S.phase = 'play'; document.body.classList.remove('is-lobby');
  $('hud').hidden = false; $('results').hidden = true; $('pause').hidden = true; S.paused = false;
  refreshPhoneIcons();
  for (const s of [1, 2]) net.send(s, { t: 'status', slot: s, sport: S.sport, mode: S.mode, phase: 'play' });
}

function showResult(winner) {
  S.phase = 'result';
  const g = S.game; sfx.win();
  const solo = S.mode === 'solo';
  $('resTitle').textContent = solo ? (winner === 1 ? 'Kamu menang! 🎉' : 'CPU menang — coba lagi!') : `Pemain ${winner} menang! 🎉`;
  $('resTitle').style.color = winner === 1 ? 'var(--cobalt)' : 'var(--melon)';
  $('resS1').textContent = g.score[0]; $('resS2').textContent = g.score[1];
  $('results').hidden = false;
  hub.enabled = false;
  for (const s of [1, 2]) net.send(s, { t: 'status', slot: s, sport: S.sport, mode: S.mode, phase: 'result' });
}

function playAgain() {
  sfx.click();
  $('results').hidden = true;
  if (S.game) { S.game.resetMatch(); hudScores(S.game.score); }
  hub.enabled = true; hub.flush(); S.phase = 'play';
  for (const s of [1, 2]) { net.send(s, { t: 'status', slot: s, sport: S.sport, mode: S.mode, phase: 'play' }); }
}

function toLobby() {
  sfx.click();
  if (S.game) { S.game.dispose(); S.game.ctx.athletes.forEach((a) => a.dispose()); S.game = null; }
  if (S.fx) { S.fx.dispose(); S.fx = null; }
  S.paused = false; S.pausedFor = 0; $('pause').hidden = true; $('results').hidden = true; $('hud').hidden = true;
  document.body.classList.remove('split'); document.body.classList.add('is-lobby');
  stage.setSplit(false); hub.enabled = false; S.phase = 'lobby';
  showLobbyScene();
  for (const s of [1, 2]) net.send(s, { t: 'status', slot: s, sport: S.sport, mode: S.mode, phase: 'lobby' });
}
$('btnStart').addEventListener('click', startMatch);
$('btnAgain').addEventListener('click', playAgain);
$('btnLobby').addEventListener('click', toLobby);

// ------------------------------------------------------------------ pintasan
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'KeyF') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); }
  else if (e.code === 'KeyM') { sfx.setMuted(!sfx.muted); toast(sfx.muted ? '🔇 Suara mati' : '🔊 Suara nyala'); }
  else if (e.code === 'Escape') { if (S.phase === 'play') { S.paused ? (S.pausedFor ? 0 : resumeMatch()) : pauseMenu(); } else if (!$('pair').hidden) $('pair').hidden = true; }
  else if (e.code === 'Enter' && S.phase === 'lobby' && $('pair').hidden) startMatch();
});
window.addEventListener('pointerdown', () => sfx.unlock(), { once: true });

// ------------------------------------------------------------------ loop
const ZERO = new THREE.Vector3();
let last = performance.now(), hintCache = ['', ''];
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S.phase === 'lobby') {
    for (const a of S.preview) a.update(dt, ZERO, 0);
    stage.render(dt, []);
  } else if (S.game) {
    S.game.update(dt);
    if (S.fx) S.fx.update(dt);
    stage.render(dt, S.game.players);
    const h = S.game.hints;
    for (const s of [1, 2]) {
      if (hintCache[s - 1] !== h[s]) {
        hintCache[s - 1] = h[s]; const el = $('hint' + s); el.textContent = h[s]; el.classList.toggle('show', !!h[s]);
      }
    }
  }
  requestAnimationFrame(frame);
}

(async function boot() {
  try {
    await loadAll();
    hub.enabled = false; // lobi: papan ketik belum dipakai untuk bermain
    net.init();
    refreshPhoneIcons();
    refreshKeysHelp();
    showLobbyScene();
    $('loading').classList.add('done');
    requestAnimationFrame(frame);
    // alur cepat untuk uji: ?auto=badminton|football&mode=solo|two
    const q = new URLSearchParams(location.search);
    if (q.get('mode')) setMode(q.get('mode'));
    if (q.get('sport')) setSport(q.get('sport'));
    if (q.get('auto')) { setSport(q.get('auto')); setTimeout(startMatch, 300); }
  } catch (err) {
    console.error(err);
    $('loadMsg').textContent = 'Gagal memuat: ' + err.message;
  }
})();
