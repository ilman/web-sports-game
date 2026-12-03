// Motion Games di Cloudflare: Worker + Durable Object (satu objek per kode arena) untuk signaling & relay.
// Protokol pesan sama dengan server/index.js (Node) sehingga klien tidak perlu tahu bedanya.
import { DurableObject } from 'cloudflare:workers';

const send = (ws, obj) => { try { ws.send(JSON.stringify(obj)); } catch {} };
const att = (ws) => ws.deserializeAttachment() || {};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // ping klien dijawab otomatis tanpa membangunkan objek
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }

  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const room = (new URL(req.url).searchParams.get('room') || '').toUpperCase();
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ room });
    return new Response(null, { status: 101, webSocket: client });
  }

  _all(except) { return this.ctx.getWebSockets().filter((s) => s !== except); }
  _host(except) { return this._all(except).find((s) => att(s).role === 'host'); }
  _slot(n, except) { return this._all(except).find((s) => att(s).role === 'ctrl' && att(s).slot === n); }

  async webSocketMessage(ws, raw) {
    let m; try { m = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch { return; }
    const a = att(ws);

    if (m.t === 'host') {
      const old = this._host(ws);
      if (old && att(old).token !== m.token) return send(ws, { t: 'err', code: 'taken', msg: 'Kode arena sudah dipakai' });
      if (old) { try { old.close(1000, 'replaced'); } catch {} }
      ws.serializeAttachment({ role: 'host', token: m.token || '', room: a.room });
      send(ws, { t: 'hosted', room: a.room });
      for (const s of this._all(ws)) {
        const sa = att(s);
        if (sa.role === 'ctrl') { send(ws, { t: 'peer', slot: sa.slot, state: 'joined' }); send(s, { t: 'host-back' }); }
      }
      return;
    }

    if (m.t === 'join') {
      const host = this._host(ws);
      if (!host) return send(ws, { t: 'err', code: 'no-room', msg: 'Kode arena tidak ditemukan' });
      let slot = +m.slot;
      if (slot !== 1 && slot !== 2) slot = !this._slot(1, ws) ? 1 : !this._slot(2, ws) ? 2 : 0;
      if (!slot) return send(ws, { t: 'err', code: 'full', msg: 'Arena penuh' });
      const old = this._slot(slot, ws);
      if (old) { send(old, { t: 'err', code: 'replaced', msg: 'Digantikan oleh HP lain' }); try { old.close(1000, 'replaced'); } catch {} }
      ws.serializeAttachment({ role: 'ctrl', slot, room: a.room });
      send(ws, { t: 'joined', slot, room: a.room });
      send(host, { t: 'peer', slot, state: 'joined' });
      return;
    }

    if (a.role === 'ctrl') send(this._host(ws), { ...m, slot: a.slot });
    else if (a.role === 'host' && m.t === 'to') { const c = this._slot(m.slot, ws); if (c) send(c, m.msg); }
  }

  _left(ws) {
    const a = att(ws);
    if (a.role === 'ctrl') {
      if (this._slot(a.slot, ws)) return; // sudah digantikan soket baru
      const h = this._host(ws); if (h) send(h, { t: 'peer', slot: a.slot, state: 'left' });
    } else if (a.role === 'host') {
      if (this._host(ws)) return;
      for (const s of this._all(ws)) if (att(s).role === 'ctrl') send(s, { t: 'host-left' });
    }
  }
  async webSocketClose(ws, code) { this._left(ws); try { ws.close(code && code !== 1005 ? code : 1000, 'bye'); } catch {} }
  async webSocketError(ws) { this._left(ws); }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      const room = (url.searchParams.get('room') || '').toUpperCase();
      if (!/^[A-Z0-9]{4}$/.test(room)) return new Response('kode arena tidak valid', { status: 400 });
      return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(req);
    }
    if (url.pathname === '/c') return env.ASSETS.fetch(new Request(new URL('/controller', url), req));
    if (url.pathname === '/api/info') return Response.json({ ips: [], httpsPort: 443, httpPort: 80, publicUrl: null });
    return env.ASSETS.fetch(req);
  },
};
