// Sisi host (layar utama): signaling via WebSocket, data channel WebRTC, fallback relay WebSocket.
export class HostNet extends EventTarget {
  constructor() {
    super();
    this.room = null;
    this.ws = null;
    this.peers = { 1: null, 2: null };    // {pc, dc, joined, transport}
    this.joined = { 1: false, 2: false };
    this.info = null;
    this.ready = false;
    this._retry = 0;
  }

  async init() {
    try { this.info = await (await fetch('/api/info')).json(); } catch { this.info = { ips: [], httpsPort: 3443, httpPort: 3000 }; }
    this.connect();
  }

  _newCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 4; i++) c += A[Math.floor(Math.random() * A.length)]; return c; }

  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    // kode arena dibuat di klien (Cloudflare: satu Durable Object per kode); token membedakan refresh dari tabrakan kode
    let code = sessionStorage.getItem('mc-room'); if (!code) { code = this._newCode(); sessionStorage.setItem('mc-room', code); }
    let token = sessionStorage.getItem('mc-token'); if (!token) { token = Math.random().toString(36).slice(2); sessionStorage.setItem('mc-token', token); }
    const ws = new WebSocket(`${proto}://${location.host}/ws?room=${code}`);
    this.ws = ws;
    ws.onopen = () => {
      this._retry = 0;
      ws.send(JSON.stringify({ t: 'host', room: code, token }));
    };
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } this._onMsg(m); };
    ws.onclose = () => { this.ready = false; this.dispatchEvent(new CustomEvent('server', { detail: false })); setTimeout(() => this.connect(), Math.min(5000, 600 + 600 * this._retry++)); };
    this._ping = this._ping || setInterval(() => { if (this.ws && this.ws.readyState === 1) this.ws.send('{"t":"ping"}'); }, 8000);
  }

  _onMsg(m) {
    if (m.t === 'err' && m.code === 'taken') { sessionStorage.removeItem('mc-room'); try { this.ws.close(); } catch {} return; }
    if (m.t === 'hosted') {
      this.room = m.room; sessionStorage.setItem('mc-room', m.room); this.ready = true;
      this.dispatchEvent(new CustomEvent('server', { detail: true }));
      this.dispatchEvent(new CustomEvent('room', { detail: m.room }));
    } else if (m.t === 'peer') {
      const s = m.slot;
      if (m.state === 'joined') { this.joined[s] = true; this._startPeer(s); this.dispatchEvent(new CustomEvent('peer', { detail: { slot: s, state: 'joined' } })); }
      else { this.joined[s] = false; this._closePeer(s); this.dispatchEvent(new CustomEvent('peer', { detail: { slot: s, state: 'left' } })); }
    } else if (m.t === 'signal') this._signal(m.slot, m.data);
    else if (m.t === 'in' || m.t === 'ev') this.dispatchEvent(new CustomEvent('input', { detail: { slot: m.slot, msg: m, via: 'relay' } }));
    else if (m.t === 'hello') this.dispatchEvent(new CustomEvent('hello', { detail: m }));
  }

  _closePeer(s) {
    const p = this.peers[s]; if (!p) return;
    try { p.dc && p.dc.close(); } catch {}
    try { p.pc.close(); } catch {}
    this.peers[s] = null;
  }

  _startPeer(s) {
    this._closePeer(s);
    let pc;
    try { pc = new RTCPeerConnection({ iceServers: [] }); } catch { return; }
    const peer = { pc, dc: null, open: false };
    this.peers[s] = peer;
    pc.onicecandidate = (e) => { if (e.candidate) this._toCtrl(s, { t: 'signal', data: { c: e.candidate } }); };
    pc.onconnectionstatechange = () => { if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) peer.open = false; };
    const dc = pc.createDataChannel('input', { ordered: true });
    peer.dc = dc;
    dc.onopen = () => { peer.open = true; this.dispatchEvent(new CustomEvent('transport', { detail: { slot: s, transport: 'webrtc' } })); };
    dc.onclose = () => { peer.open = false; };
    dc.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } this.dispatchEvent(new CustomEvent('input', { detail: { slot: s, msg: m, via: 'rtc' } })); };
    pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => this._toCtrl(s, { t: 'signal', data: { sdp: pc.localDescription } })).catch(() => {});
  }

  async _signal(s, d) {
    const peer = this.peers[s]; if (!peer) return;
    try {
      if (d.sdp) await peer.pc.setRemoteDescription(d.sdp);
      else if (d.c) await peer.pc.addIceCandidate(d.c);
    } catch {}
  }

  _toCtrl(s, msg) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'to', slot: s, msg })); }

  /** kirim pesan ke HP (rumble, status) lewat WebRTC bila ada, jika tidak relay */
  send(s, msg) {
    const p = this.peers[s];
    if (p && p.open && p.dc.readyState === 'open') { try { p.dc.send(JSON.stringify(msg)); return; } catch {} }
    this._toCtrl(s, msg);
  }

  transport(s) { const p = this.peers[s]; return p && p.open ? 'webrtc' : this.joined[s] ? 'relay' : null; }

  /** URL controller untuk slot tertentu (slot 0 = otomatis) */
  controllerUrl(slot) {
    const i = this.info || {};
    let base;
    if (i.publicUrl) base = i.publicUrl.replace(/\/$/, '');
    else if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && i.ips && i.ips.length) base = `https://${i.ips[0]}:${i.httpsPort}`;
    else base = location.origin;
    return `${base}/c?room=${this.room}${slot ? `&slot=${slot}` : ''}`;
  }
  baseUrl() { return this.controllerUrl(0).split('/c?')[0]; }
  /** QR dibuat di browser (pustaka /vendor/qrcode.js) sehingga berjalan di hosting statis */
  qrData(slot) { return window.QRCode.toDataURL(this.controllerUrl(slot), { margin: 1, width: 360, errorCorrectionLevel: 'M', color: { dark: '#2a3a66', light: '#ffffff' } }); }
}
