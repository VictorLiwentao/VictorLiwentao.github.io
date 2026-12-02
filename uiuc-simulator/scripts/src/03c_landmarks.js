// ===================================================================== landmark kit: hand-modelled details for the buildings people recognise (from reference photos)
// Every piece is built in a local frame (x along the facade, y up, z out of the facade) and placed on a real OSM facade.
const LIME = '#e7e1d3', LIME2 = '#d9d2c2', WHITE = '#f1eee7', COPPER = '#79ab9f', COPPER2 = '#9cc6bb', BRONZE = '#4d4a3a', DOOR = '#3b2a1f', GLASSD = '#1d2329';
function lmMat() { return snowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 }), 0.8); }
const LMK = { meshes: [], log: [] };
function placeKit(parts, f, off = 0, along = 0, snowAmt = 0.8) {
  if (!parts.length) return null;
  const m = new THREE.Mesh(mergeGeoms(parts, true), snowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), snowAmt));
  m.castShadow = m.receiveShadow = true;
  m.position.set(f.mx + f.nx * off + f.ux * along, 0, f.mz + f.nz * off + f.uz * along); m.rotation.y = Math.atan2(f.nx, f.nz);
  scene.add(m); LMK.meshes.push(m); return m;
}
// outward facade of building B facing world direction (dx, dz) — normals checked against the footprint
function facadeToward(B, dx, dz, minL = 6) {
  if (!B) return null; const r = B.rings[0]; let best = null;
  for (const f of facadesOf(r)) {
    if (f.L < minL) continue;
    let nx = f.nx, nz = f.nz; if (pip(f.mx + nx * 0.6, f.mz + nz * 0.6, r)) { nx = -nx; nz = -nz; }
    const sc = nx * dx + nz * dz + Math.min(f.L, 60) / 400;
    if (!best || sc > best.sc) best = { ...f, nx, nz, ux: nz, uz: -nx, sc };
  }
  return best;
}
const bld = (name, pred) => (W.landmarks[name] || []).filter(b => pred ? pred(b) : !b.part).sort((a, b) => b.area - a.area)[0];
// ---- pieces (local frame)
function column(x, z, h, r, order = 'ionic', col = WHITE) {
  const P = [cyl(r * 0.86, r, h * 0.86, 14, x, h * 0.07 + h * 0.43, z, col), cyl(r * 1.25, r * 1.32, h * 0.035, 14, x, h * 0.0175 + 0.02, z, col), box(r * 2.9, h * 0.035, r * 2.9, x, h * 0.0175 - 0.02 + 0.0, z, col)];
  P.push(cyl(r * 1.06, r * 0.9, h * 0.035, 14, x, h * 0.93 + h * 0.0175, z, col));
  if (order === 'ionic') { P.push(box(r * 2.7, h * 0.03, r * 2.1, x, h * 0.965, z, col)); for (const s of [-1, 1]) P.push(G(new THREE.CylinderGeometry(r * 0.32, r * 0.32, r * 2.0, 10), x + s * r * 1.15, h * 0.955, z, col, Math.PI / 2, 0, 0)); }
  else P.push(box(r * 2.5, h * 0.045, r * 2.5, x, h * 0.975, z, col));
  return P;
}
function steps(w, n, rise, run, z0, col = LIME2) { const P = []; for (let i = 0; i < n; i++) P.push(box(w, rise * (n - i), run, 0, rise * (n - i) / 2, z0 + run * (i + 0.5), col)); return P; }
function balustrade(x0, x1, y, z, h = 0.95, col = WHITE) {
  const P = [box(x1 - x0, 0.14, 0.32, (x0 + x1) / 2, y + h - 0.07, z, col), box(x1 - x0, 0.12, 0.28, (x0 + x1) / 2, y + 0.06, z, col)];
  const n = Math.max(2, Math.floor((x1 - x0) / 0.32));
  for (let i = 0; i <= n; i++) P.push(cyl(0.065, 0.085, h - 0.26, 6, x0 + (x1 - x0) * i / n, y + 0.12 + (h - 0.26) / 2, z, col));
  return P;
}
function pediment(w, h, d, y, z, col = WHITE) {
  const sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }); g.translate(0, y, z - d); g.userData.color = COL(col);
  const sh2 = new THREE.Shape([new THREE.Vector2(-w / 2 + 0.7, 0.3), new THREE.Vector2(w / 2 - 0.7, 0.3), new THREE.Vector2(0, h - 0.5)]);
  const t = new THREE.ExtrudeGeometry(sh2, { depth: 0.08, bevelEnabled: false }); t.translate(0, y, z + 0.0); t.userData.color = COL('#e4dfd3');
  const c1 = box(w + 0.5, 0.35, d + 0.3, 0, y - 0.17, z - d / 2, col);
  return [g, t, c1];
}
function entablature(w, y, d, z, col = WHITE, corn = null) { return [box(w, 0.7, d, 0, y + 0.35, z, col), box(w + 0.2, 0.55, d + 0.15, 0, y + 0.98, z, col), box(w + 0.6, 0.28, d + 0.5, 0, y + 1.39, z, corn || col)]; }
// portico: free-standing columns in front of the facade, entablature, optional pediment / balcony, steps
function portico(o) {
  const { w, h, n, d = 4.2, r = 0.45, order = 'ionic', ped = true, balcony = false, stepsN = 4, col = WHITE, corn = null, attic = 0 } = o;
  const P = [];
  for (let i = 0; i < n; i++) P.push(...column(-w / 2 + r * 1.6 + (w - r * 3.2) * i / (n - 1), d - r * 1.4, h, r, order, col));
  P.push(...entablature(w + 0.6, h, d + 0.3, (d + 0.3) / 2, col, corn));
  if (attic) P.push(box(w + 0.4, attic, d, 0, h + 1.55 + attic / 2, d / 2, col));
  if (ped) P.push(...pediment(w + 1.2, Math.min(3.6, w * 0.17), d + 0.6, h + 1.53 + attic, d + 0.6, col));
  if (balcony) P.push(...balustrade(-w / 2, w / 2, h + 1.53, d, 1.0, col), ...balustrade(-w / 2, -w / 2 + 0.01, h + 1.53, d / 2, 1.0, col));
  P.push(box(w + 1.0, 0.45, d + 0.8, 0, 0.225, (d + 0.8) / 2, LIME2));
  P.push(...steps(w * 0.8, stepsN, 0.17, 0.32, d + 0.8));
  return P;
}
// Romanesque / Beaux-Arts arched doorway with limestone surround
function archDoor(o) {
  const { w = 3.2, h = 4.6, depth = 0.7, col = LIME, rough = false } = o; const P = [], r = w / 2;
  P.push(box(0.8, h - r, depth, -r - 0.4, (h - r) / 2, depth / 2, col), box(0.8, h - r, depth, r + 0.4, (h - r) / 2, depth / 2, col));
  for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; P.push(box(0.75, 0.62, depth, Math.cos(a) * (r + 0.38), h - r + Math.sin(a) * (r + 0.38), depth / 2, i === 5 ? '#efe9dc' : col)); }
  P.push(box(w, h - r, 0.1, 0, (h - r) / 2, 0.05, DOOR));
  const half = new THREE.CircleGeometry(r, 16, 0, Math.PI); half.translate(0, h - r, 0.06); half.userData.color = COL(GLASSD); P.push(half);
  P.push(box(w + 2.4, 0.5, depth + 0.4, 0, h + 0.7, depth / 2, col));
  P.push(...steps(w + 1.4, 3, 0.17, 0.32, depth));
  return P;
}
// cupola with clock, lantern and small dome (Illini Union)
function cupolaKit(scale = 1) {
  const s = scale, P = [];
  P.push(box(4.6 * s, 2.2 * s, 4.6 * s, 0, 1.1 * s, 0, WHITE), box(5.0 * s, 0.3 * s, 5.0 * s, 0, 2.3 * s, 0, WHITE));
  // clock faces
  for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const c = new THREE.CircleGeometry(0.85 * s, 20); c.rotateY(Math.atan2(nx, nz)); c.translate(nx * 2.31 * s, 1.2 * s, nz * 2.31 * s); c.userData.color = COL('#f7f5ef'); P.push(c);
    const hd = box(0.08 * s, 0.6 * s, 0.03, 0, 0, 0, '#111'); hd.rotateY(Math.atan2(nx, nz)); hd.translate(nx * 2.33 * s, 1.45 * s, nz * 2.33 * s); P.push(hd);
    const mn = box(0.5 * s, 0.07 * s, 0.03, 0, 0, 0, '#111'); mn.rotateY(Math.atan2(nx, nz)); mn.translate(nx * 2.33 * s + nz * 0.2 * s, 1.2 * s, nz * 2.33 * s - nx * 0.2 * s); P.push(mn);
  }
  // octagonal open lantern: posts + dark interior
  P.push(cyl(1.55 * s, 1.55 * s, 2.6 * s, 8, 0, 3.75 * s, 0, '#2a2d30'));
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; P.push(box(0.32 * s, 2.6 * s, 0.32 * s, Math.cos(a) * 1.62 * s, 3.75 * s, Math.sin(a) * 1.62 * s, WHITE)); }
  P.push(cyl(1.9 * s, 1.9 * s, 0.35 * s, 8, 0, 5.2 * s, 0, WHITE), ...balustrade(-1.6 * s, 1.6 * s, 2.45 * s, 2.3 * s, 0.6 * s));
  P.push(G(new THREE.SphereGeometry(1.55 * s, 16, 8, 0, TAU, 0, Math.PI / 2), 0, 5.35 * s, 0, '#e9e6de'), cyl(0.25 * s, 0.35 * s, 0.6 * s, 8, 0, 7.0 * s, 0, WHITE), cyl(0.04, 0.06, 2.2 * s, 6, 0, 8.3 * s, 0, '#b9a46b'), sph(0.14 * s, 0, 7.5 * s, 0, '#c8b06a', 8, 6));
  return P;
}
function chimney(x, z, y0, h, w = 1.6, d = 0.9, col = '#8a4532') { return [box(w, h, d, x, y0 + h / 2, z, col), box(w + 0.25, 0.25, d + 0.25, x, y0 + h + 0.12, z, '#d6cfbf'), box(w * 0.3, 0.5, d * 0.5, x - w * 0.22, y0 + h + 0.45, z, '#7b3d2c'), box(w * 0.3, 0.5, d * 0.5, x + w * 0.22, y0 + h + 0.45, z, '#7b3d2c')]; }
// dome with drum, ribs and a lantern ring (Foellinger)
function domeKit(r, y0, drumH, domeH, col = COPPER) {
  const P = [];
  P.push(cyl(r * 0.97, r * 0.97, drumH, 40, 0, y0 + drumH / 2, 0, '#8e402c'), cyl(r * 1.0, r * 1.0, 0.7, 40, 0, y0 + drumH - 0.35, 0, LIME), cyl(r * 1.03, r * 1.03, 0.35, 40, 0, y0 + drumH + 0.05, 0, COPPER));
  const prof = []; for (let i = 0; i <= 16; i++) { const t = i / 16; prof.push(new THREE.Vector2(r * 0.95 * Math.cos(t * Math.PI / 2) + 0.01, domeH * Math.sin(t * Math.PI / 2))); }
  const lg = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(Math.max(p.x, r * 0.17), p.y)), 48); lg.translate(0, y0 + drumH + 0.2, 0); lg.userData.color = COL(col); P.push(lg);
  for (let k = 0; k < 24; k++) { // ribs
    const a = k / 24 * TAU; const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * 0.86; pts.push(V3(Math.cos(a) * (r * 0.955 * Math.cos(t * Math.PI / 2) + 0.06), y0 + drumH + 0.2 + domeH * Math.sin(t * Math.PI / 2), Math.sin(a) * (r * 0.955 * Math.cos(t * Math.PI / 2) + 0.06))); }
    const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.11, 4, false); tg.userData.color = COL(COPPER2); P.push(tg);
  }
  P.push(cyl(r * 0.2, r * 0.22, 1.3, 24, 0, y0 + drumH + domeH + 0.3, 0, COPPER2), cyl(r * 0.23, r * 0.23, 0.25, 24, 0, y0 + drumH + domeH + 1.05, 0, COPPER));
  return P;
}
function buildLandmarkKit() {
  const L = LMK.log;
  const run = (nm, fn) => { try { fn(); L.push(nm + ':ok'); } catch (e) { L.push(nm + ':ERR ' + e.message); console.warn(nm, e); } };
  // Foellinger Auditorium: copper dome on a brick drum; six Ionic columns facing the Quad; copper cornice
  run('foellinger', () => {
    const B = bld('Foellinger Auditorium'), Dp = bld('Foellinger Auditorium', b => b.part); if (!B) return;
    const f = facadeToward(B, 0, -1, 10);
    const top = (D.lh && D.lh[Dp ? Dp.i : B.i] ? D.lh[Dp ? Dp.i : B.i][0] / 10 : 27);
    const c = Dp || B; const r = Math.min(18, Math.sqrt(c.area / Math.PI) * 0.98), y0 = 13.8;
    const P = domeKit(r, y0, 2.2, Math.max(6, top - y0 - 3.6));
    const m = new THREE.Mesh(mergeGeoms(P, true), snowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.35 }), 0.6));
    m.position.set(c.cx, 0, c.cz); m.castShadow = m.receiveShadow = true; scene.add(m);
    if (f) placeKit(portico({ w: Math.min(f.L * 0.62, 22), h: 10.6, n: 6, d: 3.6, r: 0.55, ped: false, attic: 1.6, corn: COPPER, stepsN: 6 }), f, 0);
  });
  // Illini Union: south portico with balcony, pedimented centre, cupola on the ridge, end chimneys
  run('union', () => {
    const parts = (W.landmarks['Illini Union'] || []).filter(b => b.part && b.h > 8);
    const S = parts.sort((a, b) => b.cz - a.cz)[0] || bld('Illini Union'); if (!S) return;
    const f = facadeToward(S, 0, 1, 12);
    if (f) {
      placeKit(portico({ w: 13.5, h: 7.6, n: 4, d: 4.0, r: 0.46, ped: false, balcony: true, stepsN: 4 }), f, 0);
      const wt = S.wallTop || 13.8; placeKit([...pediment(17, 3.8, 1.2, wt + 0.2, 0.9), box(17, 0.6, 1.0, 0, wt - 0.1, 0.5, WHITE)], f, 0);
      const ow = obb(S.rings[0]);
      if (ow) { // chimneys at both ends of the wing, cupola on the ridge
        const ridgeY = S.roofTop || (wt + 8);
        const cp = new THREE.Mesh(mergeGeoms(cupolaKit(1.0), true), snowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), 0.7)); cp.position.set(ow.cx, ridgeY - 1.2, ow.cz); cp.castShadow = true; scene.add(cp);
        for (const s of [-1, 1]) { const x = ow.cx + ow.ux * s * (ow.a - 2.2), z = ow.cz + ow.uz * s * (ow.a - 2.2); const cm = new THREE.Mesh(mergeGeoms(chimney(0, 0, wt, ridgeY - wt + 1.6, 2.6, 1.1), true), lmMat()); cm.position.set(x, 0, z); cm.rotation.y = Math.atan2(ow.ux, ow.uz) + Math.PI / 2; cm.castShadow = true; scene.add(cm); }
      }
    }
  });
  // Altgeld Hall: Romanesque arch on the Green Street side, round corner turret with conical roof
  run('altgeld', () => {
    const B = bld('Altgeld Hall'); if (!B) return;
    const f = facadeToward(B, 0, -1, 10);
    if (f) placeKit(archDoor({ w: 4.2, h: 6.4, depth: 1.2, col: '#9a8f7f' }), f, 0);
    // turret on the north-west corner
    let best = null; const r = B.rings[0]; for (let i = 0; i < r.length; i += 2) { const s = -r[i] - r[i + 1] * 1.0; if (!best || s > best.s) best = { s, x: r[i], z: r[i + 1] }; }
    if (best) { const T = [cyl(2.6, 2.6, 17, 16, 0, 8.5, 0, '#8d8273'), cyl(2.85, 2.85, 0.5, 16, 0, 17, 0, '#7f7466'), G(new THREE.ConeGeometry(3.0, 6.5, 16), 0, 20.5, 0, '#5f5752'), sph(0.18, 0, 23.9, 0, '#7a6a4a', 6, 4)];
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4; for (const y of [6.5, 11]) T.push(G(new THREE.BoxGeometry(0.9, 2.2, 0.2), Math.cos(a) * 2.55, y, Math.sin(a) * 2.55, '#211c18', 0, -a + Math.PI / 2, 0)); }
      const m = new THREE.Mesh(mergeGeoms(T, true), lmMat()); m.position.set(best.x + 0.8, 0, best.z + 0.8); m.castShadow = true; scene.add(m); }
  });
  // English Building: long two-storey white colonnade on the Quad side
  run('english', () => {
    const B = bld('English Building'); const f = facadeToward(B, 1, 0, 20); if (!f) return;
    const w = Math.min(f.L * 0.58, 40), n = Math.max(6, Math.round(w / 3.4));
    placeKit([...portico({ w, h: 8.2, n, d: 4.4, r: 0.42, ped: false, stepsN: 3 }), ...balustrade(-w / 2, w / 2, 9.75, 4.6, 0.9)], f, 0);
  });
  // Smith Memorial Hall: limestone temple front, four columns in antis under a pediment
  run('smith', () => {
    const B = bld('Smith Memorial Hall'); const f = facadeToward(B, -1, 0, 12); if (!f) return;
    const w = 15, h = 10.5, P = [box(w + 3.2, h + 2.2, 1.2, 0, (h + 2.2) / 2, 0.6, LIME), box(w, h, 0.4, 0, h / 2, 1.0, '#2a2522')];
    for (let i = 0; i < 4; i++) P.push(...column(-w / 2 + 2.2 + (w - 4.4) * i / 3, 2.0, h, 0.55, 'ionic', LIME));
    P.push(...entablature(w + 3.4, h, 2.6, 1.3, LIME), ...pediment(w + 3.8, 3.4, 2.9, h + 1.53, 2.7, LIME), box(w + 3.6, 0.5, 3.2, 0, 0.25, 1.6, LIME2), ...steps(w, 5, 0.17, 0.32, 3.2));
    placeKit(P, f, 0);
  });
  // Lincoln Hall, Gregory Hall, Noyes: limestone arched entrances; Henry Administration: Art Deco lamp pylons
  run('entries', () => {
    for (const [nm, dx, dz, o] of [['Lincoln Hall', 1, 0, { w: 3.6, h: 5.2, depth: 1.0 }], ['Gregory Hall', 1, 0, { w: 3.0, h: 4.6, depth: 0.9 }], ['Noyes Laboratory', -1, 0, { w: 4.4, h: 5.4, depth: 1.4, col: '#cfc6b4' }], ['Harker Hall', -1, 0, { w: 3.0, h: 4.4, depth: 0.9, col: '#a07e62' }], ['Davenport Hall', -1, 0, { w: 3.2, h: 4.8, depth: 0.9 }], ['Natural History Building', -1, 0, { w: 3.2, h: 4.4, depth: 0.9 }], ['Main Library', 0, -1, { w: 3.6, h: 5.6, depth: 1.0 }]]) {
      const B = bld(nm); const f = facadeToward(B, dx, dz, 12); if (f) placeKit(archDoor(o), f, 0);
    }
    const H = bld('Henry Administration Building'); const f = facadeToward(H, 1, 0, 12);
    if (f) { const P = archDoor({ w: 3.4, h: 4.6, depth: 0.8, col: LIME }); for (const s of [-1, 1]) P.push(box(1.1, 3.6, 1.1, s * 3.6, 1.8, 2.6, '#cfc8b8'), cyl(0.55, 0.4, 0.8, 8, s * 3.6, 4.0, 2.6, '#5e7d70'), sph(0.42, s * 3.6 - 0.35, 4.6, 2.6, '#f2deb0', 8, 6), sph(0.42, s * 3.6 + 0.35, 4.6, 2.6, '#f2deb0', 8, 6)); placeKit(P, f, 0); }
  });
  // Davenport Hall: two-storey portico on the Quad side
  run('davenport', () => {
    const B = bld('Davenport Hall'); const f = facadeToward(B, -1, 0, 30); if (!f) return;
    placeKit(portico({ w: 11, h: 9.5, n: 4, d: 3.4, r: 0.5, ped: true, col: LIME, stepsN: 4 }), f, 0, -f.L * 0.18);
  });
  // Alma Mater (Lorado Taft, 1929): robed figure with open arms before a high-backed throne, Learning and Labor clasping hands behind
  run('alma', () => {
    if (!LM.alma) return;
    const old = []; scene.traverse(o => { if (o.isGroup && Math.abs(o.position.x - LM.alma.x) < 0.1 && Math.abs(o.position.z - LM.alma.z) < 0.1) old.push(o); }); old.forEach(o => scene.remove(o));
    const BZ = '#3d5448', BZ2 = '#4a6356', GR = '#a39d94';
    const robe = (h, r0, r1, x, y, z) => { const g = new THREE.LatheGeometry([[0, 0], [r0, 0.02], [r0 * 0.92, h * 0.35], [r1 * 1.15, h * 0.7], [r1, h * 0.92], [r1 * 0.5, h]].map(([a, b]) => new THREE.Vector2(a, b)), 14); g.translate(x, y, z); g.userData.color = COL(BZ); return g; };
    const P = [box(6.2, 0.5, 4.6, 0, 0.25, 0, '#8f8a82'), box(5.4, 1.4, 3.8, 0, 1.2, 0, GR), box(5.8, 0.25, 4.2, 0, 2.0, 0, '#b3ada3')];
    // throne
    P.push(box(3.6, 3.6, 0.5, 0, 4.0, -1.2, BZ2), box(3.0, 1.1, 1.6, 0, 2.65, -0.5, BZ2), box(0.5, 1.6, 1.6, -1.6, 3.0, -0.5, BZ2), box(0.5, 1.6, 1.6, 1.6, 3.0, -0.5, BZ2), cyl(0.18, 0.18, 0.8, 8, -1.6, 6.1, -1.2, BZ2), cyl(0.18, 0.18, 0.8, 8, 1.6, 6.1, -1.2, BZ2));
    // Alma Mater standing in front of the throne, arms open
    P.push(robe(2.5, 0.75, 0.42, 0, 2.1, 0.45), sph(0.27, 0, 4.85, 0.45, BZ, 12, 8), sph(0.2, 0, 4.98, 0.35, BZ2, 8, 6));
    for (const s of [-1, 1]) { const a = G(new THREE.CylinderGeometry(0.11, 0.13, 1.35, 8), s * 0.78, 4.25, 0.62, BZ, 0, 0, s * 1.05); P.push(a, sph(0.12, s * 1.36, 4.6, 0.7, BZ, 6, 4)); const dr = robe(1.2, 0.35, 0.1, 0, 0, 0); dr.rotateZ(-s * 1.2); dr.translate(s * 0.75, 3.75, 0.5); P.push(dr); }
    // Learning (left, with a book) and Labor (right) clasping hands behind the throne
    P.push(robe(2.1, 0.55, 0.32, -1.2, 2.1, -2.0), sph(0.24, -1.2, 4.42, -2.0, BZ, 10, 8), box(0.5, 0.35, 0.12, -1.35, 3.55, -1.65, BZ2));
    P.push(cyl(0.34, 0.42, 1.2, 10, 1.2, 3.3, -2.0, BZ), cyl(0.16, 0.18, 1.1, 8, 1.05, 2.55, -2.0, BZ), cyl(0.16, 0.18, 1.1, 8, 1.35, 2.55, -2.0, BZ), sph(0.25, 1.2, 4.2, -2.0, BZ, 10, 8));
    P.push(G(new THREE.CylinderGeometry(0.09, 0.09, 1.25, 6), 0, 3.95, -2.05, BZ, 0, 0, Math.PI / 2));
    const m = new THREE.Mesh(mergeGeoms(P, true), snowify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }), 0.5));
    m.castShadow = m.receiveShadow = true; m.position.set(LM.alma.x, 0, LM.alma.z); m.rotation.y = Math.PI; scene.add(m);
  });
  LMK.done = true;
}
