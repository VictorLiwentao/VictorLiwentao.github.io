// ===================================================================== life: students, squirrels, buses, traffic, weather
const LIFE = {};
// ---------------------------------------------------------------- instanced people
function buildCrowd() {
  const N = 160;
  const mat = snowify(new THREE.MeshLambertMaterial({ color: 0xffffff }), 0);
  const parts = {
    torso: inst(new THREE.BoxGeometry(0.46, 0.6, 0.26).translate(0, 0.3, 0), mat, N),
    head: inst(new THREE.BoxGeometry(0.28, 0.3, 0.28).translate(0, 0.15, 0), mat, N),
    hair: inst(new THREE.BoxGeometry(0.3, 0.12, 0.3).translate(0, 0.06, -0.01), mat, N),
    legL: inst(new THREE.BoxGeometry(0.16, 0.86, 0.18).translate(0, -0.43, 0), mat, N),
    legR: inst(new THREE.BoxGeometry(0.16, 0.86, 0.18).translate(0, -0.43, 0), mat, N),
    armL: inst(new THREE.BoxGeometry(0.12, 0.6, 0.13).translate(0, -0.3, 0), mat, N),
    armR: inst(new THREE.BoxGeometry(0.12, 0.6, 0.13).translate(0, -0.3, 0), mat, N),
    pack: inst(new THREE.BoxGeometry(0.36, 0.42, 0.16).translate(0, 0.3, -0.2), mat, N)
  };
  for (const k in parts) parts[k].castShadow = k === 'torso' || k === 'legL' || k === 'legR';
  const people = [];
  const coats = ['#13294b', '#2b2b2b', '#6b6f75', '#7a2335', '#1d4f6b', '#4a3b2a', '#ff5f05'];
  for (let i = 0; i < N; i++) {
    const h = hash(i * 101 + 9);
    const p = { i, on: false, e: 0, dir: 1, t: 0, speed: 1.2 + hash(i * 7) * 0.6, phase: hash(i) * 6, off: (hash(i * 3) - 0.5) * 1.0, x: 0, z: 0, ry: 0,
      top: COL(TOPS[Math.floor(h * TOPS.length)]), coat: COL(coats[Math.floor(hash(i * 13) * coats.length)]), skin: COL(SKINS[Math.floor(hash(i * 5) * SKINS.length)]), hair: COL(HAIRC[Math.floor(hash(i * 11) * 6)]), pants: COL(PANTS[Math.floor(hash(i * 17) * PANTS.length)]), pack: COL(['#13294b', '#2b2b2b', '#ff5f05', '#6b8e5a', '#8a3a3a', '#555'][Math.floor(hash(i * 19) * 6)]), hasPack: hash(i * 23) < 0.7, scale: 0.94 + hash(i * 29) * 0.12 };
    people.push(p);
  }
  LIFE.crowd = { N, parts, people, active: 0 };
  colorCrowd();
}
function colorCrowd() {
  const C = LIFE.crowd; if (!C) return; const w = ENV.season === 'winter';
  for (const p of C.people) {
    const P = C.parts, tc = w ? p.coat : p.top;
    P.torso.setColorAt(p.i, tc); P.armL.setColorAt(p.i, tc); P.armR.setColorAt(p.i, tc);
    P.head.setColorAt(p.i, p.skin); P.hair.setColorAt(p.i, w && hash(p.i) < 0.6 ? COL(['#ff5f05', '#13294b', '#c8c8c8', '#7a2335'][p.i % 4]) : p.hair);
    P.legL.setColorAt(p.i, p.pants); P.legR.setColorAt(p.i, p.pants); P.pack.setColorAt(p.i, p.pack);
  }
  for (const k in C.parts) if (C.parts[k].instanceColor) C.parts[k].instanceColor.needsUpdate = true;
}
function crowdTarget() {
  const m = ENV.min, h = m / 60, mm = m % 60; let base;
  if (h < 6) base = 0.08; else if (h < 8) base = 0.3; else if (h < 17) base = 0.55; else if (h < 21) base = 0.45; else base = 0.2;
  if (h >= 8 && h < 17 && (mm >= 48 || mm < 8)) base = 1; // passing period!
  const wx = ENV.weather === 'rain' ? 0.6 : ENV.weather === 'snow' ? 0.7 : 1;
  return Math.floor(Q.npc * base * wx * (ENV.dow === 0 || ENV.dow === 6 ? 0.6 : 1));
}
function spawnPerson(p, near, minR, maxR) {
  for (let t = 0; t < 30; t++) {
    const e = Math.floor(Math.random() * W.pathEdges.length), E = W.pathEdges[e];
    if (E.kind === 'steps' || E.len < 4) continue;
    const mid = Math.floor(E.pts.length / 4) * 2; const x = E.pts[mid], z = E.pts[mid + 1];
    const d = Math.hypot(x - near.x, z - near.z); if (d < minR || d > maxR) continue;
    p.e = e; p.dir = Math.random() < 0.5 ? 1 : -1; p.t = Math.random() * E.len; p.on = true; return true;
  }
  return false;
}
function edgePoint(E, t) {
  const p = E.pts; let acc = 0;
  for (let i = 0; i < p.length / 2 - 1; i++) { const L = Math.hypot(p[2 * i + 2] - p[2 * i], p[2 * i + 3] - p[2 * i + 1]); if (acc + L >= t || i === p.length / 2 - 2) { const u = L > 0 ? clamp((t - acc) / L, 0, 1) : 0; return [lerp(p[2 * i], p[2 * i + 2], u), lerp(p[2 * i + 1], p[2 * i + 3], u), Math.atan2(p[2 * i + 2] - p[2 * i], p[2 * i + 3] - p[2 * i + 1])]; } acc += L; }
  return [p[0], p[1], 0];
}
const _pm = new THREE.Matrix4(), _pl = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _pe = new THREE.Euler(), _ps = V3(1, 1, 1), _pp = V3();
function updateCrowd(dt) {
  const C = LIFE.crowd; if (!C) return; const center = PL.riding ? PL.riding.obj.position : PL.pos;
  const target = crowdTarget();
  let active = 0;
  for (const p of C.people) {
    if (p.i >= target) { if (p.on) p.on = false; continue; }
    if (!p.on) { if (!spawnPerson(p, center, 25, 200)) continue; }
    // walk
    const E = W.pathEdges[p.e];
    p.t += p.dir * p.speed * dt;
    if (p.t < 0 || p.t > E.len) {
      const node = p.t < 0 ? E.a : E.b; const opts = W.pathAdj[node].filter(x => x !== p.e && W.pathEdges[x].kind !== 'crossing' || W.pathAdj[node].length === 1);
      const ne = opts.length ? opts[Math.floor(Math.random() * opts.length)] : p.e; const NE = W.pathEdges[ne];
      p.e = ne; p.dir = NE.a === node ? 1 : -1; p.t = p.dir > 0 ? 0 : NE.len;
    }
    const [x, z, a] = edgePoint(W.pathEdges[p.e], p.t);
    const ry = p.dir > 0 ? a : a + Math.PI;
    p.x = x + Math.cos(ry) * p.off; p.z = z - Math.sin(ry) * p.off; p.ry = ry;
    const d = Math.hypot(p.x - center.x, p.z - center.z);
    if (d > 260) { p.on = false; continue; }
    // avoid the player
    if (d < 1.2) { p.t -= p.dir * p.speed * dt; }
    p.phase += dt * p.speed * 5.5;
    const s = Math.sin(p.phase) * 0.55;
    const P = C.parts, sc = p.scale;
    _pp.set(p.x, 0, p.z); _pe.set(0, ry, 0); _pq.setFromEuler(_pe); _ps.set(sc, sc, sc); _pm.compose(_pp, _pq, _ps);
    const put = (mesh, lx, ly, lz, rx) => { _pe.set(rx, 0, 0); _pq.setFromEuler(_pe); _pp.set(lx, ly, lz); _ps.set(1, 1, 1); _pl.compose(_pp, _pq, _ps); _pl.premultiply(_pm); mesh.setMatrixAt(active, _pl); };
    put(P.torso, 0, 0.92, 0, 0); put(P.head, 0, 1.6, 0, 0); put(P.hair, 0, 1.85, 0, 0);
    put(P.legL, -0.11, 0.92, 0, s); put(P.legR, 0.11, 0.92, 0, -s); put(P.armL, -0.3, 1.46, 0, -s * 0.8); put(P.armR, 0.3, 1.46, 0, s * 0.8);
    if (p.hasPack) put(P.pack, 0, 0.92, 0, 0); else { _pl.makeScale(0, 0, 0); P.pack.setMatrixAt(active, _pl); }
    if (active !== p.i) { /* colours are per-slot; keep slot == person index for stable colours */ }
    active++;
  }
  // keep colours aligned: we write matrices compactly, so map slot -> person colour
  C.active = active;
  for (const k in C.parts) { C.parts[k].count = active; C.parts[k].instanceMatrix.needsUpdate = true; }
  // recolour slots (cheap: only when the active list changes order)
  let sig = 0, idx = 0; for (const p of C.people) if (p.on) sig = (sig * 31 + p.i) | 0;
  if (sig !== C.sig) { C.sig = sig; const w = ENV.season === 'winter'; idx = 0; for (const p of C.people) { if (!p.on) continue; const P = C.parts, tc = w ? p.coat : p.top; P.torso.setColorAt(idx, tc); P.armL.setColorAt(idx, tc); P.armR.setColorAt(idx, tc); P.head.setColorAt(idx, p.skin); P.hair.setColorAt(idx, p.hair); P.legL.setColorAt(idx, p.pants); P.legR.setColorAt(idx, p.pants); P.pack.setColorAt(idx, p.pack); idx++; } for (const k in C.parts) if (C.parts[k].instanceColor) C.parts[k].instanceColor.needsUpdate = true; }
}

// ---------------------------------------------------------------- squirrels
function buildSquirrels() {
  const N = 36;
  const body = mergeGeoms([G(new THREE.SphereGeometry(0.13, 8, 6).scale(1, 0.9, 1.5), 0, 0.14, 0, '#ffffff'), G(new THREE.SphereGeometry(0.08, 8, 6), 0, 0.24, 0.17, '#ffffff'), box(0.03, 0.06, 0.02, -0.04, 0.32, 0.18, '#ffffff'), box(0.03, 0.06, 0.02, 0.04, 0.32, 0.18, '#ffffff')], true);
  const tail = mergeGeoms([G(new THREE.SphereGeometry(0.1, 7, 5).scale(0.9, 2.2, 1), 0, 0.28, -0.22, '#ffffff', -0.5, 0, 0)], true);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const B = inst(body, mat, N), T = inst(tail, mat, N);
  // candidate spawn points: lawns
  const spots = [];
  _seed = 4242;
  for (const a of W.areas) { if (a.kind !== 'grass') continue; const r = a.rings[0], A = Math.abs(ringArea(r)); let n = Math.min(60, Math.ceil(A / 220)); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); } let tries = n * 3; while (n > 0 && tries-- > 0) { const x = lerp(x0, x1, rnd()), z = lerp(z0, z1, rnd()); if (pip(x, z, r)) { spots.push([x, z]); n--; } } }
  for (const t of PROPS.trees.pos) if (hash(Math.floor(t[0] * 7)) < 0.3) spots.push([t[0] + 1.5, t[1] + 1]);
  const S = []; for (let i = 0; i < N; i++) S.push({ i, on: false, x: 0, z: 0, ry: 0, state: 'idle', t: 0, tx: 0, tz: 0, hop: 0, gold: false, friend: false, heart: 0 });
  LIFE.sq = { B, T, S, spots, mat };
}
const SQ_COL = { grey: COL('#8a7f74'), fall: COL('#9a6a45'), gold: COL('#f2c23a') };
function updateSquirrels(dt) {
  const L = LIFE.sq; if (!L) return; const c = PL.pos; let n = 0;
  for (const s of L.S) {
    if (!s.on) {
      // spawn near player on a lawn
      for (let k = 0; k < 6; k++) { const sp = L.spots[Math.floor(Math.random() * L.spots.length)]; const d = Math.hypot(sp[0] - c.x, sp[1] - c.z); if (d > 18 && d < 110) { s.on = true; s.x = sp[0]; s.z = sp[1]; s.state = 'idle'; s.t = Math.random() * 3; s.gold = Math.random() < 0.025; s.friend = false; s.heart = 0; break; } }
      if (!s.on) continue;
    }
    const dx = s.x - c.x, dz = s.z - c.z, d = Math.hypot(dx, dz);
    if (d > 150) { s.on = false; continue; }
    const scary = PL.speed > 4.2 || PL.mode === 'bike';
    if (!s.friend && d < (scary ? 9 : 2.2) && s.state !== 'flee' && !PL.riding) { s.state = 'flee'; s.t = 2.5; s.tx = s.x + dx / (d || 1) * 18; s.tz = s.z + dz / (d || 1) * 18; }
    s.t -= dt;
    if (s.state === 'idle' && s.t < 0) { s.state = 'hop'; const a = Math.random() * TAU, r = 2 + Math.random() * 5; s.tx = s.x + Math.cos(a) * r; s.tz = s.z + Math.sin(a) * r; s.t = 3; }
    if (s.state === 'hop' || s.state === 'flee' || s.state === 'come') {
      if (s.state === 'come') { s.tx = c.x + Math.sin(PL.heading) * 0.9; s.tz = c.z + Math.cos(PL.heading) * 0.9; }
      const ex = s.tx - s.x, ez = s.tz - s.z, el = Math.hypot(ex, ez), sp = s.state === 'flee' ? 6.5 : 1.8;
      if (el < 0.3 || s.t < 0) { s.state = 'idle'; s.t = 1 + Math.random() * 4; if (s.friend) s.state = 'friend'; }
      else { const st = Math.min(el, sp * dt); const nx = s.x + ex / el * st, nz = s.z + ez / el * st; if (!insideBuilding(nx, nz)) { s.x = nx; s.z = nz; } else s.t = -1; s.ry = Math.atan2(ex, ez); s.hop += dt * (sp * 4); }
    }
    if (s.state === 'friend') { s.ry = Math.atan2(c.x - s.x, c.z - s.z); s.hop += dt * 2; if (d > 4) s.state = 'come', s.t = 4; }
    const hy = (s.state === 'hop' || s.state === 'flee' || s.state === 'come') ? Math.abs(Math.sin(s.hop)) * 0.18 : 0;
    const sit = s.state === 'idle' || s.state === 'friend';
    setInst(L.B, n, s.x, hy, s.z, s.ry, s.gold ? 1.15 : 1, 1, 1, sit ? -0.5 : 0);
    setInst(L.T, n, s.x, hy, s.z, s.ry, s.gold ? 1.15 : 1, 1, 1, Math.sin(U.time.value * 3 + s.i) * 0.15);
    const col = s.gold ? SQ_COL.gold : ENV.season === 'fall' ? SQ_COL.fall : SQ_COL.grey;
    L.B.setColorAt(n, col); L.T.setColorAt(n, col);
    s.slot = n; n++;
  }
  L.B.count = L.T.count = n; L.B.instanceMatrix.needsUpdate = L.T.instanceMatrix.needsUpdate = true;
  if (L.B.instanceColor) L.B.instanceColor.needsUpdate = L.T.instanceColor.needsUpdate = true;
}
function nearestSquirrel(r) { const L = LIFE.sq; if (!L) return null; let best = null, bd = r; for (const s of L.S) { if (!s.on) continue; const d = Math.hypot(s.x - PL.pos.x, s.z - PL.pos.z); if (d < bd) { bd = d; best = s; } } return best; }

// ---------------------------------------------------------------- buses (22 Illini loop)
function busGeom() {
  const p = [box(2.55, 2.6, 12, 0, 1.75, 0, '#f2f2f0'), box(2.57, 0.9, 11.6, 0, 2.35, 0.1, '#1f2a36'), box(2.58, 0.35, 12.02, 0, 0.75, 0, '#5a1d5a'), box(2.4, 0.25, 11.6, 0, 3.15, 0, '#d9d9d6'), box(2.4, 0.9, 0.05, 0, 2.35, 6.01, '#1f2a36'), box(1.6, 0.35, 0.06, 0, 2.95, 6.02, '#ff8a2a')];
  for (const [x, z] of [[1.2, 4], [-1.2, 4], [1.2, -3.6], [-1.2, -3.6]]) p.push(G(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 12), x, 0.5, z, '#151515', 0, 0, Math.PI / 2));
  return mergeGeoms(p, true);
}
function buildBuses() {
  const loop = dec(D.bus.loop); const n = loop.length / 2; const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(loop[2 * i] - loop[2 * i - 2], loop[2 * i + 1] - loop[2 * i - 1]));
  const total = cum[n - 1];
  const stops = D.bus.stops.map(([name, x, y, s]) => ({ name, x, z: -y, s }));
  const geo = busGeom(); const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const buses = [];
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; scene.add(m); buses.push({ obj: m, s: total * i / 3, wait: 0, nextStop: 0 }); }
  // shelters + signs at stops
  const sh = mergeGeoms([box(3.6, 0.12, 1.6, 0, 2.6, 0, '#2b3a4a'), box(0.08, 2.6, 0.08, -1.7, 1.3, -0.7, '#2b3a4a'), box(0.08, 2.6, 0.08, 1.7, 1.3, -0.7, '#2b3a4a'), box(3.4, 1.8, 0.04, 0, 1.4, -0.75, '#9fb8c8'), box(2.6, 0.08, 0.4, 0, 0.5, -0.45, '#5a5f66'), box(0.1, 3.2, 0.1, 2.2, 1.6, 0.2, '#c9c9c9'), box(0.7, 0.5, 0.06, 2.2, 2.9, 0.2, '#5a1d5a')], true);
  for (const st of stops) {
    // place shelter beside the loop, facing it
    const [x, z, a] = loopPoint(loop, cum, st.s);
    const nx = Math.cos(a), nz = -Math.sin(a); // right side of travel
    const m = new THREE.Mesh(sh, new THREE.MeshLambertMaterial({ vertexColors: true })); m.position.set(x + nx * 6.5, 0, z + nz * 6.5); m.rotation.y = a + Math.PI / 2; m.castShadow = true; scene.add(m);
    st.px = x + nx * 5; st.pz = z + nz * 5; st.wx = x; st.wz = z;
  }
  LIFE.bus = { loop, cum, total, stops, buses };
}
function loopPoint(loop, cum, s) {
  const total = cum[cum.length - 1]; s = ((s % total) + total) % total;
  let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const L = cum[hi] - cum[lo], u = L > 0 ? (s - cum[lo]) / L : 0;
  const x = lerp(loop[2 * lo], loop[2 * hi], u), z = lerp(loop[2 * lo + 1], loop[2 * hi + 1], u);
  return [x, z, Math.atan2(loop[2 * hi] - loop[2 * lo], loop[2 * hi + 1] - loop[2 * lo + 1])];
}
function placeBus(obj, s) {
  const B = LIFE.bus; const [x, z] = loopPoint(B.loop, B.cum, s); const [x2, z2] = loopPoint(B.loop, B.cum, s + 6);
  const a = Math.atan2(x2 - x, z2 - z);
  obj.position.set(x + Math.cos(a) * 1.9, 0, z - Math.sin(a) * 1.9);
  let d = a - obj.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); obj.rotation.y += d * 0.25;
}
function updateBuses(dt) {
  const B = LIFE.bus; if (!B) return;
  for (const b of B.buses) {
    if (b.wait > 0) { b.wait -= dt; }
    else {
      const prev = b.s; b.s = (b.s + 9 * dt) % B.total;
      for (const st of B.stops) { if ((prev < st.s && b.s >= st.s) || (prev > b.s && (st.s > prev || st.s <= b.s))) { b.wait = 5; } }
      // don't run the player over
      const dx = b.obj.position.x - PL.pos.x, dz = b.obj.position.z - PL.pos.z; if (Math.hypot(dx, dz) < 7 && !PL.riding) { const f = Math.sin(b.obj.rotation.y) * -dx + Math.cos(b.obj.rotation.y) * -dz; if (f > 0) b.s = prev; }
    }
    placeBus(b.obj, b.s);
  }
}

// ---------------------------------------------------------------- traffic
function buildTraffic() {
  const N = 40; const m = inst(carGeom(), snowify(new THREE.MeshLambertMaterial({ vertexColors: true }), 1), N);
  const cars = []; for (let i = 0; i < N; i++) { cars.push({ i, on: false, e: 0, dir: 1, t: 0, v: 8 + hash(i) * 4 }); m.setColorAt(i, CAR_COLS[Math.floor(hash(i * 7 + 1) * CAR_COLS.length)]); }
  LIFE.traffic = { m, cars };
}
function updateTraffic(dt) {
  const T = LIFE.traffic; if (!T) return; const c = PL.riding ? PL.riding.obj.position : PL.pos; let n = 0;
  const target = Math.floor(Q.cars * (ENV.min > 7 * 60 && ENV.min < 22 * 60 ? 1 : 0.35));
  for (const car of T.cars) {
    if (car.i >= target) { car.on = false; continue; }
    if (!car.on) {
      for (let k = 0; k < 20; k++) { const e = Math.floor(Math.random() * W.roadEdges.length), E = W.roadEdges[e]; if (E.kind === 'driveway' || E.kind === 'aisle' || E.len < 10) continue; const [x, z] = edgePoint(E, E.len / 2); const d = Math.hypot(x - c.x, z - c.z); if (d > 40 && d < 300) { car.e = e; car.dir = Math.random() < 0.5 ? 1 : -1; car.t = E.len / 2; car.on = true; break; } }
      if (!car.on) continue;
    }
    let E = W.roadEdges[car.e];
    const [x0, z0, a0] = edgePoint(E, car.t);
    const ry0 = car.dir > 0 ? a0 : a0 + Math.PI;
    // stop for the player
    const ax = x0 + Math.sin(ry0) * 6, az = z0 + Math.cos(ry0) * 6;
    const block = Math.hypot(ax - PL.pos.x, az - PL.pos.z) < 4.5 && !PL.riding;
    if (!block) car.t += car.dir * car.v * dt;
    if (car.t < 0 || car.t > E.len) {
      const node = car.t < 0 ? E.a : E.b; const opts = W.roadAdj[node].filter(x => x !== car.e && W.roadEdges[x].kind !== 'driveway' && W.roadEdges[x].kind !== 'aisle');
      const ne = opts.length ? opts[Math.floor(Math.random() * opts.length)] : car.e; const NE = W.roadEdges[ne];
      car.e = ne; car.dir = NE.a === node ? 1 : -1; car.t = car.dir > 0 ? 0 : NE.len; E = NE;
    }
    const [x, z, a] = edgePoint(W.roadEdges[car.e], car.t);
    const ry = car.dir > 0 ? a : a + Math.PI; const lane = Math.min(2.2, W.roadEdges[car.e].w / 4);
    const px = x + Math.cos(ry) * -lane, pz = z - Math.sin(ry) * -lane;
    if (Math.hypot(px - c.x, pz - c.z) > 340) { car.on = false; continue; }
    setInst(T.m, n, px, 0, pz, ry, 1); if (n !== car.i) T.m.setColorAt(n, CAR_COLS[car.i % CAR_COLS.length]); n++;
  }
  T.m.count = n; T.m.instanceMatrix.needsUpdate = true; if (T.m.instanceColor) T.m.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------- precipitation
function buildWeather() {
  const N = 4000; const pos = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) pos[i] = (Math.random() - 0.5) * 80;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0.9, depthWrite: false }));
  snow.frustumCulled = false; scene.add(snow);
  const rp = new Float32Array(N * 6); const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0.45, depthWrite: false }));
  rain.frustumCulled = false; scene.add(rain);
  const seeds = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) seeds[i] = Math.random();
  LIFE.wx = { snow, rain, seeds, N };
}
function updateWeather(dt) {
  const X = LIFE.wx; const c = camera.position; const t = U.time.value;
  const ns = Math.floor(X.N * ENV.snowfall), nr = Math.floor(X.N * ENV.rain);
  X.snow.visible = ns > 10; X.rain.visible = nr > 10;
  if (X.snow.visible) {
    const p = X.snow.geometry.attributes.position.array;
    for (let i = 0; i < ns; i++) { const s = X.seeds; const y = 40 - ((t * (1.2 + s[3 * i] * 0.8) + s[3 * i + 1] * 40) % 40); p[3 * i] = c.x + ((s[3 * i] * 80 + Math.sin(t * 0.7 + i) * 1.5 - c.x) % 80 + 120) % 80 - 40; p[3 * i + 1] = c.y - 15 + y; p[3 * i + 2] = c.z + ((s[3 * i + 2] * 80 + Math.cos(t * 0.5 + i) * 1.5 - c.z) % 80 + 120) % 80 - 40; }
    X.snow.geometry.setDrawRange(0, ns); X.snow.geometry.attributes.position.needsUpdate = true;
  }
  if (X.rain.visible) {
    const p = X.rain.geometry.attributes.position.array;
    for (let i = 0; i < nr; i++) { const s = X.seeds; const y = 40 - ((t * 22 + s[3 * i + 1] * 40) % 40); const x = c.x + ((s[3 * i] * 80 - c.x) % 80 + 120) % 80 - 40, z = c.z + ((s[3 * i + 2] * 80 - c.z) % 80 + 120) % 80 - 40, yy = c.y - 15 + y; p[6 * i] = x; p[6 * i + 1] = yy; p[6 * i + 2] = z; p[6 * i + 3] = x + 0.08; p[6 * i + 4] = yy + 0.9; p[6 * i + 5] = z + 0.03; }
    X.rain.geometry.setDrawRange(0, nr * 2); X.rain.geometry.attributes.position.needsUpdate = true;
  }
}
