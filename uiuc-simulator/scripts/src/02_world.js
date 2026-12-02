// ===================================================================== world: ground, buildings, roads
let D = null;            // raw data
const W = {              // processed world
  bld: [], segs: null, segGrid: new Map(), bGrid: new Map(), names: [], bounds: null,
  areas: [], pathNodes: [], pathEdges: [], pathAdj: [], roadNodes: [], roadEdges: [], roadAdj: [], landmarks: {}, pathSegGrid: new Map()
};
const GCELL = 16, BCELL = 40;
const gkey = (i, j) => i * 100003 + j;

// ---------------------------------------------------------------- procedural facades (v3: PBR, textured walls, reflective glass, parallax interiors)
// style ids: 0 brick sash (academic), 1 modern ribbon, 2 curtain glass, 3 house, 4 storefront + flats, 5 utility/garage, 6 plain trim
// wall material ids (fac.z = res + 2 * mtl): 0 brick, 1 stone, 2 concrete, 3 siding, 4 render
const STYLE_CW = [3.4, 1.6, 1.5, 3.4, 4.2, 5.0, 4];
const FAC = { glow: { value: 0 }, litRes: { value: 0.55 }, litOff: { value: 0.3 }, litShop: { value: 0.85 }, day: { value: 1 }, sky: { value: COL('#b8cbe0') } };
const FACADE_GLSL = `uniform float uGlow, uLitRes, uLitOff, uLitShop, uNight, uDay;
uniform sampler2D tBrC, tBrN, tStC, tStN, tCoC, tCoN;
varying vec2 vF; varying vec3 vFac; varying float vWY; varying vec3 vWN; varying vec3 vWP;
vec3 facEmit = vec3(0.); float facRough = 0.85, facMetal = 0., facAO = 1.; vec3 facN = vec3(0., 0., 1.);
float fh(vec2 p){ p = fract(p*vec2(234.34, 435.345)); p += dot(p, p+34.23); return fract(p.x*p.y); }
float fn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(fh(i),fh(i+vec2(1,0)),f.x), mix(fh(i+vec2(0,1)),fh(i+vec2(1,1)),f.x), f.y); }
float box2(vec2 q, vec2 lo, vec2 hi, vec2 fw){ vec2 a = smoothstep(lo-fw, lo+fw, q) * (1.-smoothstep(hi-fw, hi+fw, q)); return a.x*a.y; }
// parallax room behind a window: q01 = position in the window (0..1), vt = view ray in facade space (x along wall, y up, z out of wall)
vec3 room(vec2 q01, vec3 vt, vec2 sz, float seed, out float ceilK){
  float D = sz.x * (0.9 + 0.6 * fh(vec2(seed, 3.1)));
  vec3 d = vec3(vt.x / sz.x, vt.y / sz.y, max(-vt.z, 0.02) / D);
  vec3 p = vec3(q01, 0.);
  vec3 tt = (step(0., d) - p) / d;
  float t = min(min(tt.x, tt.y), tt.z);
  vec3 h = p + d * t; vec3 c; ceilK = 0.;
  float tone = fh(vec2(seed, 1.7));
  if (t == tt.z) { c = mix(vec3(0.74, 0.70, 0.62), vec3(0.62, 0.66, 0.70), tone); c *= 1. - 0.35 * step(0.25, h.x) * step(h.x, 0.62) * step(0.32, h.y) * step(h.y, 0.7) * step(0.5, fh(vec2(seed, 5.)));}
  else if (t == tt.x) c = mix(vec3(0.66, 0.63, 0.57), vec3(0.55, 0.58, 0.6), tone) * 0.85;
  else if (d.y < 0.) c = mix(vec3(0.30, 0.24, 0.19), vec3(0.33, 0.34, 0.37), fh(vec2(seed, 2.)));
  else { c = vec3(0.9); ceilK = 1.; }
  return c * mix(1., 0.5, clamp(h.z, 0., 1.));
}
void facadeColor(inout vec3 col){
  int s = int(vFac.x + 0.5);
  float mtl = floor(vFac.z * 0.5 + 0.01), res = mod(floor(vFac.z + 0.01), 2.);
  vec3 N = normalize(vWN), T = abs(N.y) > 0.9 ? vec3(1., 0., 0.) : normalize(vec3(N.z, 0., -N.x));
  vec2 p = vF;
  if (s == 6 && dot(p, p) < 1e-6) p = vec2(dot(vWP.xz, T.xz), vWP.y);
  float sd = floor(vFac.y + 0.5);
  vec3 tint = col;
  // ---- wall material
  if (mtl < 0.5) { vec2 t = p / 2.4; vec4 b = texture2D(tBrC, t); facN = texture2D(tBrN, t).xyz * 2. - 1.;
    col = tint * (0.6 + 0.66 * b.r) * mix(vec3(1.), vec3(0.72, 0.6, 0.66), b.b * 0.7); col = mix(col, vec3(0.6, 0.58, 0.54), b.g); facRough = 0.9; }
  else if (mtl < 1.5) { vec2 t = p / 4.; vec4 b = texture2D(tStC, t); facN = texture2D(tStN, t).xyz * 2. - 1.;
    col = tint * (0.78 + 0.32 * b.r) * (0.94 + 0.12 * b.b); col *= 1. - 0.25 * b.g; facRough = 0.8; }
  else if (mtl < 2.5) { vec2 t = p / 6.; float b = texture2D(tCoC, t).r; facN = texture2D(tCoN, t).xyz * 2. - 1.;
    vec2 pj = abs(fract(p / vec2(1.5, 3.8) + 0.5) - 0.5) * vec2(1.5, 3.8); float j = 1. - smoothstep(0.0, 0.025, min(pj.x, pj.y));
    col = tint * (0.82 + 0.3 * b) * (1. - 0.3 * j); facRough = 0.75; facN.x += j * 0.0; }
  else if (mtl < 3.5) { float lap = fract(p.y / 0.19); col = tint * (0.8 + 0.22 * smoothstep(0., 0.85, lap)) * (0.96 + 0.08 * fn(vec2(p.x * 0.5, floor(p.y / 0.19)))); facN = normalize(vec3(0., -0.55 * (1. - lap) + 0.15, 1.)); facRough = 0.62; }
  else { float b = texture2D(tCoC, p / 3.).r; col = tint * (0.9 + 0.16 * b); facN = normalize(texture2D(tCoN, p / 3.).xyz * 2. - 1. + vec3(0, 0, 2.)); facRough = 0.85; }
  // weathering: rain streaks and a darker plinth
  col *= 0.93 + 0.12 * fn(vec2(p.x * 1.6, p.y * 0.07 + sd));
  col *= mix(0.78, 1., smoothstep(0., 1.8, vWY));
  facAO = mix(0.5, 1., smoothstep(0., 3.5, vWY));
  if (s == 6) return;
  // ---- window grid
  float cw = 3.4, fl = 4.2, base = 0., bars = 0., lit = uLitOff, sill = 0., lintel = 0., glassK = 0.; vec2 lo = vec2(1.), hi = vec2(2.); vec3 frameC = vec3(0.93,0.91,0.86); float frameM = 0., frameR = 0.5;
  if (s == 0) { cw=3.4; fl=4.2; lo=vec2(0.95,1.0); hi=vec2(2.45,3.35); bars=1.; sill=1.; lintel = mtl < 0.5 ? 1. : 0.; }
  else if (s == 1) { cw=1.6; fl=3.8; lo=vec2(0.06,1.0); hi=vec2(1.54,2.85); frameC=vec3(0.22,0.24,0.27); frameM = 0.6; frameR = 0.4; }
  else if (s == 2) { cw=1.5; fl=3.8; lo=vec2(0.05,0.3); hi=vec2(1.45,3.7); frameC=vec3(0.3,0.33,0.37); glassK = 1.; frameM = 0.8; frameR = 0.35; }
  else if (s == 3) { cw=3.4; fl=3.0; lo=vec2(1.15,0.95); hi=vec2(2.25,2.35); bars=1.; lit=uLitRes; sill = 1.; }
  else if (s == 4) { if (p.y < 4.6) { cw=4.2; fl=4.6; lo=vec2(0.25,0.35); hi=vec2(3.95,3.9); frameC=vec3(0.13,0.14,0.15); lit=uLitShop; frameM = 0.5; } else { base=4.6; cw=3.0; fl=3.3; lo=vec2(0.9,0.9); hi=vec2(2.1,2.6); lit=uLitRes; sill = 1.; } }
  else { cw=5.0; fl=3.0; lo=vec2(0.2,1.0); hi=vec2(4.8,2.3); frameC=vec3(0.45); }
  if (res > 0.5 && s != 4) lit = uLitRes;
  vec2 pp = vec2(p.x, p.y - base);
  vec2 cell = floor(pp / vec2(cw, fl));
  vec2 q = pp - cell * vec2(cw, fl);
  vec2 fw = max(fwidth(pp), vec2(0.002));
  float w = box2(q, lo, hi, fw);
  float fr = clamp(box2(q, lo - 0.1, hi + 0.1, fw) - w, 0., 1.);
  float hsh = fh(cell + sd * 0.731);
  // shutters on some houses
  if (s == 3 && fh(vec2(sd, 9.)) < 0.45) { float sh2 = box2(q, vec2(lo.x - 0.62, lo.y), vec2(lo.x - 0.12, hi.y), fw) + box2(q, vec2(hi.x + 0.12, lo.y), vec2(hi.x + 0.62, hi.y), fw); col = mix(col, mix(vec3(0.05, 0.09, 0.07), vec3(0.04, 0.05, 0.08), fh(vec2(sd, 4.))), sh2); facN = mix(facN, vec3(0, 0, 1), sh2); }
  // stone sill below and flat-arch lintel above (Georgian brick)
  if (sill > 0.5) { float sl = box2(q, vec2(lo.x - 0.12, lo.y - 0.16), vec2(hi.x + 0.12, lo.y - 0.02), fw); col = mix(col, vec3(0.78, 0.76, 0.7), sl); facN = mix(facN, normalize(vec3(0., 0.7, 1.)), sl); facRough = mix(facRough, 0.7, sl); }
  if (lintel > 0.5) { float ln = box2(q, vec2(lo.x - 0.16, hi.y + 0.1), vec2(hi.x + 0.16, hi.y + 0.42), fw); col = mix(col, vec3(0.8, 0.77, 0.7), ln * 0.92); facN = mix(facN, vec3(0, 0, 1), ln); }
  float far = smoothstep(0.08, 0.3, max(fw.x / cw, fw.y / fl));
  if (bars > 0.5) { vec2 mid = (lo + hi) * 0.5; float b = clamp((1. - smoothstep(0.035, 0.035 + fw.x, abs(q.x - mid.x))) + (1. - smoothstep(0.04, 0.04 + fw.y, abs(q.y - mid.y))), 0., 1.) * w * (1. - far); fr = max(fr, b); w -= b; }
  float cov = (hi.x - lo.x) * (hi.y - lo.y) / (cw * fl);
  // frame
  col = mix(col, frameC, fr * (1. - far)); facRough = mix(facRough, frameR, fr); facMetal = mix(facMetal, frameM, fr); facN = mix(facN, vec3(0, 0, 1), fr);
  // glass + room behind it
  vec3 V = normalize(vWP - cameraPosition);
  vec3 vt = vec3(dot(V, T), V.y, dot(V, N));
  vec2 q01 = clamp((q - lo) / (hi - lo), 0.001, 0.999);
  float ck; vec3 rc = room(q01, vt, hi - lo, hsh * 91. + sd, ck);
  float blind = step(0.55, fh(cell * 7.7 + sd)) * fh(cell * 3.3 + sd) * 0.8;
  float bl = step(1. - blind, q01.y);
  vec3 interior = mix(rc, vec3(0.78, 0.76, 0.7) * (0.85 + 0.15 * step(0.5, fract(q.y * 18.))), bl);
  float on = step(hsh, lit) * uGlow;
  float hc = fh(cell * 3.1 + sd * 0.113);
  vec3 lc = hc < 0.65 ? vec3(1.0,0.74,0.42) : hc < 0.9 ? vec3(1.0,0.9,0.75) : vec3(0.7,0.84,1.0);
  float rk = 0.6 + 0.5 * fh(cell * 5.3);
  vec3 glassTint = mix(vec3(0.02, 0.025, 0.03), vec3(0.14, 0.2, 0.24), glassK);
  float wq = w * (1. - far);
  // recess shadow along the head and one jamb of each opening
  float rec = smoothstep(hi.y - 0.25, hi.y, q.y) * 0.55 + smoothstep(lo.x + 0.18, lo.x, q.x) * 0.3;
  col = mix(col, glassTint, wq);
  facRough = mix(facRough, 0.05, wq); facMetal = mix(facMetal, glassK * 0.25, wq); facN = mix(facN, vec3(0, 0, 1), wq);
  facEmit = interior * wq * (uDay * 0.075 * (1. - rec) + on * rk * (0.9 + 1.1 * ck) * 1.5 * lc);
  // distant facades: average the pattern instead of aliasing
  vec3 avgG = mix(glassTint, frameC, 0.15);
  col = mix(col, mix(col, avgG, cov * 0.8), far);
  facRough = mix(facRough, mix(facRough, 0.2, cov), far);
  facEmit += far * cov * 0.85 * (uDay * 0.05 * vec3(0.7, 0.68, 0.62) + lit * uGlow * 1.1 * vec3(1.0, 0.82, 0.58));
}`;
const wallMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
wallMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, { uGlow: FAC.glow, uLitRes: FAC.litRes, uLitOff: FAC.litOff, uLitShop: FAC.litShop, uNight: U.night, uDay: FAC.day, uSnow: U.snow,
    tBrC: { value: tex('brick_c') }, tBrN: { value: tex('brick_n') }, tStC: { value: tex('stone_c') }, tStN: { value: tex('stone_n') }, tCoC: { value: tex('concrete_c') }, tCoN: { value: tex('concrete_n') } });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 fuv; attribute vec3 fac; varying vec2 vF; varying vec3 vFac; varying float vWY; varying vec3 vWN; varying vec3 vWP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = fuv; vFac = fac; vWY = position.y; vWN = normalize(mat3(modelMatrix) * normal); vWP = (modelMatrix * vec4(position, 1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FACADE_GLSL)
    .replace('#include <color_fragment>', '#include <color_fragment>\n facadeColor(diffuseColor.rgb);')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = facRough;')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = facMetal;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec3 Nw = normalize(vWN), Tw = abs(Nw.y) > 0.9 ? vec3(1., 0., 0.) : normalize(vec3(Nw.z, 0., -Nw.x)); vec3 fn2 = normalize(facN); vec3 nw = normalize(Tw * fn2.x + vec3(0., 1., 0.) * fn2.y + Nw * fn2.z); normal = normalize((viewMatrix * vec4(nw, 0.)).xyz); }`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += facEmit;')
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectDiffuse *= facAO; reflectedLight.indirectSpecular *= mix(1., facAO, 0.6);');
};
wallMat.customProgramCacheKey = () => 'facade3';
// lit-window schedule: residential stays up late, offices empty out
envListeners.push(() => {
  const h = ENV.min / 60;
  const res = h >= 17 && h < 23 ? 0.5 : h >= 23 || h < 1 ? 0.45 : h < 3 ? 0.24 : h < 5 ? 0.1 : h < 7 ? 0.28 : 0.4;
  const off = h >= 16 && h < 19 ? 0.55 : h >= 19 && h < 22 ? 0.3 : h >= 22 || h < 6 ? 0.07 : 0.35;
  const shop = h >= 16 || h < 2 ? 0.9 : h < 6 ? 0.15 : 0.6;
  FAC.litRes.value = res; FAC.litOff.value = off; FAC.litShop.value = shop;
  FAC.glow.value = smooth(0.15, 0.65, ENV.night) * 1.25;
  FAC.day.value = smooth(-4, 12, ENV.sunEl) * (1 - ENV.cloud * 0.45) + 0.02;
});
// roofs: slate/shingle rows on slopes (aligned to the eaves), gravel/membrane on flat roofs; snow from patchMat
const roofMat = patchMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }), { snow: 1, roof: true });
const domeMat = snowify(new THREE.MeshStandardMaterial({ color: 0x9fb7a6, roughness: 0.5, metalness: 0.35 }), 0.7);

// ---------------------------------------------------------------- colour helpers
const PAL = {
  brick: ['#9a4a35', '#a4573c', '#8c4532', '#ad6247', '#94503a'],
  lime: ['#d8cfb9', '#cfc5ad', '#e0d8c4'],
  modern: ['#c8c4bb', '#b9b6ae', '#d3d0c8', '#a9aeb3'],
  glass: ['#7fa0b8', '#8eb0c4'],
  house: ['#f2efe6', '#d9e2e7', '#e9dcc2', '#c9d3c0', '#e3e0d8', '#c7ccd3', '#ead7c7', '#b9c3cb'],
  apt: ['#d7cdbd', '#c6b9a6', '#b9a28a', '#9a5a44', '#d9d4ca', '#a8a49c', '#8f6a55'],
  roofFlat: ['#7d7f82', '#8c8d8f', '#6d6f72', '#9a9a96'],
  roofSlate: ['#4a4f58', '#535862', '#454a52'],
  roofHouse: ['#5b4a42', '#4d5156', '#6b4337', '#3f4247', '#6e6a64']
};
const STONE_BLD = new Set(['Altgeld Hall', 'Senior Memorial Chime', 'Beckman Institute', 'Harker Hall', 'Psychology Building', 'Electrical and Computer Engineering Building']);
const pick = (arr, h) => arr[Math.floor(h * arr.length) % arr.length];
const NAMED_COL = { red: '#a0412d', brown: '#7a5137', white: '#eeeeea', grey: '#a0a0a0', gray: '#a0a0a0', beige: '#d8ccb0', yellow: '#e0c060', black: '#333333', blue: '#5c7fa0', green: '#6f8f5f', orange: '#d0703a', tan: '#c8b088' };
const NAMED_BLD = { 'Altgeld Hall': '#b39377', 'Senior Memorial Chime': '#b39377', 'Foellinger Auditorium': '#9c4a35', 'Illini Union': '#9c4a35', 'Main Library': '#a0553d', 'Lincoln Hall': '#9a4a35', 'Smith Memorial Hall': '#a85a40', 'Natural History Building': '#a8634a', 'Siebel Center for Computer Science': '#a35a42', 'Grainger Engineering Library': '#a35a42', 'Krannert Center for the Performing Arts': '#8f4a36', 'Beckman Institute': '#c7b9a3', 'Electrical and Computer Engineering Building': '#b9b2a6', 'State Farm Center': '#d4cfc5', 'Psychology Building': '#c9c4b8', 'Henry Administration Building': '#9a4a35', 'English Building': '#9a4a35', 'Gregory Hall': '#9a4a35', 'Davenport Hall': '#a4573c', 'Noyes Laboratory': '#9a4a35', 'Harker Hall': '#a8835f', 'Armory': '#a4573c', 'Engineering Hall': '#a4573c', 'Mumford House': '#e9e3d4' };
function parseCol(s) { if (!s) return null; s = s.trim().toLowerCase(); if (NAMED_COL[s]) return NAMED_COL[s]; if (/^#[0-9a-f]{3,6}$/.test(s)) return s; return null; }

// ---------------------------------------------------------------- building geometry
class Chunk { constructor() { this.wp = []; this.wn = []; this.wf = []; this.wx = []; this.wc = []; this.rp = []; this.rn = []; this.rc = []; } }
const chunks = new Map();
function chunkOf(x, z) { const k = Math.floor(x / 320) + ',' + Math.floor(z / 320); let c = chunks.get(k); if (!c) { c = new Chunk(); chunks.set(k, c); } return c; }
const _a = V3(), _b = V3(), _c = V3(), _n = V3();
function pushTri(P, N, C, col, ax, ay, az, bx, by, bz, cx, cy, cz, hx, hy, hz) {
  _a.set(bx - ax, by - ay, bz - az); _b.set(cx - ax, cy - ay, cz - az); _n.crossVectors(_a, _b);
  if (_n.x * hx + _n.y * hy + _n.z * hz < 0) { let t = bx; bx = cx; cx = t; t = by; by = cy; cy = t; t = bz; bz = cz; cz = t; _n.negate(); }
  _n.normalize();
  P.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  for (let i = 0; i < 3; i++) { N.push(_n.x, _n.y, _n.z); C.push(col.r, col.g, col.b); }
}
function addWalls(ch, ring, y0, y1, col, style, seed, res, mtl = 0) {
  const n = ring.length / 2, cw = STYLE_CW[style] || 3.4;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x1 = ring[2 * i], z1 = ring[2 * i + 1], x2 = ring[2 * j], z2 = ring[2 * j + 1];
    const L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.05) continue;
    const nx = -(z2 - z1) / L, nz = (x2 - x1) / L;
    const st = L < 1.7 ? 6 : style;
    const u1 = -((L % cw) / 2) + (L >= cw ? 0 : 0), u2 = u1 + L; // centre windows on each facade
    const v1 = 0, v2 = y1 - y0;
    ch.wp.push(x1, y0, z1, x2, y0, z2, x2, y1, z2, x1, y0, z1, x2, y1, z2, x1, y1, z1);
    ch.wf.push(u1, v1, u2, v1, u2, v2, u1, v1, u2, v2, u1, v2);
    for (let k = 0; k < 6; k++) { ch.wn.push(nx, 0, nz); ch.wc.push(col.r, col.g, col.b); ch.wx.push(st, seed, res + 2 * mtl); }
  }
}
// raw quad into the wall arrays (trim pieces), winding fixed by normal hint
function wallQuad(ch, a, b, c, d, col, hint) {
  const P = [], N = [], C = [];
  pushTri(P, N, C, col, ...a, ...b, ...c, ...hint); pushTri(P, N, C, col, ...a, ...c, ...d, ...hint);
  for (let i = 0; i < 6; i++) { ch.wp.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); ch.wn.push(N[3 * i], N[3 * i + 1], N[3 * i + 2]); ch.wc.push(C[3 * i], C[3 * i + 1], C[3 * i + 2]); ch.wf.push(0, 0); ch.wx.push(6, 0, 2 * (wallQuad.mtl ?? 1)); }
}
// Georgian-style band (cornice / base course) around a ring
function addBand(ch, ring, y0, y1, off, col) {
  const n = ring.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let x1 = ring[2 * i], z1 = ring[2 * i + 1], x2 = ring[2 * j], z2 = ring[2 * j + 1];
    const L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.3) continue;
    const ux = (x2 - x1) / L, uz = (z2 - z1) / L, nx = -uz, nz = ux;
    x1 -= ux * off; z1 -= uz * off; x2 += ux * off; z2 += uz * off;
    const ox1 = x1 + nx * off, oz1 = z1 + nz * off, ox2 = x2 + nx * off, oz2 = z2 + nz * off;
    wallQuad(ch, [ox1, y0, oz1], [ox2, y0, oz2], [ox2, y1, oz2], [ox1, y1, oz1], col, [nx, 0, nz]);
    wallQuad(ch, [x1, y1, z1], [x2, y1, z2], [ox2, y1, oz2], [ox1, y1, oz1], col, [0, 1, 0]);
    wallQuad(ch, [x1, y0, z1], [x2, y0, z2], [ox2, y0, oz2], [ox1, y0, oz1], col, [0, -1, 0]);
  }
}
// parapet: inner face + coping on flat roofs (the outer face is the extended wall)
function addParapet(ch, ring, y, h, col, cap) {
  const inn = insetRing(ring, 0.28); if (!inn) return;
  const n = ring.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = ring[2 * i], az = ring[2 * i + 1], bx = ring[2 * j], bz = ring[2 * j + 1], cx = inn[2 * j], cz = inn[2 * j + 1], dx = inn[2 * i], dz = inn[2 * i + 1];
    if (Math.hypot(bx - ax, bz - az) < 0.3) continue;
    const mx = (ax + bx) / 2 - (cx + dx) / 2, mz = (az + bz) / 2 - (cz + dz) / 2; // points outward
    wallQuad.mtl = 4; wallQuad(ch, [dx, y, dz], [cx, y, cz], [cx, y + h, cz], [dx, y + h, dz], col, [-mx, 0, -mz]);
    wallQuad.mtl = 1; wallQuad(ch, [ax, y + h, az], [bx, y + h, bz], [cx, y + h, cz], [dx, y + h, dz], cap, [0, 1, 0]);
  }
  wallQuad.mtl = 1;
}
const CONTACT = [];
function addContact(ring) {
  const n = ring.length / 2, d = 2.4;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let x1 = ring[2 * i], z1 = ring[2 * i + 1], x2 = ring[2 * j], z2 = ring[2 * j + 1];
    const L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.3) continue;
    const ux = (x2 - x1) / L, uz = (z2 - z1) / L, nx = -uz, nz = ux;
    const a = [x1, z1], b = [x2, z2], c = [x2 + nx * d + ux * d * 0.5, z2 + nz * d + uz * d * 0.5], e = [x1 + nx * d - ux * d * 0.5, z1 + nz * d - uz * d * 0.5];
    // two tris, alpha 1 at the wall, 0 outside (orientation fixed to face up)
    for (const [p, q, r, ap, aq, ar] of [[a, b, c, 1, 1, 0], [a, c, e, 1, 0, 0]]) {
      const cr = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
      const T = cr >= 0 ? [[p, ap], [q, aq], [r, ar]] : [[p, ap], [r, ar], [q, aq]];
      for (const [v, al] of T) CONTACT.push(v[0], 0.03, v[1], al);
    }
  }
}

function addFlat(ch, rings, y, col) {
  const outer = rings[0], n = outer.length / 2;
  const contour = []; for (let i = 0; i < n; i++) contour.push(new THREE.Vector2(outer[2 * i], outer[2 * i + 1]));
  const holes = rings.slice(1).map(h => { const a = []; for (let i = 0; i < h.length / 2; i++) a.push(new THREE.Vector2(h[2 * i], h[2 * i + 1])); return a; });
  let faces; try { faces = THREE.ShapeUtils.triangulateShape(contour, holes); } catch (e) { return; }
  const all = contour.concat(...holes);
  for (const f of faces) { const a = all[f[0]], b = all[f[1]], c = all[f[2]]; pushTri(ch.rp, ch.rn, ch.rc, col, a.x, y, a.y, b.x, y, b.y, c.x, y, c.y, 0, 1, 0); }
}
function insetRing(r, d) {
  const n = r.length / 2, A = ringArea(r), s = A > 0 ? 1 : -1, out = new Float32Array(r.length);
  for (let i = 0; i < n; i++) {
    const p = (i - 1 + n) % n, q = (i + 1) % n;
    let e1x = r[2 * i] - r[2 * p], e1z = r[2 * i + 1] - r[2 * p + 1], e2x = r[2 * q] - r[2 * i], e2z = r[2 * q + 1] - r[2 * i + 1];
    const l1 = Math.hypot(e1x, e1z) || 1, l2 = Math.hypot(e2x, e2z) || 1; e1x /= l1; e1z /= l1; e2x /= l2; e2z /= l2;
    const n1x = -e1z * s, n1z = e1x * s, n2x = -e2z * s, n2z = e2x * s; // inward normals
    let bx = n1x + n2x, bz = n1z + n2z; const bl = Math.hypot(bx, bz);
    if (bl < 1e-3) { bx = n1x; bz = n1z; } else { bx /= bl; bz /= bl; }
    const cosh = bx * n1x + bz * n1z; const m = d / Math.max(cosh, 0.35);
    out[2 * i] = r[2 * i] + bx * m; out[2 * i + 1] = r[2 * i + 1] + bz * m;
  }
  // validity: same orientation, edges not flipped
  const A2 = ringArea(out); if (A2 * A < 0 || Math.abs(A2) < Math.abs(A) * 0.2) return null;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; const ox = r[2 * j] - r[2 * i], oz = r[2 * j + 1] - r[2 * i + 1], ix = out[2 * j] - out[2 * i], iz = out[2 * j + 1] - out[2 * i + 1]; if (ox * ix + oz * iz < 0) return null; }
  return out;
}
function addMansard(ch, ring, y, rise, inset, col) {
  const inn = insetRing(ring, inset); if (!inn) return false;
  const n = ring.length / 2, [cx, cz] = ringCentroid(ring);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = ring[2 * i], az = ring[2 * i + 1], bx = ring[2 * j], bz = ring[2 * j + 1], cx2 = inn[2 * j], cz2 = inn[2 * j + 1], dx = inn[2 * i], dz = inn[2 * i + 1];
    const hx = -(bz - az), hz = (bx - ax); // outward for CCW-in-(x,north)
    pushTri(ch.rp, ch.rn, ch.rc, col, ax, y, az, bx, y, bz, cx2, y + rise, cz2, hx, 1, hz);
    pushTri(ch.rp, ch.rn, ch.rc, col, ax, y, az, cx2, y + rise, cz2, dx, y + rise, dz, hx, 1, hz);
  }
  addFlat(ch, [inn], y + rise, col);
  return true;
}
function addPitched(ch, o, y0, kind, roofCol, wallCol, rhSet) {
  const { cx, cz, ux, uz, vx, vz } = o;
  const rh = rhSet || clamp(o.b * (kind === 'gabled' ? 0.62 : 0.55), 1.2, 7);
  // eaves: extend the slopes past the walls and close the overhang with a soffit
  const oh = clamp(o.b * 0.08, 0.25, 0.6), ohe = kind === 'gabled' ? oh * 0.7 : oh;
  const a = o.a + ohe, b = o.b + oh, y = y0 - oh * rh / o.b;
  const E = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([p, q]) => [cx + ux * p + vx * q, cz + uz * p + vz * q]);
  { const I = [[-o.a, -o.b], [o.a, -o.b], [o.a, o.b], [-o.a, o.b]].map(([p, q]) => [cx + ux * p + vx * q, cz + uz * p + vz * q]); const sc = COL('#e8e4dc');
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; pushTri(ch.rp, ch.rn, ch.rc, sc, E[i][0], y, E[i][1], E[j][0], y, E[j][1], I[j][0], y, I[j][1], 0, -1, 0); pushTri(ch.rp, ch.rn, ch.rc, sc, E[i][0], y, E[i][1], I[j][0], y, I[j][1], I[i][0], y, I[i][1], 0, -1, 0); } }
  const ra = kind === 'gabled' ? a : Math.max(0, a - b);
  const R1 = [cx - ux * ra, cz - uz * ra], R2 = [cx + ux * ra, cz + uz * ra], yt = y0 + rh;
  const P = ch.rp, N = ch.rn, C = ch.rc;
  // long slopes
  pushTri(P, N, C, roofCol, E[0][0], y, E[0][1], E[1][0], y, E[1][1], R2[0], yt, R2[1], -vx, 1, -vz);
  pushTri(P, N, C, roofCol, E[0][0], y, E[0][1], R2[0], yt, R2[1], R1[0], yt, R1[1], -vx, 1, -vz);
  pushTri(P, N, C, roofCol, E[2][0], y, E[2][1], E[3][0], y, E[3][1], R1[0], yt, R1[1], vx, 1, vz);
  pushTri(P, N, C, roofCol, E[2][0], y, E[2][1], R1[0], yt, R1[1], R2[0], yt, R2[1], vx, 1, vz);
  const endCol = kind === 'gabled' ? wallCol : roofCol;
  if (kind === 'gabled') { // gable end walls sit on the wall line, under the overhang
    const G1 = [cx + ux * o.a, cz + uz * o.a], G0 = [cx - ux * o.a, cz - uz * o.a];
    for (const [g, s] of [[G1, 1], [G0, -1]]) { const p1 = [g[0] - vx * o.b, g[1] - vz * o.b], p2 = [g[0] + vx * o.b, g[1] + vz * o.b]; pushTri(P, N, C, wallCol, p1[0], y0, p1[1], p2[0], y0, p2[1], g[0], y0 + rh, g[1], ux * s, 0, uz * s); }
  } else {
    pushTri(P, N, C, endCol, E[1][0], y, E[1][1], E[2][0], y, E[2][1], R2[0], yt, R2[1], ux, 1, uz);
    pushTri(P, N, C, endCol, E[3][0], y, E[3][1], E[0][0], y, E[0][1], R1[0], yt, R1[1], -ux, 1, -uz);
  }
  return rh;
}
function addPyramid(ch, ring, y, rh, col) {
  const n = ring.length / 2; let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += ring[2 * i]; cz += ring[2 * i + 1]; } cx /= n; cz /= n;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = ring[2 * i], az = ring[2 * i + 1], bx = ring[2 * j], bz = ring[2 * j + 1]; pushTri(ch.rp, ch.rn, ch.rc, col, ax, y, az, bx, y, bz, cx, y + rh, cz, (ax + bx) / 2 - cx, 1, (az + bz) / 2 - cz); }
}
function addBarrel(ch, o, y, roofCol, endCol) {
  const { cx, cz, ux, uz, vx, vz, a, b } = o; const rb = Math.min(b * 0.45, 14), N = 10;
  const pt = (p, th) => [cx + ux * p + vx * b * Math.cos(th), y + rb * Math.sin(th), cz + uz * p + vz * b * Math.cos(th)];
  for (let k = 0; k < N; k++) {
    const t1 = Math.PI * k / N, t2 = Math.PI * (k + 1) / N, tm = (t1 + t2) / 2;
    const A = pt(-a, t1), B = pt(a, t1), C = pt(a, t2), Dd = pt(-a, t2);
    const hx = vx * Math.cos(tm), hy = Math.sin(tm), hz = vz * Math.cos(tm);
    pushTri(ch.rp, ch.rn, ch.rc, roofCol, ...A, ...B, ...C, hx, hy, hz); pushTri(ch.rp, ch.rn, ch.rc, roofCol, ...A, ...C, ...Dd, hx, hy, hz);
    for (const e of [-1, 1]) { const P1 = pt(e * a, t1), P2 = pt(e * a, t2), P0 = [cx + ux * e * a, y, cz + uz * e * a]; pushTri(ch.rp, ch.rn, ch.rc, endCol, ...P0, ...P1, ...P2, ux * e, 0, uz * e); }
  }
  return rb;
}
const domes = [];
function addDome(ring, y, k, color) {
  const [cx, cz] = ringCentroid(ring); const r = Math.sqrt(Math.abs(ringArea(ring)) / Math.PI);
  const g = new THREE.SphereGeometry(r, 28, 10, 0, TAU, 0, Math.PI / 2); g.scale(1, k, 1); g.translate(cx, y, cz);
  if (color) g.userData.color = COL(color); domes.push(g);
  return r * k;
}

function buildBuildings() {
  const bt = D.btypes, roofs = D.roofs;
  const segs = [];
  const zf = W.areas.find(a => a.name === 'Zuppke Field'), zo = zf ? obb(zf.rings[0]) : null;
  const inStadium = (x, z) => { if (!zo) return false; const dx = x - zo.cx, dz = z - zo.cz, p = dx * zo.ux + dz * zo.uz, q = dx * zo.vx + dz * zo.vz; return Math.abs(p) < zo.a + 40 && Math.abs(q) < zo.b + 52; };
  // centroids of building:part pieces, so outlines that contain parts can ignore tower/dome LiDAR returns
  const partC = []; for (const b of D.b) if (b[4] & 1) { const r = dec(b[8][0]); partC.push(ringCentroid(r)); }
  W.lidarUsed = 0;
  for (let bi = 0; bi < D.b.length; bi++) {
    const [h10, mh10, ti, ni, flags, ri, mat, colTag, rings10] = D.b[bi];
    const rings = rings10.map(dec);
    let type = bt[ti], name = ni >= 0 ? D.names[ni] : null, roof = roofs[ri];
    const part = !!(flags & 1), hasRoofTag = !!(flags & 4); let hide = !!(flags & 2);
    let h = h10 / 10, mh = mh10 / 10;
    const outer = rings[0]; const [cx, cz] = ringCentroid(outer); const area = Math.abs(ringArea(outer));
    // ---- LiDAR (USGS 3DEP 2019): measured roof heights replace OSM tags / level guesses
    const L = D.lh && D.lh[bi]; let lidarEave = 0;
    if (L && name !== 'State Farm Center' && name !== 'Foellinger Auditorium') {
      let hasParts = false; if (!part) for (const [px, pz] of partC) if (pip(px, pz, outer)) { hasParts = true; break; }
      const lt = (part || !hasParts ? L[0] : L[3]) / 10;
      if (lt > 2.4 && lt < 140) { h = lt; if (mh > h - 2.5) mh = Math.max(0, h - 3); W.lidarUsed++; }
      if (L[2] && !hasRoofTag && area < 900 && (type === 'house' || type === 'garage' || type === 'apartments' || type === 'yes' || type === 'detached')) lidarEave = clamp(L[1] / 10, mh + 2.2, h - 1);
    }
    const stadiumPart = !name && inStadium(cx, cz); if (stadiumPart) hide = true;
    if (name === 'Foellinger Auditorium' && !part) { hide = false; roof = 'flat'; }
    const hsh = hash(bi * 31 + 7);
    // ---- colours
    let wc;
    const ct = parseCol(colTag);
    if (name && NAMED_BLD[name]) wc = NAMED_BLD[name];
    else if (ct) wc = ct;
    else if (mat === 1) wc = pick(PAL.brick, hsh);
    else if (mat === 2) wc = pick(PAL.glass, hsh);
    else if (mat === 3) wc = pick(PAL.modern, hsh);
    else if (mat === 4) wc = pick(PAL.lime, hsh);
    else if (mat === 5) wc = '#9fb7a6';
    else if (type === 'university' || type === 'public' || type === 'school' || type === 'part') wc = hsh < 0.62 ? pick(PAL.brick, hsh * 7) : hsh < 0.8 ? pick(PAL.lime, hsh * 5) : pick(PAL.modern, hsh * 3);
    else if (type === 'house') wc = pick(PAL.house, hsh);
    else if (type === 'apartments' || type === 'dormitory') wc = pick(PAL.apt, hsh);
    else if (type === 'church') wc = hsh < 0.5 ? pick(PAL.lime, hsh) : pick(PAL.brick, hsh);
    else if (type === 'greenhouse') wc = '#cfe3e6';
    else if (type === 'stadium' || type === 'grandstand' || type === 'parking') wc = '#bdb9b0';
    else if (type === 'garage' || type === 'roof') wc = pick(PAL.modern, hsh);
    else wc = hsh < 0.4 ? pick(PAL.brick, hsh * 3) : pick(PAL.apt, hsh);
    const _bc = COL(wc); const isBrick = _bc.r > _bc.g * 1.35 && _bc.r > _bc.b * 1.45 && _bc.r < 0.75;
    const wallCol = COL(wc).multiplyScalar(0.92 + hash(bi) * 0.16);
    // ---- special cases
    let special = null;
    if (name === 'State Farm Center') { if (part) { h = 9; roof = 'dome'; } special = 'sfc'; }
    if (part && mh > 0) mh = Math.max(0, mh - 2.5);
    // ---- roof plan
    let wallTop = h, roofKind = 'flat';
    let o = (roof === 'gabled' || roof === 'hipped' || !hasRoofTag) ? obb(outer) : null;
    const rect = o ? area / (4 * o.a * o.b) : 0;
    if (roof === 'gabled' || roof === 'hipped') roofKind = rect > 0.7 && rings.length === 1 ? roof : 'mansard';
    else if (roof === 'pyramidal') roofKind = 'pyramid';
    else if (roof === 'dome') roofKind = 'dome';
    else if (roof === 'round') roofKind = o || (o = obb(outer)) ? 'barrel' : 'flat';
    else if (roof === 'mansard') roofKind = 'mansard';
    else if (!hasRoofTag && !(name === 'Foellinger Auditorium' && !part)) {
      if ((type === 'house' || type === 'garage') && rings.length === 1) roofKind = rect > 0.78 ? 'gabled' : 'mansard';
      else if ((type === 'university' || type === 'public' || type === 'church' || type === 'school' || type === 'part') && isBrick && h < 28 && area < 9000) roofKind = rect > 0.86 && rings.length === 1 ? 'hipped' : 'mansard';
      else if (type === 'apartments' && h < 13 && area < 900 && rings.length === 1 && rect > 0.8) roofKind = 'gabled';
      if (lidarEave && roofKind === 'flat' && rings.length === 1) { o = o || obb(outer); roofKind = area / (4 * o.a * o.b) > 0.75 ? 'gabled' : 'mansard'; }
    }
    let ridge = 0;
    if (roofKind === 'gabled' || roofKind === 'hipped') { if (o) { if (lidarEave) { wallTop = lidarEave; ridge = clamp(h - lidarEave, 1.2, 9); } else { const rh = clamp(o.b * 0.6, 1.2, 7); wallTop = Math.max(mh + 2.4, h - (type === 'house' ? rh * 0.6 : 0)); } } else roofKind = 'flat'; }
    if (roofKind === 'pyramid') { const rh = Math.min((h - mh) * 0.35, Math.sqrt(area) * 0.9); wallTop = h - rh; }
    if (roofKind === 'mansard') wallTop = Math.max(mh + 2.4, h - 1.8);
    // record
    const B = { i: bi, name, type, part, hide, h, mh, rings, cx, cz, area, wallTop, special };
    W.bld.push(B);
    if (!hide) {
      const ch = chunkOf(cx, cz);
      // facade style
      let style;
      const isGlass = mat === 2 || PAL.glass.includes(wc), isModern = PAL.modern.includes(wc), res = type === 'house' || type === 'apartments' || type === 'dormitory' ? 1 : 0;
      if (type === 'stadium' || type === 'grandstand' || type === 'parking' || type === 'garage' || type === 'roof') style = type === 'garage' && h < 5 ? 6 : 5;
      else if (type === 'greenhouse' || isGlass) style = 2;
      else if (type === 'house') style = 3;
      else if (type === 'retail' || type === 'commercial') style = 4;
      else if ((type === 'apartments' || type === 'dormitory') && h > 20) style = isBrick && h < 30 ? 0 : 1;
      else if (isModern) style = 1;
      else if (type === 'yes' && h < 7.5) style = 3;
      else style = 0;
      if (name === 'State Farm Center') style = 5;
      B.style = style;
      const lum = _bc.r * 0.3 + _bc.g * 0.59 + _bc.b * 0.11;
      const mtl = isBrick ? 0 : (PAL.lime.includes(wc) || STONE_BLD.has(name)) ? 1 : (style === 3 || type === 'house') ? 3 : (isModern || isGlass || style === 1 || style === 2 || style === 5) ? 2 : lum > 0.3 ? 4 : 0;
      const parapet = (roofKind === 'flat' || roofKind === 'dome') && !part && type !== 'house' && type !== 'roof' && wallTop - mh > 4 && area > 60 ? (style === 0 ? 0.9 : style === 5 ? 1.1 : 0.7) : 0;
      rings.forEach((r) => addWalls(ch, r, mh, wallTop + parapet, wallCol, style, Math.floor(hash(bi * 13) * 997), res, mtl));
      if (parapet) addParapet(ch, outer, wallTop, parapet, wallCol, COL(mtl === 0 || mtl === 1 ? '#d9d2c2' : '#9a9c9e'));
      // Georgian trim on brick/stone academic buildings: limestone cornice + base course
      if (style === 0 && (isBrick || PAL.lime.includes(wc)) && wallTop - mh > 6 && !part && area > 120) {
        const trim = COL(PAL.lime.includes(wc) ? '#efe9dc' : '#e6dfcf');
        addBand(ch, outer, wallTop - 0.55 + parapet, wallTop + 0.12 + parapet, 0.32, trim);
        if (mh < 0.5) addBand(ch, outer, 0, 1.0, 0.14, COL('#b9ae99'));
      }
      if (!part && mh < 1 && type !== 'roof') rings.forEach(r => addContact(r));
      const flatRoofC = COL(pick(PAL.roofFlat, hash(bi * 3)));
      const pitchedC = COL(type === 'house' || type === 'garage' || type === 'apartments' ? pick(PAL.roofHouse, hash(bi * 5)) : pick(PAL.roofSlate, hash(bi * 5)));
      let ok = true;
      if (roofKind === 'gabled' || roofKind === 'hipped') { B.roofTop = wallTop + addPitched(ch, o, wallTop, roofKind, pitchedC, wallCol, ridge); }
      else if (roofKind === 'pyramid') { addPyramid(ch, outer, wallTop, h - wallTop, pitchedC); B.roofTop = h; }
      else if (roofKind === 'mansard') { ok = addMansard(ch, outer, wallTop, 1.8, Math.min(2.2, Math.sqrt(area) * 0.12), pitchedC); if (ok) { if (rings.length > 1) { /* holes: cover with flat */ } } else { addFlat(ch, rings, wallTop, flatRoofC); } B.roofTop = wallTop + 1.8; }
      else if (roofKind === 'dome') { addFlat(ch, rings, wallTop, flatRoofC); B.roofTop = wallTop + addDome(outer, wallTop, special === 'sfc' ? 0.45 : name === 'Foellinger Auditorium' ? 0.45 : 0.7, special === 'sfc' ? '#d9d6ce' : '#9fae9c'); }
      else if (roofKind === 'barrel') { B.roofTop = wallTop + addBarrel(ch, o, wallTop, pitchedC, wallCol); }
      else {
        addFlat(ch, rings, wallTop, flatRoofC); B.roofTop = wallTop;
        // rooftop mechanical units on big flat roofs
        if (area > 700 && type !== 'house' && type !== 'roof' && type !== 'stadium') {
          const nb = Math.min(5, 1 + Math.floor(area / 1600)); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
          for (let i = 0; i < outer.length; i += 2) { x0 = Math.min(x0, outer[i]); x1 = Math.max(x1, outer[i]); z0 = Math.min(z0, outer[i + 1]); z1 = Math.max(z1, outer[i + 1]); }
          for (let k = 0, t = 0; k < nb && t < 30; t++) {
            const x = lerp(x0, x1, hash(bi * 97 + t * 7)), z = lerp(z0, z1, hash(bi * 89 + t * 13)), w2 = 1.2 + hash(bi + t) * 2.2, d2 = 1.2 + hash(bi * 3 + t) * 2.6, hh = 1 + hash(bi * 5 + t) * 1.6;
            if (!pip(x, z, outer) || !pip(x - w2, z - d2, outer) || !pip(x + w2, z + d2, outer) || !pip(x - w2, z + d2, outer) || !pip(x + w2, z - d2, outer)) continue;
            const c2 = COL(hash(bi + t * 3) < 0.5 ? '#9a9c9e' : '#b4b6b8'); const y = wallTop;
            const q = [[x - w2, z - d2], [x + w2, z - d2], [x + w2, z + d2], [x - w2, z + d2]];
            for (let e = 0; e < 4; e++) { const a = q[e], b2 = q[(e + 1) % 4]; pushTri(ch.rp, ch.rn, ch.rc, c2, a[0], y, a[1], b2[0], y, b2[1], b2[0], y + hh, b2[1], (a[0] + b2[0]) / 2 - x, 0, (a[1] + b2[1]) / 2 - z); pushTri(ch.rp, ch.rn, ch.rc, c2, a[0], y, a[1], b2[0], y + hh, b2[1], a[0], y + hh, a[1], (a[0] + b2[0]) / 2 - x, 0, (a[1] + b2[1]) / 2 - z); }
            pushTri(ch.rp, ch.rn, ch.rc, c2, q[0][0], y + hh, q[0][1], q[1][0], y + hh, q[1][1], q[2][0], y + hh, q[2][1], 0, 1, 0); pushTri(ch.rp, ch.rn, ch.rc, c2, q[0][0], y + hh, q[0][1], q[2][0], y + hh, q[2][1], q[3][0], y + hh, q[3][1], 0, 1, 0);
            k++;
          }
        }
      }
    }
    // collision segments: outlines only, ground-touching
    if (!part && mh < 2.5 && type !== 'roof' && !stadiumPart) {
      for (const r of rings) {
        const n = r.length / 2;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; segs.push(r[2 * i], r[2 * i + 1], r[2 * j], r[2 * j + 1], bi); }
      }
      // building grid (for camera occlusion + nearest building lookups)
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < outer.length; i += 2) { x0 = Math.min(x0, outer[i]); x1 = Math.max(x1, outer[i]); z0 = Math.min(z0, outer[i + 1]); z1 = Math.max(z1, outer[i + 1]); }
      B.bb = [x0, z0, x1, z1];
      for (let i = Math.floor(x0 / BCELL); i <= Math.floor(x1 / BCELL); i++) for (let j = Math.floor(z0 / BCELL); j <= Math.floor(z1 / BCELL); j++) { const k = gkey(i, j); if (!W.bGrid.has(k)) W.bGrid.set(k, []); W.bGrid.get(k).push(B); }
    }
  }
  // segment grid
  W.segs = new Float32Array(segs);
  const ns = segs.length / 5;
  for (let s = 0; s < ns; s++) {
    const x1 = W.segs[s * 5], z1 = W.segs[s * 5 + 1], x2 = W.segs[s * 5 + 2], z2 = W.segs[s * 5 + 3];
    for (let i = Math.floor(Math.min(x1, x2) / GCELL); i <= Math.floor(Math.max(x1, x2) / GCELL); i++)
      for (let j = Math.floor(Math.min(z1, z2) / GCELL); j <= Math.floor(Math.max(z1, z2) / GCELL); j++) { const k = gkey(i, j); if (!W.segGrid.has(k)) W.segGrid.set(k, []); W.segGrid.get(k).push(s); }
  }
  // meshes
  for (const ch of chunks.values()) {
    const g = new THREE.BufferGeometry();
    const nW = ch.wp.length / 3, nR = ch.rp.length / 3;
    const P = new Float32Array(ch.wp.length + ch.rp.length); P.set(ch.wp); P.set(ch.rp, ch.wp.length);
    const N = new Float32Array(P.length); N.set(ch.wn); N.set(ch.rn, ch.wn.length);
    const C = new Float32Array(P.length); C.set(ch.wc); C.set(ch.rc, ch.wc.length);
    const FU = new Float32Array((nW + nR) * 2); FU.set(ch.wf);
    const FX = new Float32Array((nW + nR) * 3); FX.set(ch.wx); for (let i = nW; i < nW + nR; i++) FX[i * 3] = 6;
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('fuv', new THREE.BufferAttribute(FU, 2)); g.setAttribute('fac', new THREE.BufferAttribute(FX, 3));
    g.addGroup(0, nW, 0); g.addGroup(nW, nR, 1); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, [wallMat, roofMat]); m.castShadow = m.receiveShadow = true; scene.add(m);
  }
  if (domes.length) {
    const g = mergeGeoms(domes, true); const m = new THREE.Mesh(g, snowify(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.6)); m.castShadow = m.receiveShadow = true; scene.add(m);
  }
  for (const B of W.bld) if (B.name) { (W.landmarks[B.name] = W.landmarks[B.name] || []).push(B); }
  // soft contact shadows where walls meet the ground
  if (CONTACT.length) {
    const n = CONTACT.length / 4, P = new Float32Array(n * 3), C = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { P[3 * i] = CONTACT[4 * i]; P[3 * i + 1] = CONTACT[4 * i + 1]; P[3 * i + 2] = CONTACT[4 * i + 2]; C[4 * i + 3] = CONTACT[4 * i + 3]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 4)); g.computeBoundingSphere();
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, opacity: 0.42 });
    const m = new THREE.Mesh(g, mat); m.renderOrder = 2; scene.add(m);
    envListeners.push(() => { mat.opacity = 0.42 * (1 - ENV.night * 0.45) * (Q.shadow ? 0.8 : 1.15); });
  }
}

// ---------------------------------------------------------------- collision
function collide(p, r) {
  const ci = Math.floor(p.x / GCELL), cj = Math.floor(p.z / GCELL); const S = W.segs;
  for (let it = 0; it < 2; it++) {
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const L = W.segGrid.get(gkey(i, j)); if (!L) continue;
      for (const s of L) {
        const [d, cx, cz] = segDist(p.x, p.z, S[s * 5], S[s * 5 + 1], S[s * 5 + 2], S[s * 5 + 3]);
        if (d < r) { if (d < 1e-5) continue; const k = (r - d) / d; p.x += (p.x - cx) * k; p.z += (p.z - cz) * k; }
      }
    }
  }
}
function insideBuilding(x, z, y = 0) {
  const L = W.bGrid.get(gkey(Math.floor(x / BCELL), Math.floor(z / BCELL))); if (!L) return null;
  for (const B of L) { if (y > B.h + 0.5) continue; const bb = B.bb; if (x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) continue; if (pip(x, z, B.rings[0])) { let inHole = false; for (let k = 1; k < B.rings.length; k++) if (pip(x, z, B.rings[k])) inHole = true; if (!inHole) return B; } }
  return null;
}
function distToBuilding(B, x, z) {
  let best = 1e9; for (const r of B.rings) { const n = r.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; const d = segDist(x, z, r[2 * i], r[2 * i + 1], r[2 * j], r[2 * j + 1])[0]; if (d < best) best = d; } }
  return pip(x, z, B.rings[0]) ? 0 : best;
}

// ---------------------------------------------------------------- ground layers
const GROUND = {};
function groundMat(color, order, snowAmt = 1, opts = {}) {
  const po = { snow: snowAmt, ground: opts.noise || 0, stripes: !!opts.stripes };
  if (opts.tex) po.tex = opts.tex; if (opts.gao !== false) po.gao = true; if (opts.phong) po.water = true;
  const m = patchMat(new THREE.MeshStandardMaterial({ color, depthWrite: false, roughness: opts.phong ? 0.04 : opts.rough || 0.9, metalness: 0 }), po);
  m.polygonOffset = true; m.polygonOffsetFactor = -order; m.polygonOffsetUnits = -order * 4;
  return m;
}
function polyTris(rings, y, P) {
  const contour = [], outer = rings[0];
  for (let i = 0; i < outer.length; i += 2) contour.push(new THREE.Vector2(outer[i], outer[i + 1]));
  const holes = rings.slice(1).map(h => { const a = []; for (let i = 0; i < h.length; i += 2) a.push(new THREE.Vector2(h[i], h[i + 1])); return a; });
  let faces; try { faces = THREE.ShapeUtils.triangulateShape(contour, holes); } catch (e) { return; }
  const all = contour.concat(...holes);
  for (const f of faces) {
    const a = all[f[0]], b = all[f[1]], c = all[f[2]];
    const cr = (b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y);
    if (cr >= 0) P.push(a.x, y, a.y, b.x, y, b.y, c.x, y, c.y); else P.push(a.x, y, a.y, c.x, y, c.y, b.x, y, b.y);
  }
}
function ribbon(pts, w, y, P, capStart, capEnd) {
  const n = pts.length / 2; if (n < 2) return; const hw = w / 2;
  let pl = null, pr = null;
  for (let i = 0; i < n; i++) {
    const x = pts[2 * i], z = pts[2 * i + 1];
    let tx, tz, m = 1;
    if (i === 0) { tx = pts[2] - x; tz = pts[3] - z; }
    else if (i === n - 1) { tx = x - pts[2 * i - 2]; tz = z - pts[2 * i - 1]; }
    else {
      let ax = x - pts[2 * i - 2], az = z - pts[2 * i - 1], bx = pts[2 * i + 2] - x, bz = pts[2 * i + 3] - z;
      const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb;
      tx = ax + bx; tz = az + bz; const tl = Math.hypot(tx, tz);
      if (tl < 1e-3) { tx = ax; tz = az; } else { tx /= tl; tz /= tl; m = Math.min(2.2, 1 / Math.max(0.3, tx * ax + tz * az)); }
    }
    const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz * hw * m, nz = tx * hw * m;
    const L = [x + nx, z + nz], R = [x - nx, z - nz];
    if (pl) {
      // quad pl, pr, R, L  -> ensure +y
      quadUp(P, y, pl, pr, R, L);
    }
    pl = L; pr = R;
  }
}
function quadUp(P, y, a, b, c, d) { triUp(P, y, a, b, c); triUp(P, y, a, c, d); }
function triUp(P, y, a, b, c) {
  const cr = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
  if (cr >= 0) P.push(a[0], y, a[1], b[0], y, b[1], c[0], y, c[1]); else P.push(a[0], y, a[1], c[0], y, c[1], b[0], y, b[1]);
}
function disc(P, x, z, r, y, seg = 10) { for (let i = 0; i < seg; i++) { const a1 = i / seg * TAU, a2 = (i + 1) / seg * TAU; triUp(P, y, [x, z], [x + Math.cos(a1) * r, z + Math.sin(a1) * r], [x + Math.cos(a2) * r, z + Math.sin(a2) * r]); } }
function meshFrom(P, mat, order) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const N = new Float32Array(P.length); for (let i = 1; i < N.length; i += 3) N[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.receiveShadow = true; scene.add(m); return m;
}
const SEASON_COL = {
  base: { spring: '#77a058', summer: '#6a8f4c', fall: '#8c9551', winter: '#e8edf1' },
  grass: { spring: '#7caa5d', summer: '#6c944e', fall: '#959c55', winter: '#eef2f5' },
  wood: { spring: '#4f8a3c', summer: '#467a36', fall: '#8a7a3a', winter: '#d9dfe3' },
  farm: { spring: '#6f5a3e', summer: '#6a5a38', fall: '#7d6440', winter: '#e3e6e8' },
  pitch: { spring: '#5fa64a', summer: '#56a043', fall: '#62a24c', winter: '#5c9c48' },
  shrub: { spring: '#4f8a40', summer: '#467d39', fall: '#7a6a35', winter: '#dfe5e8' },
  flower: { spring: '#c86a86', summer: '#d0905a', fall: '#a8703c', winter: '#e3e8eb' }
};
function buildGround() {
  const [x0, n0, x1, n1] = D.bounds; // x, north
  W.bounds = { x0, x1, z0: -n1, z1: -n0 };
  // base
  const base = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), GROUND.base = groundMat('#7fae58', 0, 1, { noise: 0.1, tex: 'grass' }));
  base.position.set((x0 + x1) / 2, 0, -(n0 + n1) / 2); base.renderOrder = -50; base.receiveShadow = true; scene.add(base);
  const layers = { water: [], pool: [], track: [], pitch: [], farm: [], wood: [], shrub: [], flower: [], grass: [], parking: [], plaza: [], construction: [], paved: [], playground: [] };
  const pitchLines = [];
  for (const a of D.a) {
    const kind = D.kinds[a[0]], rings = a[1].map(dec), name = a[2] >= 0 ? D.names[a[2]] : null;
    W.areas.push({ kind, rings, name, sport: a[3] });
    polyTris(rings, 0, layers[kind]);
    if (kind === 'pitch' || kind === 'track') { const r = rings[0]; const pts = Array.from(r).concat([r[0], r[1]]); ribbon(pts, 0.18, 0, pitchLines); }
  }
  const order = { farm: -45, wood: -45, grass: -44, flower: -43, shrub: -43, paved: -42, plaza: -41, construction: -41, playground: -41, parking: -40, pitch: -39, track: -39, water: -38, pool: -38 };
  const colors = { water: '#3f7ea6', pool: '#47b4dc', track: '#b5563d', pitch: '#5fa64a', farm: '#6f5a3e', wood: '#4f8a3c', shrub: '#4f8a40', flower: '#c86a86', grass: '#86bd5f', parking: '#5f6266', plaza: '#cfc6b6', construction: '#a3896a', paved: '#bdb8ad', playground: '#c49565' };
  const snowAmt = { water: 0.15, pool: 0, track: 0.6, pitch: 0.2, parking: 0.55, plaza: 0.55, paved: 0.6, construction: 0.8 };
  const noise = { grass: 0.12, wood: 0.15, farm: 0.14, shrub: 0.15, flower: 0.2, parking: 0.05, plaza: 0.06, construction: 0.12, paved: 0.05, playground: 0.1, track: 0.04, pitch: 0.05 };
  const ltex = { grass: 'grass', wood: 'grass', shrub: 'grass', flower: 'grass', pitch: 'grass', farm: 'gravel', parking: 'asphalt', plaza: 'pavers', paved: 'walk', construction: 'gravel', playground: 'gravel', track: 'concrete' };
  for (const k in layers) if (layers[k].length) { GROUND[k] = groundMat(colors[k], 50 + order[k], snowAmt[k] ?? 1, { phong: k === 'water' || k === 'pool', noise: (noise[k] || 0) * 0.6, stripes: k === 'pitch', tex: ltex[k] }); meshFrom(layers[k], GROUND[k], order[k]); }
  if (pitchLines.length) meshFrom(pitchLines, groundMat('#f4f4f0', 15, 0.3), -37);
  // water channels
  const WP = []; for (const [w10, p] of D.wl) ribbon(dec(p), w10 / 10, 0, WP);
  if (WP.length) meshFrom(WP, GROUND.water || (GROUND.water = groundMat('#3f7ea6', 12, 0.15, { phong: true })), -38);
  // roads
  const RP = [], RS = [], DASH = [];
  W.roadNodes = D.rn.map(([x, y]) => [x / 10, -y / 10]); W.roadAdj = W.roadNodes.map(() => []);
  const nodeW = new Float32Array(W.roadNodes.length);
  D.r.forEach(([a, b, k, w10, ni, p], ei) => {
    const kind = D.rkinds[k], w = w10 / 10, pts = dec(p);
    const major = w >= 9.5;
    ribbon(pts, w, 0, kind === 'service' || kind === 'driveway' || kind === 'aisle' ? RS : RP);
    nodeW[a] = Math.max(nodeW[a], w); nodeW[b] = Math.max(nodeW[b], w);
    const e = { a, b, kind, w, pts, name: ni >= 0 ? D.names[ni] : null, len: polyLen(pts) };
    W.roadEdges.push(e); W.roadAdj[a].push(ei); W.roadAdj[b].push(ei);
    if (major) { // dashed centre line
      let acc = 0; const n = pts.length / 2;
      for (let i = 0; i < n - 1; i++) {
        const ax = pts[2 * i], az = pts[2 * i + 1], bx = pts[2 * i + 2], bz = pts[2 * i + 3], L = Math.hypot(bx - ax, bz - az); if (L < 0.01) continue;
        const ux = (bx - ax) / L, uz = (bz - az) / L;
        for (let s = (9 - acc % 9) % 9; s < L; s += 9) { const s2 = Math.min(L, s + 3); ribbon([ax + ux * s, az + uz * s, ax + ux * s2, az + uz * s2], 0.16, 0, DASH); }
        acc += L;
      }
    }
  });
  W.roadNodes.forEach(([x, z], i) => { if (nodeW[i] > 0) disc(RP, x, z, nodeW[i] / 2, 0, 12); });
  GROUND.road = groundMat('#4f5256', 20, 0.25, { noise: 0.04, tex: 'asphalt' }); GROUND.service = groundMat('#5d6063', 19, 0.4, { noise: 0.04, tex: 'asphalt' });
  meshFrom(RS, GROUND.service, -36); meshFrom(RP, GROUND.road, -35);
  meshFrom(DASH, GROUND.dash = groundMat('#e2c254', 22, 0.2, { rough: 0.55 }), -34);
  // crosswalks
  const CW = [];
  for (let i = 0; i < D.cross.length; i += 3) {
    const x = D.cross[i] / 10, z = -D.cross[i + 1] / 10, ang = -D.cross[i + 2] / 100; const ux = Math.cos(ang), uz = Math.sin(ang), vx = -uz, vz = ux;
    for (let s = -4; s <= 4; s += 1.1) { const cx = x + vx * s, cz = z + vz * s; ribbon([cx - ux * 1.5, cz - uz * 1.5, cx + ux * 1.5, cz + uz * 1.5], 0.55, 0, CW); }
  }
  meshFrom(CW, GROUND.cross = groundMat('#efefea', 24, 0.2, { rough: 0.55 }), -33);
  // paths
  const PP = [], PC = [], PD = [];
  W.pathNodes = D.pn.map(([x, y]) => [x / 10, -y / 10]); W.pathAdj = W.pathNodes.map(() => []);
  D.p.forEach(([a, b, k, w10, p], ei) => {
    const kind = D.pkinds[k], w = w10 / 10, pts = dec(p);
    ribbon(pts, w, 0, kind === 'path' ? PD : kind === 'cycleway' ? PC : PP);
    const e = { a, b, kind, w, pts, len: polyLen(pts) };
    W.pathEdges.push(e); W.pathAdj[a].push(ei); W.pathAdj[b].push(ei);
    // seg grid for path proximity
    for (let i = 0; i < pts.length / 2 - 1; i++) { const k2 = gkey(Math.floor(pts[2 * i] / 20), Math.floor(pts[2 * i + 1] / 20)); if (!W.pathSegGrid.has(k2)) W.pathSegGrid.set(k2, []); W.pathSegGrid.get(k2).push(ei, i); }
  });
  W.pathNodes.forEach(([x, z], i) => { if (W.pathAdj[i].length > 1) { const w = Math.max(...W.pathAdj[i].map(e => W.pathEdges[e].w)); disc(PP, x, z, w / 2, 0, 8); } });
  GROUND.path = groundMat('#cfcac0', 30, 0.55, { noise: 0.03, tex: 'walk' }); GROUND.cycle = groundMat('#6a6c6e', 29, 0.55, { noise: 0.03, tex: 'asphalt' }); GROUND.dirt = groundMat('#a8946f', 28, 0.8, { noise: 0.06, tex: 'gravel' });
  meshFrom(PD, GROUND.dirt, -32); meshFrom(PC, GROUND.cycle, -31); meshFrom(PP, GROUND.path, -30);
  // hedges and walls
  const hedge = [], wall = [];
  for (const [k, p] of D.bar) { const pts = dec(p); for (let i = 0; i < pts.length / 2 - 1; i++) { const ax = pts[2 * i], az = pts[2 * i + 1], bx = pts[2 * i + 2], bz = pts[2 * i + 3], L = Math.hypot(bx - ax, bz - az); if (L < 0.2) continue; const g = new THREE.BoxGeometry(L, k ? 0.8 : 1.2, k ? 0.35 : 0.9); g.rotateY(-Math.atan2(bz - az, bx - ax)); g.translate((ax + bx) / 2, k ? 0.4 : 0.6, (az + bz) / 2); (k ? wall : hedge).push(g); } }
  if (hedge.length) { const m = new THREE.Mesh(mergeGeoms(hedge), snowify(new THREE.MeshLambertMaterial({ color: 0x3f6f35 }), 1)); m.castShadow = m.receiveShadow = true; scene.add(m); W.hedgeMat = m.material; }
  if (wall.length) { const m = new THREE.Mesh(mergeGeoms(wall), snowify(new THREE.MeshLambertMaterial({ color: 0xb4a994 }), 1)); m.castShadow = m.receiveShadow = true; scene.add(m); }
}
// ground occlusion/lawn map: rasterise footprints, canopies and hard surfaces, blur in JS, upload as one RGBA texture
function boxBlur(src, w, h, r, passes = 2) {
  const tmp = new Float32Array(src.length); let a = src, b = tmp;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) { let acc = 0; const o = y * w; for (let x = -r; x <= r; x++) acc += a[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { b[o + x] = acc / (2 * r + 1); acc += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += b[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = acc / (2 * r + 1); acc += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}
function buildGAO() {
  const bd = W.bounds, pad = 80, x0 = bd.x0 - pad, z0 = bd.z0 - pad, wm = bd.x1 - bd.x0 + 2 * pad, hm = bd.z1 - bd.z0 + 2 * pad;
  const res = Q.post ? 1 : 0.5, w = Math.ceil(wm * res), h = Math.ceil(hm * res);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true });
  const ring = r => { g.moveTo((r[0] - x0) * res, (r[1] - z0) * res); for (let i = 2; i < r.length; i += 2) g.lineTo((r[i] - x0) * res, (r[i + 1] - z0) * res); g.closePath(); };
  const chan = () => { const d = g.getImageData(0, 0, w, h).data, f = new Float32Array(w * h); for (let i = 0; i < f.length; i++) f[i] = d[i * 4] / 255; return f; };
  // R: building footprints -> ambient occlusion around walls
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.beginPath();
  for (const B of W.bld) { if ((B.part && B.mh > 1) || B.type === 'roof') continue; ring(B.rings[0]); }
  g.fill('evenodd');
  const foot = chan(); const ao = boxBlur(Float32Array.from(foot), w, h, Math.max(1, Math.round(1.6 * res)), 3);
  // G: tree canopies (LiDAR crowns)
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,0.7)';
  const LT = D.ltrees || [];
  for (let i = 0; i < LT.length; i += 4) { const x = (LT[i] / 10 - x0) * res, z = (-LT[i + 1] / 10 - z0) * res, r = LT[i + 3] / 10 * 0.8 * res; g.beginPath(); g.arc(x, z, Math.max(1, r), 0, TAU); g.fill(); }
  const shade = boxBlur(chan(), w, h, Math.max(1, Math.round(2 * res)), 2);
  // B: lawn mask (grass blades grow here)
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000'; g.strokeStyle = '#000'; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const a of W.areas) if (!['grass', 'wood', 'shrub', 'flower', 'farm'].includes(a.kind)) { g.beginPath(); a.rings.forEach(ring); g.fill('evenodd'); }
  const line = (pts, wd) => { g.lineWidth = wd * res; g.beginPath(); g.moveTo((pts[0] - x0) * res, (pts[1] - z0) * res); for (let i = 2; i < pts.length; i += 2) g.lineTo((pts[i] - x0) * res, (pts[i + 1] - z0) * res); g.stroke(); };
  for (const e of W.roadEdges) line(e.pts, e.w + 1.2);
  for (const e of W.pathEdges) line(e.pts, e.w + 0.5);
  for (const [w10, p] of D.wl) line(dec(p), w10 / 10 + 1);
  g.beginPath(); for (const B of W.bld) if (!B.part || B.mh < 1) ring(B.rings[0]); g.fill('evenodd');
  const lawn = chan();
  const px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { px[i * 4] = Math.min(255, ao[i] * (1 - foot[i] * 0.6) * 255); px[i * 4 + 1] = Math.min(255, shade[i] * 255); px[i * 4 + 2] = lawn[i] > 0.5 ? 255 : 0; px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  GAO.tex.value = t; GAO.rect.value.set(x0, z0, 1 / wm, 1 / hm); GAO.data = { px, w, h, x0, z0, res };
}
function gaoAt(x, z) { const G = GAO.data; if (!G) return [0, 0, 1]; const i = Math.floor((x - G.x0) * G.res), j = Math.floor((z - G.z0) * G.res); if (i < 0 || j < 0 || i >= G.w || j >= G.h) return [0, 0, 1]; const k = (j * G.w + i) * 4; return [G.px[k] / 255, G.px[k + 1] / 255, G.px[k + 2] / 255]; }
function polyLen(p) { let L = 0; for (let i = 0; i < p.length / 2 - 1; i++) L += Math.hypot(p[2 * i + 2] - p[2 * i], p[2 * i + 3] - p[2 * i + 1]); return L; }
function nearPath(x, z, d) {
  const ci = Math.floor(x / 20), cj = Math.floor(z / 20);
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
    const L = W.pathSegGrid.get(gkey(i, j)); if (!L) continue;
    for (let k = 0; k < L.length; k += 2) { const e = W.pathEdges[L[k]], s = L[k + 1], p = e.pts; const r = segDist(x, z, p[2 * s], p[2 * s + 1], p[2 * s + 2], p[2 * s + 3]); if (r[0] < d) return { d: r[0], e, s, ang: Math.atan2(p[2 * s + 3] - p[2 * s + 1], p[2 * s + 2] - p[2 * s]) }; }
  }
  return null;
}
function applySeasonGround() {
  const s = ENV.season;
  GROUND.base.color.set(SEASON_COL.base[s]);
  for (const k of ['grass', 'wood', 'farm', 'pitch', 'shrub', 'flower']) if (GROUND[k]) GROUND[k].color.set(SEASON_COL[k][s]);
  if (W.hedgeMat) W.hedgeMat.color.set(s === 'fall' ? '#6a6a34' : '#3f6f35');
}
