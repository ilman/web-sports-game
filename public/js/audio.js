// SFX sintetis (Rp0, tanpa berkas audio). Aktif setelah interaksi pertama.
let ctx = null, muted = false;
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone({ f = 440, f2 = null, t = 0.12, type = 'sine', v = 0.18, delay = 0 }) {
  const a = ac(); if (!a || muted) return;
  const o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + t);
  g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
  o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + t + 0.02);
}
function noise({ t = 0.08, v = 0.2, hp = 800, delay = 0 }) {
  const a = ac(); if (!a || muted) return;
  const n = Math.floor(a.sampleRate * t), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(); s.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
  const g = a.createGain(); g.gain.value = v;
  s.connect(f).connect(g).connect(a.destination); s.start(a.currentTime + delay);
}
/** letupan pendek: derau ber-bandpass dengan serangan instan dan peluruhan sangat cepat (senar raket) */
function crack({ f = 1800, q = 1.2, t = 0.035, v = 0.4, delay = 0 }) {
  const a = ac(); if (!a || muted) return;
  const n = Math.floor(a.sampleRate * t), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.18));
  const s = a.createBufferSource(); s.buffer = buf;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
  const g = a.createGain(); g.gain.value = v;
  s.connect(bp).connect(g).connect(a.destination); s.start(a.currentTime + delay);
}
export const sfx = {
  unlock() { ac(); },
  setMuted(m) { muted = m; },
  get muted() { return muted; },
  // "TOK": tamparan senar (crack) + dentum badan raket (sine turun cepat) + resonansi "pok" pendek
  hit(p = 1) {
    const k = 0.75 + Math.min(1, Math.max(0, p)) * 0.25;
    crack({ f: 1500 + p * 500, q: 1.1, t: 0.04, v: 0.55 * k });
    tone({ f: 380, f2: 120, t: 0.07, type: 'sine', v: 0.5 * k });
    tone({ f: 720, f2: 520, t: 0.045, type: 'triangle', v: 0.22 * k });
  },
  // "TAKK!": lebih keras, lebih berat, ada ekor desir
  smash() {
    crack({ f: 2200, q: 0.8, t: 0.05, v: 0.65 });
    crack({ f: 900, q: 1.4, t: 0.06, v: 0.45 });
    tone({ f: 300, f2: 80, t: 0.11, type: 'sine', v: 0.55 });
    tone({ f: 640, f2: 420, t: 0.06, type: 'triangle', v: 0.25 });
    noise({ t: 0.16, v: 0.07, hp: 2800, delay: 0.02 });
  },
  swish() { noise({ t: 0.12, v: 0.06, hp: 3000 }); },
  kick(p = 1) { tone({ f: 170 + p * 40, f2: 60, t: 0.13, type: 'sine', v: 0.4 }); noise({ t: 0.05, v: 0.12, hp: 400 }); },
  bounce() { tone({ f: 120, f2: 70, t: 0.09, type: 'sine', v: 0.22 }); },
  post() { tone({ f: 620, f2: 480, t: 0.25, type: 'triangle', v: 0.2 }); },
  point() { [523, 659, 784].forEach((f, i) => tone({ f, t: 0.18, type: 'triangle', v: 0.18, delay: i * 0.09 })); },
  lose() { tone({ f: 330, f2: 220, t: 0.35, type: 'triangle', v: 0.14 }); },
  goal() { [392, 523, 659, 784, 1046].forEach((f, i) => tone({ f, t: 0.22, type: 'square', v: 0.1, delay: i * 0.08 })); noise({ t: 0.9, v: 0.06, hp: 600, delay: 0.1 }); },
  // "PRIIITTT" peluit wasit: nada ~2.9 kHz yang digetarkan bola kecil di dalam peluit (trill ~32 Hz) + desis napas
  whistle(len = 0.9) {
    const a = ac(); if (!a || muted) return;
    const t0 = a.currentTime, t1 = t0 + len;
    const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(2750, t0);
    o.frequency.linearRampToValueAtTime(2950, t0 + 0.06); o.frequency.setValueAtTime(2950, t1 - 0.12); o.frequency.linearRampToValueAtTime(2650, t1);
    const o2 = a.createOscillator(); o2.type = 'sine'; o2.frequency.value = 5900; // harmonik tipis biar nyaring
    const lfo = a.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 32;
    const fm = a.createGain(); fm.gain.value = 120; lfo.connect(fm); fm.connect(o.frequency);
    const am = a.createGain(); am.gain.value = 0.35; lfo.connect(am);
    const trem = a.createGain(); trem.gain.value = 0.65; am.connect(trem.gain);
    const h = a.createGain(); h.gain.value = 0.08;
    const env = a.createGain(); env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(0.24, t0 + 0.03); env.gain.setValueAtTime(0.24, t1 - 0.1);
    env.gain.exponentialRampToValueAtTime(0.0001, t1);
    o.connect(trem); o2.connect(h).connect(trem); trem.connect(env).connect(a.destination);
    for (const x of [o, o2, lfo]) { x.start(t0); x.stop(t1 + 0.02); }
    noise({ t: Math.min(len, 0.5), v: 0.03, hp: 4000 });
  },
  win() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone({ f, t: 0.2, type: 'triangle', v: 0.16, delay: i * 0.11 })); },
  click() { tone({ f: 700, f2: 500, t: 0.05, type: 'triangle', v: 0.12 }); },
};
