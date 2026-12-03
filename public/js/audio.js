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
export const sfx = {
  unlock() { ac(); },
  setMuted(m) { muted = m; },
  get muted() { return muted; },
  hit(p = 1) { tone({ f: 900 + p * 500, f2: 260, t: 0.07, type: 'triangle', v: 0.22 }); noise({ t: 0.04, v: 0.12, hp: 2500 }); },
  smash() { tone({ f: 1500, f2: 180, t: 0.12, type: 'sawtooth', v: 0.16 }); noise({ t: 0.09, v: 0.22, hp: 1500 }); },
  swish() { noise({ t: 0.12, v: 0.06, hp: 3000 }); },
  kick(p = 1) { tone({ f: 170 + p * 40, f2: 60, t: 0.13, type: 'sine', v: 0.4 }); noise({ t: 0.05, v: 0.12, hp: 400 }); },
  bounce() { tone({ f: 120, f2: 70, t: 0.09, type: 'sine', v: 0.22 }); },
  post() { tone({ f: 620, f2: 480, t: 0.25, type: 'triangle', v: 0.2 }); },
  point() { [523, 659, 784].forEach((f, i) => tone({ f, t: 0.18, type: 'triangle', v: 0.18, delay: i * 0.09 })); },
  lose() { tone({ f: 330, f2: 220, t: 0.35, type: 'triangle', v: 0.14 }); },
  goal() { [392, 523, 659, 784, 1046].forEach((f, i) => tone({ f, t: 0.22, type: 'square', v: 0.1, delay: i * 0.08 })); noise({ t: 0.9, v: 0.06, hp: 600, delay: 0.1 }); },
  whistle() { tone({ f: 2600, f2: 2400, t: 0.35, type: 'sine', v: 0.12 }); },
  win() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone({ f, t: 0.2, type: 'triangle', v: 0.16, delay: i * 0.11 })); },
  click() { tone({ f: 700, f2: 500, t: 0.05, type: 'triangle', v: 0.12 }); },
};
