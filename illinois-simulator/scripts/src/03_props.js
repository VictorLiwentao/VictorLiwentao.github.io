// ===================================================================== props: trees, lamps, furniture, landmarks
const PROPS = {};
function inst(geo, mat, n, shadow = true) { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = n; m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; }
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V3(), _p = V3(), _e = new THREE.Euler();
function setInst(mesh, i, x, y, z, ry, sx, sy, sz, rx = 0, rz = 0) { _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy ?? sx, sz ?? sx); _m4.compose(_p, _q, _s); mesh.setMatrixAt(i, _m4); }
// proximity instancing: keep a master copy of every instance, draw only the ones near the camera
const PXS = [];
class ProxInst {
  constructor(mesh, R) { this.mesh = mesh; this.R = R; this.capture(); PXS.push(this); }
  capture() { const m = this.mesh; this.N = m.count; this.M = m.instanceMatrix.array.slice(0, this.N * 16); this.C = m.instanceColor ? m.instanceColor.array.slice(0, this.N * 3) : null; this.k = -1; }
  restore() { const m = this.mesh; m.instanceMatrix.array.set(this.M); if (this.C && m.instanceColor) m.instanceColor.array.set(this.C); m.count = this.N; }
  refresh(cx, cz) {
    const m = this.mesh, M = this.M, C = this.C, A = m.instanceMatrix.array, CA = m.instanceColor ? m.instanceColor.array : null, R2 = this.R * this.R; let k = 0;
    for (let i = 0; i < this.N; i++) { const dx = M[i * 16 + 12] - cx, dz = M[i * 16 + 14] - cz; if (dx * dx + dz * dz > R2) continue; if (k !== i) { A.set(M.subarray(i * 16, i * 16 + 16), k * 16); if (C && CA) CA.set(C.subarray(i * 3, i * 3 + 3), k * 3); } k++; }
    m.count = k; m.instanceMatrix.needsUpdate = true; if (CA) m.instanceColor.needsUpdate = true;
  }
}
let pxLast = { x: 1e9, z: 1e9, t: 0 };
function updateProx(force) {
  const c = camera.position; const t = performance.now();
  if (!force && Math.hypot(c.x - pxLast.x, c.z - pxLast.z) < 25 && t - pxLast.t < 2000) return;
  pxLast = { x: c.x, z: c.z, t }; for (const p of PXS) p.refresh(c.x, c.z);
}
function freeSpot(x, z, r = 1.5) { if (insideBuilding(x, z)) return false; const ci = Math.floor(x / GCELL), cj = Math.floor(z / GCELL); const L = W.segGrid.get(gkey(ci, cj)); if (L) for (const s of L) { const S = W.segs; if (segDist(x, z, S[s * 5], S[s * 5 + 1], S[s * 5 + 2], S[s * 5 + 3])[0] < r) return false; } return true; }
function inBounds(x, z, m = 0) { const b = W.bounds; return x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m; }

// ---------------------------------------------------------------- trees
function buildTrees() {
  const T = [];
  for (let i = 0; i < D.trees.length; i += 2) { const x = D.trees[i] / 10, z = -D.trees[i + 1] / 10; if (!insideBuilding(x, z)) T.push([x, z, hash(i * 17 + 3)]); }
  // extra trees on modest lawns (residential blocks feel bare without them)
  _seed = 777;
  for (const a of W.areas) {
    if (a.kind !== 'grass' && a.kind !== 'wood') continue;
    const r = a.rings[0], A = Math.abs(ringArea(r)); if (A > 60000 && a.kind !== 'wood') continue;
    const dens = a.kind === 'wood' ? 1 / 70 : 1 / 700; let n = Math.min(400, Math.floor(A * dens * Q.trees));
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    let tries = n * 4;
    while (n > 0 && tries-- > 0) { const x = lerp(x0, x1, rnd()), z = lerp(z0, z1, rnd()); if (!pip(x, z, r) || !inBounds(x, z)) continue; if (nearPath(x, z, 3.2) || !freeSpot(x, z, 3)) continue; T.push([x, z, rnd()]); n--; }
  }
  const N = T.length;
  const trunkG = new THREE.CylinderGeometry(0.16, 0.26, 1, 6).translate(0, 0.5, 0);
  const leafG = new THREE.IcosahedronGeometry(1, 1);
  const coneG = new THREE.ConeGeometry(1, 1, 8).translate(0, 0.5, 0);
  const trunk = inst(trunkG, new THREE.MeshLambertMaterial({ color: 0x5a4636 }), N);
  const leafMat = patchMat(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), { snow: 0.9, leaf: true });
  const leaves = inst(leafG, leafMat, N); const cones = inst(coneG, patchMat(new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), { snow: 0.32, leaf: true }), N);
  let ci = 0, li = 0;
  const info = [];
  T.forEach(([x, z, h], i) => {
    const conifer = h < 0.14; const th = 2.2 + hash(i * 7) * 2.4, r = 2.2 + hash(i * 11) * 2.6;
    setInst(trunk, i, x, 0, z, 0, 1, conifer ? th * 0.6 : th, 1);
    if (conifer) { setInst(cones, ci, x, th * 0.45, z, h * 9, r * 0.75, r * 2.6, r * 0.75); info.push({ c: 1, k: ci++, x, z, th, r, h }); }
    else { info.push({ c: 0, k: li, x, z, th, r, h }); li++; }
  });
  leaves.count = li; cones.count = ci;
  PROPS.trees = { trunk, leaves, cones, info, pos: T };
  applySeasonTrees();
  const R = Q.dd * 0.55; PROPS.trees.px = [new ProxInst(trunk, R), new ProxInst(leaves, R), new ProxInst(cones, R)];
}
const FALL = ['#d4561e', '#e39a2a', '#c23a20', '#efc23c', '#9aa03a', '#b8682a', '#e8b33a'].map(COL);
function applySeasonTrees() {
  const t = PROPS.trees; if (!t) return; const s = ENV.season; const c = new THREE.Color();
  if (t.px) for (const x of t.px) x.restore();
  for (const o of t.info) {
    if (o.c) { c.set('#2f5a34').offsetHSL(0, 0, (o.h - 0.07) * 0.6); t.cones.setColorAt(o.k, c); continue; }
    let sc = 1, y = o.th + o.r * 0.55;
    if (s === 'spring') c.setHSL(0.27 + o.h * 0.05, 0.5, 0.42 + o.h * 0.1);
    else if (s === 'summer') c.setHSL(0.28 + o.h * 0.04, 0.45, 0.3 + o.h * 0.08);
    else if (s === 'fall') c.copy(FALL[Math.floor(o.h * 997) % FALL.length]).offsetHSL(0, 0, (o.h - 0.5) * 0.06);
    else { c.set('#8b7d70').offsetHSL(0, 0, (o.h - 0.5) * 0.08); sc = 0.6; }
    setInst(t.leaves, o.k, o.x, y, o.z, o.h * 6, o.r * sc, o.r * 0.85 * sc, o.r * sc);
    t.leaves.setColorAt(o.k, c);
  }
  t.leaves.instanceMatrix.needsUpdate = true; if (t.leaves.instanceColor) t.leaves.instanceColor.needsUpdate = true; if (t.cones.instanceColor) t.cones.instanceColor.needsUpdate = true;
  t.leaves.material.opacity = 1;
  if (t.px) { for (const x of t.px) x.capture(); updateProx(true); }
}

// ---------------------------------------------------------------- street lamps (+ ground glow)
function glowTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,214,150,0.9)'); g.addColorStop(0.5, 'rgba(255,190,120,0.3)'); g.addColorStop(1, 'rgba(255,180,110,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
function buildLamps() {
  const L = [];
  for (let i = 0; i < D.lamps.length; i += 2) L.push([D.lamps[i] / 10, -D.lamps[i + 1] / 10]);
  // procedural lamps along walkways
  for (const e of W.pathEdges) {
    if (!(e.kind === 'footway' || e.kind === 'pedestrian' || e.kind === 'cycleway' || e.kind === 'sidewalk')) continue;
    const step = e.kind === 'sidewalk' ? 38 : 30; const p = e.pts; let acc = step * 0.5;
    for (let i = 0; i < p.length / 2 - 1; i++) {
      const ax = p[2 * i], az = p[2 * i + 1], bx = p[2 * i + 2], bz = p[2 * i + 3], len = Math.hypot(bx - ax, bz - az); if (len < 0.01) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len;
      while (acc < len) { const x = ax + ux * acc - uz * (e.w / 2 + 0.6), z = az + uz * acc + ux * (e.w / 2 + 0.6); if (inBounds(x, z) && freeSpot(x, z, 1)) L.push([x, z]); acc += step; }
      acc -= len;
    }
    if (L.length > 3200) break;
  }
  const N = L.length;
  const pole = inst(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 6).translate(0, 2.1, 0), new THREE.MeshLambertMaterial({ color: 0x23292e }), N);
  const headMat = new THREE.MeshLambertMaterial({ color: 0xf4efe2, emissive: 0xffd48a, emissiveIntensity: 0 });
  const head = inst(new THREE.CylinderGeometry(0.17, 0.25, 0.5, 8).translate(0, 4.4, 0), headMat, N, false);
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const glow = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowMat, N, false); glow.receiveShadow = false; glow.renderOrder = 5;
  L.forEach(([x, z], i) => { setInst(pole, i, x, 0, z, 0, 1); setInst(head, i, x, 0, z, 0, 1); setInst(glow, i, x, 0.06, z, 0, 11, 1, 11); });
  PROPS.lamps = { headMat, glowMat, pos: L };
  const R = Q.dd * 0.45; new ProxInst(pole, R); new ProxInst(head, R); new ProxInst(glow, R);
  envListeners.push(() => { const n = smooth(0.25, 0.6, ENV.night); headMat.emissiveIntensity = n * 2.2; glowMat.opacity = n * 0.85; });
}

// ---------------------------------------------------------------- benches, picnic tables, bike racks, flags, fountains
function buildFurniture() {
  const bench = mergeGeoms([box(1.8, 0.08, 0.45, 0, 0.45, 0, '#7a5a3a'), box(1.8, 0.4, 0.06, 0, 0.75, -0.22, '#7a5a3a'), box(0.08, 0.45, 0.4, -0.8, 0.22, 0, '#2a2e31'), box(0.08, 0.45, 0.4, 0.8, 0.22, 0, '#2a2e31')], true);
  const B = []; for (let i = 0; i < D.benches.length; i += 2) B.push([D.benches[i] / 10, -D.benches[i + 1] / 10]);
  const bm = inst(bench, snowify(new THREE.MeshLambertMaterial({ vertexColors: true }), 1), B.length);
  PROPS.benches = B.map(([x, z], i) => { const np = nearPath(x, z, 8); let ry = hash(i) * TAU; if (np) { ry = -np.ang; const p = np.e.pts, s = np.s; const cx = (p[2 * s] + p[2 * s + 2]) / 2, cz = (p[2 * s + 1] + p[2 * s + 3]) / 2; const fx = Math.sin(ry), fz = Math.cos(ry); if ((cx - x) * fx + (cz - z) * fz < 0) ry += Math.PI; } setInst(bm, i, x, 0, z, ry, 1); return { x, z, ry }; });
  const table = mergeGeoms([box(1.8, 0.06, 0.8, 0, 0.75, 0, '#8a6a46'), box(1.8, 0.05, 0.3, 0, 0.45, 0.6, '#8a6a46'), box(1.8, 0.05, 0.3, 0, 0.45, -0.6, '#8a6a46'), box(0.1, 0.75, 1.5, -0.7, 0.37, 0, '#6a5036'), box(0.1, 0.75, 1.5, 0.7, 0.37, 0, '#6a5036')], true);
  const T = []; for (let i = 0; i < D.picnic.length; i += 2) T.push([D.picnic[i] / 10, -D.picnic[i + 1] / 10]);
  const tm = inst(table, snowify(new THREE.MeshLambertMaterial({ vertexColors: true }), 1), T.length);
  T.forEach(([x, z], i) => setInst(tm, i, x, 0, z, hash(i * 3) * TAU, 1));
  new ProxInst(tm, 400); new ProxInst(bm, 400);
  // bikes at racks
  const bikeG = bikeGeom();
  const bikes = [];
  for (let i = 0; i < D.bikes.length; i += 3) { const x = D.bikes[i] / 10, z = -D.bikes[i + 1] / 10, a = -D.bikes[i + 2] / 100; const n = 2 + Math.floor(hash(i) * 5); for (let k = 0; k < n; k++) { const off = (k - n / 2) * 0.75; bikes.push([x - Math.sin(a) * off, z + Math.cos(a) * off, a + Math.PI / 2, hash(i * 9 + k)]); } }
  const bkm = inst(bikeG, new THREE.MeshLambertMaterial({ vertexColors: true }), bikes.length, false);
  const bc = ['#c0392b', '#2c3e50', '#16a085', '#e67e22', '#8e44ad', '#7f8c8d', '#2980b9', '#111111'].map(COL);
  bikes.forEach(([x, z, a, h], i) => { setInst(bkm, i, x, 0, z, -a, 1); bkm.setColorAt(i, bc[Math.floor(h * bc.length)]); });
  new ProxInst(bkm, 320);
  // flags
  const fc = document.createElement('canvas'); fc.width = 190; fc.height = 100; const fx = fc.getContext('2d');
  for (let i = 0; i < 13; i++) { fx.fillStyle = i % 2 ? '#ffffff' : '#b22234'; fx.fillRect(0, i * 100 / 13, 190, 100 / 13 + 1); }
  fx.fillStyle = '#3c3b6e'; fx.fillRect(0, 0, 76, 54); fx.fillStyle = '#fff'; for (let r = 0; r < 9; r++) for (let c = 0; c < (r % 2 ? 5 : 6); c++) { fx.beginPath(); fx.arc(6 + c * 12.6 + (r % 2 ? 6.3 : 0), 4 + r * 5.6, 1.3, 0, TAU); fx.fill(); }
  const flagMat = new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(fc), side: THREE.DoubleSide });
  flagMat.map.colorSpace = THREE.SRGBColorSpace;
  flagMat.onBeforeCompile = sh => { sh.uniforms.uT = U.time; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n float k = (position.x + 1.0) / 2.0; transformed.z += sin(position.x * 3.0 - uT * 5.0) * 0.18 * k; transformed.y += sin(position.x*2.0 - uT*4.0)*0.05*k;'); };
  for (let i = 0; i < D.flags.length; i += 2) {
    const x = D.flags[i] / 10, z = -D.flags[i + 1] / 10;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 12, 6), new THREE.MeshLambertMaterial({ color: 0xd9d9d9 })); p.position.set(x, 6, z); scene.add(p);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.05, 12, 2).translate(1, 0, 0), flagMat); f.position.set(x + 0.08, 11.2, z); f.rotation.y = 0.6; scene.add(f);
  }
  // fountains
  for (let i = 0; i < D.fount.length; i += 2) { const x = D.fount[i] / 10, z = -D.fount[i + 1] / 10; const g = mergeGeoms([cyl(2.2, 2.3, 0.6, 20, 0, 0.3, 0, '#c9c0ae'), cyl(0.3, 0.4, 1.4, 8, 0, 0.7, 0, '#c9c0ae')], true); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.position.set(x, 0, z); m.castShadow = true; scene.add(m); const w = new THREE.Mesh(new THREE.CircleGeometry(2.0, 20).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x5aa0c8, shininess: 100 })); w.position.set(x, 0.55, z); scene.add(w); }
}
function bikeGeom() {
  const wheel = r => new THREE.TorusGeometry(0.33, 0.035, 4, 10);
  const parts = [G(wheel(), -0.52, 0.36, 0, '#1a1a1a'), G(wheel(), 0.52, 0.36, 0, '#1a1a1a'),
  G(new THREE.BoxGeometry(1.0, 0.05, 0.05), 0, 0.62, 0, '#ffffff', 0, 0, 0.0), G(new THREE.BoxGeometry(0.6, 0.05, 0.05), -0.25, 0.48, 0, '#ffffff', 0, 0, 0.9), G(new THREE.BoxGeometry(0.62, 0.05, 0.05), 0.3, 0.5, 0, '#ffffff', 0, 0, -1.0),
  box(0.26, 0.05, 0.1, -0.18, 0.86, 0, '#222'), G(new THREE.BoxGeometry(0.05, 0.3, 0.05), -0.2, 0.72, 0, '#ffffff'), box(0.05, 0.05, 0.5, 0.48, 0.92, 0, '#222'), G(new THREE.BoxGeometry(0.05, 0.4, 0.05), 0.5, 0.72, 0, '#ffffff', 0, 0, 0.25)];
  return mergeGeoms(parts, true);
}

// ---------------------------------------------------------------- landmarks
const LM = {}; // name -> {x,z,...}
const bronze = () => new THREE.MeshLambertMaterial({ color: 0x5d6b4e });
function person(scale, pose, col) {
  // stylised statue figure: robed, arms out
  const g = [];
  g.push(G(new THREE.CylinderGeometry(0.28, 0.5, 1.6, 10), 0, 0.8, 0, col));
  g.push(G(new THREE.CylinderGeometry(0.22, 0.3, 0.6, 10), 0, 1.85, 0, col));
  g.push(sph(0.18, 0, 2.32, 0, col));
  if (pose === 'open') { g.push(G(new THREE.BoxGeometry(0.85, 0.12, 0.14), 0.55, 2.0, 0.05, col, 0, 0, 0.45)); g.push(G(new THREE.BoxGeometry(0.85, 0.12, 0.14), -0.55, 2.0, 0.05, col, 0, 0, -0.45)); }
  else { g.push(G(new THREE.BoxGeometry(0.14, 0.75, 0.14), 0.32, 1.7, 0, col, 0, 0, 0.12)); g.push(G(new THREE.BoxGeometry(0.14, 0.75, 0.14), -0.32, 1.7, 0, col, 0, 0, -0.12)); }
  const m = mergeGeoms(g, true); m.scale(scale, scale, scale); return m;
}
function buildLandmarks() {
  // ---- Alma Mater
  const am = D.art.find(a => a[0] === 'Alma Mater');
  if (am) {
    const x = am[1] / 10, z = -am[2] / 10; const grp = new THREE.Group();
    const ped = mergeGeoms([box(5.4, 1.1, 3.4, 0, 0.55, 0, '#b9b2a4'), box(4.6, 0.9, 2.6, 0, 1.55, 0, '#c8c1b3')], true);
    grp.add(new THREE.Mesh(ped, new THREE.MeshLambertMaterial({ vertexColors: true })));
    const br = bronze();
    const chair = mergeGeoms([box(2.6, 1.2, 1.0, 0, 2.6, -0.7, '#5d6b4e'), box(2.8, 2.2, 0.3, 0, 3.1, -1.1, '#5d6b4e')], true);
    grp.add(new THREE.Mesh(chair, new THREE.MeshLambertMaterial({ vertexColors: true })));
    const main = new THREE.Mesh(person(1.25, 'open', '#61704f'), new THREE.MeshLambertMaterial({ vertexColors: true })); main.position.set(0, 2.0, 0.1); grp.add(main);
    const l1 = new THREE.Mesh(person(0.95, 'down', '#55634a'), new THREE.MeshLambertMaterial({ vertexColors: true })); l1.position.set(-1.2, 2.0, -0.9); grp.add(l1);
    const l2 = l1.clone(); l2.position.x = 1.2; grp.add(l2);
    grp.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // faces north toward Green Street
    grp.position.set(x, 0, z); grp.rotation.y = Math.PI; scene.add(grp);
    LM.alma = { x, z, r: 3.5 };
  }
  // ---- Hallene Gateway
  const hg = D.art.find(a => a[0] === 'Hallene Gateway');
  if (hg) {
    const x = hg[1] / 10, z = -hg[2] / 10, ang = -(hg[6] || 0) / 100;
    const sand = '#c8a77c';
    const parts = [box(1.3, 6.2, 1.4, -2.4, 3.1, 0, sand), box(1.3, 6.2, 1.4, 2.4, 3.1, 0, sand), box(6.6, 1.6, 1.6, 0, 6.9, 0, sand), box(7.2, 0.4, 1.8, 0, 7.9, 0, '#bb9a70'), box(1.6, 0.5, 1.7, -2.4, 0.25, 0, '#b8966b'), box(1.6, 0.5, 1.7, 2.4, 0.25, 0, '#b8966b')];
    // arch
    for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8; parts.push(box(0.7, 0.7, 1.35, Math.cos(a) * 1.85, 5.2 + Math.sin(a) * 0.95, 0, sand)); }
    const m = new THREE.Mesh(mergeGeoms(parts, true), snowify(new THREE.MeshLambertMaterial({ vertexColors: true }), 1)); m.castShadow = m.receiveShadow = true;
    m.position.set(x, 0, z); m.rotation.y = ang; scene.add(m);
    // motto plate
    const c = document.createElement('canvas'); c.width = 512; c.height = 96; const t = c.getContext('2d'); t.fillStyle = '#c8a77c'; t.fillRect(0, 0, 512, 96); t.fillStyle = '#6d5236'; t.font = '600 38px Montserrat, sans-serif'; t.textAlign = 'center'; t.textBaseline = 'middle'; t.fillText('LEARNING AND LABOR', 256, 50);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    for (const sgn of [1, -1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.0), new THREE.MeshLambertMaterial({ map: tx })); pl.position.set(x + Math.sin(ang) * 0.82 * sgn * 1, 6.9, z + Math.cos(ang) * 0.82 * sgn); pl.rotation.y = ang + (sgn > 0 ? 0 : Math.PI); scene.add(pl); }
    LM.hallene = { x, z, r: 4 };
  }
  // ---- Grainger Bob + other public art
  const artG = mergeGeoms([box(1.2, 1.0, 1.2, 0, 0.5, 0, '#b5ad9e'), G(new THREE.TorusKnotGeometry(0.45, 0.13, 40, 6), 0, 1.9, 0, '#6a6f5a')], true);
  const art = D.art.filter(a => a[0] && a[0] !== 'Alma Mater' && a[0] !== 'Hallene Gateway' && a[4] !== 'monument');
  const am2 = inst(artG, new THREE.MeshLambertMaterial({ vertexColors: true }), art.length);
  LM.art = art.map((a, i) => { const x = a[1] / 10, z = -a[2] / 10; setInst(am2, i, x, 0, z, hash(i) * TAU, 1); return { name: a[0], artist: a[3], kind: a[4], year: a[5], x, z }; });
  // ---- Altgeld chime tower (from building part)
  const ch = (W.landmarks['Senior Memorial Chime'] || [])[0];
  if (ch) LM.tower = { x: ch.cx, z: ch.cz, top: ch.wallTop - 1.2, B: ch };
  else { const al = (W.landmarks['Altgeld Hall'] || [])[0]; if (al) LM.tower = { x: al.cx, z: al.cz, top: al.h + 6, B: al }; }
  if (LM.tower) {
    // bell openings: dark slots on the belfry
    const B = LM.tower.B, o = obb(B.rings[0]);
    if (o) { const y = B.wallTop - 3.2; const g = []; for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = o.ux * sx + o.vx * sz, nz = o.uz * sx + o.vz * sz; const d = (sx ? o.a : o.b) + 0.03; for (const off of [-0.9, 0.9]) { const tx2 = -nz, tz2 = nx; const bg = new THREE.BoxGeometry(0.8, 3.2, 0.1); bg.rotateY(Math.atan2(nx, nz)); bg.translate(o.cx + nx * d + tx2 * off, y, o.cz + nz * d + tz2 * off); bg.userData.color = COL('#1d1a18'); g.push(bg); } } const sm = new THREE.Mesh(mergeGeoms(g, true), new THREE.MeshLambertMaterial({ vertexColors: true })); scene.add(sm); LM.tower.slots = sm; }
  }
  // ---- Illini Union cupola
  const un = (W.landmarks['Illini Union'] || []).filter(b => b.part).sort((a, b) => b.area - a.area)[0] || (W.landmarks['Illini Union'] || [])[0];
  if (un) {
    const y = (un.roofTop || un.h) - 0.6, o = obb(un.rings[0]);
    const cx = o ? o.cx : un.cx, cz = o ? o.cz : un.cz;
    const g = mergeGeoms([box(4.2, 1.2, 4.2, 0, 0.6, 0, '#f1ede4'), cyl(1.6, 1.8, 3.4, 8, 0, 2.9, 0, '#f4f1ea'), cyl(1.9, 1.9, 0.35, 8, 0, 4.7, 0, '#e6e1d6'), G(new THREE.SphereGeometry(1.5, 12, 6, 0, TAU, 0, Math.PI / 2), 0, 4.85, 0, '#a7b9ab'), cyl(0.06, 0.12, 2.6, 6, 0, 7.3, 0, '#c9b37a')], true);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.position.set(cx, y, cz); m.castShadow = true; scene.add(m);
    // clock faces
    LM.union = { x: un.cx, z: un.cz };
  }
  // ---- classical porticos at both ends of the Main Quad
  const quadA = W.areas.find(a => a.name === 'Main Quad');
  LM.portico = [];
  if (quadA) {
    const [qx, qz] = ringCentroid(quadA.rings[0]);
    for (const [nm, o] of [['Foellinger Auditorium', { cols: 6, maxW: 20 }], ['Illini Union', { cols: 6, maxW: 22, h: 10.5 }]]) { const b = (W.landmarks[nm] || []).find(b => !b.part); try { LM.portico.push(nm + ':' + (b ? addPortico(b, qx, qz, o) : 'nobuilding')); } catch (e) { LM.portico.push(nm + ':ERR ' + e.message); } }
  }
  // ---- Memorial Stadium (stands + colonnades around Zuppke Field)
  const zf = W.areas.find(a => a.name === 'Zuppke Field');
  if (zf) buildStadium(zf.rings[0]);
  // ---- Morrow Plots corn
  const mp = W.areas.find(a => a.name === 'Morrow Plots');
  if (mp) buildCorn(mp.rings[0]);
}
function facadesOf(r) {
  // merge nearly collinear consecutive edges into straight facades
  const n = r.length / 2, E = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, x1 = r[2 * i], z1 = r[2 * i + 1], x2 = r[2 * j], z2 = r[2 * j + 1], L = Math.hypot(x2 - x1, z2 - z1); if (L > 0.05) E.push({ x1, z1, x2, z2, L, a: Math.atan2(z2 - z1, x2 - x1) }); }
  const F = []; let cur = null;
  for (const e of E) { if (cur && Math.abs(Math.atan2(Math.sin(e.a - cur.a), Math.cos(e.a - cur.a))) < 0.2) { cur.x2 = e.x2; cur.z2 = e.z2; cur.L += e.L; } else { if (cur) F.push(cur); cur = { ...e }; } }
  if (cur) F.push(cur);
  if (F.length > 1) { const a = F[0], b = F[F.length - 1]; if (Math.abs(Math.atan2(Math.sin(a.a - b.a), Math.cos(a.a - b.a))) < 0.2) { a.x1 = b.x1; a.z1 = b.z1; a.L += b.L; F.pop(); } }
  return F.map(f => { const L = Math.hypot(f.x2 - f.x1, f.z2 - f.z1) || 1, ux = (f.x2 - f.x1) / L, uz = (f.z2 - f.z1) / L; return { L, ux, uz, nx: -uz, nz: ux, mx: (f.x1 + f.x2) / 2, mz: (f.z1 + f.z2) / 2 }; });
}
function addPortico(B, tx, tz, o = {}) {
  let best = null;
  for (const f of facadesOf(B.rings[0])) {
    if (f.L < 9) continue; const dx = tx - f.mx, dz = tz - f.mz, dl = Math.hypot(dx, dz) || 1, sc = (f.nx * dx + f.nz * dz) / dl + Math.min(f.L, 30) / 120;
    if (!best || sc > best.sc) best = { ...f, sc };
  }
  if (!best) return 'nofacade';
  const w = Math.min(best.L * 0.8, o.maxW || 20), H = Math.min(o.h || 11, (B.wallTop || B.h) * 0.8), D = 4.6, white = '#efebe2', N = o.cols || 6;
  const parts = [box(w + 2, 0.5, D + 2.6, 0, 0.25, (D + 2.6) / 2, '#d9d2c3'), box(w + 1.2, 0.5, D + 1.8, 0, 0.75, (D + 1.8) / 2, '#e1dbcd'), box(w + 0.6, 0.5, D + 1.0, 0, 1.25, (D + 1.0) / 2, '#e7e1d4')];
  for (let i = 0; i < N; i++) { const x = -w / 2 + 0.9 + (w - 1.8) * i / (N - 1); parts.push(cyl(0.42, 0.48, H - 1.5, 12, x, 1.5 + (H - 1.5) / 2, D - 0.6, white), box(1.2, 0.3, 1.2, x, 1.65, D - 0.6, white), box(1.15, 0.35, 1.15, x, H - 0.1, D - 0.6, white)); }
  parts.push(box(w + 0.4, 1.3, D + 0.2, 0, H + 0.55, D / 2, white), box(w + 0.8, 0.25, D + 0.5, 0, H + 1.3, D / 2, '#e6e0d2'));
  const sh = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.4, 0), new THREE.Vector2(w / 2 + 0.4, 0), new THREE.Vector2(0, Math.min(3.4, w * 0.16))]);
  const ped = new THREE.ExtrudeGeometry(sh, { depth: D + 0.4, bevelEnabled: false }); ped.translate(0, H + 1.42, -0.2); ped.userData.color = COL(white); parts.push(ped);
  const g = mergeGeoms(parts, true);
  const m = new THREE.Mesh(g, snowify(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.8)); m.castShadow = m.receiveShadow = true;
  m.position.set(best.mx, 0, best.mz); m.rotation.y = Math.atan2(best.nx, best.nz); scene.add(m);
  return 'ok ' + best.L.toFixed(1) + ' ' + best.nx.toFixed(2) + ',' + best.nz.toFixed(2);
  // let people walk up the steps but not through the columns' podium edges (keep it open)
}
function buildStadium(r) {
  const o = obb(r); if (!o) return; const { cx, cz, ux, uz, vx, vz, a, b } = o;
  const P = [], N = [], C = [];
  const seatA = COL('#8d8f92'), seatB = COL('#e8692a'), back = COL('#c9bea8'), col = COL('#dcd3c0');
  const quad = (p1, p2, p3, p4, c, hint) => { pushTri(P, N, C, c, ...p1, ...p2, ...p3, hint[0], hint[1], hint[2]); pushTri(P, N, C, c, ...p1, ...p3, ...p4, hint[0], hint[1], hint[2]); };
  const W2 = (p, q, y) => [cx + ux * p + vx * q, y, cz + uz * p + vz * q];
  const columns = [];
  // side stands (both long sides)
  for (const s of [1, -1]) {
    const q0 = s * (b + 7), q1 = s * (b + 48), L = a + 16, rows = 22;
    for (let k = 0; k < rows; k++) { // stepped seating
      const qa = lerp(q0, q1, k / rows), qb = lerp(q0, q1, (k + 1) / rows), ya = 1.2 + k * 1.15, yb = ya + 1.15;
      const cc = (Math.floor(k / 4) % 2 === 0) ? seatA : seatB;
      quad(W2(-L, qa, ya), W2(L, qa, ya), W2(L, qb, ya), W2(-L, qb, ya), cc, [0, 1, 0]);
      quad(W2(-L, qb, ya), W2(L, qb, ya), W2(L, qb, yb), W2(-L, qb, yb), cc, [-vx * s, 0, -vz * s]);
    }
    const yt = 1.2 + rows * 1.15;
    quad(W2(-L, q0, 0), W2(L, q0, 0), W2(L, q0, 1.2), W2(-L, q0, 1.2), back, [-vx * s, 0, -vz * s]);
    quad(W2(-L, q1, 0), W2(L, q1, 0), W2(L, q1, yt + 3), W2(-L, q1, yt + 3), back, [vx * s, 0, vz * s]);
    quad(W2(-L, q1 - s * 2, yt + 3), W2(L, q1 - s * 2, yt + 3), W2(L, q1, yt + 3), W2(-L, q1, yt + 3), back, [0, 1, 0]);
    for (const e of [-1, 1]) { // end caps
      const p = e * L; const pts = [W2(p, q0, 0), W2(p, q1, 0), W2(p, q1, yt + 3), W2(p, q0, 1.2)];
      quad(pts[0], pts[1], pts[2], pts[3], back, [ux * e, 0, uz * e]);
    }
    for (let p = -L + 3; p <= L - 3; p += 4.2) { const [x, , z] = W2(p, q1 + s * 2.2, 0); columns.push([x, z]); }
  }
  // north end stands
  const northSign = (-uz) > 0 ? 1 : -1; // u axis pointing north?
  {
    const p0 = northSign * (a + 9), p1 = northSign * (a + 34), Wd = b + 7, rows = 14;
    for (let k = 0; k < rows; k++) {
      const pa = lerp(p0, p1, k / rows), pb = lerp(p0, p1, (k + 1) / rows), ya = 1.2 + k * 1.1, yb = ya + 1.1;
      const cc = (Math.floor(k / 4) % 2 === 0) ? seatA : seatB;
      quad(W2(pa, -Wd, ya), W2(pa, Wd, ya), W2(pb, Wd, ya), W2(pb, -Wd, ya), cc, [0, 1, 0]);
      quad(W2(pb, -Wd, ya), W2(pb, Wd, ya), W2(pb, Wd, yb), W2(pb, -Wd, yb), cc, [-ux * northSign, 0, -uz * northSign]);
    }
    const yt = 1.2 + rows * 1.1;
    quad(W2(p1, -Wd, 0), W2(p1, Wd, 0), W2(p1, Wd, yt), W2(p1, -Wd, yt), back, [ux * northSign, 0, uz * northSign]);
  }
  // scoreboard at the south end
  { const ps = -northSign * (a + 22); const [x, , z] = W2(ps, 0, 0); const g = mergeGeoms([box(26, 9, 1.2, 0, 14, 0, '#1b2330'), box(1.2, 10, 1.2, -9, 5, 0, '#666'), box(1.2, 10, 1.2, 9, 5, 0, '#666'), box(26.4, 1.4, 1.4, 0, 19.2, 0, '#e8692a')], true); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.position.set(x, 0, z); m.rotation.y = Math.atan2(ux, uz) + Math.PI / 2; m.castShadow = true; scene.add(m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const m = new THREE.Mesh(g, snowify(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.8)); m.castShadow = m.receiveShadow = true; scene.add(m);
  const cm = inst(new THREE.CylinderGeometry(0.55, 0.65, 1, 10).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xe3dccb }), columns.length);
  columns.forEach(([x, z], i) => setInst(cm, i, x, 0, z, 0, 1, 30, 1));
  // collision ring for stands: add as pseudo-building segments
  const segs = Array.from(W.segs);
  for (const s of [1, -1]) { const L = a + 16; const c4 = [W2(-L, s * (b + 7), 0), W2(L, s * (b + 7), 0), W2(L, s * (b + 50), 0), W2(-L, s * (b + 50), 0)]; for (let i = 0; i < 4; i++) { const p = c4[i], q = c4[(i + 1) % 4]; segs.push(p[0], p[2], q[0], q[2], -1); } }
  addSegs(segs);
  LM.stadium = { x: cx, z: cz };
}
function addSegs(segs) {
  const old = W.segs.length / 5; W.segs = new Float32Array(segs);
  for (let s = old; s < segs.length / 5; s++) { const x1 = W.segs[s * 5], z1 = W.segs[s * 5 + 1], x2 = W.segs[s * 5 + 2], z2 = W.segs[s * 5 + 3]; for (let i = Math.floor(Math.min(x1, x2) / GCELL); i <= Math.floor(Math.max(x1, x2) / GCELL); i++) for (let j = Math.floor(Math.min(z1, z2) / GCELL); j <= Math.floor(Math.max(z1, z2) / GCELL); j++) { const k = gkey(i, j); if (!W.segGrid.has(k)) W.segGrid.set(k, []); W.segGrid.get(k).push(s); } }
}
function buildCorn(r) {
  const o = obb(r); if (!o) return;
  const pts = [];
  for (let p = -o.a + 1; p < o.a - 1; p += 0.9) for (let q = -o.b + 1; q < o.b - 1; q += 0.8) { const x = o.cx + o.ux * p + o.vx * q, z = o.cz + o.uz * p + o.vz * q; if (pip(x, z, r)) pts.push([x, z]); }
  const g = mergeGeoms([G(new THREE.CylinderGeometry(0.03, 0.05, 1, 4).translate(0, 0.5, 0), 0, 0, 0, '#7a8a3a'), G(new THREE.ConeGeometry(0.28, 0.7, 4).translate(0, 0.35, 0), 0, 0.45, 0, '#6f9a3a'), G(new THREE.ConeGeometry(0.22, 0.5, 4).translate(0, 0.25, 0), 0, 0.75, 0, '#6f9a3a', 0, 0.8, 0)], true);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xffffff });
  const m = inst(g, mat, pts.length);
  PROPS.corn = { m, pts, mat };
  applySeasonCorn();
}
function applySeasonCorn() {
  const c = PROPS.corn; if (!c) return; const s = ENV.season;
  const hgt = { spring: 0.5, summer: 2.4, fall: 2.1, winter: 0 }[s];
  c.m.visible = hgt > 0; c.mat.color.set(s === 'fall' ? '#d8b56a' : '#ffffff');
  c.pts.forEach(([x, z], i) => setInst(c.m, i, x, 0, z, hash(i) * TAU, 1, hgt * (0.85 + hash(i * 3) * 0.3), 1));
  c.m.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- parked cars
const CAR_COLS = ['#c9ccd1', '#2b2f36', '#f2f2f0', '#7d1f22', '#1f3b63', '#5b6066', '#9aa0a6', '#3a5a40', '#b8862b', '#e7e3da'].map(COL);
function carGeom() {
  const wheel = (x, z) => G(new THREE.CylinderGeometry(0.33, 0.33, 0.25, 6), x, 0.33, z, '#111', 0, 0, Math.PI / 2);
  return mergeGeoms([box(1.8, 0.7, 4.3, 0, 0.55, 0, '#ffffff'), box(1.6, 0.55, 2.2, 0, 1.15, -0.2, '#ffffff'), box(1.62, 0.42, 2.0, 0, 1.13, -0.2, '#20252b'),
    wheel(0.85, 1.35), wheel(-0.85, 1.35), wheel(0.85, -1.35), wheel(-0.85, -1.35)], true);
}
function buildParked() {
  const spots = [];
  for (const a of W.areas) {
    if (a.kind !== 'parking') continue; const r = a.rings[0]; const o = obb(r); if (!o || o.a * o.b * 4 < 120) continue;
    for (let q = -o.b + 3; q < o.b - 2; q += 6.4) for (let p = -o.a + 2; p < o.a - 1; p += 2.7) {
      const x = o.cx + o.ux * p + o.vx * q, z = o.cz + o.uz * p + o.vz * q;
      if (!pip(x, z, r) || hash(Math.floor(x * 13 + z * 7)) > 0.62 || !freeSpot(x, z, 2)) continue;
      spots.push([x, z, Math.atan2(o.vx, o.vz) + (hash(Math.floor(z * 3)) < 0.5 ? 0 : Math.PI)]);
    }
    if (spots.length > 2400) break;
  }
  const m = inst(carGeom(), new THREE.MeshLambertMaterial({ vertexColors: true }), spots.length, false);
  spots.forEach(([x, z, a], i) => { setInst(m, i, x, 0, z, a, 1); m.setColorAt(i, CAR_COLS[Math.floor(hash(i * 5) * CAR_COLS.length)]); });
  m.material = snowify(m.material, 1);
  new ProxInst(m, Q.dd * 0.45);
}
