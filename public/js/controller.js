// Motion Games — controller HP: joystick kiri, AKSI/LARI kanan, sensor gerak (ayunan), WebRTC + fallback relay.
(() => {
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const state = {
    room: (params.get('room') || sessionStorage.getItem('mc-ctrl-room') || '').toUpperCase(),
    slot: +params.get('slot') || +sessionStorage.getItem('mc-ctrl-slot') || 0,
    joined: false, ws: null, pc: null, dc: null, dcOpen: false, retry: 0, wantJoin: false,
    motion: 'off', // off | on | denied | unavailable
    in: { x: 0, y: 0, run: false, act: false },
    lastSent: 0, dirty: true, phase: 'lobby',
  };

  // ------------------------------------------------------------ jaringan
  function wsUrl() { return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?room=${encodeURIComponent(state.room)}`; }
  function connect() {
    if (state.ws && state.ws.readyState <= 1) { if (state.ws.url.includes(`room=${state.room}`)) return; state.ws.onclose = null; try { state.ws.close(); } catch {} }
    const ws = new WebSocket(wsUrl()); state.ws = ws;
    ws.onopen = () => { state.retry = 0; if (state.wantJoin) ws.send(JSON.stringify({ t: 'join', room: state.room, slot: state.slot })); };
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
    ws.onclose = () => {
      state.joined = false; closeRtc(); setState('Terputus dari arena…', false);
      if (state.wantJoin) { $('overlay').hidden = false; $('ovMsg').textContent = 'Menyambung ulang…'; setTimeout(connect, Math.min(4000, 400 + state.retry++ * 500)); }
      zeroInput();
    };
  }
  function sendWS(obj) { if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(obj)); }
  function send(obj) {
    if (state.dcOpen && state.dc && state.dc.readyState === 'open') { try { state.dc.send(JSON.stringify(obj)); return; } catch {} }
    sendWS(obj);
  }
  function onMsg(m) {
    switch (m.t) {
      case 'joined':
        state.joined = true; state.slot = m.slot; state.room = m.room;
        sessionStorage.setItem('mc-ctrl-room', m.room); sessionStorage.setItem('mc-ctrl-slot', String(m.slot));
        showPad(); setState('Terhubung ke arena ' + m.room + ' · relay', true); $('overlay').hidden = true;
        history.replaceState(null, '', `?room=${m.room}&slot=${m.slot}`);
        send({ t: 'hello', ua: navigator.userAgent.slice(0, 80), motion: hasMotionApi() });
        if (state.motion === 'on') send({ t: 'ev', k: 'motion', on: true });
        break;
      case 'err':
        if (m.code === 'replaced') { state.wantJoin = false; $('overlay').hidden = false; $('ovMsg').textContent = 'Slot ini dipakai HP lain.'; }
        else if (state.joined || $('pad').hidden === false) { $('overlay').hidden = false; $('ovMsg').textContent = m.msg + ' — menunggu layar utama…'; setTimeout(connect, 2000); }
        else $('joinErr').textContent = m.msg;
        break;
      case 'host-left': setState('Layar utama terputus…', false); $('overlay').hidden = false; $('ovMsg').textContent = 'Layar utama terputus. Menunggu…'; break;
      case 'host-back': $('overlay').hidden = true; if (state.wantJoin) sendWS({ t: 'join', room: state.room, slot: state.slot }); break;
      case 'signal': onSignal(m.data); break;
      case 'rumble': if (navigator.vibrate) navigator.vibrate(Math.min(200, m.ms || 40)); break;
      case 'status': applyStatus(m); break;
    }
  }
  function applyStatus(m) {
    state.phase = m.phase; state.sport = m.sport;
    $('mpIcon').textContent = m.sport === 'football' ? '⚽' : '🏸';
    const sport = m.sport === 'football' ? 'Sepak bola' : 'Badminton';
    const msg = m.phase === 'play' ? `${sport} · pertandingan berjalan` : m.phase === 'result' ? 'Pertandingan selesai' : `${sport} · di lobi`;
    setState(`${msg} · ${state.dcOpen ? 'WebRTC' : 'relay'}`, true);
  }
  function setState(txt, ok) { const s = $('state'); s.textContent = txt; s.className = 'state ' + (ok ? 'ok' : 'bad'); }

  // WebRTC (host = penawar; controller menjawab)
  function closeRtc() { try { state.dc && state.dc.close(); } catch {} try { state.pc && state.pc.close(); } catch {} state.pc = state.dc = null; state.dcOpen = false; }
  async function onSignal(d) {
    try {
      if (d.sdp) {
        if (!state.pc || d.sdp.type === 'offer') { closeRtc(); makePc(); }
        await state.pc.setRemoteDescription(d.sdp);
        if (d.sdp.type === 'offer') {
          const ans = await state.pc.createAnswer(); await state.pc.setLocalDescription(ans);
          sendWS({ t: 'signal', data: { sdp: state.pc.localDescription } });
        }
      } else if (d.c && state.pc) await state.pc.addIceCandidate(d.c);
    } catch (e) { /* relay tetap berfungsi */ }
  }
  function makePc() {
    const pc = new RTCPeerConnection({ iceServers: [] }); state.pc = pc;
    pc.onicecandidate = (e) => { if (e.candidate) sendWS({ t: 'signal', data: { c: e.candidate } }); };
    pc.ondatachannel = (e) => {
      const dc = e.channel; state.dc = dc;
      dc.onopen = () => { state.dcOpen = true; setState(`Terhubung · arena ${state.room} · WebRTC`, true); };
      dc.onclose = () => { state.dcOpen = false; setState(`Terhubung · arena ${state.room} · relay`, true); };
      dc.onmessage = (ev) => { try { onMsg(JSON.parse(ev.data)); } catch {} };
    };
  }

  // ------------------------------------------------------------ UI gabung
  function join(slot) {
    const code = $('code').value.trim().toUpperCase();
    if (code.length !== 4) { $('joinErr').textContent = 'Kode arena 4 karakter'; return; }
    state.room = code; state.slot = slot; state.wantJoin = true; $('joinErr').textContent = '';
    connect();
    if (state.ws.readyState === 1) sendWS({ t: 'join', room: code, slot });
  }
  document.querySelectorAll('.slots button').forEach((b) => b.addEventListener('click', () => join(+b.dataset.slot)));
  $('joinAuto').addEventListener('click', () => join(0));
  $('code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });

  function showPad() {
    $('join').hidden = true; $('pad').hidden = false;
    document.body.className = 'slot' + state.slot;
    $('whoTag').textContent = 'P' + state.slot;
    $('whoName').textContent = state.slot === 1 ? 'Pemain 1 · biru' : 'Pemain 2 · merah';
    document.querySelector('meta[name=theme-color]').content = state.slot === 1 ? '#6b92ee' : '#f28b92';
    try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch {}
  }

  // ------------------------------------------------------------ input sentuh
  function zeroInput() { Object.assign(state.in, { x: 0, y: 0, run: false, act: false }); state.dirty = true; flush(true); }
  function flush(force) {
    const now = performance.now();
    if (!force && (!state.dirty || now - state.lastSent < 16)) return;
    state.dirty = false; state.lastSent = now;
    send({ t: 'in', x: +state.in.x.toFixed(3), y: +state.in.y.toFixed(3), run: state.in.run, act: state.in.act });
  }
  setInterval(() => { if (state.joined) { state.dirty = true; flush(); } }, 120); // detak agar status tidak basi

  // joystick melayang (kiri)
  const zone = $('stickZone'), ring = $('ring'), knob = $('knob');
  let stick = null; const R = 70;
  const ringHome = () => { ring.style.left = '26%'; ring.style.top = '56%'; ring.classList.add('idle'); knob.style.transform = ''; };
  ringHome();
  zone.addEventListener('pointerdown', (e) => {
    if (stick) return; zone.setPointerCapture(e.pointerId);
    const r = zone.getBoundingClientRect();
    stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
    ring.style.left = (e.clientX - r.left) + 'px'; ring.style.top = (e.clientY - r.top) + 'px'; ring.classList.remove('idle');
    $('hintL').style.opacity = 0; e.preventDefault();
  });
  zone.addEventListener('pointermove', (e) => {
    if (!stick || e.pointerId !== stick.id) return;
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const l = Math.hypot(dx, dy);
    if (l > R) { dx = dx / l * R; dy = dy / l * R; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    let x = dx / R, y = -dy / R; const m = Math.hypot(x, y);
    const dead = 0.12; if (m < dead) { x = y = 0; } else { const k = (m - dead) / (1 - dead) / m; x *= k; y *= k; }
    state.in.x = x; state.in.y = y; state.dirty = true; flush();
  });
  const endStick = (e) => { if (!stick || e.pointerId !== stick.id) return; stick = null; ringHome(); state.in.x = state.in.y = 0; state.dirty = true; flush(true); };
  zone.addEventListener('pointerup', endStick); zone.addEventListener('pointercancel', endStick);

  // tombol AKSI / LARI
  function holdBtn(el, onDown, onUp) {
    const ids = new Set();
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); ids.add(e.pointerId); el.classList.add('down'); onDown(); e.preventDefault(); if (navigator.vibrate) navigator.vibrate(8); });
    const up = (e) => { if (!ids.delete(e.pointerId)) return; if (!ids.size) { el.classList.remove('down'); onUp(); } };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  }
  holdBtn($('btnAct'), () => { state.in.act = true; state.dirty = true; send({ t: 'ev', k: 'act' }); flush(true); }, () => { state.in.act = false; state.dirty = true; flush(true); });
  holdBtn($('btnRun'), () => { state.in.run = true; state.dirty = true; flush(true); }, () => { state.in.run = false; state.dirty = true; flush(true); });

  // ------------------------------------------------------------ sensor gerak
  // Ayunan diukur sebagai vektor percepatan linear di bingkai layar: lat = kanan(+)/kiri(-), up = atas(+)/bawah(-),
  // fwd = menjauhi pemain (ke dalam layar). Kecepatan ayunan -> kekuatan; arah ayunan -> arah aksi.
  function hasMotionApi() { return typeof DeviceMotionEvent !== 'undefined'; }
  let lastSwing = 0, armed = true, gotEvents = 0, motionTimer, collect = null;
  const grav = { x: 0, y: 0, z: 0, init: false };
  function screenFrame() {
    const ang = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
    const a = ((ang % 360) + 360) % 360;
    // vektor "kanan layar" dan "atas layar" dalam sumbu perangkat (x kanan, y atas saat potret)
    if (a === 90) return { r: [0, -1], u: [1, 0] };
    if (a === 270) return { r: [0, 1], u: [-1, 0] };
    if (a === 180) return { r: [-1, 0], u: [0, -1] };
    return { r: [1, 0], u: [0, 1] };
  }
  function linAccel(e) {
    const a = e.acceleration;
    if (a && a.x !== null && a.x !== undefined) return { x: a.x || 0, y: a.y || 0, z: a.z || 0 };
    const g = e.accelerationIncludingGravity; if (!g) return { x: 0, y: 0, z: 0 };
    if (!grav.init) { grav.x = g.x || 0; grav.y = g.y || 0; grav.z = g.z || 0; grav.init = true; }
    grav.x += ((g.x || 0) - grav.x) * 0.1; grav.y += ((g.y || 0) - grav.y) * 0.1; grav.z += ((g.z || 0) - grav.z) * 0.1;
    return { x: (g.x || 0) - grav.x, y: (g.y || 0) - grav.y, z: (g.z || 0) - grav.z };
  }
  function swingVec(lat, up, fwd, rot) {
    const mag = Math.hypot(lat, up, fwd) || 1e-3;
    const p = Math.max(0.15, Math.min(1, Math.max(mag / 35, rot / 1000)));
    return { p: +p.toFixed(2), dx: +Math.max(-1, Math.min(1, (lat / mag) * 1.4)).toFixed(2), dy: +Math.max(-1, Math.min(1, (up / mag) * 1.4)).toFixed(2), dz: +Math.max(-1, Math.min(1, (fwd / mag) * 1.2)).toFixed(2) };
  }
  function onMotion(e) {
    gotEvents++;
    const now = performance.now();
    const rr = e.rotationRate; let rot = 0;
    if (rr) rot = Math.hypot(rr.alpha || 0, rr.beta || 0, rr.gamma || 0); // deg/s
    const a = linAccel(e), f = screenFrame();
    const lat = a.x * f.r[0] + a.y * f.r[1], up = a.x * f.u[0] + a.y * f.u[1], fwd = -a.z;
    const mag = Math.hypot(a.x, a.y, a.z);
    const score = Math.max(rot / 330, mag / 15); // >= 1 = ayunan
    if (collect && now - collect.t0 < 120) { if (mag > collect.mag) Object.assign(collect, { mag, lat, up, fwd }); collect.rot = Math.max(collect.rot, rot); }
    if (armed && score >= 1 && now - lastSwing > 450) {
      lastSwing = now; armed = false;
      collect = { t0: now, mag, lat, up, fwd, rot };
      // kirim segera supaya animasi mulai, lalu sempurnakan dengan puncak ayunan
      send({ t: 'ev', k: 'swing', ...swingVec(lat, up, fwd, rot) });
      setTimeout(() => { if (collect) { send({ t: 'ev', k: 'swingv', ...swingVec(collect.lat, collect.up, collect.fwd, collect.rot) }); collect = null; } }, 125);
      if (navigator.vibrate) navigator.vibrate(25);
      const fl = $('swingFlash'); fl.classList.remove('show'); void fl.offsetWidth; fl.classList.add('show');
      swingFeedback(swingVec(lat, up, fwd, rot).p);
    } else if (!armed && score < 0.35) armed = true;
  }
  function motionUI(mode) {
    state.motion = mode; const b = $('btnMotion');
    b.className = 'motion ' + (mode === 'on' ? 'on' : mode === 'off' ? '' : 'off');
    b.textContent = mode === 'on' ? '✔ Mode gerak aktif — karakter mengejar sendiri, ayunkan tangan' : mode === 'denied' ? 'Izin sensor ditolak · pakai tombol' : mode === 'unavailable' ? 'Sensor tidak tersedia · pakai tombol' : '📳 Aktifkan sensor gerak';
    if (state.joined) send({ t: 'ev', k: 'motion', on: mode === 'on' });
    setMotionLayout(mode === 'on');
    if ((mode === 'denied' || mode === 'unavailable') && document.fullscreenElement) { try { screen.orientation.lock('landscape').catch(() => {}); } catch {} }
  }
  // ---- tata letak mode gerak: potret + layar penuh, tanpa joystick/tombol
  function swingFeedback(p) {
    $('mpBar').style.width = Math.round(p * 100) + '%';
    $('mpLast').textContent = p > 0.75 ? 'Ayunan kencang! 💥' : p > 0.45 ? 'Ayunan sedang' : 'Ayunan pelan';
    const ic = $('mpIcon'); ic.classList.remove('hit'); void ic.offsetWidth; ic.classList.add('hit');
  }
  function goFullscreen(orient) {
    const el = document.documentElement;
    const lock = () => { try { screen.orientation.lock(orient).catch(() => {}); } catch {} };
    if (document.fullscreenElement) { lock(); return; }
    if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(lock).catch(() => {});
    else if (el.webkitRequestFullscreen) { try { el.webkitRequestFullscreen(); } catch {} }
  }
  function setMotionLayout(on) {
    const was = document.body.classList.contains('motion-mode');
    document.body.classList.toggle('motion-mode', on);
    if (on && !was) {
      // input sentuh dinolkan: tidak ada joystick/tombol yang tertahan
      Object.assign(state.in, { x: 0, y: 0, run: false, act: false }); state.dirty = true; flush(true);
      history.pushState({ motion: 1 }, ''); // tombol kembali tidak langsung meninggalkan controller
    }
    if (!on && was) { try { screen.orientation.unlock(); } catch {} }
  }
  window.addEventListener('popstate', () => { if (document.body.classList.contains('motion-mode')) history.pushState({ motion: 1 }, ''); });
  // keluar mode gerak: tahan tombol 1 detik
  (() => {
    const b = $('btnExitMotion'); let timer = null;
    const cancel = () => { clearTimeout(timer); timer = null; b.classList.remove('holding'); };
    b.addEventListener('pointerdown', (e) => {
      b.setPointerCapture(e.pointerId); e.preventDefault(); b.classList.add('holding');
      timer = setTimeout(() => { cancel(); stopMotion(); if (navigator.vibrate) navigator.vibrate([20, 40, 20]); }, 1000);
    });
    b.addEventListener('pointerup', cancel); b.addEventListener('pointercancel', cancel); b.addEventListener('lostpointercapture', cancel);
  })();
  function stopMotion() {
    window.removeEventListener('devicemotion', onMotion); clearTimeout(motionTimer);
    motionUI('off');
    if (document.fullscreenElement) { try { screen.orientation.lock('landscape').catch(() => {}); } catch {} }
  }
  $('btnMotion').addEventListener('click', async () => {
    if (state.motion === 'on') return;
    if (!hasMotionApi()) { motionUI('unavailable'); return; }
    goFullscreen('portrait'); // harus dipanggil langsung di dalam ketukan, sebelum await
    try {
      if (typeof DeviceMotionEvent.requestPermission === 'function') {
        const r = await DeviceMotionEvent.requestPermission();
        if (r !== 'granted') { motionUI('denied'); return; }
      } else if (!window.isSecureContext) { motionUI('denied'); return; }
    } catch { motionUI('denied'); return; }
    window.addEventListener('devicemotion', onMotion);
    gotEvents = 0; motionUI('on');
    clearTimeout(motionTimer);
    motionTimer = setTimeout(() => { if (!gotEvents) { window.removeEventListener('devicemotion', onMotion); motionUI('unavailable'); } }, 1800);
  });
  motionUI('off');

  // layar penuh pada sentuhan pertama (bila didukung)
  window.addEventListener('pointerdown', () => {
    const el = document.documentElement;
    // mode gerak: setiap ketukan memulihkan layar penuh potret bila sempat keluar
    if (document.body.classList.contains('motion-mode')) { if (!document.fullscreenElement) goFullscreen('portrait'); return; }
    if (!document.fullscreenElement && el.requestFullscreen && !state.fsTried) { state.fsTried = true; el.requestFullscreen({ navigationUI: 'hide' }).then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch {} }).catch(() => {}); }
  }, { once: false });
  $('rotate').addEventListener('click', () => { $('rotate').style.display = 'none'; });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.wantJoin && (!state.ws || state.ws.readyState > 1)) connect(); });
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  // ------------------------------------------------------------ mulai
  if (state.room && params.get('room')) { $('code').value = state.room; if (state.slot) { state.wantJoin = true; connect(); } }
  else if (state.room) $('code').value = state.room;
})();
