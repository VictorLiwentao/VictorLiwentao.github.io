// ===================================================================== gameplay: landmarks, bucket list, classes, buses, audio, maps
const PROG = Object.assign({ ach: {}, disc: {}, sq: 0, foods: [], arts: [], dist: 0, snowDist: 0, best: null, days: 0 }, store.get('prog', {}));
const saveProg = () => store.set('prog', PROG);
const KX = Math.cos(40.1074 * Math.PI / 180) * 111320, KY = 111035;
const ll = (lat, lon) => ({ x: (lon + 88.2272) * KX, z: -(lat - 40.1074) * KY });

const POIS = [
  { id: 'alma', name: 'Alma Mater', at: { art: 'Alma Mater' }, r: 16, cat: 'Icon', fact: 'Lorado Taft’s bronze Alma Mater was dedicated in 1929 and greets everyone with open arms. Her pedestal reads: “To thy happy children of the future, those of the past send greetings.”' },
  { id: 'altgeld', name: 'Altgeld Hall', at: { b: 'Altgeld Hall' }, r: 14, cat: 'Historic', fact: 'Built in 1897 as the University Library, this castle-like hall later housed the College of Law and is the longtime home of Mathematics.' },
  { id: 'chimes', name: 'Altgeld Chimes', at: { b: 'Senior Memorial Chime' }, r: 10, cat: 'Icon', fact: 'The 15-bell Senior Memorial Chime was dedicated at Homecoming on October 30, 1920. Fifteen bells is exactly what it takes to play “Illinois Loyalty,” and students still ring them by hand.' },
  { id: 'union', name: 'Illini Union', at: { b: 'Illini Union' }, r: 16, cat: 'Student life', fact: 'Opened in 1941 on the site of University Hall (1871–1938), the Union anchors the north end of the Main Quad.' },
  { id: 'quad', name: 'Main Quad', at: { a: 'Main Quad' }, r: 40, cat: 'Icon', fact: 'The heart of campus runs from the Illini Union to Foellinger Auditorium. Every August, Quad Day fills it with hundreds of student-group tables.' },
  { id: 'foellinger', name: 'Foellinger Auditorium', at: { b: 'Foellinger Auditorium' }, r: 16, cat: 'Historic', fact: 'Completed in 1907, this domed hall closes the south end of the Main Quad and hosts some of the biggest intro lectures on campus.' },
  { id: 'morrow', name: 'Morrow Plots', at: { a: 'Morrow Plots' }, r: 22, cat: 'Historic', fact: 'Planted in 1876, the Morrow Plots are the oldest experimental cornfield in the U.S. and a National Historic Landmark. The Undergraduate Library next door was built underground so it wouldn’t shade them.' },
  { id: 'mainlib', name: 'Main Library', at: { b: 'Main Library' }, r: 16, cat: 'Study', fact: 'Completed in 1924 and dedicated in 1929, the Main Library anchors one of the largest university library systems in North America.' },
  { id: 'grainger', name: 'Grainger Engineering Library', at: { b: 'Grainger Engineering Library' }, r: 16, cat: 'Study', fact: 'Opened in 1994 at the north end of the Bardeen Quad, “Grainger” is the engineers’ late-night study spot. Look for the bronze “Grainger Bob” statue outside.' },
  { id: 'bardeen', name: 'Bardeen Quad', at: { a: 'John Bardeen Engineering Quadrangle' }, r: 30, cat: 'Icon', fact: 'Named for John Bardeen, the Illinois professor who remains the only person to win the Nobel Prize in Physics twice.' },
  { id: 'enghall', name: 'Engineering Hall', at: { b: 'Engineering Hall' }, r: 14, cat: 'Historic', fact: 'Built in 1894, it’s the oldest surviving building on the engineering side of campus.' },
  { id: 'siebel', name: 'Siebel Center for Computer Science', at: { b: 'Siebel Center for Computer Science' }, r: 16, cat: 'Engineering', fact: 'Opened in 2004 as the home of Illinois Computer Science.' },
  { id: 'ncsa', name: 'NCSA', at: { b: 'National Center for Supercomputing Applications' }, r: 14, cat: 'Engineering', fact: 'In 1993 the National Center for Supercomputing Applications released Mosaic, the browser that brought the web to the masses.' },
  { id: 'eceb', name: 'ECE Building', at: { b: 'Electrical and Computer Engineering Building' }, r: 14, cat: 'Engineering', fact: 'Opened in 2014 and designed as a net-zero energy building, with solar panels across its roof.' },
  { id: 'beckman', name: 'Beckman Institute', at: { b: 'Beckman Institute' }, r: 16, cat: 'Engineering', fact: 'Opened in 1989 to bring researchers from many fields under one roof, from brain imaging to AI.' },
  { id: 'boneyard', name: 'Boneyard Creek', at: { xy: ll(40.1113386, -88.2265839) }, r: 25, cat: 'Nature', fact: 'The Boneyard Creek winds right through the engineering campus, and the Boneyard Greenway trail follows it across town.' },
  { id: 'krannert', name: 'Krannert Center', at: { b: 'Krannert Center for the Performing Arts' }, r: 18, cat: 'Arts', fact: 'Opened in 1969, Krannert Center packs several theaters and concert halls under one roof.' },
  { id: 'kam', name: 'Krannert Art Museum', at: { xy: ll(40.1022068, -88.2308877) }, r: 18, cat: 'Arts', fact: 'The campus art museum opened in 1961; admission is free.' },
  { id: 'spurlock', name: 'Spurlock Museum', at: { b: 'Spurlock Museum' }, r: 14, cat: 'Arts', fact: 'A museum of world history and cultures on the east side of campus.' },
  { id: 'stadium', name: 'Memorial Stadium', at: { lm: 'stadium' }, r: 70, cat: 'Game day', fact: 'Opened in 1923 to honor Illinois students and alumni who died in World War I; their names are on the colonnade columns. Red Grange made it famous in 1924.' },
  { id: 'sfc', name: 'State Farm Center', at: { b: 'State Farm Center' }, r: 30, cat: 'Game day', fact: 'Opened in 1963 as Assembly Hall, its saucer-shaped dome was an engineering landmark. It’s home to Illini basketball.' },
  { id: 'hallene', name: 'Hallene Gateway', at: { art: 'Hallene Gateway' }, r: 14, cat: 'Historic', fact: 'This sandstone portal came from University Hall (1871), torn down in 1938. Rediscovered in 1994 in storage at Allerton Park, it was restored here in 1998.' },
  { id: 'nhb', name: 'Natural History Building', at: { b: 'Natural History Building' }, r: 14, cat: 'Historic', fact: 'A 19th-century landmark on the Quad and home to geology, ecology and evolution.' },
  { id: 'lincoln', name: 'Lincoln Hall', at: { b: 'Lincoln Hall' }, r: 14, cat: 'Historic', fact: 'Opened in 1911 and named for Abraham Lincoln.' },
  { id: 'smith', name: 'Smith Memorial Hall', at: { b: 'Smith Memorial Hall' }, r: 14, cat: 'Arts', fact: 'A music hall named for Tina Weedon Smith, wife of university trustee Thomas Smith.' },
  { id: 'gregory', name: 'Gregory Hall', at: { b: 'Gregory Hall' }, r: 14, cat: 'Historic', fact: 'Named for John Milton Gregory, the university’s first president.' },
  { id: 'henry', name: 'Henry Administration Building', at: { b: 'Henry Administration Building' }, r: 14, cat: 'Historic', fact: 'Named for David Dodds Henry, president of the University of Illinois from 1955 to 1971.' },
  { id: 'harker', name: 'Harker Hall', at: { b: 'Harker Hall' }, r: 12, cat: 'Historic', fact: 'Named for Oliver A. Harker, dean of the law school from 1903 to 1916.' },
  { id: 'mumford', name: 'Mumford House', at: { b: 'Mumford House' }, r: 12, cat: 'Historic', fact: 'The oldest structure on campus, a farmhouse from the university’s earliest years.' },
  { id: 'arc', name: 'ARC', at: { b: 'Activities and Recreation Center' }, r: 20, cat: 'Student life', fact: 'The Activities and Recreation Center is Campus Rec’s main gym: courts, pools, a track and weight rooms.' },
  { id: 'ike', name: 'Ikenberry Commons', at: { a: 'Ikenberry Courtyard' }, r: 30, cat: 'Student life', fact: 'Freshman central: residence halls and a dining hall ring this courtyard.' },
  { id: 'green', name: 'Green Street', at: { xy: ll(40.11023, -88.23054) }, r: 30, cat: 'Student life', fact: 'Campustown’s main drag: dozens of restaurants, cafés and late-night food. Walk up to any storefront to grab a bite.' }
];
const ACH = [
  ['alma', 'Greetings, Alma Mater', 'Touch the Alma Mater'],
  ['tower', 'Top of the Tower', 'Climb Altgeld’s chime tower'],
  ['chimes', 'Ring It', 'Hear (or ring) the Altgeld Chimes'],
  ['quad', 'Quad Life', 'Visit the Main Quad'],
  ['morrow', 'Corn Since 1876', 'Visit the Morrow Plots'],
  ['boneyard', 'Boneyard Explorer', 'Find Boneyard Creek'],
  ['grainger', 'Grainger After Dark', 'Reach Grainger Library between midnight and 4 AM'],
  ['bus', 'Ride the 22', 'Take the 22 Illini somewhere'],
  ['sq10', 'Squirrel Whisperer', 'Befriend 10 Quad squirrels'],
  ['gold', 'The Golden One', 'Befriend the rare golden squirrel'],
  ['foodie', 'Campustown Foodie', 'Grab food at 3 different spots'],
  ['stadium', 'Game Day', 'Visit Memorial Stadium'],
  ['sfc', 'Orange Krush', 'Visit State Farm Center'],
  ['hallene', 'Through the Gateway', 'Walk through the Hallene Gateway'],
  ['art', 'Art Walk', 'Find 8 pieces of public art'],
  ['firstday', 'First Day', 'Finish a full day of classes'],
  ['perfect', 'Never Late', 'Make all 5 classes on time'],
  ['explorer', 'Explorer', 'Discover 15 landmarks'],
  ['carto', 'Cartographer', 'Discover every landmark'],
  ['golden', 'Golden Hour', 'Watch sunset from the chime tower'],
  ['snow', 'Snow Day', 'Walk 300 m while it’s snowing'],
  ['owl', 'Night Owl', 'Be out on the Main Quad at 3 AM'],
  ['marathon', 'Marathon', 'Travel 10 km around campus'],
  ['bench', 'Sit & Think', 'Take a seat on a campus bench']
];
const COURSES = [['CS 124', 'Foellinger Auditorium'], ['MATH 241', 'Altgeld Hall'], ['ECE 110', 'Electrical and Computer Engineering Building'], ['PHYS 211', 'Loomis Laboratory of Physics'], ['CHEM 102', 'Noyes Laboratory'], ['RHET 105', 'English Building'], ['ECON 102', 'Lincoln Hall'], ['PSYC 100', 'Psychology Building'], ['STAT 107', 'Gregory Hall'], ['CS 225', 'Siebel Center for Computer Science'], ['BADM 210', 'Business Instructional Facility'], ['ARTD 101', 'Art and Design Building'], ['MUS 133', 'Smith Memorial Hall'], ['GEOL 100', 'Natural History Building'], ['ANTH 101', 'Davenport Hall'], ['TAM 210', 'Talbot Laboratory'], ['ME 170', 'Mechanical Engineering Lab'], ['ACES 101', 'Mumford Hall'], ['KIN 140', 'Louise Freer Hall'], ['ARCH 101', 'Architecture Building'], ['MSE 201', 'Materials Science & Engineering Building'], ['CEE 300', 'Newmark Civil Engineering Laboratory'], ['NRES 102', 'Turner Hall'], ['FSHN 120', 'Bevier Hall'], ['IS 101', 'Campus Instructional Facility'], ['GLBL 100', 'Gregory Hall'], ['ENG 100', 'Everitt Laboratory'], ['LAW 101', 'University of Illinois College of Law']];
const QUIPS = ['The professor ran 4 minutes over. Classic.', 'You took great notes. Mostly doodles of squirrels.', 'Pop quiz! You crushed it.', 'Someone’s laptop played music at full volume.', 'You found a seat in the back row.', 'The TA mentioned office hours. Twice.', 'You understood about 70% of that. Progress!'];

function bigB(name) { const L = (W.landmarks[name] || []).filter(b => !b.part); const A = L.length ? L : (W.landmarks[name] || []); return A.sort((a, b) => b.area - a.area)[0]; }
function resolvePois() {
  for (const p of POIS) {
    const a = p.at;
    if (a.b) { const B = bigB(a.b); if (B) { p.x = B.cx; p.z = B.cz; p.B = B; } }
    else if (a.a) { const A = W.areas.find(x => x.name === a.a); if (A) { [p.x, p.z] = ringCentroid(A.rings[0]); } }
    else if (a.art) { const r = D.art.find(x => x[0] === a.art); if (r) { p.x = r[1] / 10; p.z = -r[2] / 10; } }
    else if (a.lm) { const L = LM[a.lm]; if (L) { p.x = L.x; p.z = L.z; } }
    else if (a.xy) { p.x = a.xy.x; p.z = a.xy.z; }
  }
  for (let i = POIS.length - 1; i >= 0; i--) if (POIS[i].x === undefined) POIS.splice(i, 1);
  GAMEPLAY.courses = COURSES.map(([c, b]) => ({ c, b, B: bigB(b) })).filter(x => x.B);
  GAMEPLAY.food = D.food.map(([n, x, y, k]) => ({ n, x: x / 10, z: -y / 10, k }));
}

// ---------------------------------------------------------------- audio
const AU = {
  ctx: null, master: null, rev: null,
  init() {
    if (this.ctx) { this.ctx.resume && this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx; this.master = c.createGain(); this.master.gain.value = SET.volume; this.master.connect(c.destination);
    // reverb
    const len = c.sampleRate * 2.8, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.35; this.rev.connect(rg); rg.connect(this.master);
    // noise
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.noiseBuf = nb;
    const mk = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || 0.7; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.master); s.start(); return g; };
    this.wind = mk('lowpass', 380); this.rainG = mk('bandpass', 2600, 0.5); this.hum = mk('lowpass', 140);
    this.bird();
  },
  vol(v) { if (this.master) this.master.gain.value = v; },
  tone(f, t, dur, vol, type = 'sine', dest) { const c = this.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(dest || this.master); if (dest !== this.master) g.connect(this.rev); o.start(t); o.stop(t + dur + 0.05); },
  bell(f, t, vol) {
    const R = [0.5, 1, 1.19, 1.5, 2, 2.74, 3, 4.12], A = [0.35, 1, 0.42, 0.22, 0.35, 0.12, 0.08, 0.05], Dd = [5, 3.8, 2.6, 2.2, 1.8, 1.3, 1, 0.7];
    for (let i = 0; i < R.length; i++) this.tone(f * R[i], t, Dd[i], vol * A[i] * 0.18, 'sine', this.master);
  },
  chime(hour, vol) {
    if (!this.ctx || vol < 0.02) return; const t0 = this.ctx.currentTime + 0.05;
    const n = { G: 415.3, F: 369.99, E: 329.63, B: 246.94 };
    const seq = ['EGFB', 'EFGE', 'GEFB', 'BFGE']; let t = t0;
    for (const s of seq) { for (const ch of s) { this.bell(n[ch], t, vol); t += 0.62; } t += 0.7; }
    const strikes = Math.min(12, (hour % 12) || 12); t += 0.6;
    for (let i = 0; i < strikes; i++) { this.bell(164.81, t, vol * 1.1); t += 1.7; }
  },
  peal(vol = 0.9) { if (!this.ctx) return; const sc = [659.25, 587.33, 523.25, 493.88, 440, 392, 369.99, 329.63]; let t = this.ctx.currentTime + 0.05; for (let r = 0; r < 3; r++) for (const f of sc) { this.bell(f, t, vol); t += 0.32; } },
  step(snow) { const c = this.ctx; if (!c) return; const s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = snow ? 'highpass' : 'lowpass'; f.frequency.value = snow ? 1800 : 520 + Math.random() * 200; const g = c.createGain(); const t = c.currentTime; g.gain.setValueAtTime(snow ? 0.08 : 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + (snow ? 0.12 : 0.07)); s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + 0.15); },
  blip() { if (!this.ctx) return; const t = this.ctx.currentTime; this.tone(1046.5, t, 0.25, 0.08); this.tone(1568, t + 0.09, 0.4, 0.07); },
  fanfare() { if (!this.ctx) return; const t = this.ctx.currentTime; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, t + i * 0.09, 0.5, 0.08, 'triangle')); },
  chitter() { if (!this.ctx) return; const t = this.ctx.currentTime; for (let i = 0; i < 5; i++) this.tone(2400 + Math.random() * 900, t + i * 0.055, 0.05, 0.05, 'square'); },
  bird() {
    const c = this.ctx; if (!c) return;
    const go = () => {
      const s = ENV.season, day = ENV.night < 0.3, ok = GAME.mode === 'play' && day && s !== 'winter' && ENV.weather !== 'rain';
      if (ok && Math.random() < 0.7) { const t = c.currentTime; const f = 2600 + Math.random() * 1600; for (let i = 0; i < 2 + Math.random() * 3; i++) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t + i * 0.13); o.frequency.exponentialRampToValueAtTime(f * (1.2 + Math.random() * 0.4), t + i * 0.13 + 0.08); g.gain.setValueAtTime(0, t + i * 0.13); g.gain.linearRampToValueAtTime(0.025, t + i * 0.13 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.13 + 0.1); o.connect(g); g.connect(this.master); o.start(t + i * 0.13); o.stop(t + i * 0.13 + 0.12); } }
      if (ok === false && ENV.night > 0.7 && ENV.season === 'summer' && GAME.mode === 'play') { const t = c.currentTime; for (let i = 0; i < 6; i++) this.tone(4300, t + i * 0.05, 0.03, 0.012); }
      setTimeout(go, 1500 + Math.random() * 4000);
    };
    setTimeout(go, 2000);
  },
  update() {
    if (!this.ctx) return;
    const w = 0.03 + ENV.cloud * 0.04 + (ENV.season === 'winter' ? 0.05 : 0) + ENV.snowfall * 0.04 + (PL.tower ? 0.08 : 0);
    this.wind.gain.value = lerp(this.wind.gain.value, w, 0.05); this.rainG.gain.value = lerp(this.rainG.gain.value, ENV.rain * 0.16, 0.05);
    this.hum.gain.value = lerp(this.hum.gain.value, PL.riding ? 0.5 : 0, 0.05);
  }
};

// ---------------------------------------------------------------- gameplay core
const GAMEPLAY = {
  courses: [], food: [], prompt: null, wp: null, lastMin: -1, tick: 0,
  init() {
    resolvePois();
    // waypoint beacon
    const bm = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 300, 16, 1, true).translate(0, 150, 0), new THREE.MeshBasicMaterial({ color: 0xff5f05, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    bm.visible = false; scene.add(bm); this.beam = bm;
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 3, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5f05, transparent: true, opacity: 0.8, depthWrite: false })); ring.position.y = 0.08; bm.add(ring); this.ring = ring;
    // road name grid for location label
    this.rgrid = new Map();
    W.roadEdges.forEach((e, ei) => { if (!e.name) return; for (let i = 0; i < e.pts.length / 2 - 1; i++) { const k = gkey(Math.floor(e.pts[2 * i] / 30), Math.floor(e.pts[2 * i + 1] / 30)); if (!this.rgrid.has(k)) this.rgrid.set(k, []); this.rgrid.get(k).push(ei, i); } });
  },
  setWaypoint(x, z, label) { this.wp = x === null ? null : { x, z, label }; this.beam.visible = !!this.wp; if (this.wp) this.beam.position.set(x, 0, z); },
  unlock(id) {
    if (PROG.ach[id]) return; const a = ACH.find(x => x[0] === id); if (!a) return;
    PROG.ach[id] = Date.now(); saveProg(); AU.fanfare(); UI.toast('Bucket list', a[1], 'ach'); UI.refreshList && UI.refreshList();
    if (Object.keys(PROG.ach).length === ACH.length) setTimeout(() => UI.toast('100% complete', 'You checked off the whole Illinois bucket list!', 'ach'), 2500);
  },
  discover(p) {
    if (PROG.disc[p.id]) return; PROG.disc[p.id] = 1; saveProg(); AU.blip(); UI.fact(p);
    if (['quad', 'morrow', 'boneyard', 'stadium', 'sfc'].includes(p.id)) this.unlock(p.id);
    const n = Object.keys(PROG.disc).length; if (n >= 15) this.unlock('explorer'); if (n >= POIS.length) this.unlock('carto');
  },
  onStep(spd) { AU.step(ENV.season === 'winter'); },
  onMove(d) {
    PROG.dist += d; this._dd = (this._dd || 0) + d; if (this._dd > 50) { DAILY.bump('dist', this._dd); this._dd = 0; } if (ENV.snowfall > 0.5) { PROG.snowDist += d; if (PROG.snowDist > 300) this.unlock('snow'); }
    if (PROG.dist > 10000) this.unlock('marathon');
  },
  near(x, z) { return Math.hypot(x - PL.pos.x, z - PL.pos.z); },
  update(dt) {
    this.tick += dt;
    const P = PL.pos;
    // hourly chimes
    const h = Math.floor(ENV.min / 60);
    if (this.lastMin >= 0 && Math.floor(this.lastMin / 60) !== h && h >= 7 && h <= 22 && GAME.mode === 'play') {
      const d = LM.tower ? Math.hypot(LM.tower.x - P.x, LM.tower.z - P.z) : 999;
      const vol = PL.tower ? 1 : clamp(1 - d / 1100, 0.04, 1);
      if (SET.timeScale <= 60 || this.tick > 30) { AU.chime(h, vol); this.tick = 0; if (d < 450) { this.unlock('chimes'); UI.toast('Altgeld Chimes', 'The bells are ringing across the Quad.'); } }
    }
    this.lastMin = ENV.min;
    if (this.wp) { this.ring.rotation.y += dt; this.beam.material.opacity = 0.18 + Math.sin(U.time.value * 3) * 0.06; if (this.near(this.wp.x, this.wp.z) < 10 && !GAME.classRun) { UI.toast('Arrived', this.wp.label || 'You reached your waypoint.'); this.setWaypoint(null); } }
    // discovery (4 Hz)
    if ((this._d = (this._d || 0) + dt) > 0.25) {
      this._d = 0;
      for (const p of POIS) { if (PROG.disc[p.id]) continue; const d = p.B ? distToBuilding(p.B, P.x, P.z) : this.near(p.x, p.z); if (d < (p.B ? 12 : p.r)) this.discover(p); }
      const dv = PROG.daily && PROG.daily.tasks.find(t => t.id === 'visit' && t.p < t.n); if (dv) { const vp = POIS.find(p => p.id === dv.key); if (vp && (vp.B ? distToBuilding(vp.B, P.x, P.z) < 14 : this.near(vp.x, vp.z) < vp.r)) DAILY.bump('visit', 1, vp.id); }
      if (LM.art) for (const a of LM.art) { if (PROG.arts.includes(a.name)) continue; if (this.near(a.x, a.z) < 6) { PROG.arts.push(a.name); saveProg(); DAILY.bump('art'); UI.toast('Public art', a.name + (a.artist ? ' · ' + a.artist : '')); AU.blip(); if (PROG.arts.length >= 8) this.unlock('art'); } }
      if (LM.hallene && this.near(LM.hallene.x, LM.hallene.z) < 2.6) this.unlock('hallene');
      const gr = POIS.find(p => p.id === 'grainger'); if (gr && gr.B && distToBuilding(gr.B, P.x, P.z) < 14 && ENV.min < 240) this.unlock('grainger');
      const q = W.areas.find(a => a.name === 'Main Quad'); if (q && ENV.min >= 180 && ENV.min < 240 && pip(P.x, P.z, q.rings[0])) this.unlock('owl');
      if (PL.tower && ENV.sunEl < 4 && ENV.sunEl > -3 && ENV.min > 720) this.unlock('golden');
      UI.location(this.locate());
    }
    this.updatePrompt();
    CLASS.update(dt);
    RIDE.update(dt);
  },
  locate() {
    const P = PL.pos;
    for (const a of W.areas) if (a.name && (a.kind === 'grass' || a.kind === 'plaza') && Math.abs(ringArea(a.rings[0])) > 2500) { const r = a.rings[0]; if (pip(P.x, P.z, r)) return a.name; }
    let best = null, bd = 22;
    const L = W.bGrid.get(gkey(Math.floor(P.x / BCELL), Math.floor(P.z / BCELL)));
    if (L) for (const B of L) if (B.name && !B.part) { const d = distToBuilding(B, P.x, P.z); if (d < bd) { bd = d; best = B.name; } }
    if (best) return 'by ' + best;
    let rb = null, rd = 30; const ci = Math.floor(P.x / 30), cj = Math.floor(P.z / 30);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const Lr = this.rgrid.get(gkey(i, j)); if (!Lr) continue; for (let k = 0; k < Lr.length; k += 2) { const e = W.roadEdges[Lr[k]], s = Lr[k + 1], p = e.pts; const d = segDist(P.x, P.z, p[2 * s], p[2 * s + 1], p[2 * s + 2], p[2 * s + 3])[0]; if (d < rd) { rd = d; rb = e.name; } } }
    return rb || 'Champaign–Urbana';
  },
  updatePrompt() {
    let pr = null; const P = PL.pos;
    if (PL.riding) pr = null;
    else if (PL.tower) pr = { k: 'down', t: 'Climb down', alt: 'R  Ring the bells' };
    else if (LM.tower && this.near(LM.tower.x, LM.tower.z) < 13) pr = { k: 'tower', t: 'Climb the chime tower' };
    else if (LM.alma && this.near(LM.alma.x, LM.alma.z) < 6.5) pr = { k: 'alma', t: 'Touch the Alma Mater' };
    if (!pr && LIFE.bus && !PL.riding) for (const st of LIFE.bus.stops) if (this.near(st.px, st.pz) < 8) { pr = { k: 'bus', t: 'Ride the 22 Illini from ' + st.name, st }; break; }
    if (!pr) { const s = nearestSquirrel(2.8); if (s && !s.friend) pr = { k: 'sq', t: s.gold ? 'Offer an acorn to the golden squirrel' : 'Offer an acorn', s }; }
    if (!pr) for (const f of this.food) if (this.near(f.x, f.z) < 6) { pr = { k: 'food', t: 'Grab a bite at ' + f.n, f }; break; }
    if (!pr && PROPS.benches && !PL.sit && PL.mode === 'walk') for (const b of PROPS.benches) if (this.near(b.x, b.z) < 1.8) { pr = { k: 'bench', t: 'Sit on the bench', b }; break; }
    this.prompt = pr; UI.prompt(pr);
  },
  interact() {
    const pr = this.prompt; if (!pr) return;
    if (pr.k === 'down') { PL.tower = false; PL.pos.set(LM.tower.x + 6, 0, LM.tower.z + 6); collide(PL.pos, 0.4); UI.fade(); return; }
    if (pr.k === 'tower') { UI.fade(() => { PL.tower = true; setMode('walk'); CAM.fpYaw = CAM.yaw + Math.PI; CAM.fpPitch = -0.15; this.unlock('tower'); DAILY.bump('tower'); UI.toast('Altgeld Hall tower', 'Drag to look around. Press R to ring the bells.'); }); return; }
    if (pr.k === 'alma') { PL.emote = 1.4; AU.blip(); this.unlock('alma'); UI.toast('Alma Mater', '“To thy happy children of the future…”'); return; }
    if (pr.k === 'bus') { UI.busMenu(pr.st); return; }
    if (pr.k === 'sq') { const s = pr.s; s.friend = true; s.state = 'friend'; AU.chitter(); PROG.sq++; saveProg(); DAILY.bump('sq'); UI.toast('New friend', s.gold ? 'The golden squirrel trusts you!' : 'Squirrels befriended: ' + PROG.sq); if (s.gold) this.unlock('gold'); if (PROG.sq >= 10) this.unlock('sq10'); return; }
    if (pr.k === 'food') { const f = pr.f; PL.stamina = 1; if (!PROG.foods.includes(f.n)) { PROG.foods.push(f.n); saveProg(); } DAILY.bump('food'); UI.toast(f.n, 'Refueled. Stamina full.'); AU.blip(); if (PROG.foods.length >= 3) this.unlock('foodie'); return; }
    if (pr.k === 'bench') { PL.sit = pr.b; PL.vel.set(0, 0, 0); this.unlock('bench'); return; }
  }
};
addEventListener('keydown', e => { if (GAME.mode === 'play' && e.key.toLowerCase() === 'r' && PL.tower) { AU.peal(1); GAMEPLAY.unlock('chimes'); } });

// ---------------------------------------------------------------- bus rides
const RIDE = {
  start(from, to) {
    const B = LIFE.bus; if (!B) return;
    let dist = to.s - from.s; if (dist <= 0) dist += B.total;
    const obj = new THREE.Mesh(busGeom(), new THREE.MeshLambertMaterial({ vertexColors: true })); obj.castShadow = true; scene.add(obj);
    PL.riding = { obj, s: from.s, end: from.s + dist, to, from, dist, t: 0 };
    PL.avatar.visible = false; PL.bike.visible = false; PL.sit = null;
    placeBus(obj, from.s); obj.rotation.y = Math.atan2(...(() => { const [x, z] = loopPoint(B.loop, B.cum, from.s), [x2, z2] = loopPoint(B.loop, B.cum, from.s + 6); return [x2 - x, z2 - z]; })());
    CAM.tdist = Math.max(CAM.tdist, 18);
    UI.ride(true, to.name, dist);
  },
  update(dt) {
    const R = PL.riding; if (!R) return;
    const left = R.end - R.s; const v = Math.min(26, 6 + left * 0.4, 6 + (R.s - (R.end - R.dist)) * 0.6);
    R.s += v * dt; placeBus(R.obj, R.s); PL.pos.copy(R.obj.position);
    UI.rideProgress(1 - left / R.dist);
    if (R.s >= R.end) this.finish();
  },
  finish() {
    const R = PL.riding; if (!R) return; scene.remove(R.obj);
    PL.pos.set(R.to.px, 0, R.to.pz); collide(PL.pos, 0.4); PL.vel.set(0, 0, 0); PL.riding = null; PL.avatar.visible = true; PL.bike.visible = PL.mode === 'bike';
    if (!ENV.live || GAME.classRun) ENV.min = (ENV.min + R.dist / 8 / 60) % 1440;
    UI.ride(false); GAMEPLAY.unlock('bus'); DAILY.bump('bus'); UI.toast('22 Illini', 'Arrived at ' + R.to.name + '.');
  }
};

// ---------------------------------------------------------------- class run
const CLASS = {
  start() {
    const C = GAMEPLAY.courses; if (C.length < 5) return;
    const ike = W.areas.find(a => a.name === 'Ikenberry Courtyard');
    let sx = PL.pos.x, sz = PL.pos.z; if (ike) { [sx, sz] = ringCentroid(ike.rings[0]); }
    const times = [9 * 60, 10 * 60, 11 * 60, 13 * 60, 14 * 60];
    const picks = []; let px = sx, pz = sz; const used = new Set();
    for (const t of times) {
      const cand = C.filter(c => !used.has(c.c) && !used.has(c.b) && Math.hypot(c.B.cx - px, c.B.cz - pz) > 120 && Math.hypot(c.B.cx - px, c.B.cz - pz) < (t === 9 * 60 ? 1100 : 850));
      const pool = cand.length ? cand : C.filter(c => !used.has(c.c));
      const c = pool[Math.floor(Math.random() * pool.length)]; used.add(c.c); used.add(c.b);
      picks.push({ course: c.c, bname: c.b, B: c.B, start: t, res: null }); px = c.B.cx; pz = c.B.cz;
    }
    ENV.min = 8 * 60 + 42; GAMEPLAY.lastMin = ENV.min;
    GAME.classRun = { list: picks, i: 0, state: 'wait' };
    if (PL.riding) RIDE.finish();
    UI.fade(() => {
      PL.tower = false; PL.sit = null; PL.pos.set(sx, 0, sz); collide(PL.pos, 0.5); ENV.min = 8 * 60 + 42; GAMEPLAY.lastMin = ENV.min;
      GAME.classRun.state = 'go';
      this.target();
      UI.toast('Class day', 'You woke up at Ikenberry. First class at 9:00. Time runs 6× faster.');
    });
    UI.mission();
  },
  target() { const R = GAME.classRun; const k = R.list[R.i]; if (k) GAMEPLAY.setWaypoint(k.B.cx, k.B.cz, k.bname); },
  quit() { GAME.classRun = null; GAMEPLAY.setWaypoint(null); UI.mission(); },
  update(dt) {
    const R = GAME.classRun; if (!R || R.state !== 'go') { UI.mission(); return; }
    const k = R.list[R.i];
    const d = distToBuilding(k.B, PL.pos.x, PL.pos.z);
    if (d < 9 && !PL.riding) {
      const late = Math.max(0, ENV.min - k.start);
      k.res = late <= 0.01 ? 'ontime' : 'late'; k.late = Math.ceil(late); if (k.res === 'ontime') DAILY.bump('class');
      R.state = 'class'; AU.blip();
      UI.classScene(k, () => {
        ENV.min = k.start + 50; R.i++; R.state = 'go';
        if (R.i === 3) { ENV.min = 12 * 60 + 44; UI.toast('Lunch break', 'You grabbed lunch. Next class at 1:00 PM.'); }
        if (R.i >= R.list.length) this.finish(); else this.target();
      });
    } else if (ENV.min > k.start + 30) {
      k.res = 'missed'; R.i++; UI.toast('Missed ' + k.course, 'Class is half over. Head to the next one.');
      if (R.i === 3) ENV.min = Math.max(ENV.min, 12 * 60 + 44);
      if (R.i >= R.list.length) this.finish(); else this.target();
    }
    UI.mission();
  },
  finish() {
    const R = GAME.classRun; const pts = { ontime: 4, late: 3, missed: 0 };
    const gpa = R.list.reduce((s, k) => s + (k.res === 'late' && k.late > 5 ? 2 : pts[k.res] || 0), 0) / R.list.length;
    PROG.days++; if (PROG.best === null || gpa > PROG.best) PROG.best = gpa; saveProg();
    this.unlock = GAMEPLAY.unlock.bind(GAMEPLAY);
    this.unlock('firstday'); if (R.list.every(k => k.res === 'ontime')) this.unlock('perfect');
    UI.report(R.list, gpa);
    GAME.classRun = null; GAMEPLAY.setWaypoint(null); UI.mission();
  }
};

// ---------------------------------------------------------------- map rendering
const MAP = {
  scale: 0.8, canvas: null,
  build() {
    const b = W.bounds, s = this.scale; const w = Math.ceil((b.x1 - b.x0) * s), h = Math.ceil((b.z1 - b.z0) * s);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    const T = (px, pz) => [(px - b.x0) * s, (pz - b.z0) * s];
    x.fillStyle = '#e9e4d6'; x.fillRect(0, 0, w, h);
    const fillRing = (r) => { x.beginPath(); for (let i = 0; i < r.length; i += 2) { const [X, Y] = T(r[i], r[i + 1]); i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.closePath(); };
    const AC = { grass: '#bfd9a2', wood: '#9fc58a', farm: '#d9c79a', pitch: '#a9d38e', track: '#d49a83', water: '#9ccbe6', pool: '#9ccbe6', parking: '#d6d3cc', plaza: '#efe9dc', paved: '#e2ddd0', construction: '#d8c8a8', shrub: '#a9cc90', flower: '#e3b6c2', playground: '#e3c9a4' };
    for (const a of W.areas) { x.fillStyle = AC[a.kind] || '#ddd'; for (const r of a.rings.slice(0, 1)) { fillRing(r); x.fill(); } }
    const line = (pts, wdt, col) => { x.strokeStyle = col; x.lineWidth = wdt * s; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i < pts.length; i += 2) { const [X, Y] = T(pts[i], pts[i + 1]); i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); };
    for (const [w10, p] of D.wl) line(dec(p), w10 / 10 + 1, '#8cc0de');
    for (const e of W.pathEdges) line(e.pts, Math.max(1.6, e.w), '#fbfaf6');
    for (const e of W.roadEdges) line(e.pts, e.w + 1.5, '#c9c3b5');
    for (const e of W.roadEdges) line(e.pts, e.w, e.w >= 9.5 ? '#ffffff' : '#f6f4ee');
    for (const B of W.bld) { if (B.part) continue; const lmk = POIS.some(p => p.B === B); x.fillStyle = lmk ? '#e9a27b' : B.type === 'house' || B.type === 'garage' ? '#d4cdc1' : '#c5bcae'; fillRing(B.rings[0]); x.fill(); x.strokeStyle = lmk ? '#c86a3c' : '#aaa194'; x.lineWidth = 0.8; x.stroke(); }
    this.canvas = c; this.T = T;
  },
  toCanvas(px, pz) { const b = W.bounds; return [(px - b.x0) * this.scale, (pz - b.z0) * this.scale]; },
  drawMini(ctx, size) {
    if (!this.canvas) return; const R = size / 2, s = this.scale, view = 200; const k = R / (view * s);
    ctx.save(); ctx.clearRect(0, 0, size, size); ctx.beginPath(); ctx.arc(R, R, R - 1, 0, TAU); ctx.clip();
    ctx.fillStyle = '#e9e4d6'; ctx.fillRect(0, 0, size, size);
    ctx.translate(R, R); const rot = PL.tower ? CAM.fpYaw + Math.PI : CAM.yaw; ctx.rotate(rot); ctx.scale(k, k);
    const [cx, cz] = this.toCanvas(PL.pos.x, PL.pos.z); ctx.drawImage(this.canvas, -cx, -cz);
    const dot = (wx, wz, col, r) => { const [X, Y] = this.toCanvas(wx, wz); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X - cx, Y - cz, r / k, 0, TAU); ctx.fill(); };
    if (LIFE.bus) { for (const st of LIFE.bus.stops) dot(st.px, st.pz, '#5a1d5a', 3.5); for (const b of LIFE.bus.buses) dot(b.obj.position.x, b.obj.position.z, '#5a1d5a', 4.5); }
    for (const p of POIS) dot(p.x, p.z, PROG.disc[p.id] ? '#ff5f05' : 'rgba(19,41,75,0.35)', 3.2);
    ctx.restore();
    // waypoint arrow at rim if outside
    if (GAMEPLAY.wp) {
      const dx = GAMEPLAY.wp.x - PL.pos.x, dz = GAMEPLAY.wp.z - PL.pos.z; const c = Math.cos(rot), sn = Math.sin(rot);
      let X = (dx * c - dz * sn) * k * s, Y = (dx * sn + dz * c) * k * s; const L = Math.hypot(X, Y);
      if (L > R - 10) { X *= (R - 10) / L; Y *= (R - 10) / L; }
      ctx.fillStyle = '#ff5f05'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(R + X, R + Y, 6, 0, TAU); ctx.fill(); ctx.stroke();
    }
    // player
    ctx.save(); ctx.translate(R, R); ctx.rotate(rot - (PL.tower ? CAM.fpYaw : PL.heading) + Math.PI);
    ctx.fillStyle = '#13294b'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6.5, 7); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    // north marker
    const nX = R + Math.sin(rot) * (R - 11), nY = R - Math.cos(rot) * (R - 11);
    ctx.fillStyle = '#13294b'; ctx.beginPath(); ctx.arc(nX, nY, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 11px Montserrat, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', nX, nY + 0.5);
  }
};
