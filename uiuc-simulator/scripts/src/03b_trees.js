// ===================================================================== trees (v3): procedural branching archetypes, leaf-card crowns, two LODs, placed from USGS LiDAR crowns
function chainOBC(mat, fn, key) {
  const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); fn(sh); };
  mat.customProgramCacheKey = () => pk.call(mat) + key;
  return mat;
}
U.cam = { value: new THREE.Vector2() }; U.lodR = { value: 120 }; U.farR = { value: 3000 }; U.blossom = { value: 0 }; U.grow = { value: 1 };
// seeded random for geometry
function mkRng(s) { let x = s >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const _up = V3(0, 1, 0);
function randPerp(d, rng) { const a = Math.abs(d.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0); const u = V3().crossVectors(d, a).normalize(), v = V3().crossVectors(d, u); const t = rng() * TAU; return u.multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)); }
class GeoBuf {
  constructor() { this.P = []; this.N = []; this.UV = []; this.C = []; }
  // tapered tube along pts with radii, parallel-transported frames
  tube(pts, rad, sides, vlen) {
    const n = pts.length; let t = V3(), nrm = null, bin = V3(); const rings = []; let acc = 0;
    for (let i = 0; i < n; i++) {
      const tn = i < n - 1 ? V3().subVectors(pts[i + 1], pts[i]) : V3().subVectors(pts[i], pts[i - 1]); tn.normalize();
      if (!nrm) { nrm = Math.abs(tn.y) < 0.95 ? V3().crossVectors(tn, _up).normalize() : V3(1, 0, 0); }
      else { const ax = V3().crossVectors(t, tn); if (ax.lengthSq() > 1e-8) { ax.normalize(); const ang = Math.acos(clamp(t.dot(tn), -1, 1)); nrm.applyAxisAngle(ax, ang); } }
      t.copy(tn); bin.crossVectors(t, nrm).normalize();
      if (i) acc += pts[i].distanceTo(pts[i - 1]);
      const ring = [];
      for (let s = 0; s <= sides; s++) { const a = s / sides * TAU, c = Math.cos(a), si = Math.sin(a); const dir = V3().copy(nrm).multiplyScalar(c).addScaledVector(bin, si); ring.push([V3().copy(pts[i]).addScaledVector(dir, rad[i]), dir, s / sides * Math.max(1, Math.round(rad[i] * TAU / 0.5)), acc / vlen]); }
      rings.push(ring);
    }
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) {
      const a = rings[i][s], b = rings[i][s + 1], c = rings[i + 1][s + 1], d = rings[i + 1][s];
      for (const v of [a, b, c, a, c, d]) { this.P.push(v[0].x, v[0].y, v[0].z); this.N.push(v[1].x, v[1].y, v[1].z); this.UV.push(v[2], v[3]); }
    }
  }
  // leaf card: centre c, size s, atlas tile (tx, ty), spherical normal from crown centre o
  card(c, s, tile, o, rng, shade, upBias = 0.35) {
    const n = V3(rng() - 0.5, rng() - 0.5 + upBias, rng() - 0.5).normalize();
    const a = randPerp(n, rng).multiplyScalar(s / 2), b = V3().crossVectors(n, a).normalize().multiplyScalar(s / 2);
    const sn = V3().subVectors(c, o).normalize().lerp(_up, 0.3).normalize();
    const u0 = tile[0] * 0.5, v0 = 0.5 - tile[1] * 0.5;
    const q = [[-1, -1, u0, v0], [1, -1, u0 + 0.5, v0], [1, 1, u0 + 0.5, v0 + 0.5], [-1, 1, u0, v0 + 0.5]];
    for (const k of [0, 1, 2, 0, 2, 3]) { const [x, y, u, v] = q[k]; this.P.push(c.x + a.x * x + b.x * y, c.y + a.y * x + b.y * y, c.z + a.z * x + b.z * y); this.N.push(sn.x, sn.y, sn.z); this.UV.push(u, v); this.C.push(shade, shade, shade); }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.UV, 2));
    if (this.C.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.computeBoundingSphere(); return g;
  }
}
// grow a branching skeleton. kind: 0 round (maple/oak), 1 vase (elm), 2 conifer (spruce), 3 small ornamental
function growTree(kind, seed) {
  const rng = mkRng(seed * 7919 + 13); const br = [], tips = [];
  const P = [{ H: 13, th: 0.34, limbs: 4, ang: 0.72, grav: 0.05, ratio: [0.62, 0.55, 0.5], kids: [4, 3, 3], rad: 0.03 },
    { H: 17, th: 0.3, limbs: 4, ang: 0.42, grav: 0.1, ratio: [0.72, 0.5, 0.45], kids: [4, 3, 3], rad: 0.026 },
    null,
    { H: 6.5, th: 0.22, limbs: 5, ang: 0.85, grav: 0.02, ratio: [0.6, 0.55, 0.5], kids: [4, 3, 2], rad: 0.035 }][kind];
  if (kind === 2) { // conifer: straight leader + drooping whorls
    const H = 15, pts = [], rad = []; for (let i = 0; i <= 6; i++) { pts.push(V3((rng() - 0.5) * 0.1, H * i / 6, (rng() - 0.5) * 0.1)); rad.push(0.32 * (1 - i / 6 * 0.92)); }
    br.push({ pts, rad, d: 0 });
    for (let y = 1.6; y < H - 0.6; y += 0.75 + rng() * 0.3) {
      const k = 5 + Math.floor(rng() * 3), L = (H - y) * 0.36 + 0.5, off = rng() * TAU;
      for (let j = 0; j < k; j++) {
        const a = off + j / k * TAU + (rng() - 0.5) * 0.4, dir = V3(Math.cos(a), 0.15 - (y / H) * 0.1, Math.sin(a)).normalize();
        const p0 = V3(0, y, 0), p1 = V3().copy(p0).addScaledVector(dir, L * 0.5), p2 = V3().copy(p0).addScaledVector(dir, L); p1.y -= L * 0.06; p2.y -= L * 0.16 - (H - y) * 0.01;
        br.push({ pts: [p0, p1, p2], rad: [0.05, 0.03, 0.012], d: 2 });
        for (let t = 0.35; t <= 1.01; t += 0.33) tips.push({ p: V3().lerpVectors(p0, p2, t).add(V3(0, 0.12, 0)), s: 1.5 + L * 0.28 * (1.2 - t * 0.5) });
      }
    }
    tips.push({ p: V3(0, H - 0.4, 0), s: 1.6 }); tips.push({ p: V3(0, H - 1.2, 0), s: 2.0 });
    return { br, tips, H, kind };
  }
  const H = P.H;
  function grow(p, dir, len, r0, depth) {
    const nseg = [6, 5, 4, 3][depth], pts = [p.clone()], rad = [r0]; let d = dir.clone(), q = p.clone();
    for (let k = 1; k <= nseg; k++) {
      const jj = depth ? 0.35 : 0.1; d.add(V3((rng() - 0.5) * jj, (rng() - 0.5) * 0.25 * jj + P.grav * (depth ? 1 : 3), (rng() - 0.5) * jj)).normalize();
      if (depth >= 2) d.y -= 0.03 * k; d.normalize();
      q = q.clone().addScaledVector(d, len / nseg); pts.push(q); rad.push(r0 * (1 - k / nseg * (depth === 3 ? 0.85 : 0.6)));
    }
    br.push({ pts, rad, d: depth });
    if (depth === 3 || (depth === 2 && kind === 3)) { tips.push({ p: q.clone(), s: kind === 3 ? 1.4 : 1.9 }); tips.push({ p: pts[Math.floor(nseg / 2)].clone(), s: kind === 3 ? 1.2 : 1.6 }); if (depth === 2) return; }
    if (depth >= 3) return;
    const nk = depth === 0 ? P.limbs : P.kids[depth];
    for (let c = 0; c < nk; c++) {
      const t = depth === 0 ? 1 : 0.38 + (c + rng()) / nk * 0.6;
      const idx = Math.min(nseg, Math.round(t * nseg)), at = pts[idx];
      const az = (c / nk + rng() * 0.25) * TAU;
      const spread = depth === 0 ? P.ang * (0.8 + rng() * 0.4) : 0.65 + rng() * 0.4;
      let nd;
      if (depth === 0) nd = V3(Math.cos(az) * Math.sin(spread), Math.cos(spread), Math.sin(az) * Math.sin(spread)).normalize();
      else { const pd = V3().subVectors(pts[Math.min(nseg, idx + 1)] || at, pts[Math.max(0, idx - 1)]).normalize(); nd = pd.clone().multiplyScalar(Math.cos(spread)).addScaledVector(randPerp(pd, rng), Math.sin(spread)).normalize(); nd.y = Math.max(nd.y, -0.2); nd.normalize(); }
      grow(at, nd, len * P.ratio[depth] * (0.85 + rng() * 0.3) * (depth === 0 ? 1.15 : 1), rad[idx] * (depth === 0 ? 0.62 : 0.6), depth + 1);
    }
  }
  const trunkLen = H * P.th;
  grow(V3(0, 0, 0), V3((rng() - 0.5) * 0.06, 1, (rng() - 0.5) * 0.06).normalize(), trunkLen, H * P.rad, 0);
  // normalise the crown: crown radius ~= 0.42 H for round trees
  return { br, tips, H, kind };
}
function buildArchetype(kind, seed) {
  const T = growTree(kind, seed);
  // crown centre/extent from tips
  const o = V3(); for (const t of T.tips) o.add(t.p); o.divideScalar(T.tips.length || 1);
  let R = 0, top = 0; for (const t of T.tips) { R = Math.max(R, Math.hypot(t.p.x, t.p.z) + t.s * 0.4); top = Math.max(top, t.p.y + t.s * 0.4); }
  const rng = mkRng(seed * 31 + 5);
  const tile = kind === 2 ? [0, 1] : kind === 3 ? [1, 0] : [0, 0];
  const w0 = new GeoBuf(), w1 = new GeoBuf(), l0 = new GeoBuf(), l1 = new GeoBuf();
  for (const b of T.br) {
    const sides = [7, 5, 4, 3][b.d];
    w0.tube(b.pts, b.rad, sides, 1.6);
    if (b.d <= (kind === 2 ? 0 : 1)) { const keep = b.d === 0 ? b.pts.filter((_, i) => i % 2 === 0 || i === b.pts.length - 1) : [b.pts[0], b.pts[Math.floor(b.pts.length / 2)], b.pts[b.pts.length - 1]]; const kr = b.d === 0 ? b.rad.filter((_, i) => i % 2 === 0 || i === b.rad.length - 1) : [b.rad[0], b.rad[Math.floor(b.rad.length / 2)], b.rad[b.rad.length - 1]]; w1.tube(keep, kr, 4, 1.6); }
  }
  const nPer = kind === 2 ? 2 : 5;
  for (const t of T.tips) {
    const shade = (k) => 0.55 + 0.45 * clamp(V3().subVectors(k, o).length() / (R * 0.8), 0, 1);
    for (let j = 0; j < nPer; j++) { const c = V3().copy(t.p).add(V3((rng() - 0.5) * t.s * 0.8, (rng() - 0.3) * t.s * 0.6, (rng() - 0.5) * t.s * 0.8)); l0.card(c, t.s * (0.9 + rng() * 0.3), tile, o, rng, shade(c) * (0.85 + rng() * 0.15), kind === 2 ? 0.1 : 0.35); }
  }
  // far crown: fewer, bigger cards
  for (let i = 0; i < T.tips.length; i += kind === 2 ? 3 : 2) { const t = T.tips[i]; const c = V3().copy(t.p); l1.card(c, t.s * (kind === 2 ? 2.0 : 2.3), tile, o, rng, 0.55 + 0.45 * clamp(V3().subVectors(c, o).length() / (R * 0.8), 0, 1), kind === 2 ? 0.1 : 0.35); }
  return { kind, H: top, R: Math.max(1, R), wood: [w0.geo(), w1.geo()], leaf: [l0.geo(), l1.geo()] };
}
// winter: a procedural fine-twig silhouette replaces the leaf texture on deciduous crowns
function twigTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); const rng = mkRng(99);
  x.strokeStyle = '#fff'; x.lineCap = 'round';
  const br = (px, py, a, L, w, d) => { const ex = px + Math.cos(a) * L, ey = py + Math.sin(a) * L; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a + 0.2) * L * 0.5, py + Math.sin(a + 0.2) * L * 0.5, ex, ey); x.stroke(); if (d > 0) { const k = 2 + Math.floor(rng() * 2); for (let i = 0; i < k; i++) br(ex, ey, a + (rng() - 0.5) * 1.3, L * (0.6 + rng() * 0.15), w * 0.7, d - 1); } };
  for (const [ox, oy] of [[0, 0], [S / 2, 0], [0, S / 2], [S / 2, S / 2]]) for (let i = 0; i < 7; i++) br(ox + S / 4 + (rng() - 0.5) * 40, oy + S / 4 + (rng() - 0.5) * 40, rng() * TAU, 34 + rng() * 22, 3, 4);
  const t = new THREE.CanvasTexture(c); t.anisotropy = MAXANI; return t;
}
function treeMats(lod) {
  const bark = tex('bark_c', true), barkN = tex('bark_n');
  const wood = patchMat(new THREE.MeshStandardMaterial({ map: bark, normalMap: barkN, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.95, color: 0xd8ccbc }), { snow: 0.75, wet: false });
  const leafTex = tex('leaves');
  const leaf = patchMat(new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.72, alphaToCoverage: !!Q.post }), { snow: 0, wet: false });
  const leafC = patchMat(new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.8, alphaToCoverage: !!Q.post }), { snow: 0.55, wet: false });
  const lodGLSL = (isLeaf) => `#include <begin_vertex>
 { vec2 ip = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xz; float dd = distance(ip, uCam);
   ${lod === 0 ? 'if (dd > uLodR) transformed = vec3(0.);' : 'if (dd < uLodR || dd > uFarR) transformed = vec3(0.);'}
   ${isLeaf ? `float ph = ip.x * 0.37 + ip.y * 0.21; float hk = position.y * 0.012;
   transformed.x += (sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.3 + ph * 1.7) * 0.25) * hk * uWind;
   transformed.z += cos(uTime * 1.1 + ph) * 0.5 * hk * uWind;
   transformed += normal * sin(uTime * 5. + position.x * 2.1 + position.z * 1.7) * 0.025 * uWind;` : ''} }`;
  for (const [m, isLeaf] of [[wood, false], [leaf, true], [leafC, true]]) {
    chainOBC(m, sh => {
      Object.assign(sh.uniforms, { uCam: U.cam, uLodR: U.lodR, uFarR: U.farR, uWind: TREEWIND, uBlossom: U.blossom });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uCam; uniform float uLodR, uFarR, uWind, uTime;').replace('#include <begin_vertex>', lodGLSL(isLeaf));
      if (isLeaf) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif');
    }, 'tree' + lod + (isLeaf ? 'L' : 'W'));
  }
  return { wood, leaf, leafC };
}
const TREEWIND = { value: 1 };
function buildTrees() {
  const T = []; // [x, z, h, r, arch]
  const LT = D.ltrees || [];
  const grid = new Map(), gk = (x, z) => Math.floor(x / 6) * 100003 + Math.floor(z / 6);
  for (let i = 0; i < LT.length; i += 4) {
    const x = LT[i] / 10, z = -LT[i + 1] / 10, h = LT[i + 2] / 10, r = LT[i + 3] / 10;
    if (insideBuilding(x, z)) continue;
    T.push([x, z, h, r, i / 4]); const k = gk(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(T.length - 1);
  }
  // OSM-mapped trees the laser missed (young/small trees under 4.5 m)
  const near = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = grid.get(gk(x + a * 6, z + b * 6)); if (L) for (const j of L) if (Math.hypot(T[j][0] - x, T[j][1] - z) < 4) return true; } return false; };
  let osmAdd = 0;
  for (let i = 0; i < D.trees.length; i += 2) { const x = D.trees[i] / 10, z = -D.trees[i + 1] / 10; if (insideBuilding(x, z) || near(x, z)) continue; const hh = hash(i * 17 + 3); T.push([x, z, 4.5 + hh * 3.5, 1.8 + hh * 1.4, 100000 + i]); osmAdd++; }
  // archetypes: 0/1 round (two variants), 2 vase, 3 conifer, 4 ornamental
  const ARCH = [buildArchetype(0, 1), buildArchetype(0, 2), buildArchetype(1, 3), buildArchetype(2, 4), buildArchetype(3, 5)];
  const pickA = (h, r, s) => { const u = hash(s * 13 + 7); if (u < 0.12) return 3; if (h < 7.5) return u < 0.7 ? 4 : (u < 0.85 ? 0 : 1); if (h > 15 && r / h < 0.36 && u < 0.6) return 2; return u < 0.56 ? 0 : u < 0.9 ? 1 : 2; };
  const per = ARCH.map(() => []);
  T.forEach((t, i) => { const a = pickA(t[2], t[3], t[4]); t.push(a); per[a].push(i); });
  const M0 = treeMats(0), M1 = treeMats(1);
  const out = { arch: ARCH, T, per, near: [], far: [], M0, M1, osmAdd };
  const tile = 520, b = W.bounds;
  ARCH.forEach((A, ai) => {
    const ids = per[ai]; if (!ids.length) return;
    // near: one pool per archetype (proximity-instanced)
    const w = inst(A.wood[0], M0.wood, ids.length, true), l = inst(A.leaf[0], A.kind === 2 ? M0.leafC : M0.leaf, ids.length, true);
    l.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ids.length * 3).fill(1), 3);
    ids.forEach((ti, k) => { const t = T[ti], s = clamp(t[2] / A.H, 0.3, 3), sx = clamp(t[3] / A.R, s * 0.6, s * 1.5), ry = hash(t[4] * 3 + 1) * TAU; setInst(w, k, t[0], 0, t[1], ry, sx, s, sx); setInst(l, k, t[0], 0, t[1], ry, sx, s, sx); });
    out.near.push({ ai, w, l, ids });
    // far: tiled so frustum culling drops what is behind the camera
    const tiles = new Map();
    ids.forEach(ti => { const t = T[ti]; const k = Math.floor((t[0] - b.x0) / tile) + ',' + Math.floor((t[1] - b.z0) / tile); if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push(ti); });
    for (const tl of tiles.values()) {
      const fw = inst(A.wood[1], M1.wood, tl.length, false), fl = inst(A.leaf[1], A.kind === 2 ? M1.leafC : M1.leaf, tl.length, false);
      fl.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(tl.length * 3).fill(1), 3);
      tl.forEach((ti, k) => { const t = T[ti], s = clamp(t[2] / A.H, 0.3, 3), sx = clamp(t[3] / A.R, s * 0.6, s * 1.5), ry = hash(t[4] * 3 + 1) * TAU; setInst(fw, k, t[0], 0, t[1], ry, sx, s, sx); setInst(fl, k, t[0], 0, t[1], ry, sx, s, sx); });
      fw.computeBoundingSphere(); fl.computeBoundingSphere(); fw.receiveShadow = fl.receiveShadow = false;
      out.far.push({ ai, w: fw, l: fl, ids: tl });
    }
  });
  U.lodR.value = Q.treeNear; U.farR.value = Q.dd * (Q.post ? 1.0 : 0.6);
  PROPS.trees = out; PROPS.trees.pos = T.map(t => [t[0], t[1], hash(t[4])]);
  applySeasonTrees();
  const R = Q.treeNear + 45; out.px = []; for (const n of out.near) out.px.push(new ProxInst(n.w, R), new ProxInst(n.l, R));
  updateProx(true);
}
const FALL = ['#d4561e', '#e39a2a', '#c23a20', '#efc23c', '#b8682a', '#e8b33a', '#a8401c', '#d9a02a'].map(COL);
const TWIG = { tex: null };
function applySeasonTrees() {
  const t = PROPS.trees; if (!t) return; const s = ENV.season; const c = new THREE.Color();
  const winter = s === 'winter';
  if (!TWIG.tex) TWIG.tex = twigTexture();
  for (const M of [t.M0, t.M1]) { M.leaf.map = winter ? TWIG.tex : tex('leaves'); M.leaf.alphaTest = winter ? 0.5 : 0.42; M.leaf.needsUpdate = true; }
  U.blossom.value = s === 'spring' ? 1 : 0;
  const colorFor = (ti, ai) => {
    const T = t.T[ti], h = hash(T[4] * 5 + 11), h2 = hash(T[4] * 7 + 3);
    if (ai === 3) return c.setHSL(0.3 + h * 0.06, 0.38, 0.17 + h2 * 0.06);
    if (winter) return c.setRGB(0.42, 0.38, 0.34).multiplyScalar(0.8 + h * 0.3);
    if (s === 'spring') return ai === 4 && h < 0.6 ? c.setRGB(1, 1, 1) : c.setHSL(0.24 + h * 0.06, 0.55, 0.36 + h2 * 0.1);
    if (s === 'summer') return c.setHSL(0.25 + h * 0.07, 0.5, 0.22 + h2 * 0.08);
    return h2 < 0.15 ? c.setHSL(0.24, 0.45, 0.26) : c.copy(FALL[Math.floor(h * 997) % FALL.length]).offsetHSL(0, -0.05, (h2 - 0.5) * 0.08);
  };
  if (t.px) for (const x of t.px) x.restore();
  for (const set of [t.near, t.far]) for (const n of set) {
    n.ids.forEach((ti, k) => n.l.setColorAt(k, colorFor(ti, n.ai)));
    n.l.instanceColor.needsUpdate = true;
  }
  // blossom tile for ornamentals in spring (atlas tile 1,1 sits under tile 1,0)
  for (const set of [t.near, t.far]) for (const n of set) if (n.ai === 4) { const uv = n.l.geometry.attributes.uv; if (!uv.userData) uv.userData = {}; const sh = s === 'spring' ? -0.5 : 0; const prev = uv.userData.sh || 0; if (sh !== prev) { for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) + sh - prev); uv.needsUpdate = true; uv.userData.sh = sh; } }
  if (t.px) { for (const x of t.px) x.capture(); updateProx(true); }
}
envListeners.push(() => { U.cam.value.set(camera.position.x, camera.position.z); TREEWIND.value = 0.6 + ENV.rain * 0.8 + ENV.cloud * 0.4; });

// ---------------------------------------------------------------- grass blades: a camera-following field of tufts, masked to lawns by the ground map
function bladeTexture() { return tex('blades'); }
function buildGrass() {
  if (!Q.grass) return;
  const R = Q.grass, sp = 0.36, G = Math.ceil(2 * R / sp), span = G * sp;
  // tuft: three crossed quads
  const P = [], N = [], UV = [];
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * Math.PI, cx = Math.cos(a) * 0.26, cz = Math.sin(a) * 0.26, hgt = 0.42;
    const q = [[-cx, 0, -cz, 0, 0], [cx, 0, cz, 1, 0], [cx, hgt, cz, 1, 1], [-cx, hgt, -cz, 0, 1]];
    for (const i of [0, 1, 2, 0, 2, 3]) { const v = q[i]; P.push(v[0], v[1], v[2]); N.push(0, 1, 0); UV.push(v[3], v[4]); }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  const off = new Float32Array(G * G * 3); let k = 0; const rg = mkRng(42);
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { off[k++] = (i + rg()) * sp; off[k++] = (j + rg()) * sp; off[k++] = rg(); }
  g.setAttribute('ioff', new THREE.InstancedBufferAttribute(off, 3)); g.instanceCount = G * G;
  const mat = new THREE.MeshStandardMaterial({ map: bladeTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, color: 0x6e9f48, alphaToCoverage: !!Q.post });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uCam: U.cam, uSpan: { value: span }, uR: { value: R }, uGAO: GAO.tex, uGAOr: GAO.rect, uTime: U.time, uGrow: U.grow });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 ioff; uniform vec2 uCam; uniform float uSpan, uR, uTime, uGrow; uniform sampler2D uGAO; uniform vec4 uGAOr; varying float vGy; varying float vSh; varying float vTint;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 vec2 base = ioff.xy + floor((uCam - ioff.xy) / uSpan + 0.5) * uSpan;
 float dd = distance(base, uCam);
 vec4 ga = texture2D(uGAO, (base - uGAOr.xy) * uGAOr.zw);
 float kk = step(0.5, ga.b) * smoothstep(uR, uR * 0.5, dd) * uGrow * (0.6 + 0.7 * ioff.z);
 float ang = ioff.z * 37.0;
 vec3 tp = vec3(cos(ang) * transformed.x - sin(ang) * transformed.z, transformed.y * kk, sin(ang) * transformed.x + cos(ang) * transformed.z);
 tp.xz += vec2(sin(uTime * 1.9 + base.x * 0.31 + base.y * 0.17), cos(uTime * 1.6 + base.y * 0.27)) * 0.09 * transformed.y * kk;
 transformed = tp + vec3(base.x, 0.0, base.y);
 vGy = position.y / 0.42; vSh = ga.g; vTint = fract(ioff.z * 7.31);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGy; varying float vSh; varying float vTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.42, 1.08, vGy) * (1. - vSh * 0.25) * mix(vec3(1.), vec3(1.15, 1.04, 0.72), vTint * 0.5);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);');
  };
  mat.customProgramCacheKey = () => 'grass3';
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.renderOrder = 1; scene.add(m);
  PROPS.grass = { mesh: m, mat };
  applySeasonGrass();
}
function applySeasonGrass() {
  const G = PROPS.grass; if (!G) return; const s = ENV.season;
  G.mesh.visible = s !== 'winter';
  G.mat.color.set(SEASON_COL.grass[s] || '#74ab4c').multiplyScalar(0.92);
}
