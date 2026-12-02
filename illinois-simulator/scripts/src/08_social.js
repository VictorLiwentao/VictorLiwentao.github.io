// ===================================================================== social: live players, AI guide, daily challenges, links, extras
const IN_CLAUDE = !!(window.claude && typeof window.claude.use === 'function');
const CAP = { room: null, sample: null, downloads: null, tools: false };
function capUse(name) { try { return window.claude && typeof window.claude.use === 'function' ? window.claude.use(name).catch(() => null) : Promise.resolve(null); } catch (e) { return Promise.resolve(null); } }
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿]/g, '').slice(0, n);

// ---------------------------------------------------------------- live players (room presence)
const QUICK = ['Hi!', 'Follow me!', 'Go Illini!', 'Race you!', 'Meet at the Alma Mater?', 'Nice view up here', 'Brb, class', 'Good luck on finals!'];
const NET = {
  peers: new Map(), last: 0, sent: '', online: 1, wave: 0, quick: null, quickT: 0,
  async init() {
    const r = await capUse('room'); if (!r) return; CAP.room = r;
    try {
      r.onPeers(ch => this.sync(ch.peers), () => { CAP.room = null; this.clear(); UI.online(); });
      r.onConnection(() => UI.online(), () => { });
    } catch (e) { CAP.room = null; }
  },
  clear() { for (const p of this.peers.values()) this.drop(p); this.peers.clear(); },
  drop(p) { scene.remove(p.obj); if (p.tag) { p.tag.material.map.dispose(); p.tag.material.dispose(); } },
  sync(list) {
    const seen = new Set(); let n = 0;
    for (const peer of list) {
      if (peer.kind !== 'viewer') continue; n++;
      if (peer.sameTab) continue;
      const pr = peer.presence || {}; if (typeof pr.x !== 'number' || typeof pr.z !== 'number' || !isFinite(pr.x) || !isFinite(pr.z)) continue;
      seen.add(peer.peer);
      let p = this.peers.get(peer.peer);
      const charKey = JSON.stringify(pr.c || '') + '|' + clean(pr.n, 18);
      if (!p || p.charKey !== charKey) { if (p) this.drop(p); p = this.make(pr, charKey); p.x = pr.x; p.z = pr.z; p.h = +pr.h || 0; this.peers.set(peer.peer, p); }
      p.tx = clamp(pr.x, W.bounds.x0, W.bounds.x1); p.tz = clamp(pr.z, W.bounds.z0, W.bounds.z1); p.th = +pr.h || 0; p.mode = pr.m === 1 ? 'bike' : 'walk'; p.spd = +pr.s || 0; p.ty = clamp(+pr.y || 0, 0, 40);
      p.act = clean(pr.a, 40); p.tower = !!pr.tw; p.updated = peer.updatedAt;
      if (pr.w && pr.w !== p.w) { p.w = pr.w; p.waveT = 1.6; }
      if (pr.q && pr.qt !== p.qt) { p.qt = pr.qt; const q = QUICK[+pr.q - 1]; if (q) { p.say = q; p.sayT = 5; } }
      if (p.act !== p.lastAct) { p.lastAct = p.act; this.retag(p); }
    }
    for (const [k, p] of this.peers) if (!seen.has(k)) { this.drop(p); this.peers.delete(k); }
    this.online = Math.max(1, n); UI.online();
  },
  make(pr, charKey) {
    const c = Array.isArray(pr.c) ? pr.c : [];
    const ch = { skin: clamp(c[0] | 0, 0, SKINS.length - 1), hair: HAIRS[clamp(c[1] | 0, 0, HAIRS.length - 1)], hairCol: clamp(c[2] | 0, 0, HAIRC.length - 1), top: clamp(c[3] | 0, 0, TOPS.length - 1), style: ['tee', 'hoodie', 'jersey'][clamp(c[4] | 0, 0, 2)], pants: clamp(c[5] | 0, 0, PANTS.length - 1), pack: clamp(c[6] | 0, 0, 5), glasses: !!c[7] };
    const obj = new THREE.Group(); const av = makeAvatar(ch); obj.add(av);
    const bike = new THREE.Mesh(bikeGeom(), new THREE.MeshLambertMaterial({ vertexColors: true })); bike.rotation.y = -Math.PI / 2; bike.visible = false; obj.add(bike);
    scene.add(obj);
    const p = { obj, av, bike, name: clean(pr.n, 18) || 'Illini', charKey, phase: Math.random() * 6, waveT: 0, sayT: 0, x: 0, z: 0, y: 0, h: 0 };
    this.retag(p); return p;
  },
  retag(p) {
    if (p.tag) { p.obj.remove(p.tag); p.tag.material.map.dispose(); p.tag.material.dispose(); }
    const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d');
    const say = p.sayT > 0 ? p.say : null;
    x.font = '700 44px Montserrat, sans-serif'; const nw = x.measureText(p.name).width;
    x.font = '500 30px "Source Sans 3", sans-serif'; const sub = say || p.act || ''; const sw = sub ? x.measureText(sub).width : 0;
    const W2 = Math.min(500, Math.max(nw, sw) + 44), X0 = (512 - W2) / 2;
    x.fillStyle = say ? 'rgba(255,95,5,0.95)' : 'rgba(19,41,75,0.88)'; x.beginPath(); if (x.roundRect) x.roundRect(X0, sub ? 14 : 56, W2, sub ? 132 : 76, 24); else x.rect(X0, sub ? 14 : 56, W2, sub ? 132 : 76); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 44px Montserrat, sans-serif'; x.fillText(p.name, 256, sub ? 58 : 94, 470);
    if (sub) { x.font = '500 30px "Source Sans 3", sans-serif'; x.fillStyle = say ? '#fff' : '#c9d3e3'; x.fillText(sub, 256, 112, 470); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    p.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true, sizeAttenuation: true }));
    p.tag.scale.set(2.6, 0.81, 1); p.tag.position.y = 2.55; p.tag.renderOrder = 10; p.obj.add(p.tag); p.tagSay = !!say;
  },
  update(dt) {
    // publish my state (~8 Hz while moving, on change otherwise)
    if (CAP.room && GAME.mode === 'play') {
      const now = performance.now();
      const pos = PL.riding ? PL.riding.obj.position : PL.pos;
      const st = { v: 1, n: clean(CHAR.name, 18), c: [CHAR.skin, Math.max(0, HAIRS.indexOf(CHAR.hair)), CHAR.hairCol, CHAR.top, ['tee', 'hoodie', 'jersey'].indexOf(CHAR.style), CHAR.pants, CHAR.pack, CHAR.glasses ? 1 : 0], x: Math.round(pos.x * 10) / 10, z: Math.round(pos.z * 10) / 10, h: Math.round((PL.riding ? PL.riding.obj.rotation.y : PL.heading) * 100) / 100, m: PL.mode === 'bike' ? 1 : 0, s: Math.round(PL.speed * 10) / 10, y: PL.tower ? Math.round(LM.tower.top) : Math.round(PL.y * 10) / 10, tw: PL.tower ? 1 : 0, a: activity(), w: this.wave || 0, q: this.quick || 0, qt: this.quickT || 0 };
      const key = JSON.stringify(st);
      if (key !== this.sent && now - this.last > (PL.speed > 0.2 ? 120 : 400)) { this.sent = key; this.last = now; CAP.room.presence(st).catch(() => { }); }
    }
    for (const p of this.peers.values()) {
      const k = 1 - Math.exp(-dt * 8);
      p.x = lerp(p.x, p.tx, k); p.z = lerp(p.z, p.tz, k); p.y = lerp(p.y, p.tower ? p.ty : 0, k);
      let d = p.th - p.h; d = Math.atan2(Math.sin(d), Math.cos(d)); p.h += d * k;
      p.obj.position.set(p.x, p.y, p.z); p.obj.rotation.y = p.h; p.bike.visible = p.mode === 'bike';
      const P = p.av.userData.P; p.phase += dt * (3 + p.spd * 2.2) * (p.spd > 0.25 ? 1 : 0);
      const s = Math.sin(p.phase), amp = 0.25 + clamp(p.spd / 6.8, 0, 1) * 0.6;
      if (p.mode === 'bike') { P.hips.position.set(0, 0.98, -0.12); P.torso.rotation.x = 0.35; P.legL.rotation.x = -1 + s * 0.5; P.legR.rotation.x = -1 - s * 0.5; P.armL.rotation.x = P.armR.rotation.x = -1.1; }
      else { P.hips.position.set(0, 0.92, 0); P.torso.rotation.x = 0; P.legL.rotation.x = s * amp * (p.spd > 0.25 ? 1 : 0); P.legR.rotation.x = -P.legL.rotation.x; P.armL.rotation.x = -P.legL.rotation.x * 0.9; P.armR.rotation.x = P.legL.rotation.x * 0.9; }
      if (p.waveT > 0) { p.waveT -= dt; P.armR.rotation.x = -2.8 + Math.sin(p.waveT * 12) * 0.3; P.armR.rotation.z = 0.3; } else P.armR.rotation.z = 0;
      if (p.sayT > 0) { p.sayT -= dt; if (!p.tagSay) this.retag(p); } else if (p.tagSay) this.retag(p);
      const idle = Date.now() - (p.updated || Date.now()) > 90000; p.av.visible = true; p.tag.material.opacity = idle ? 0.5 : 1;
    }
  },
  doWave() { this.wave = Date.now(); PL.emote = 1.6; },
  say(i) { this.quick = i + 1; this.quickT = Date.now(); UI.toast('You said', QUICK[i]); PL.emote = 1.2; },
  goTo(id) { const p = this.peers.get(id); if (!p) return; UI.fade(() => { PL.tower = false; PL.sit = null; if (PL.riding) RIDE.finish(); const a = Math.random() * TAU; PL.pos.set(p.tx + Math.cos(a) * 2.5, 0, p.tz + Math.sin(a) * 2.5); for (let i = 0; i < 20 && insideBuilding(PL.pos.x, PL.pos.z); i++) { PL.pos.x += Math.cos(a) * 2; PL.pos.z += Math.sin(a) * 2; } collide(PL.pos, 0.5); PL.vel.set(0, 0, 0); }); }
};
function activity() {
  if (PL.tower) return 'Atop Altgeld’s tower';
  if (PL.riding) return 'Riding the 22 Illini';
  if (GAME.classRun) { const k = GAME.classRun.list[Math.min(GAME.classRun.i, 4)]; return 'Heading to ' + k.course; }
  if (PL.sit) return 'Sitting on a bench';
  return clean(UI._loc || '', 40);
}

// ---------------------------------------------------------------- AI campus guide ("Ask Alma")
const GUIDE = {
  turns: [], busy: false, ctl: null,
  async init() {
    const s = await capUse('sample'); if (!s) return; CAP.sample = s;
    try { const lim = await s.limits(); CAP.tools = !!(lim && lim.tools); } catch (e) { CAP.tools = false; }
    $('#askBtn').hidden = false; const t = $('#tAsk'); if (t) t.hidden = false;
  },
  open() { if (!CAP.sample) return; $('#guide').hidden = false; PL.frozen = true; setTimeout(() => $('#gIn').focus(), 50); if (!this.turns.length) this.chips(); },
  close() { $('#gIn').blur(); $('#guide').hidden = true; PL.frozen = false; if (this.ctl) this.ctl.abort(); },
  chips() {
    const ideas = ['Where can I get bubble tea?', 'What’s the building next to me?', 'Fastest way to my next class?', 'Best late-night study spot?', 'Tell me a campus legend', 'What should I see first?'];
    $('#gChips').innerHTML = ideas.map(q => `<button class="chip">${esc(q)}</button>`).join('');
    $$('#gChips .chip').forEach(b => b.onclick = () => { $('#gIn').value = b.textContent; this.send(); });
  },
  bubble(role, text) { const d = document.createElement('div'); d.className = 'msg ' + role; d.textContent = text; $('#gLog').appendChild(d); $('#gLog').scrollTop = 1e9; return d; },
  context() {
    const P = PL.pos;
    const near = POIS.map(p => ({ p, d: Math.round(Math.hypot(p.x - P.x, p.z - P.z)) })).sort((a, b) => a.d - b.d).slice(0, 6).map(({ p, d }) => `${p.name} (${d} m ${compass(p.x - P.x, p.z - P.z)}${PROG.disc[p.id] ? '' : ', not yet discovered'})`);
    let cls = 'none';
    if (GAME.classRun) { const R = GAME.classRun, k = R.list[Math.min(R.i, 4)]; cls = `${k.course} in ${k.bname}, starts ${clockStr(k.start)} (in ${Math.round(k.start - ENV.min)} game minutes), ${Math.round(distToBuilding(k.B, P.x, P.z))} m away. Game clock runs 6x during class days.`; }
    return `Game state now: ${clockStr(ENV.min, true)} in Champaign-Urbana, ${ENV.season}, weather ${ENV.weather}. Player "${clean(CHAR.name, 18)}" is ${PL.mode === 'bike' ? 'biking' : PL.riding ? 'on the bus' : 'walking'} at "${UI._loc || ''}". Nearest landmarks: ${near.join('; ')}. Current class: ${cls}. Landmarks discovered: ${Object.keys(PROG.disc).length}/${POIS.length}. Bucket list done: ${Object.keys(PROG.ach).length}/${ACH.length}.`;
  },
  rules() {
    return `You are Alma, the friendly campus guide inside "Illinois Simulator", an unofficial fan-made 1:1 3D model of the University of Illinois Urbana-Champaign campus built from OpenStreetMap. The player walks (about 4 m/s), runs (7 m/s), bikes (10 m/s, press B) or rides the 22 Illini bus loop from stops on campus. Answer in a warm, upbeat voice in at most 70 words, plain text, no markdown, no lists unless asked. ${CAP.tools ? 'Use find_places to look up real places in the game (buildings, landmarks, restaurants and cafes, bus stops, public art); when the player wants to go somewhere, find it and call set_waypoint so an orange beam guides them, then tell them the distance and direction. Never invent a place that find_places did not return.' : 'You cannot set waypoints in this view; describe directions using the nearby landmarks given.'} Share general campus history and student lore if you are confident; say so plainly when you are not sure, and never make up hours, prices or events. Stay on topics about the campus, the game, and student life.\n\n${this.context()}`;
  },
  tools() {
    return [
      { name: 'find_places', description: 'Search places in the game world by name or category (e.g. "boba", "coffee", "library", "Siebel", "bus stop", "statue"). Returns up to 8 matches with id, name, kind, distance in metres and compass direction from the player, nearest first.', inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] }, execute: inp => findPlaces(String(inp.query || '')).slice(0, 8).map(({ id, name, kind, d, dir, fact }) => ({ id, name, kind, distance_m: d, direction: dir, fact })) },
      { name: 'set_waypoint', description: 'Point the player at a place found with find_places by its id. Shows an orange beam and minimap marker. Returns the name and distance.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] }, execute: inp => { const pl = PLACE_INDEX().find(p => p.id === String(inp.id)); if (!pl) throw new Error('Unknown id; call find_places first'); GAMEPLAY.setWaypoint(pl.x, pl.z, pl.name); return { ok: true, name: pl.name, distance_m: Math.round(Math.hypot(pl.x - PL.pos.x, pl.z - PL.pos.z)) }; } }
    ];
  },
  async send() {
    const q = clean($('#gIn').value, 400).trim(); if (!q || this.busy || !CAP.sample) return;
    $('#gIn').value = ''; $('#gChips').innerHTML = ''; this.bubble('me', q);
    this.turns.push({ role: 'user', content: q }); if (this.turns.length > 10) this.turns = this.turns.slice(-10);
    const out = this.bubble('ai thinking', 'Thinking…'); this.busy = true; $('#gSend').disabled = true; $('#gStop').hidden = false;
    this.ctl = new AbortController();
    try {
      const turns = this.turns[0].role === 'user' ? this.turns : this.turns.slice(1);
      const opts = { signal: this.ctl.signal, cache: false, modelTier: 'quick', onText: ({ text }) => { out.classList.remove('thinking'); out.textContent = text.replace(/\*\*/g, ''); $('#gLog').scrollTop = 1e9; } };
      if (CAP.tools) { opts.tools = this.tools(); delete opts.cache; }
      const { text } = await CAP.sample([{ role: 'user', content: this.rules() }, ...turns], opts);
      out.classList.remove('thinking'); out.textContent = text.replace(/\*\*/g, '');
      this.turns.push({ role: 'assistant', content: text });
    } catch (e) {
      out.classList.remove('thinking');
      const code = e && e.code;
      if (code === 'cancelled') { out.textContent = (e.text || '') + (e.text ? '' : 'Stopped.'); }
      else if (code === 'not_granted' || code === 'sampling_disabled' || code === 'not_declared' || code === 'capability_disabled' || code === 'capability_removed') { out.textContent = 'Alma isn’t available here, so the guide is turned off.'; CAP.sample = null; $('#askBtn').hidden = true; }
      else if (code === 'tools_unavailable') { CAP.tools = false; out.textContent = 'Let me try that again without map tools — ask once more.'; }
      else if (code === 'rate_limited') out.textContent = 'Alma needs a breather. Try again in a little while.';
      else if (code === 'refused') out.textContent = 'Alma can’t help with that one. Ask about campus instead?';
      else out.textContent = (e && e.text) ? e.text + ' …(interrupted)' : 'Something went wrong. Try again.';
      this.turns.pop();
    } finally { this.busy = false; $('#gSend').disabled = false; $('#gStop').hidden = true; }
  }
};
function compass(dx, dz) { const a = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360; return ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(a / 45) % 8]; }
let _places = null;
const PLACE_INDEX = () => {
  if (_places) return _places; const L = [];
  POIS.forEach(p => L.push({ id: 'poi-' + p.id, name: p.name, kind: 'landmark', x: p.x, z: p.z, fact: PROG.disc[p.id] ? p.fact : '', tags: p.cat }));
  const seenB = new Set(); for (const B of W.bld) if (B.name && !B.part && !seenB.has(B.name)) { seenB.add(B.name); L.push({ id: 'b-' + B.i, name: B.name, kind: B.type === 'university' ? 'campus building' : B.type, x: B.cx, z: B.cz }); }
  GAMEPLAY.food.forEach((f, i) => L.push({ id: 'f-' + i, name: f.n, kind: f.k === 'cafe' ? 'cafe' : f.k === 'fast_food' ? 'fast food' : f.k, x: f.x, z: f.z }));
  if (LIFE.bus) LIFE.bus.stops.forEach((s, i) => L.push({ id: 's-' + i, name: s.name + ' (22 Illini stop)', kind: 'bus stop', x: s.px, z: s.pz }));
  (LM.art || []).forEach((a, i) => L.push({ id: 'a-' + i, name: a.name, kind: 'public art', x: a.x, z: a.z }));
  return (_places = L);
};
const SYN = { boba: ['tea', 'boba', 'bubble', 'matcha'], 'bubble tea': ['tea', 'boba', 'bubble'], coffee: ['cafe', 'coffee', 'espresso', 'starbucks', 'brew'], food: ['restaurant', 'fast food', 'cafe'], eat: ['restaurant', 'fast food', 'cafe'], lunch: ['restaurant', 'fast food'], dinner: ['restaurant'], pizza: ['pizza', 'za'], library: ['library'], study: ['library', 'grainger', 'union'], gym: ['recreation', 'arc', 'gym'], bus: ['bus stop'], statue: ['public art', 'alma'], art: ['public art', 'museum'], dorm: ['dormitory', 'residence', 'hall'], bar: ['bar', 'pub'], ramen: ['ramen', 'noodle'] };
function findPlaces(q) {
  const P = PL.pos; q = q.toLowerCase().trim(); const words = q.split(/[^a-z0-9&']+/).filter(w => w.length > 1);
  let terms = new Set(words); for (const k in SYN) if (q.includes(k)) SYN[k].forEach(t => terms.add(t));
  const scored = [];
  for (const p of PLACE_INDEX()) {
    const hay = (p.name + ' ' + p.kind + ' ' + (p.tags || '')).toLowerCase(); let sc = 0;
    if (hay.includes(q)) sc += 6; for (const t of terms) if (hay.includes(t)) sc += t.length > 3 ? 2 : 1;
    if (sc > 0) { const d = Math.round(Math.hypot(p.x - P.x, p.z - P.z)); scored.push({ ...p, d, dir: compass(p.x - P.x, p.z - P.z), sc: sc - d / 1500 }); }
  }
  return scored.sort((a, b) => b.sc - a.sc);
}

// ---------------------------------------------------------------- daily challenges
const todayKey = () => { const n = chicagoNow(); return `${n.year}-${String(n.month).padStart(2, '0')}-${String(n.day).padStart(2, '0')}`; };
const DAILY = {
  pool: [
    d => { const p = POIS[Math.floor(hash(d * 7 + 1) * POIS.length)]; return { id: 'visit', key: p.id, t: 'Find ' + p.name, n: 1 }; },
    d => ({ id: 'sq', t: 'Befriend ' + (2 + Math.floor(hash(d) * 3)) + ' squirrels', n: 2 + Math.floor(hash(d) * 3) }),
    () => ({ id: 'bus', t: 'Ride the 22 Illini', n: 1 }),
    () => ({ id: 'food', t: 'Grab a bite on Green Street', n: 1 }),
    () => ({ id: 'art', t: 'Find a new piece of public art', n: 1 }),
    () => ({ id: 'tower', t: 'Climb the chime tower', n: 1 }),
    d => ({ id: 'dist', t: 'Cover ' + (1 + Math.floor(hash(d * 3) * 3)) + ' km on foot or bike', n: (1 + Math.floor(hash(d * 3) * 3)) * 1000 }),
    () => ({ id: 'class', t: 'Make it to a class on time', n: 1 }),
    () => ({ id: 'wave', t: 'Wave at someone (G)', n: 1 })
  ],
  init() {
    const key = todayKey(); const dnum = Math.floor(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / 864e5);
    if (!PROG.daily || PROG.daily.date !== key) {
      const picks = [], used = new Set(); let s = 0;
      while (picks.length < 3 && s < 40) { const i = Math.floor(hash(dnum * 31 + s * 17) * this.pool.length); s++; if (used.has(i)) continue; used.add(i); const t = this.pool[i](dnum + s); picks.push(Object.assign(t, { p: 0 })); }
      const prev = PROG.daily; const yest = new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) - 864e5).toISOString().slice(0, 10);
      if (!(prev && prev.date === yest && prev.done)) PROG.streak = 0;
      PROG.daily = { date: key, tasks: picks, done: false }; saveProg();
    }
  },
  bump(id, amt = 1, key) {
    const D2 = PROG.daily; if (!D2 || D2.done) return;
    let changed = false;
    for (const t of D2.tasks) { if (t.id !== id || t.p >= t.n || (t.key && t.key !== key)) continue; t.p = Math.min(t.n, t.p + amt); changed = true; if (t.p >= t.n) { UI.toast('Daily challenge', t.t + ' ✓'); AU.blip(); } }
    if (changed) { if (D2.tasks.every(t => t.p >= t.n)) { D2.done = true; PROG.streak = (PROG.streak || 0) + 1; UI.toast('All 3 done!', 'Daily streak: ' + PROG.streak + (PROG.streak === 1 ? ' day' : ' days'), 'ach'); AU.fanfare(); } saveProg(); UI.daily(); }
  }
};

// ---------------------------------------------------------------- photo downloads
async function savePhoto() {
  const dl = CAP.downloads;
  if (!dl) { if (IN_CLAUDE) return; const a = document.createElement('a'); a.href = $('#modal img') ? $('#modal img').src : canvas.toDataURL('image/jpeg', 0.92); a.download = 'illinois-sim.jpg'; document.body.appendChild(a); a.click(); a.remove(); return; }
  const blob = await new Promise(r => { renderer.render(scene, camera); canvas.toBlob(r, 'image/jpeg', 0.92); }); if (!blob) return;
  const n = new Date(); const fn = `illinois-sim-${n.getFullYear()}${String(n.getMonth() + 1).padStart(2, '0')}${String(n.getDate()).padStart(2, '0')}-${String(n.getHours()).padStart(2, '0')}${String(n.getMinutes()).padStart(2, '0')}.jpg`;
  try { await dl.save({ filename: fn, data: blob }); UI.toast('Photo saved', fn); } catch (e) { if (e && e.code !== 'declined') UI.toast('Couldn’t save', 'Right-click or long-press the picture instead.'); }
}

// ---------------------------------------------------------------- adaptive resolution
const ADAPT = { acc: 0, n: 0, pr: Math.min(devicePixelRatio || 1, Q.pr), cool: 4 };
function adaptRes(dt) {
  ADAPT.acc += dt; ADAPT.n++; if (ADAPT.acc < 2) return;
  const fps = ADAPT.n / ADAPT.acc; ADAPT.acc = 0; ADAPT.n = 0; if (ADAPT.cool-- > 0 || document.hidden) return;
  const max = Math.min(devicePixelRatio || 1, Q.pr);
  if (fps < 32 && ADAPT.pr > 0.6) { ADAPT.pr = Math.max(0.6, ADAPT.pr - 0.15); renderer.setPixelRatio(ADAPT.pr); ADAPT.cool = 2; }
  else if (fps > 56 && ADAPT.pr < max) { ADAPT.pr = Math.min(max, ADAPT.pr + 0.1); renderer.setPixelRatio(ADAPT.pr); ADAPT.cool = 3; }
}

function initSocial() {
  DAILY.init();
  if (!IN_CLAUDE) $$('.needs-claude').forEach(e => e.hidden = true);
  NET.init(); GUIDE.init();
  capUse('downloads').then(d => { CAP.downloads = d; });
}
