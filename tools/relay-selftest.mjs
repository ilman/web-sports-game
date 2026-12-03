// Uji relay: host + controller lewat WebSocket. Pakai: node tools/relay-selftest.mjs ws://localhost:8787  (default: wss://localhost:3443)
import WebSocket from 'ws';
const base = process.argv[2] || 'wss://localhost:3443';
if (base.startsWith('wss://localhost')) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const room = 'T' + Math.random().toString(36).slice(2, 5).toUpperCase().replace(/[^A-Z0-9]/g, 'X').padEnd(3, 'X');
const log = [];
const h = new WebSocket(`${base}/ws?room=${room}`);
h.on('open', () => h.send(JSON.stringify({ t: 'host', room, token: 'tok' })));
h.on('message', (d) => {
  const m = JSON.parse(d); log.push('host<-' + m.t + (m.slot ? ':' + m.slot : ''));
  if (m.t === 'hosted') {
    const c = new WebSocket(`${base}/ws?room=${room}`);
    c.on('open', () => c.send(JSON.stringify({ t: 'join', room, slot: 2 })));
    c.on('message', (x) => { const y = JSON.parse(x); log.push('ctrl<-' + y.t); if (y.t === 'joined') { c.send(JSON.stringify({ t: 'in', x: 1, y: 0 })); setTimeout(() => h.send(JSON.stringify({ t: "to", slot: 2, msg: { t: "rumble", ms: 30 } })), 300); setTimeout(() => c.close(), 900); } });
  }
  if (m.t === 'in') log.push('RELAY in x=' + m.x + ' slot=' + m.slot);
});
setTimeout(() => { console.log(log.join('\n')); process.exit(log.some((l) => l.startsWith('RELAY')) && log.includes('ctrl<-rumble') && log.includes('host<-peer:2') ? 0 : 1); }, +process.env.WAIT || 1200);
