// ===================================================================== UI, HUD, main loop
const HUD = {};
const UI = {
  open: null, hud: true,
  toast(t, m, kind) {
    const el = document.createElement('div'); el.className = 'toast' + (kind ? ' ' + kind : '');
    el.innerHTML = `<b>${esc(t)}</b><span>${esc(m)}</span>`; $('#toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 3800); setTimeout(() => el.remove(), 4400);
    while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
  },
  fact(p) {
    const f = $('#fact'); f.innerHTML = `<div class="fk">${esc(p.cat)} · landmark ${Object.keys(PROG.disc).length} of ${POIS.length}</div><h3>${esc(p.name)}</h3><p>${esc(p.fact)}</p><button class="x" aria-label="Close">×</button>`;
    f.hidden = false; f.querySelector('.x').onclick = () => f.hidden = true; clearTimeout(this._ft); this._ft = setTimeout(() => f.hidden = true, 12000);
  },
  prompt(pr) {
    const el = $('#prompt'); const key = IS_TOUCH ? '' : '<kbd>E</kbd>';
    const s = pr ? key + esc(pr.t) + (pr.alt && !IS_TOUCH ? ` <span class="alt"><kbd>R</kbd>${esc(pr.alt.slice(3))}</span>` : '') : '';
    if (s !== this._ps) { this._ps = s; el.innerHTML = s; el.hidden = !pr; }
    const ab = $('#tAct'); if (ab) { ab.classList.toggle('live', !!pr); ab.textContent = pr ? (pr.k === 'down' ? 'Down' : pr.k === 'bus' ? 'Bus' : pr.k === 'sq' ? 'Acorn' : pr.k === 'food' ? 'Eat' : pr.k === 'bench' ? 'Sit' : pr.k === 'tower' ? 'Climb' : 'Touch') : 'Act'; }
    const rb = $('#tRing'); if (rb) rb.hidden = !PL.tower;
  },
  location(s) { if (s !== this._loc) { this._loc = s; $('#loc').textContent = s; } },
  mission() {
    const R = GAME.classRun, el = $('#mission');
    if (!R) { el.hidden = true; return; }
    const k = R.list[Math.min(R.i, R.list.length - 1)]; el.hidden = false;
    const left = k.start - ENV.min, d = Math.round(distToBuilding(k.B, PL.pos.x, PL.pos.z));
    const mm = Math.floor(Math.abs(left)), ss = Math.floor((Math.abs(left) % 1) * 60);
    const html = `<div class="mk">Class ${R.i + 1} of 5</div><h3>${esc(k.course)}</h3><div class="mb">${esc(k.bname)}</div>
      <div class="mt ${left < 0 ? 'late' : left < 3 ? 'warn' : ''}">${left >= 0 ? `Starts in ${mm}:${String(ss).padStart(2, '0')}` : `Late by ${mm}:${String(ss).padStart(2, '0')}`}</div>
      <div class="md">${d} m away · starts ${clockStr(k.start)}</div>
      <div class="dots">${R.list.map((x, i) => `<i class="${x.res || (i === R.i ? 'cur' : '')}"></i>`).join('')}</div>`;
    if (html !== this._mh) { this._mh = html; el.innerHTML = html; }
  },
  fade(cb) { const f = $('#fade'); f.classList.add('on'); setTimeout(() => { cb && cb(); setTimeout(() => f.classList.remove('on'), 120); }, 380); },
  classScene(k, cb) {
    const f = $('#lecture'); f.innerHTML = `<div><div class="mk">${k.res === 'ontime' ? 'Made it on time' : 'Late by ' + k.late + ' min'}</div><h2>${esc(k.course)}</h2><p>${esc(k.bname)}</p><p class="q">${esc(QUIPS[Math.floor(Math.random() * QUIPS.length)])}</p></div>`;
    f.hidden = false; PL.frozen = true;
    setTimeout(() => { f.hidden = true; PL.frozen = false; cb(); }, 2600);
  },
  report(list, gpa) {
    const lab = { ontime: 'On time', late: 'Late', missed: 'Missed' };
    this.show('report', `<h2>Report card</h2><p class="sub">${clockStr(ENV.min, true)} · ${esc(CHAR.name)}</p>
      <table class="rc"><thead><tr><th>Course</th><th>Building</th><th>Result</th></tr></thead><tbody>${list.map(k => `<tr><td>${esc(k.course)}</td><td>${esc(k.bname)}</td><td class="${k.res}">${lab[k.res]}${k.res === 'late' ? ' (' + k.late + ' min)' : ''}</td></tr>`).join('')}</tbody></table>
      <div class="gpa"><span>Day GPA</span><b>${gpa.toFixed(2)}</b></div><p class="sub">Best so far: ${(PROG.best ?? gpa).toFixed(2)} · Class days finished: ${PROG.days}</p>
      <div class="row"><button class="btn pri" id="again">Another class day</button><button class="btn" data-close>Keep exploring</button></div>`);
    $('#again').onclick = () => { this.close(); CLASS.start(); };
  },
  busMenu(st) {
    const B = LIFE.bus; const others = B.stops.filter(s => s !== st).map(s => { let d = s.s - st.s; if (d <= 0) d += B.total; return { s, d }; }).sort((a, b) => a.d - b.d);
    this.show('bus', `<h2>22 Illini</h2><p class="sub">Boarding at ${esc(st.name)}. The loop runs one way around campus.</p>
      <div class="stops">${others.map(({ s, d }, i) => `<button class="stop" data-i="${B.stops.indexOf(s)}"><b>${esc(s.name)}</b><span>${(d / 1000).toFixed(1)} km · ~${Math.max(1, Math.round(d / 8 / 60))} min</span></button>`).join('')}</div>`);
    $$('#modal .stop').forEach(b => b.onclick = () => { this.close(); RIDE.start(st, B.stops[+b.dataset.i]); });
  },
  ride(on, name, dist) { const el = $('#ride'); el.hidden = !on; if (on) el.innerHTML = `<div><b>Riding the 22 Illini</b><span>Next stop: ${esc(name)}</span></div><div class="bar"><i id="rideBar"></i></div><button class="btn sm" id="skip">Skip ride</button>`, $('#skip').onclick = () => RIDE.finish(); },
  rideProgress(f) { const b = $('#rideBar'); if (b) b.style.width = (f * 100).toFixed(1) + '%'; },
  toggleHud() { this.hud = !this.hud; $('#hud').classList.toggle('hide', !this.hud); },
  online() { const el = $('#online'); if (!CAP.room) { el.hidden = true; return; } el.hidden = false; el.querySelector('b').textContent = NET.online; el.querySelector('span').textContent = NET.online === 1 ? 'just you online' : 'Illini online'; if (this.open === 'players') this.players(); },
  daily() { const D2 = PROG.daily; const el = $('#dailyChip'); if (!D2) { el.hidden = true; return; } el.hidden = false; const n = D2.tasks.filter(t => t.p >= t.n).length; el.querySelector('b').textContent = n + '/3'; el.classList.toggle('done', D2.done); },
  players() {
    const list = [...NET.peers.entries()];
    this.show('players', `<h2>On campus now</h2><p class="sub">${NET.online === 1 ? 'Just you right now. Share this page with friends and they’ll appear here, walking around in real time.' : NET.online + ' people have the simulator open.'}</p>
      <div class="plist2">${list.length ? list.map(([id, p]) => `<div class="pl"><div><b>${esc(p.name)}</b><span>${esc(p.act || 'Exploring')} · ${Math.round(Math.hypot(p.x - PL.pos.x, p.z - PL.pos.z))} m away</span></div><button class="btn sm" data-go="${esc(id)}">Go to</button></div>`).join('') : ''}</div>
      <h3 class="h3">Say something</h3><div class="qk">${QUICK.map((q, i) => `<button class="chip2" data-q="${i}"><kbd>${i + 1}</kbd>${esc(q)}</button>`).join('')}</div>
      <div class="row"><button class="btn pri" id="waveBtn">Wave (G)</button><button class="btn" data-close>Close</button></div>`);
    $$('#modal [data-go]').forEach(b => b.onclick = () => { this.close(); NET.goTo(b.dataset.go); });
    $$('#modal [data-q]').forEach(b => b.onclick = () => { NET.say(+b.dataset.q); this.close(); });
    $('#waveBtn').onclick = () => { this.close(); NET.doWave(); };
  },
  // ---- modals
  show(kind, html) { const m = $('#modal'); m.className = 'modal ' + kind; m.innerHTML = `<div class="card" role="dialog" aria-modal="true">${html}<button class="x" data-close aria-label="Close">×</button></div>`; m.hidden = false; this.open = kind; m.querySelectorAll('[data-close]').forEach(b => b.onclick = () => this.close()); PL.frozen = true; },
  close() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; this.open = null; PL.frozen = false; if (MAPUI.on) MAPUI.on = false; },
  toggle(k) { if (this.open === k) return this.close(); if (k === 'map') return MAPUI.show(); if (k === 'list') return this.list(); if (k === 'class') return this.classMenu(); if (k === 'settings') return this.settings(); if (k === 'players') return this.players(); if (k === 'ask') return GUIDE.open(); },
  escape() { if (!$('#guide').hidden) return GUIDE.close(); if (PHOTO.on) return this.photoExit(); if (this.open) return this.close(); if (GAME.mode === 'play') this.settings(); },
  list() {
    const done = Object.keys(PROG.ach).length;
    const D2 = PROG.daily;
    const daily = D2 ? `<div class="daily"><div class="dh"><b>Today’s challenges</b><span>${PROG.streak ? 'Streak: ' + PROG.streak + (PROG.streak === 1 ? ' day' : ' days') : 'New ones every day'}</span></div>${D2.tasks.map(t => `<div class="dt ${t.p >= t.n ? 'done' : ''}"><span class="ck">${t.p >= t.n ? '<svg viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>' : ''}</span><span>${esc(t.t)}</span><em>${t.id === 'dist' ? (t.p / 1000).toFixed(1) + '/' + (t.n / 1000) + ' km' : t.n > 1 ? t.p + '/' + t.n : ''}</em></div>`).join('')}</div>` : '';
    this.show('list', `${daily}<h2>Illinois bucket list</h2><div class="prog"><i style="width:${done / ACH.length * 100}%"></i></div><p class="sub">${done} of ${ACH.length} checked off · ${Object.keys(PROG.disc).length} of ${POIS.length} landmarks found</p>
      <ul class="ach">${ACH.map(([id, t, d]) => `<li class="${PROG.ach[id] ? 'done' : ''}"><span class="ck">${PROG.ach[id] ? '<svg viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>' : ''}</span><div><b>${esc(t)}</b><span>${esc(d)}</span></div></li>`).join('')}</ul>
      <div class="stats"><div><b>${(PROG.dist / 1000).toFixed(1)} km</b><span>travelled</span></div><div><b>${PROG.sq}</b><span>squirrel friends</span></div><div><b>${PROG.foods.length}</b><span>food spots</span></div><div><b>${PROG.arts.length}</b><span>artworks</span></div><div><b>${PROG.best === null ? '–' : PROG.best.toFixed(2)}</b><span>best class-day GPA</span></div></div>`);
  },
  refreshList() { if (this.open === 'list') this.list(); },
  classMenu() {
    const R = GAME.classRun;
    this.show('class', R ? `<h2>Class day in progress</h2><p class="sub">Class ${R.i + 1} of 5: ${esc(R.list[R.i].course)} in ${esc(R.list[R.i].bname)}.</p><div class="row"><button class="btn" data-close>Back to it</button><button class="btn warn" id="quit">Drop the day</button></div>`
      : `<h2>Make it to class</h2><p>Wake up at Ikenberry and get to five real classrooms before the bell. Time runs 6× faster, so a 10-minute passing period is 100 seconds. Sprint, hop on your bike (<kbd>B</kbd>) or catch the 22 Illini.</p>
        <ul class="tips"><li>Classes start at 9, 10, 11, 1 and 2.</li><li>On time earns an A. Late costs you. Missing class hurts most.</li><li>Your stamina refills when you grab food on Green Street.</li></ul>
        <p class="sub">Best day GPA: ${PROG.best === null ? 'none yet' : PROG.best.toFixed(2)}</p><div class="row"><button class="btn pri" id="go">Start a class day</button></div>`);
    if ($('#go')) $('#go').onclick = () => { this.close(); CLASS.start(); };
    if ($('#quit')) $('#quit').onclick = () => { this.close(); CLASS.quit(); UI.toast('Class day dropped', 'Back to free roam.'); };
  },
  sources() {
    const L = D.lidar || {}, t = PROPS.trees;
    this.show('list', `<h2>How this campus was built</h2>
      <p class="sub">Everything is generated in your browser from open data. No photos or 3D models were copied.</p>
      <ul class="srcs">
        <li><b>${(L.points || 0).toLocaleString()} laser returns</b> from the USGS 3D Elevation Program (Illinois 8-County + Champaign survey, 2019, QL1). They set the measured roof height of <b>${(W.lidarUsed || 0).toLocaleString()}</b> buildings and found <b>${(L.trees || 0).toLocaleString()}</b> individual tree crowns, each placed where it stands with its measured height and spread.</li>
        <li><b>${D.b.length.toLocaleString()} building footprints</b>, ${W.roadEdges.length.toLocaleString()} road and ${W.pathEdges.length.toLocaleString()} path segments, lawns, lamps, benches and bus stops from <b>OpenStreetMap</b> contributors (ODbL).</li>
        <li><b>Building shapes from the laser:</b> ${((D.lidar || {}).massing || {}).segments ? D.lidar.massing.segments.toLocaleString() : 'about 1,900'} roof sections (wings, towers, hips, gables, chimneys) were cut out of the LiDAR surface, and each roof takes its colour from USDA/USGS NAIP aerial photography.</li>
        <li><b>Landmarks modelled from photos:</b> Foellinger’s dome and colonnade, the Illini Union’s cupola and portico, Altgeld Hall’s rusticated stone and turret, the English Building colonnade, Smith Hall’s temple front, the Alma Mater and the window layouts of a dozen Quad buildings follow reference photographs.</li>
        <li><b>${t ? t.T.length.toLocaleString() : '?'} trees</b> grown procedurally from five branching archetypes; ${t ? t.osmAdd.toLocaleString() : 0} young trees too small for the laser come from OpenStreetMap.</li>
        <li>Brick, limestone, concrete, asphalt, sidewalk, grass and bark textures are generated by code. Daylight uses the Preetham sky model with Champaign’s real sun position.</li>
        <li>Rendered with three.js. Unofficial fan project, not affiliated with the University of Illinois.</li>
      </ul>`);
  },
  settings() {
    const sel = (id, opts, v) => `<select id="${id}">${opts.map(([k, l]) => `<option value="${k}"${k == v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    this.show('settings', `<h2>Settings</h2>
      <div class="form">
        <label>Graphics ${sel('sQ', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], SET.quality)}</label>
        <label>Clock ${sel('sT', [['live', 'Live Champaign time'], ['10', '10× speed'], ['60', '60× speed'], ['0', 'Paused']], SET.timeMode === 'live' ? 'live' : String(SET.timeScale))}</label>
        <label>Time of day <input type="range" id="sH" min="0" max="23.75" step="0.25" value="${(ENV.min / 60).toFixed(2)}"><output id="sHo">${clockStr(ENV.min)}</output></label>
        <label>Season ${sel('sS', [['auto', 'Match today'], ['fall', 'Fall'], ['winter', 'Winter'], ['spring', 'Spring'], ['summer', 'Summer']], SET.season)}</label>
        <label>Weather ${sel('sW', [['auto', 'Forecast (random daily)'], ['clear', 'Clear'], ['cloudy', 'Cloudy'], ['rain', 'Rain'], ['snow', 'Snow'], ['fog', 'Fog']], SET.weather)}</label>
        <label>Look sensitivity <input type="range" id="sSe" min="0.3" max="2.5" step="0.1" value="${SET.sens}"></label>
        <label class="chk"><input type="checkbox" id="sI" ${SET.invert ? 'checked' : ''}> Invert vertical look</label>
        <label>Volume <input type="range" id="sV" min="0" max="1" step="0.05" value="${SET.volume}"></label>
      </div>
      <div class="row"><button class="btn" id="sReset">Reset progress</button>${GAME.mode === 'play' ? '<button class="btn" id="sTitle">Title screen</button>' : ''}<button class="btn pri" data-close>Done</button></div>
      <p class="sub keys"><kbd>WASD</kbd> move · <kbd>Shift</kbd> run · <kbd>Space</kbd> jump · <kbd>B</kbd> bike · <kbd>E</kbd> interact · drag to look · scroll to zoom · <kbd>M</kbd> map · <kbd>J</kbd> bucket list · <kbd>C</kbd> classes · <kbd>P</kbd> photo · <kbd>H</kbd> hide HUD</p>`);
    const save = () => store.set('settings', SET);
    $('#sQ').onchange = e => { SET.quality = e.target.value; save(); UI.toast('Graphics', 'Reloading with the new quality setting…'); setTimeout(() => location.reload(), 600); };
    $('#sT').onchange = e => { const v = e.target.value; if (v === 'live') { SET.timeMode = 'live'; ENV.live = true; } else { SET.timeMode = 'scaled'; SET.timeScale = +v; ENV.live = false; } save(); };
    $('#sH').oninput = e => { SET.timeMode = 'scaled'; ENV.live = false; if (SET.timeScale === undefined) SET.timeScale = 10; ENV.min = +e.target.value * 60; $('#sHo').textContent = clockStr(ENV.min); $('#sT').value = String(SET.timeScale); save(); };
    $('#sS').onchange = e => { SET.season = e.target.value; save(); applySeason(); };
    $('#sW').onchange = e => { SET.weather = e.target.value; save(); setWeather(rollWeather(dayCounter)); };
    $('#sSe').oninput = e => { SET.sens = +e.target.value; save(); };
    $('#sI').onchange = e => { SET.invert = e.target.checked; save(); };
    $('#sV').oninput = e => { SET.volume = +e.target.value; AU.vol(SET.volume); save(); };
    $('#sReset').onclick = e => { if (e.target.dataset.sure) { for (const k in PROG) delete PROG[k]; Object.assign(PROG, { ach: {}, disc: {}, sq: 0, foods: [], arts: [], dist: 0, snowDist: 0, best: null, days: 0 }); saveProg(); UI.toast('Progress reset', 'Fresh start, freshman.'); this.close(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to reset'; } };
    if ($('#sTitle')) $('#sTitle').onclick = () => { this.close(); toTitle(); };
  },
  // ---- photo
  photo() { if (PHOTO.on) return this.photoExit(); PHOTO.on = true; $('#hud').classList.add('hide'); $('#photo').hidden = false; CAM.tdist = Math.max(CAM.tdist, 9); },
  photoExit() { PHOTO.on = false; $('#hud').classList.toggle('hide', !this.hud); $('#photo').hidden = true; CAM.tdist = Math.min(CAM.tdist, 40); },
  snap() {
    $('#photo').hidden = true; renderFrame(); let url = ''; try { url = canvas.toDataURL('image/jpeg', 0.92); } catch (e) { }
    $('#photo').hidden = false; $('#flash').classList.add('on'); setTimeout(() => $('#flash').classList.remove('on'), 300);
    if (!url) return;
    const canDl = CAP.downloads || !IN_CLAUDE;
    this.show('shot', `<h2>Snapshot</h2><img src="${url}" alt="Your snapshot of campus"><p class="sub">${canDl ? 'Save it, or right-click / long-press the picture.' : 'Right-click or long-press the picture to save it.'}</p><div class="row">${canDl ? '<button class="btn pri" id="dlBtn">Download photo</button>' : ''}<button class="btn${canDl ? '' : ' pri'}" data-close>Done</button></div>`);
    if ($('#dlBtn')) $('#dlBtn').onclick = () => savePhoto();
  }
};
HUD.mode = () => { $('#modeL').textContent = PL.mode === 'bike' ? 'Biking' : 'Walking'; $('#modeK').textContent = PL.mode === 'bike' ? 'B to walk' : 'B to bike'; const t = $('#tBike'); if (t) t.classList.toggle('live', PL.mode === 'bike'); };
HUD.update = () => {
  if (GAME.mode !== 'play') return;
  const w = { clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', snow: 'Snow', fog: 'Fog' }[ENV.weather];
  const t = clockStr(ENV.min); if (t !== HUD._t) { HUD._t = t; $('#time').textContent = t; $('#meta').textContent = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][ENV.dow] + ' · ' + ENV.season[0].toUpperCase() + ENV.season.slice(1) + ' · ' + w + (ENV.live && !GAME.classRun ? ' · live' : ''); }
  $('#stam').style.width = (PL.stamina * 100).toFixed(0) + '%'; $('#stam').classList.toggle('low', PL.sprintLock);
  if ((HUD._mm = (HUD._mm || 0) + 1) % 2 === 0) { const c = $('#mini'); MAP.drawMini(c.getContext('2d'), c.width); }
};

// ---------------------------------------------------------------- full map
const MAPUI = {
  on: false, cx: 0, cz: 0, z: 1, sel: null,
  show() {
    UI.show('map', `<div class="mapwrap"><canvas id="mapc"></canvas><div class="mapside"><h2>Campus map</h2><p class="sub">${Object.keys(PROG.disc).length} of ${POIS.length} landmarks found. Click the map to drop a waypoint.</p><div id="mapsel"></div><div class="plist">${POIS.map(p => `<button class="pi ${PROG.disc[p.id] ? 'd' : ''}" data-id="${p.id}"><i></i>${PROG.disc[p.id] ? esc(p.name) : 'Undiscovered \u00b7 ' + esc(p.cat.toLowerCase())}</button>`).join('')}</div>
      <div class="legend"><span><i class="lg o"></i>Landmark</span><span><i class="lg p"></i>22 Illini stop</span><span><i class="lg b"></i>You</span></div></div>
      <div class="zoom"><button class="btn sm" id="zin" aria-label="Zoom in">+</button><button class="btn sm" id="zout" aria-label="Zoom out">−</button><button class="btn sm" id="zme">Me</button></div></div>`);
    this.on = true; this.cx = PL.pos.x; this.cz = PL.pos.z; this.z = innerWidth < 700 ? 0.9 : 1.2; this.sel = null;
    const c = $('#mapc'); this.resize();
    let dr = null, moved = 0;
    c.onpointerdown = e => { dr = { x: e.clientX, y: e.clientY }; moved = 0; c.setPointerCapture(e.pointerId); };
    c.onpointermove = e => { if (!dr) return; const dx = e.clientX - dr.x, dy = e.clientY - dr.y; moved += Math.abs(dx) + Math.abs(dy); dr = { x: e.clientX, y: e.clientY }; this.cx -= dx / (this.z * MAP.scale); this.cz -= dy / (this.z * MAP.scale); this.draw(); };
    c.onpointerup = e => { dr = null; if (moved < 6) this.click(e); };
    c.onwheel = e => { e.preventDefault(); this.z = clamp(this.z * (e.deltaY < 0 ? 1.15 : 0.87), 0.25, 6); this.draw(); };
    $('#zin').onclick = () => { this.z = Math.min(6, this.z * 1.3); this.draw(); }; $('#zout').onclick = () => { this.z = Math.max(0.25, this.z / 1.3); this.draw(); }; $('#zme').onclick = () => { this.cx = PL.pos.x; this.cz = PL.pos.z; this.draw(); };
    $$('.pi').forEach(b => b.onclick = () => { const p = POIS.find(x => x.id === b.dataset.id); this.cx = p.x; this.cz = p.z; this.z = Math.max(this.z, 1.6); this.select(p); });
    this.draw();
  },
  resize() { const c = $('#mapc'); if (!c) return; const r = c.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1); c.width = r.width * dpr; c.height = r.height * dpr; this.dpr = dpr; },
  w2s(x, z) { const c = $('#mapc'), k = this.z * MAP.scale * this.dpr; return [c.width / 2 + (x - this.cx) * k, c.height / 2 + (z - this.cz) * k]; },
  s2w(X, Y) { const c = $('#mapc'), k = this.z * MAP.scale * this.dpr; return [this.cx + (X - c.width / 2) / k, this.cz + (Y - c.height / 2) / k]; },
  draw() {
    const c = $('#mapc'); if (!c) return; const x = c.getContext('2d'), k = this.z * this.dpr;
    x.fillStyle = '#e9e4d6'; x.fillRect(0, 0, c.width, c.height);
    const [ox, oy] = this.w2s(W.bounds.x0, W.bounds.z0); x.imageSmoothingEnabled = true; x.drawImage(MAP.canvas, ox, oy, MAP.canvas.width * k, MAP.canvas.height * k);
    const d = this.dpr;
    if (LIFE.bus) { x.strokeStyle = 'rgba(90,29,90,0.55)'; x.lineWidth = 3 * d; x.setLineDash([8 * d, 6 * d]); x.beginPath(); const L = LIFE.bus.loop; for (let i = 0; i < L.length; i += 2) { const [X, Y] = this.w2s(L[i], L[i + 1]); i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); x.setLineDash([]); for (const st of LIFE.bus.stops) { const [X, Y] = this.w2s(st.px, st.pz); x.fillStyle = '#5a1d5a'; x.beginPath(); x.arc(X, Y, 5 * d, 0, TAU); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2 * d; x.stroke(); } }
    x.font = `600 ${12 * d}px "Source Sans 3", sans-serif`; x.textAlign = 'left'; x.textBaseline = 'middle';
    for (const p of POIS) {
      const [X, Y] = this.w2s(p.x, p.z), dd = PROG.disc[p.id];
      x.fillStyle = dd ? '#ff5f05' : 'rgba(19,41,75,0.45)'; x.beginPath(); x.arc(X, Y, (this.sel === p ? 8 : 6) * d, 0, TAU); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2 * d; x.stroke();
      if (!dd) { x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText('?', X, Y + 0.5); x.textAlign = 'left'; }
      if (dd && (this.z > 1.1 || this.sel === p)) { x.lineWidth = 3 * d; x.strokeStyle = 'rgba(255,255,255,0.9)'; x.strokeText(p.name, X + 10 * d, Y); x.fillStyle = '#13294b'; x.fillText(p.name, X + 10 * d, Y); }
    }
    if (GAMEPLAY.wp) { const [X, Y] = this.w2s(GAMEPLAY.wp.x, GAMEPLAY.wp.z); x.strokeStyle = '#ff5f05'; x.lineWidth = 3 * d; x.beginPath(); x.arc(X, Y, 10 * d, 0, TAU); x.stroke(); x.beginPath(); x.arc(X, Y, 3 * d, 0, TAU); x.fillStyle = '#ff5f05'; x.fill(); }
    const [px, py] = this.w2s(PL.pos.x, PL.pos.z); x.save(); x.translate(px, py); x.rotate(-PL.heading + Math.PI); x.fillStyle = '#13294b'; x.strokeStyle = '#fff'; x.lineWidth = 2 * d; x.beginPath(); x.moveTo(0, -11 * d); x.lineTo(8 * d, 9 * d); x.lineTo(0, 4 * d); x.lineTo(-8 * d, 9 * d); x.closePath(); x.fill(); x.stroke(); x.restore();
    x.fillStyle = 'rgba(19,41,75,0.75)'; x.font = `${11 * d}px "Source Sans 3", sans-serif`; x.textAlign = 'right'; x.fillText('© OpenStreetMap contributors', c.width - 8 * d, c.height - 10 * d);
  },
  click(e) {
    const c = $('#mapc'), r = c.getBoundingClientRect(); const X = (e.clientX - r.left) * this.dpr, Y = (e.clientY - r.top) * this.dpr;
    for (const p of POIS) { const [px, py] = this.w2s(p.x, p.z); if (Math.hypot(px - X, py - Y) < 12 * this.dpr) return this.select(p); }
    const [wx, wz] = this.s2w(X, Y); GAMEPLAY.setWaypoint(wx, wz, 'Waypoint'); this.sel = null; $('#mapsel').innerHTML = `<div class="sel"><b>Waypoint set</b><span>${Math.round(Math.hypot(wx - PL.pos.x, wz - PL.pos.z))} m from you. Follow the orange beam.</span><button class="btn sm" id="wpc">Clear</button></div>`; $('#wpc').onclick = () => { GAMEPLAY.setWaypoint(null); $('#mapsel').innerHTML = ''; this.draw(); }; this.draw();
  },
  select(p) {
    this.sel = p; const dd = PROG.disc[p.id];
    $('#mapsel').innerHTML = `<div class="sel"><b>${dd ? esc(p.name) : 'Undiscovered landmark'}</b><span>${dd ? esc(p.fact) : 'Walk there to find out what it is.'}</span><div class="row"><button class="btn sm" id="mw">Set waypoint</button>${dd ? '<button class="btn sm pri" id="mt">Travel here</button><button class="btn sm" id="ml">Link to this spot</button>' : ''}</div></div>`;
    if ($('#ml')) $('#ml').onclick = () => { try { location.hash = p.id; } catch (e) { } if (IN_CLAUDE) UI.toast('Link ready', 'Use Share \u203a Copy link and friends will start at ' + p.name + '.'); else { const fail = () => UI.toast('Link ready', 'Copy the address bar to share ' + p.name + '.'); try { navigator.clipboard.writeText(location.href).then(() => UI.toast('Link copied', 'Friends who open it start at ' + p.name + '.'), fail); } catch (e) { fail(); } } };
    $('#mw').onclick = () => { GAMEPLAY.setWaypoint(p.x, p.z, dd ? p.name : 'Mystery landmark'); UI.close(); };
    if ($('#mt')) $('#mt').onclick = () => { UI.close(); UI.fade(() => { PL.tower = false; PL.sit = null; const a = Math.random() * TAU; PL.pos.set(p.x + Math.cos(a) * 4, 0, p.z + Math.sin(a) * 4); for (let i = 0; i < 40 && insideBuilding(PL.pos.x, PL.pos.z); i++) { PL.pos.x += Math.cos(a) * 3; PL.pos.z += Math.sin(a) * 3; } collide(PL.pos, 0.5); PL.vel.set(0, 0, 0); }); };
    this.draw();
  }
};
window.onMapResize = () => { if (MAPUI.on) { MAPUI.resize(); MAPUI.draw(); } };

// ---------------------------------------------------------------- touch controls
function setupTouch() {
  if (!IS_TOUCH) return;
  const j = $('#joy'), k = $('#knob'); let jid = null, jc = null;
  j.addEventListener('pointerdown', e => { jid = e.pointerId; const r = j.getBoundingClientRect(); jc = { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; j.setPointerCapture(e.pointerId); mv(e); });
  const mv = e => { if (e.pointerId !== jid) return; let dx = e.clientX - jc.x, dy = e.clientY - jc.y; const L = Math.hypot(dx, dy), m = jc.r * 0.8; if (L > m) { dx *= m / L; dy *= m / L; } k.style.transform = `translate(${dx}px,${dy}px)`; JOY.x = dx / m; JOY.y = -dy / m; JOY.sprint = L > m * 0.95 && JOY.run; };
  j.addEventListener('pointermove', mv);
  const up = e => { if (e.pointerId !== jid) return; jid = null; JOY.x = JOY.y = 0; k.style.transform = ''; };
  j.addEventListener('pointerup', up); j.addEventListener('pointercancel', up);
  // look: drag anywhere on the canvas
  const T = {};
  canvas.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; T[e.pointerId] = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointermove', e => { const t = T[e.pointerId]; if (!t) return; const ids = Object.keys(T); if (ids.length === 2) { const [a, b] = ids.map(i => T[i]); const d0 = Math.hypot(a.x - b.x, a.y - b.y); t.x = e.clientX; t.y = e.clientY; const d1 = Math.hypot(a.x - b.x, a.y - b.y); CAM.tdist = clamp(CAM.tdist * d0 / Math.max(1, d1), 2.5, 40); return; } look((e.clientX - t.x) * 1.3, (e.clientY - t.y) * 1.3); t.x = e.clientX; t.y = e.clientY; });
  const end = e => { delete T[e.pointerId]; }; canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  $('#tJump').onpointerdown = () => { if (PL.onGround && !PL.tower) { PL.vy = 4.6; PL.onGround = false; } };
  $('#tRun').onpointerdown = () => { JOY.run = !JOY.run; $('#tRun').classList.toggle('live', JOY.run); JOY.sprint = JOY.run; };
  $('#tAct').onpointerdown = () => GAMEPLAY.interact();
  $('#tBike').onpointerdown = () => setMode(PL.mode === 'bike' ? 'walk' : 'bike');
  $('#tRing').onpointerdown = () => { AU.peal(1); GAMEPLAY.unlock('chimes'); };
}

// ---------------------------------------------------------------- season / title / boot
function applySeason() {
  ENV.season = curSeason(); applySeasonGround(); applySeasonTrees(); applySeasonGrass(); applySeasonCorn();
  if (LIFE.crowd) LIFE.crowd.sig = null; if (PL.avatar) PL.avatar.userData.P.scarf.visible = ENV.season === 'winter';
  if (SET.weather === 'auto') setWeather(rollWeather(dayCounter));
}
window.onWeather = () => { HUD._t = null; };
function sunsetMin() { const doy = SET.season === 'auto' ? dayOfYear(NOW0) : SEASON_DOY[ENV.season]; for (let m = 15 * 60; m < 21 * 60; m += 2) if (sunPos(m, doy, NOW0.dst).el < 2) return m - 20; return 17 * 60; }
let titleT = 0;
function titleCam(dt) {
  if (GAME.mode === 'inspect') return;
  titleT += dt * 0.035; const q = POIS.find(p => p.id === 'quad') || { x: 0, z: 0 };
  if (GAME.mode === 'custom') {
    const a = PL.avatar.position; const fx = Math.sin(PL.heading), fz = Math.cos(PL.heading);
    const off = innerWidth > 800 ? 0.9 : 0;
    camera.position.lerp(V3(a.x + fx * 3.6 - fz * off, 1.6, a.z + fz * 3.6 + fx * off), 1 - Math.exp(-dt * 4));
    camera.lookAt(a.x - fz * off * 0.9, 1.05, a.z + fx * off * 0.9); return;
  }
  camera.position.set(q.x + Math.sin(titleT) * 260, 95, q.z + Math.cos(titleT) * 260); camera.lookAt(q.x, 10, q.z);
}
function toTitle() { GAME.mode = 'title'; $('#hud').hidden = true; $('#touch').hidden = true; $('#title').hidden = false; refreshTitle(); savePos(); }
function savePos() { if (GAME.started) store.set('pos', { x: PL.pos.x, z: PL.pos.z, h: PL.heading }); }
addEventListener('beforeunload', savePos);
setInterval(savePos, 15000);
function refreshTitle() {
  const n = Object.keys(PROG.ach).length, d = Object.keys(PROG.disc).length;
  $('#tstats').innerHTML = n || d ? `Bucket list <b>${n}/${ACH.length}</b> · Landmarks <b>${d}/${POIS.length}</b> · Squirrel friends <b>${PROG.sq}</b>` : '';
  $$('#title [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === (SET.timeMode === 'live' ? 'live' : (SET._preset || ''))));
  $$('#title [data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === SET.season));
  $$('#title [data-w]').forEach(b => b.classList.toggle('on', b.dataset.w === SET.weather));
  $('#play').textContent = GAME.started ? 'Resume' : GAME.deep ? 'Play from ' + GAME.deep.name : 'Play';
  const D2 = PROG.daily; if (D2) $('#tstats').innerHTML += (n || d ? '<br>' : '') + `Today’s challenges <b>${D2.tasks.filter(t => t.p >= t.n).length}/3</b>${PROG.streak ? ` · Streak <b>${PROG.streak}</b>` : ''}`;
}
function setupTitle() {
  $$('#title [data-t]').forEach(b => b.onclick = () => {
    const t = b.dataset.t; SET._preset = t;
    if (t === 'live') { SET.timeMode = 'live'; ENV.live = true; ENV.min = liveMin(); }
    else { SET.timeMode = 'scaled'; ENV.live = false; ENV.min = t === 'morning' ? 8 * 60 + 30 : t === 'golden' ? sunsetMin() : 22 * 60 + 30; }
    store.set('settings', SET); refreshTitle();
  });
  $$('#title [data-s]').forEach(b => b.onclick = () => { SET.season = b.dataset.s; store.set('settings', SET); applySeason(); refreshTitle(); });
  $$('#title [data-w]').forEach(b => b.onclick = () => { SET.weather = b.dataset.w; store.set('settings', SET); setWeather(rollWeather(dayCounter)); refreshTitle(); });
  $('#play').onclick = startPlay;
  $('#custom').onclick = openCustom;
  $('#tset').onclick = () => UI.settings();
  $('#tsrc').onclick = () => UI.sources();
  refreshTitle();
}
function startPlay() {
  AU.init(); GAME.mode = 'play'; $('#title').hidden = true; $('#custom-panel').hidden = true; $('#hud').hidden = false; if (IS_TOUCH) $('#touch').hidden = false;
  if (!GAME.started) {
    GAME.started = true;
    const sp = store.get('pos', null);
    if (GAME.deep) { const p = GAME.deep, a = 0.7; PL.pos.set(p.x, 0, p.z + (p.B ? 0 : 6)); for (let i = 0; i < 60 && insideBuilding(PL.pos.x, PL.pos.z); i++) { PL.pos.x += Math.cos(a) * 2; PL.pos.z += Math.sin(a) * 2; } PL.heading = Math.atan2(p.x - PL.pos.x, p.z - PL.pos.z); }
    else if (sp && inBounds(sp.x, sp.z) && !insideBuilding(sp.x, sp.z)) { PL.pos.set(sp.x, 0, sp.z); PL.heading = sp.h || 0; }
    CAM.yaw = PL.heading + Math.PI; camera.position.set(PL.pos.x, 30, PL.pos.z + 30);
    if (!store.get('seenHelp', false)) { $('#help').hidden = false; store.set('seenHelp', true); }
  }
  HUD.mode(); HUD._t = null;
}
function openCustom() {
  GAME.mode = 'custom'; $('#title').hidden = true; $('#custom-panel').hidden = false;
  PL.avatar.position.set(PL.pos.x, 0, PL.pos.z); PL.avatar.rotation.y = PL.heading; PL.bike.visible = false;
  const P = PL.avatar.userData.P; P.hips.position.set(0, 0.92, 0); P.torso.rotation.x = 0; for (const k of ['legL', 'legR', 'armL', 'armR']) P[k].rotation.set(0, 0, 0);
  { const a = PL.avatar.position, fx = Math.sin(PL.heading), fz = Math.cos(PL.heading), off = innerWidth > 800 ? 0.9 : 0; camera.position.set(a.x + fx * 3.6 - fz * off, 1.6, a.z + fz * 3.6 + fx * off); camera.lookAt(a.x - fz * off * 0.9, 1.05, a.z + fx * off * 0.9); }
  renderCustom();
}
function renderCustom() {
  const sw = (key, arr) => arr.map((c, i) => `<button class="sw ${CHAR[key] === i ? 'on' : ''}" data-k="${key}" data-v="${i}" style="background:${c}" aria-label="${key} ${i + 1}"></button>`).join('');
  const ch = (key, arr) => arr.map(([v, l]) => `<button class="chip ${CHAR[key] === v ? 'on' : ''}" data-k="${key}" data-v="${v}">${l}</button>`).join('');
  $('#custom-body').innerHTML = `
    <label class="nm">Name <input id="cName" maxlength="18" value="${esc(CHAR.name)}"></label>
    <div class="grp"><span>Skin</span><div>${sw('skin', SKINS)}</div></div>
    <div class="grp"><span>Hair</span><div>${ch('hair', [['short', 'Short'], ['long', 'Long'], ['bun', 'Bun'], ['curly', 'Curly'], ['buzz', 'Buzz'], ['cap', 'Cap'], ['beanie', 'Beanie']])}</div></div>
    <div class="grp"><span>Hair colour</span><div>${sw('hairCol', HAIRC)}</div></div>
    <div class="grp"><span>Top</span><div>${ch('style', [['tee', 'Tee'], ['hoodie', 'Hoodie'], ['jersey', 'Jersey']])}</div></div>
    <div class="grp"><span>Top colour</span><div>${sw('top', TOPS)}</div></div>
    <div class="grp"><span>Pants</span><div>${sw('pants', PANTS)}</div></div>
    <div class="grp"><span>Backpack</span><div><button class="chip ${CHAR.pack === 0 ? 'on' : ''}" data-k="pack" data-v="0">None</button>${['#13294b', '#ff5f05', '#2b2b2b', '#6b8e5a', '#9c2a2a'].map((c, i) => `<button class="sw ${CHAR.pack === i + 1 ? 'on' : ''}" data-k="pack" data-v="${i + 1}" style="background:${c}" aria-label="backpack ${i + 1}"></button>`).join('')}</div></div>
    <label class="chk"><input type="checkbox" id="cGl" ${CHAR.glasses ? 'checked' : ''}> Glasses</label>`;
  $$('#custom-body [data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k, v = b.dataset.v; CHAR[k] = isNaN(+v) ? v : +v; store.set('char', CHAR); spawnAvatar(); PL.avatar.position.set(PL.pos.x, 0, PL.pos.z); PL.avatar.rotation.y = PL.heading; renderCustom(); });
  $('#cName').oninput = e => { CHAR.name = e.target.value.slice(0, 18) || 'Illini'; store.set('char', CHAR); };
  $('#cGl').onchange = e => { CHAR.glasses = e.target.checked; store.set('char', CHAR); spawnAvatar(); PL.avatar.position.set(PL.pos.x, 0, PL.pos.z); PL.avatar.rotation.y = PL.heading; };
}

// ---------------------------------------------------------------- main loop
let lastT = performance.now(), fpsAcc = 0, fpsN = 0;
const focus = V3();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; U.time.value += dt;
  if (GAME.mode === 'play') { updatePlayer(dt); updateCamera(dt); GAMEPLAY.update(dt); }
  else titleCam(dt);
  focus.copy(GAME.mode === 'play' ? (PL.riding ? PL.riding.obj.position : PL.pos) : camera.position);
  if (GAME.mode === 'title') focus.set(camera.position.x * 0.5, 0, camera.position.z * 0.5);
  updateEnv(dt, GAME.mode === 'play' ? focus : (POIS.find(p => p.id === 'quad') || { x: 0, z: 0 }));
  updateCrowd(dt); updateSquirrels(dt); updateBuses(dt); updateTraffic(dt); updateWeather(dt); AU.update(); HUD.update(dt); NET.update(dt); updateProx(); adaptRes(dt);
  renderFrame();
  fpsAcc += dt; fpsN++; if (fpsAcc > 2) { window.__fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
}
const step = (msg) => new Promise(r => { $('#lmsg').textContent = msg; setTimeout(r, 16); });
async function boot() {
  try {
    const res = await fetch('campus.json');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const total = +res.headers.get('content-length') || 0; const rd = res.body && res.body.getReader ? res.body.getReader() : null;
    let txt;
    if (rd) { const chunksA = []; let got = 0; const dec = new TextDecoder(); for (; ;) { const { done, value } = await rd.read(); if (done) break; chunksA.push(dec.decode(value, { stream: true })); got += value.length; $('#lmsg').textContent = `Downloading campus map… ${(got / 1048576).toFixed(1)} MB${total ? ' of ' + (total / 1048576).toFixed(1) + ' MB' : ''}`; $('#lbar').style.width = (total ? got / total * 60 : Math.min(55, got / 9000)) + '%'; } txt = chunksA.join('') + dec.decode(); }
    else txt = await res.text();
    D = JSON.parse(txt);
  } catch (e) { $('#lmsg').textContent = 'Could not load the campus map (' + e.message + '). Try reloading.'; return; }
  const bar = p => $('#lbar').style.width = p + '%';
  initEnv();
  await step('Laying the Quad’s grass and sidewalks…'); buildGround(); bar(66);
  await step('Raising ' + D.b.length + ' buildings…'); await loadRoofH(); buildBuildings(); buildGAO(); bar(76);
  await step('Planting ' + ((D.ltrees || []).length / 4).toLocaleString() + ' LiDAR-measured trees…'); buildTrees(); buildGrass(); bar(82);
  await step('Lighting the lamps…'); buildLamps(); buildFurniture(); bar(86);
  await step('Casting the Alma Mater…'); buildLandmarks(); buildLandmarkKit(); buildParked(); bar(90);
  await step('Waking up the squirrels…'); buildCrowd(); buildSquirrels(); buildBuses(); buildTraffic(); buildWeather(); bar(94);
  await step('Drawing the map…'); GAMEPLAY.init(); MAP.build(); bar(98);
  applySeason(); spawnAvatar();
  { // spawn at the north end of the Main Quad, facing Foellinger
    const q = W.areas.find(a => a.name === 'Main Quad'), un = POIS.find(p => p.id === 'union'), fo = POIS.find(p => p.id === 'foellinger');
    if (q && un && fo) { const [qx, qz] = ringCentroid(q.rings[0]); PL.pos.set(lerp(qx, un.x, 0.55), 0, lerp(qz, un.z, 0.55)); for (let i = 0; i < 30 && insideBuilding(PL.pos.x, PL.pos.z); i++) { PL.pos.x = lerp(PL.pos.x, qx, 0.1); PL.pos.z = lerp(PL.pos.z, qz, 0.1); } PL.heading = Math.atan2(fo.x - PL.pos.x, fo.z - PL.pos.z); }
    else if (LM.alma) { PL.pos.set(LM.alma.x, 0, LM.alma.z + 9); }
  }
  const m = $('#mini'); const ms = Math.round(parseFloat(getComputedStyle(m).width) * Math.min(2, devicePixelRatio || 1)); m.width = m.height = ms || 340;
  setupTitle(); setupTouch();
  $('#ptSnap').onclick = () => UI.snap(); $('#ptExit').onclick = () => UI.photoExit();
  $$('#tools [data-ui]').forEach(b => b.onclick = () => { const k = b.dataset.ui; if (k === 'photo') UI.photo(); else UI.toggle(k); });
  $('#helpGo').onclick = () => $('#help').hidden = true;
  $('#online').onclick = () => UI.toggle('players'); $('#dailyChip').onclick = () => UI.toggle('list');
  $('#gSend').onclick = () => GUIDE.send(); $('#gStop').onclick = () => GUIDE.ctl && GUIDE.ctl.abort(); $('#gClose').onclick = () => GUIDE.close();
  $('#gIn').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); GUIDE.send(); } if (e.key === 'Escape') GUIDE.close(); };
  initSocial(); UI.daily();
  $('#cDone').onclick = () => { GAME.mode = 'title'; $('#custom-panel').hidden = true; $('#title').hidden = false; refreshTitle(); };
  $('#cPlay').onclick = startPlay;
  updateEnv(0, PL.pos); renderer.compile(scene, camera);
  $('#load').classList.add('done'); setTimeout(() => $('#load').hidden = true, 700);
  $('#title').hidden = false;
  requestAnimationFrame(frame);
  const readHash = () => { const hp = POIS.find(p => '#' + p.id === location.hash); if (hp && !GAME.started) { GAME.deep = hp; $('#play').textContent = 'Play from ' + hp.name; } };
  readHash(); addEventListener('hashchange', readHash);
  if (location.hash === '#play') startPlay();
}
