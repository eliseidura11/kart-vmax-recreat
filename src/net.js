// Online cu prietenii: camere cu cod din 5 cifre, până la 8 piloți, fără AI.
// Gazda e centrul: fiecare îi trimite poziția lui, iar ea le trimite tuturor pozițiile celorlalți.
// Fiecare joc își simulează doar propriul kart; ceilalți sunt desenați puțin în urmă, lin, între două poziții primite.
// Legătura e directă (WebRTC, prin PeerJS); dacă rețeaua o blochează, trece printr-un releu public MQTT.
const PRE = 'vmaxtest-v1-', TOPIC = 'vmaxtest/v1/';
export const MAX = 8;
export const now = () => performance.now() / 1000;
const rid = () => Math.random().toString(36).slice(2, 10), num = (v, a, b) => { v = +v; return isFinite(v) ? Math.max(a, Math.min(b, v)) : 0; };
const clean = s => String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 14) || 'Pilot';
const RELAYS = () => window.VMAX_MQTT_URLS || ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];

let peerLib; // PeerJS se încarcă abia când deschizi ecranul online
export const preload = () => peerLib ||= new Promise(ok => { if (window.Peer) return ok(true); const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js'; s.onload = () => ok(true); s.onerror = () => { peerLib = null; ok(false); }; document.head.append(s); });

// client MQTT 3.1.1 minimal, peste WebSocket
function mqtt(url) {
  return new Promise((ok, no) => {
    let ws; try { ws = new WebSocket(url, ['mqtt']); } catch (e) { return no(e); }
    ws.binaryType = 'arraybuffer'; const en = new TextEncoder(), de = new TextDecoder(), str = s => { const b = en.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
    const pkt = (h, b) => { const l = []; let n = b.length; do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; l.push(d); } while (n); return new Uint8Array([h, ...l, ...b]); }, tx = b => { try { if (ws.readyState === 1) ws.send(b); } catch { /* închis */ } };
    const c = { open: false, sub: t => tx(pkt(0x82, [0, 1, ...str(t), 0])), pub: (t, o) => tx(pkt(0x30, [...str(t), ...en.encode(JSON.stringify(o))])), close() { c.onclose = null; tx(new Uint8Array([0xE0, 0])); try { ws.close(); } catch { /* închis */ } } };
    let buf = new Uint8Array(0), ping; const to = setTimeout(() => { no(new Error('timp')); try { ws.close(); } catch { /* închis */ } }, 6000);
    ws.onopen = () => tx(pkt(0x10, [...str('MQTT'), 4, 2, 0, 30, ...str('vt-' + rid())]));
    ws.onmessage = e => { const a = new Uint8Array(e.data), nb = new Uint8Array(buf.length + a.length); nb.set(buf); nb.set(a, buf.length); buf = nb;
      for (;;) { if (buf.length < 2) return; let m = 1, len = 0, i = 1, d; do { if (i >= buf.length) return; d = buf[i++]; len += (d & 127) * m; m *= 128; } while (d & 128); if (buf.length < i + len) return; const h = buf[0], b = buf.slice(i, i + len); buf = buf.slice(i + len);
        if (h >> 4 === 2) { clearTimeout(to); if (b[1]) return no(new Error('refuzat')); c.open = true; ping = setInterval(() => tx(new Uint8Array([0xC0, 0])), 15000); ok(c); } else if (h >> 4 === 3) { const tl = (b[0] << 8) | b[1]; try { c.onmsg && c.onmsg(de.decode(b.subarray(2, 2 + tl)), JSON.parse(de.decode(b.subarray(2 + tl + ((h >> 1) & 3 ? 2 : 0))))); } catch { /* mesaj străin */ } } } };
    ws.onclose = () => { clearInterval(ping); clearTimeout(to); if (!c.open) return no(new Error('închis')); c.open = false; c.onclose && c.onclose(); };
  });
}

// on: { room(), lobby(), status(text, rău), start(m), left(p), event(m), gone(), joined(name) }
export class Net {
  constructor(on) { this.on = on; this.gen = 0; this.reset(); document.addEventListener('visibilitychange', () => { if (!document.hidden) { this.revivePeer(); this.reviveRelay(); } }); }
  reset() { Object.assign(this, { host: false, code: '', pid: -1, players: [], guests: [], conn: null, peer: null, mq: null, topics: [], welcomed: false, opts: { cls: 'adult', laps: 3 }, racing: false, race: [], snaps: {}, latest: {}, rtt: 0.12, rx: now() }); }
  get inRoom() { return this.host ? this.ready : this.welcomed; }
  name(pid) { return (this.players.find(p => p.pid === pid) || {}).name || 'Pilot'; }

  // ---------- transport
  send(m) { const c = this.conn; if (c && c.open) { try { c.send(m); } catch { /* închis */ } } }
  cast(m, not = -9) { let relay = false; for (const g of this.guests) { if (g.pid < 0 || g.pid === not || !g.c.open) continue; if (g.c.relay) relay = true; else try { g.c.send(m); } catch { /* închis */ } } if (relay && this.mq) this.mq.pub(TOPIC + this.code + '/b', { f: 'h', m, x: not }); }
  tell(m) { this.host ? this.cast(m) : this.send(m); }          // un eveniment al meu, către toți
  async relay(topics) { this.topics = topics; for (const u of RELAYS()) { const gen = this.gen; try { const q = await mqtt(u); if (gen !== this.gen) { q.close(); return null; } this.mq = q; q.onmsg = (t, w) => this.relayMsg(t, w); q.onclose = () => { if (this.mq === q) { this.mq = null; this.reviveRelay(); } }; topics.forEach(t => q.sub(t)); return q; } catch { /* următorul releu */ } } return null; }
  reviveRelay() { if (!this.topics.length || this.mq || document.hidden || this.rev) return; this.rev = true; const gen = this.gen; setTimeout(async () => { this.rev = false; if (gen === this.gen && !this.mq && !(await this.relay(this.topics)) && gen === this.gen) setTimeout(() => this.reviveRelay(), 3000); }, 500); }
  revivePeer() { const p = this.peer; if (p && !p.destroyed && p.disconnected && !document.hidden) setTimeout(() => { if (this.peer === p && p.disconnected && !p.destroyed) try { p.reconnect(); } catch { /* mai încercăm la revenire */ } }, 800); }
  via(sid, to, from) { const h = {}, c = { open: true, relay: true, sid, send: m => { if (c.open && this.mq) this.mq.pub(TOPIC + this.code + '/' + to, { f: from, m }); }, close() { if (c.open) { c.open = false; h.close && h.close(); } }, on(e, f) { h[e] = f; if (e === 'open') setTimeout(() => c.open && f(), 0); }, emit: (e, x) => h[e] && h[e](x) }; return c; }
  relayMsg(t, w) { if (!w || typeof w.f !== 'string' || !w.m) return; if (this.host) { if (!t.endsWith('/h')) return; const g = this.guests.find(x => x.c.sid === w.f); if (g) return g.c.emit('data', w.m); if (w.m.type !== 'hello') return; const c = this.via(w.f, 'g/' + w.f, 'h'); this.addGuest(c); setTimeout(() => c.emit('data', w.m), 0); } else { const c = this.conn; if (c && c.relay && w.f === 'h' && !(t.endsWith('/b') && w.x === this.pid)) c.emit('data', w.m); } }

  // ---------- gazda
  async create(name, opts) {
    this.leave(); const gen = this.gen; this.on.status('Se creează camera'); await preload(); if (gen !== this.gen) return;
    this.host = true; this.pid = 0; this.opts = { ...opts }; this.players = [{ pid: 0, name: clean(name) }]; this.code = String(Math.floor(10000 + Math.random() * 90000)); let pOk = false, rOk = false, pBad = !window.Peer, rBad = false;
    const up = () => { if (gen !== this.gen) return; if (pOk || rOk) { if (!this.ready) { this.ready = true; this.on.room(); } } else if (pBad && rBad) { this.leave(); this.on.status('Serverele de conectare nu răspund. Verifică internetul și încearcă din nou.', true); } };
    if (!pBad) { const p = this.peer = new window.Peer(PRE + this.code, { debug: 0, ...window.VMAX_PEER_OPTS }); p.on('open', () => { if (this.peer === p) { pOk = true; up(); } }); p.on('connection', c => this.peer === p && this.addGuest(c)); p.on('disconnected', () => this.revivePeer());
      p.on('error', e => { if (this.peer !== p || e.type === 'peer-unavailable') return; if (e.type === 'unavailable-id' && !this.ready) return this.create(name, opts); if (!pOk) { pBad = true; up(); } }); }
    this.relay([TOPIC + this.code + '/h']).then(q => { if (gen !== this.gen) return; q ? rOk = true : rBad = true; up(); });
    this.timer = setInterval(() => { const t = now(); for (const g of [...this.guests]) if (g.pid >= 0 ? t - g.rx > 20 : t - g.rx > 30) this.drop(g); this.cast({ type: 'ping', t }); }, 1500);
    this.beat();
  }
  addGuest(c) { const g = { c, pid: -1, rx: now(), rtt: 0.12 }; this.guests.push(g); c.on('open', () => {}); c.on('data', m => { if (m && typeof m === 'object' && this.guests.includes(g)) { g.rx = now(); this.hostMsg(g, m); } }); c.on('close', () => this.drop(g)); c.on('error', () => {}); }
  hostMsg(g, m) {
    const to = x => { try { g.c.send(x); } catch { /* închis */ } };
    if (m.type === 'hello') { if (g.pid < 0) { if (this.players.length >= MAX) { to({ type: 'full' }); setTimeout(() => this.drop(g), 500); return; } let p = 1; while (this.players.some(q => q.pid === p)) p++; g.pid = p; this.players.push({ pid: p, name: clean(m.name) }); this.cast({ type: 'lobby', players: this.players }, p); this.on.joined(this.name(p)); this.on.lobby(); } to({ type: 'welcome', pid: g.pid, players: this.players, opts: this.opts, racing: this.racing }); return; }
    if (g.pid < 0) return;
    if (m.type === 'ping') { if (m.rtt > 0 && m.rtt < 5) g.rtt = m.rtt; to({ type: 'pong', t: m.t }); } else if (m.type === 's' && Array.isArray(m.s)) { m.s[0] = g.pid; this.latest[g.pid] = m.s; this.push(m.s); } else if (m.type === 'lap' || m.type === 'fin') { m.pid = g.pid; this.on.event(m); this.cast(m, g.pid); } else if (m.type === 'bye') this.drop(g);
  }
  drop(g) { const i = this.guests.indexOf(g); if (i < 0) return; this.guests.splice(i, 1); try { g.c.close(); } catch { /* închis */ } if (g.pid < 0) return; const p = { pid: g.pid, name: this.name(g.pid) }; this.players = this.players.filter(q => q.pid !== g.pid); delete this.latest[g.pid]; this.cast({ type: 'left', p, players: this.players }); this.on.left(p); this.on.lobby(); }
  setOpts(o) { Object.assign(this.opts, o); if (this.host) this.cast({ type: 'opts', opts: this.opts }); }
  startRace() { const race = this.players.map(p => ({ ...p })); for (let i = race.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [race[i], race[j]] = [race[j], race[i]]; } const m = { type: 'start', opts: this.opts, rnd: Math.random(), race }; this.cast(m);
    const r = this.guests.filter(g => g.pid >= 0).map(g => g.rtt).sort((a, b) => a - b), gen = this.gen; setTimeout(() => gen === this.gen && this.begin(m), Math.min(400, (r[r.length >> 1] || 0.05) * 500)); }   // pornim când mesajul a ajuns și la ceilalți
  begin(m) { this.race = m.race; this.racing = true; this.snaps = {}; this.latest = {}; this.on.start(m); }

  // ---------- prietenul
  async join(code, name) {
    code = String(code || '').replace(/\D/g, ''); if (code.length !== 5) return this.on.status('Codul are 5 cifre.', true);
    this.leave(); const gen = this.gen; this.code = code; this.me = clean(name); this.on.status('Mă conectez la camera ' + code); await preload(); if (gen !== this.gen) return; let used = false;
    const relay = () => { if (used || gen !== this.gen || this.welcomed) return; used = true; const sid = rid(); this.relay([TOPIC + code + '/g/' + sid, TOPIC + code + '/b']).then(q => { if (gen !== this.gen || this.welcomed) return; if (!q) { this.leave(); return this.on.status('Nu mă pot conecta la internet. Încearcă din nou.', true); } const old = this.conn; this.use(this.via(sid, 'h', sid)); if (old) try { old.close(); } catch { /* închis */ } }); };
    if (window.Peer && !window.VMAX_FORCE_RELAY) { const p = this.peer = new window.Peer({ debug: 0, ...window.VMAX_PEER_OPTS }); p.on('open', () => { if (this.peer === p && !used) this.use(p.connect(PRE + code, { reliable: true, serialization: 'json' })); }); p.on('disconnected', () => this.revivePeer()); p.on('error', () => { if (this.peer === p) relay(); }); setTimeout(relay, 6000); } else relay();
    this.wait = setTimeout(() => { if (gen === this.gen && !this.welcomed) { this.leave(); this.on.status('Nu găsesc camera ' + code + '. Verifică codul; gazda trebuie să aibă jocul deschis pe ecran.', true); } }, 24000);
  }
  use(c) { this.conn = c; c.on('open', () => { if (this.conn !== c) return; this.rx = now(); const hi = () => this.send({ type: 'hello', name: this.me }); hi(); clearInterval(this.timer); this.timer = setInterval(() => { if (this.conn !== c) return; if (!this.welcomed) return hi(); this.send({ type: 'ping', t: now(), rtt: +this.rtt.toFixed(3) }); if (now() - this.rx > 20) this.lost(); }, 1500); this.beat(); });
    c.on('data', m => { if (this.conn === c && m && typeof m === 'object') { this.rx = now(); this.guestMsg(m); } }); c.on('close', () => { if (this.conn === c) { if (this.welcomed) this.lost(); else this.conn = null; } }); c.on('error', () => {}); }
  guestMsg(m) {
    if (m.type === 'welcome') { this.pid = +m.pid; this.players = m.players || []; this.opts = m.opts || this.opts; if (!this.welcomed) { this.welcomed = true; clearTimeout(this.wait); this.on.room(m.racing); } return this.on.lobby(); }
    if (m.type === 'full') { this.leave(); return this.on.status('Camera e plină, are deja ' + MAX + ' piloți.', true); } if (!this.welcomed) return;
    switch (m.type) { case 'lobby': this.players = m.players; this.on.lobby(); break; case 'left': this.players = m.players; this.on.left(m.p); this.on.lobby(); break; case 'opts': this.opts = m.opts; this.on.lobby(); break;
      case 'start': if (Array.isArray(m.race) && m.race.length <= MAX && m.race.some(p => p.pid === this.pid)) { this.opts = m.opts; this.begin(m); } break; case 'S': if (Array.isArray(m.l)) for (const s of m.l) if (Array.isArray(s) && s[0] !== this.pid) this.push(s); break;
      case 'lap': case 'fin': if (m.pid !== this.pid) this.on.event(m); break; case 'ping': break; case 'pong': { const r = now() - m.t; if (r >= 0 && r < 5) this.rtt += (r - this.rtt) * 0.3; break; } case 'bye': this.lost(); }
  }
  lost() { if (!this.welcomed) return; const r = this.racing; this.leave(); this.on.gone(r); }
  leave() { clearInterval(this.timer); clearInterval(this.bt); clearTimeout(this.wait); this.host ? this.cast({ type: 'bye' }) : this.send({ type: 'bye' }); const { conn, peer, mq, guests } = this; this.gen++; this.ready = false; this.reset(); setTimeout(() => { for (const c of [conn, ...guests.map(g => g.c)]) try { c && c.close(); } catch { /* închis */ } try { peer && peer.destroy(); } catch { /* închis */ } mq && mq.close(); }, 200); }

  // ---------- pozițiile: [pid, t, x, y, z, h, v, bracare, tur, metri, boost, alunecare, înapoi]
  beat() { clearInterval(this.bt); let n = 0; this.bt = setInterval(() => { if (!this.racing || !this.state) return; const viaRelay = this.host ? this.guests.some(g => g.c.relay) : this.conn && this.conn.relay; if (viaRelay && n++ % 2) return; const s = this.state(); if (!s) return; if (this.host) { this.cast({ type: 'S', l: [s, ...Object.values(this.latest)] }); } else this.send({ type: 's', s }); }, 45); }
  push(s) { const a = s.map(v => num(v, -1e7, 1e7)), pid = a[0], b = this.snaps[pid] ||= { l: [], off: [], late: [], d: 0.12 }, t = now() - a[1]; if (b.l.length && a[1] <= b.l[b.l.length - 1][1]) return; b.off.push(t); if (b.off.length > 80) b.off.shift(); b.o = Math.min(...b.off); b.late.push(t - b.o); if (b.late.length > 40) b.late.shift(); b.l.push(a); if (b.l.length > 40) b.l.shift(); }
  // poziția unui coleg acum; întârzierea se potrivește singură cu cât de neregulat vin mesajele
  sample(pid, dt) {
    const b = this.snaps[pid]; if (!b || !b.l.length) return null; const L = b.l, gap = L.length > 4 ? (L[L.length - 1][1] - L[0][1]) / (L.length - 1) : 0.05; b.d += (Math.max(0.07, Math.min(0.45, Math.max(...b.late) + gap * 1.2)) - b.d) * Math.min(1, dt * 1.5); const t = now() - b.o - b.d; let i = L.length - 1; while (i > 0 && L[i][1] > t) i--; const p = L[i], q = L[i + 1], o = p.slice(); o.age = now() - b.o - L[L.length - 1][1];
    const vel = s => [Math.cos(s[5]) * s[6], Math.sin(s[5]) * s[6]];
    if (!q) { const e = Math.max(0, Math.min(0.25, t - p[1])), v = vel(p); o[2] += v[0] * e; o[4] += v[1] * e; return o; }
    const h = q[1] - p[1], u = Math.max(0, Math.min(1, (t - p[1]) / h)); if (Math.hypot(q[2] - p[2], q[4] - p[4]) > 6) return u < 0.5 ? o : q.slice(); const u2 = u * u, u3 = u2 * u, a = vel(p), c = vel(q); [2, 4].forEach((k, n) => { o[k] = (2 * u3 - 3 * u2 + 1) * p[k] + (u3 - 2 * u2 + u) * h * a[n] + (3 * u2 - 2 * u3) * q[k] + (u3 - u2) * h * c[n]; });
    for (const k of [3, 6, 7, 11]) o[k] = p[k] + (q[k] - p[k]) * u; o[5] = p[5] + Math.atan2(Math.sin(q[5] - p[5]), Math.cos(q[5] - p[5])) * u; return o;
  }
}
