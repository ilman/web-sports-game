// InputHub: keyboard + HP (WebRTC / relay) -> input per pemain. Joystick: y>0 = maju mengikuti arah pandang kamera.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function blank() { return { mx: 0, my: 0, run: false, act: false, acts: 0, swings: 0, power: 0.8, sw: null, refine: null, motion: false }; }

export class InputHub {
  constructor() {
    this.kb = { 1: blank(), 2: blank() };
    this.remote = { 1: blank(), 2: blank() };
    this.keys = new Set();
    this.solo = false;
    this.enabled = true;
    this.lastKbActive = 0;
    window.addEventListener('keydown', (e) => this._key(e, true));
    window.addEventListener('keyup', (e) => this._key(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this._recompute(); });
  }

  _key(e, down) {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const c = e.code;
    const game = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'NumpadEnter', 'ShiftLeft', 'ShiftRight', 'KeyF', 'KeyG', 'Slash', 'Period', 'Numpad0'];
    if (!game.includes(c)) return;
    if (this.enabled && c !== 'Enter' && c !== 'NumpadEnter') e.preventDefault();
    if (down) {
      if (e.repeat) return;
      this.keys.add(c);
      // aksi (edge)
      if (c === 'Space' || c === 'KeyF') this.kb[1].acts++;
      if (c === 'Enter' || c === 'NumpadEnter' || c === 'Slash' || c === 'Period') this.kb[this.solo ? 1 : 2].acts++;
      if (this.solo && (c === 'Numpad0')) this.kb[1].acts++;
      if (!this.solo && c === 'Numpad0') this.kb[2].acts++;
    } else this.keys.delete(c);
    this._recompute();
  }

  _recompute() {
    const k = this.keys;
    const ax = (neg, pos) => (k.has(pos) ? 1 : 0) - (k.has(neg) ? 1 : 0);
    const p1 = this.kb[1], p2 = this.kb[2];
    let m1x = ax('KeyA', 'KeyD'), m1y = ax('KeyS', 'KeyW');
    let m2x = ax('ArrowLeft', 'ArrowRight'), m2y = ax('ArrowDown', 'ArrowUp');
    if (this.solo) { m1x = clamp(m1x + m2x, -1, 1); m1y = clamp(m1y + m2y, -1, 1); m2x = m2y = 0; }
    const n = (x, y) => { const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y]; };
    [p1.mx, p1.my] = n(m1x, m1y); [p2.mx, p2.my] = n(m2x, m2y);
    p1.run = k.has('ShiftLeft') || (this.solo && k.has('ShiftRight'));
    p2.run = k.has('ShiftRight');
    p1.act = k.has('Space') || k.has('KeyF') || (this.solo && (k.has('Enter') || k.has('NumpadEnter')));
    p2.act = !this.solo && (k.has('Enter') || k.has('NumpadEnter') || k.has('Slash'));
  }

  /** dipanggil jaringan: pesan dari controller HP */
  remoteMsg(slot, m) {
    const r = this.remote[slot]; if (!r) return;
    if (m.t === 'in') { r.mx = clamp(+m.x || 0, -1, 1); r.my = clamp(+m.y || 0, -1, 1); r.run = !!m.run; r.act = !!m.act; }
    else if (m.t === 'ev') {
      if (m.k === 'act') r.acts++;
      else if (m.k === 'swing') { r.swings++; r.sw = { p: clamp(+m.p || 0.5, 0.1, 1), dx: clamp(+m.dx || 0, -1, 1), dy: clamp(+m.dy || 0, -1, 1), dz: clamp(+m.dz || 0, -1, 1) }; r.power = r.sw.p; r.refine = null; }
      else if (m.k === 'swingv') r.refine = { p: clamp(+m.p || 0.5, 0.1, 1), dx: clamp(+m.dx || 0, -1, 1), dy: clamp(+m.dy || 0, -1, 1), dz: clamp(+m.dz || 0, -1, 1) };
      else if (m.k === 'motion') r.motion = !!m.on;
    }
  }
  clearRemote(slot) { this.remote[slot] = blank(); }
  /** true bila HP pemain ini memakai mode gerak (karakter mengejar sendiri) */
  motionOn(slot) { return !!this.remote[slot].motion; }

  /** snapshot gabungan untuk satu pemain; menghabiskan kejadian tepi */
  read(slot) {
    if (!this.enabled) { this.kb[slot].acts = 0; this.remote[slot].acts = 0; this.remote[slot].swings = 0; return blank(); }
    const a = this.kb[slot], b = this.remote[slot];
    const ma = Math.hypot(a.mx, a.my), mb = Math.hypot(b.mx, b.my);
    const src = mb > ma ? b : a;
    const out = {
      mx: src.mx, my: src.my, run: a.run || b.run, act: a.act || b.act,
      acts: a.acts + b.acts + b.swings, power: b.swings > 0 ? b.power : 0.8, swing: b.swings > 0,
      sw: b.swings > 0 ? b.sw : null, refine: b.refine,
    };
    a.acts = 0; b.acts = 0; b.swings = 0; b.refine = null;
    return out;
  }
  flush() { for (const s of [1, 2]) { this.kb[s].acts = 0; this.remote[s].acts = 0; this.remote[s].swings = 0; } }
}
