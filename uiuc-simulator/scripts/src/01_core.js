// ===================================================================== three.js r170 (ES module) with a Lambert/Phong -> PBR shim
const THREE = Object.assign({}, THREE0);
THREE.MeshLambertMaterial = class extends THREE0.MeshStandardMaterial { constructor(p = {}) { super(Object.assign({ roughness: 0.86, metalness: 0 }, p)); } };
THREE.MeshPhongMaterial = class extends THREE0.MeshStandardMaterial { constructor(p = {}) { const { shininess, specular, ...r } = p; super(Object.assign({ roughness: shininess ? Math.max(0.06, 1 - shininess / 110) : 0.5, metalness: 0 }, r)); } };
// ===================================================================== core
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967295; }
let _seed = 12345;
const rnd = () => { _seed = (_seed * 16807) % 2147483647; return (_seed - 1) / 2147483646; };
const store = {
  get(k, d) { try { const v = localStorage.getItem('ilsim.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ilsim.' + k, JSON.stringify(v)); } catch (e) { } }
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const COL = h => new THREE.Color(h);

// decode delta-encoded decimetre ring -> flat [x,z,...] world metres (z = -north)
function dec(a) {
  const o = new Float32Array(a.length); let x = 0, y = 0;
  for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o[i] = x / 10; o[i + 1] = -y / 10; }
  return o;
}
function ringArea(r) { let s = 0; const n = r.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; s += r[2 * i] * r[2 * j + 1] - r[2 * j] * r[2 * i + 1]; } return s / 2; }
function ringCentroid(r) {
  const n = r.length / 2; let a = 0, cx = 0, cz = 0;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, c = r[2 * i] * r[2 * j + 1] - r[2 * j] * r[2 * i + 1]; a += c; cx += (r[2 * i] + r[2 * j]) * c; cz += (r[2 * i + 1] + r[2 * j + 1]) * c; }
  if (Math.abs(a) < 1e-6) { let x = 0, z = 0; for (let i = 0; i < n; i++) { x += r[2 * i]; z += r[2 * i + 1]; } return [x / n, z / n]; }
  return [cx / (3 * a), cz / (3 * a)];
}
function pip(x, z, r) {
  let c = false; const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = r[2 * i], zi = r[2 * i + 1], xj = r[2 * j], zj = r[2 * j + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi) c = !c;
  }
  return c;
}
function segDist(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, L = dx * dx + dz * dz;
  let t = L > 0 ? ((px - x1) * dx + (pz - z1) * dz) / L : 0; t = clamp(t, 0, 1);
  const cx = x1 + dx * t, cz = z1 + dz * t; return [Math.hypot(px - cx, pz - cz), cx, cz];
}
// oriented bounding box of a ring (min-area over edge directions)
function obb(r) {
  const n = r.length / 2; let best = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; let ux = r[2 * j] - r[2 * i], uz = r[2 * j + 1] - r[2 * i + 1]; const L = Math.hypot(ux, uz); if (L < 0.5) continue; ux /= L; uz /= L;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let k = 0; k < n; k++) { const x = r[2 * k], z = r[2 * k + 1], a = x * ux + z * uz, b = -x * uz + z * ux; if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b; }
    const ar = (a1 - a0) * (b1 - b0);
    if (!best || ar < best.ar) best = { ar, ux, uz, a0, a1, b0, b1 };
  }
  if (!best) return null;
  let { ux, uz, a0, a1, b0, b1 } = best; let ha = (a1 - a0) / 2, hb = (b1 - b0) / 2; const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2;
  const cx = ca * ux - cb * uz, cz = ca * uz + cb * ux;
  if (hb > ha) { const t = ha; ha = hb; hb = t; const nx = -uz, nz = ux; ux = nx; uz = nz; }
  return { cx, cz, ux, uz, vx: -uz, vz: ux, a: ha, b: hb, area: best.ar };
}

// ---------------------------------------------------------------- simple geometry merging
function mergeGeoms(list, withColor) {
  const parts = list.map(g => { const n = g.index ? g.toNonIndexed() : g; n.userData.color = g.userData.color; n.userData.pbr = g.userData.pbr; return n; });
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = withColor ? new Float32Array(n * 3) : null, pbr = parts.some(g => g.userData.pbr) ? new Float32Array(n * 2) : null;
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (col) { const c = g.userData.color || new THREE.Color(1, 1, 1); for (let i = 0; i < g.attributes.position.count; i++) { col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b; } }
    if (pbr) { const p = g.userData.pbr || [0.85, 0]; for (let i = 0; i < g.attributes.position.count; i++) { pbr[(o + i) * 2] = p[0]; pbr[(o + i) * 2 + 1] = p[1]; } }
    o += g.attributes.position.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (pbr) m.setAttribute('pbr', new THREE.BufferAttribute(pbr, 2));
  return m;
}
function G(geo, x = 0, y = 0, z = 0, color, rx = 0, ry = 0, rz = 0) {
  if (rx || ry || rz) geo.rotateX(rx).rotateY(ry).rotateZ(rz);
  geo.translate(x, y, z); if (color) geo.userData.color = COL(color); return geo;
}
const box = (w, h, d, x, y, z, c) => G(new THREE.BoxGeometry(w, h, d), x, y, z, c);
// soft-edged box (characters, furniture): radius as a fraction of the smallest side
function rbox(w, h, d, k = 0.42, seg = 2) { return new RoundedBoxGeometry(w, h, d, seg, Math.max(0.004, Math.min(w, h, d) * k)); }
const cyl = (r1, r2, h, s, x, y, z, c) => G(new THREE.CylinderGeometry(r1, r2, h, s), x, y, z, c);
const sph = (r, x, y, z, c, ws = 10, hs = 8) => G(new THREE.SphereGeometry(r, ws, hs), x, y, z, c);

// ---------------------------------------------------------------- quality
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
// post: 0 none, 1 MSAA+bloom+grade. sbox: shadow half-extent (m). treeNear: radius of full-detail trees. grass: radius of grass blades (0 = off)
const QUAL = {
  low: { pr: 1, shadow: 0, sbox: 80, npc: 45, cars: 16, dd: 1100, trees: 0.6, post: 0, treeNear: 60, grass: 0, oct: 3 },
  medium: { pr: 1.25, shadow: 2048, sbox: 105, npc: 90, cars: 28, dd: 1700, trees: 1, post: 1, treeNear: 120, grass: 24, oct: 4 },
  high: { pr: 2, shadow: 4096, sbox: 150, npc: 140, cars: 40, dd: 2600, trees: 1, post: 1, treeNear: 190, grass: 38, oct: 5 }
};
const SET = Object.assign({ quality: IS_TOUCH ? 'low' : 'medium', timeMode: 'live', timeScale: 10, season: 'auto', weather: 'auto', sens: 1, invert: false, volume: 0.7, labels: true }, store.get('settings', {}));
let Q = QUAL[SET.quality] || QUAL.medium;

// ---------------------------------------------------------------- renderer / scene / post
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !Q.post && !IS_TOUCH, powerPreference: 'high-performance', stencil: false });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.pr));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = Q.shadow > 0;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
const MAXANI = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 4200);
scene.fog = new THREE.FogExp2(0xbfd4ea, 0.0006);
// colour grade: gentle saturation + vignette, applied in linear HDR before tone mapping
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1.0 }, uVig: { value: 0.32 }, uLift: { value: new THREE.Vector3(0, 0, 0) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat, uVig; uniform vec3 uLift; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
      c.rgb = max(mix(vec3(l), c.rgb, uSat), 0.) + uLift;
      vec2 d = vUv - 0.5; c.rgb *= 1. - uVig * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
      gl_FragColor = c; }`
};
let composer = null, bloomPass = null, gradePass = null;
function setupPost() {
  if (!Q.post) return;
  const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.2, 0.55, 1.1);
  composer.addPass(bloomPass);
  gradePass = new ShaderPass(GRADE); composer.addPass(gradePass);
  composer.addPass(new OutputPass());
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
}
setupPost();
function renderFrame() { if (composer && TUNE.post) composer.render(); else renderer.render(scene, camera); }
function setPR(pr) { renderer.setPixelRatio(pr); if (composer) { composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight); } }
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); if (composer) composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (window.onMapResize) onMapResize(); });

// ---------------------------------------------------------------- textures (procedural, generated offline; see scripts/textures.py)
const TEXL = new THREE.TextureLoader(), TEXC = {};
function tex(name, srgb = false) {
  if (TEXC[name]) return TEXC[name];
  const t = TEXL.load('tex/' + name + '.webp');
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAXANI; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return (TEXC[name] = t);
}

// shared uniforms
const U = { snow: { value: 0 }, time: { value: 0 }, night: { value: 0 }, wet: { value: 0 } };
// ground occlusion map (R: building AO, G: tree shade, B: lawn mask), built in buildGround
const GAO = { tex: { value: null }, rect: { value: new THREE.Vector4(0, 0, 1, 1) } };
const NOISE_GLSL = `float h12(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x), mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x), f.y); }`;
// texture specs for ground layers: c colour/pattern map, n normal map, s tile size (m), k brightness normaliser, m mode
const GTEX = {
  grass: { c: 'grass_c', n: 'grass_n', s: 3.2, m: 'grass', ns: 0.6 },
  asphalt: { c: 'asphalt_c', n: 'asphalt_n', s: 5, k: 2.6, ns: 0.8 },
  walk: { c: 'sidewalk_c', n: 'sidewalk_n', s: 3, k: 1.17, ns: 0.7 },
  pavers: { c: 'pavers_c', n: 'pavers_n', s: 2, m: 'pavers', ns: 0.9 },
  gravel: { c: 'flat_c', n: 'flat_n', s: 4, k: 1.35, ns: 0.8 },
  concrete: { c: 'concrete_c', n: 'concrete_n', s: 6, k: 1.15, ns: 0.6 }
};
// composable material patches for MeshStandardMaterial: snow on upward faces, textured ground, wetness/puddles, AO map, mowing stripes, canopy shading
function patchMat(mat, o = {}) {
  const snow = o.snow ?? 0, key = JSON.stringify(o), T = o.tex ? GTEX[o.tex] : null;
  if (T) { mat.userData.tc = tex(T.c, false); mat.userData.tn = tex(T.n); }
  if (o.roof) { mat.userData.rt = tex('roof_c'); mat.userData.rtn = tex('roof_n'); mat.userData.rf = tex('flat_c'); mat.userData.rfn = tex('flat_n'); }
  mat.onBeforeCompile = sh => {
    sh.uniforms.uSnow = U.snow; sh.uniforms.uWet = U.wet; sh.uniforms.uTime = U.time; sh.uniforms.uGAO = GAO.tex; sh.uniforms.uGAOr = GAO.rect;
    if (T) { sh.uniforms.uTC = { value: mat.userData.tc }; sh.uniforms.uTN = { value: mat.userData.tn }; }
    if (o.roof) { sh.uniforms.uRT = { value: mat.userData.rt }; sh.uniforms.uRTN = { value: mat.userData.rtn }; sh.uniforms.uRF = { value: mat.userData.rf }; sh.uniforms.uRFN = { value: mat.userData.rfn }; }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUpN; varying vec3 vGP; varying float vLY; varying vec3 vWN;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
#ifdef USE_INSTANCING
 vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
#else
 vWN = normalize(mat3(modelMatrix) * objectNormal);
#endif
 vUpN = vWN.y;
 vLY = objectNormal.y;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
 vGP = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
#else
 vGP = (modelMatrix * vec4(transformed, 1.)).xyz;
#endif`);
    let F = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vUpN; varying vec3 vGP; varying float vLY; varying vec3 vWN; uniform float uSnow, uWet, uTime; uniform sampler2D uGAO; uniform vec4 uGAOr;
${T ? 'uniform sampler2D uTC, uTN;' : ''}${o.roof ? 'uniform sampler2D uRT, uRTN, uRF, uRFN;' : ''}
${NOISE_GLSL}
float pmSnow = 0., pmWet = 0., pmAO = 1., pmRough = -1., pmSpk = 0.; vec3 pmN = vec3(0., 0., 1.);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
${o.gao ? 'vec4 ga = texture2D(uGAO, (vGP.xz - uGAOr.xy) * uGAOr.zw); pmAO = 1. - ga.r * 0.62 - ga.g * 0.22;' : ''}
${T ? `
  vec2 tuv = vGP.xz / ${T.s.toFixed(2)};
  float am = smoothstep(0.3, 0.7, vnoise(vGP.xz * 0.045));
  vec2 tuv2 = mat2(0.8, -0.6, 0.6, 0.8) * tuv * 0.43 + 0.31;
  vec4 tc = mix(texture2D(uTC, tuv), texture2D(uTC, tuv2), am);
  vec3 tn = mix(texture2D(uTN, tuv).xyz, texture2D(uTN, tuv2).xyz, am) * 2. - 1.;
  pmN = normalize(vec3(tn.xy * ${T.ns.toFixed(2)}, tn.z));
  ${T.m === 'grass' ? `diffuseColor.rgb *= (0.5 + 0.78 * tc.r) * mix(vec3(1.), vec3(1.22, 1.06, 0.62), tc.g * 0.55); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 0.98, 0.7), smoothstep(0.55, 0.9, tc.b) * 0.45); pmRough = 0.92;`
      : T.m === 'pavers' ? `diffuseColor.rgb = mix(diffuseColor.rgb * tc.r * 1.18, vec3(0.42, 0.40, 0.37), tc.g); pmRough = 0.82 + 0.15 * tc.g;`
      : `diffuseColor.rgb *= tc.r * ${(T.k || 1).toFixed(3)}; pmRough = clamp(0.7 + (0.5 - tc.r) * 0.4, 0.5, 0.97);`}
` : ''}
${o.roof ? `{ vec3 Nw = normalize(vWN);
  if (Nw.y > 0.96) { vec2 t = vGP.xz / 7.; float b = texture2D(uRF, t).r; diffuseColor.rgb *= 0.7 + 0.5 * b; pmN = texture2D(uRFN, t).xyz * 2. - 1.; pmRough = 0.93; }
  else if (Nw.y > 0.18) { vec2 d = normalize(Nw.xz + 1e-5); vec2 a = vec2(-d.y, d.x); vec2 t = vec2(dot(vGP.xz, a), dot(vGP.xz, d) / max(Nw.y, 0.25)) / 2.8; float b = texture2D(uRT, t).r; diffuseColor.rgb *= 0.5 + 0.7 * b; pmN = texture2D(uRTN, t).xyz * 2. - 1.; pmRough = 0.78; }
  else { diffuseColor.rgb *= 0.93 + 0.1 * vnoise(vGP.xz * 2. + vGP.y); pmRough = 0.85; } }` : ''}
${o.water ? `pmN = normalize(vec3((vnoise(vGP.xz * 0.7 + uTime * vec2(0.31, 0.12)) - vnoise(vGP.xz * 0.7 + uTime * vec2(0.31, 0.12) + vec2(0.3, 0.)) ) * 1.6 + (vnoise(vGP.xz * 2.3 - uTime * 0.4) - 0.5) * 0.12, (vnoise(vGP.xz * 0.8 - uTime * vec2(0.1, 0.27) + 5.) - vnoise(vGP.xz * 0.8 - uTime * vec2(0.1, 0.27) + vec2(5., 5.3))) * 1.6, 1.)); pmRough = 0.035;` : ''}
${o.ground ? `{ float gn = vnoise(vGP.xz*0.06)*0.55 + vnoise(vGP.xz*0.27)*0.3 + vnoise(vGP.xz*1.3)*0.15; diffuseColor.rgb *= ${(1 - o.ground).toFixed(3)} + ${(2 * o.ground).toFixed(3)}*gn; }` : ''}
${o.stripes ? 'diffuseColor.rgb *= 0.9 + 0.1*step(0.5, fract(vGP.x/7.0));' : ''}
${o.leaf ? 'diffuseColor.rgb *= mix(0.6, 1.12, smoothstep(-0.7, 0.9, vLY));' : ''}
${o.wet !== false ? `{ float up = smoothstep(0.6, 0.95, vUpN); float pud = smoothstep(0.52, 0.74, vnoise(vGP.xz * 0.11) * 0.7 + vnoise(vGP.xz * 0.6) * 0.3); pmWet = uWet * up * mix(0.55, 1., pud); diffuseColor.rgb *= 1. - pmWet * 0.42; }` : ''}
${snow ? `{ float sn = clamp(uSnow*${snow.toFixed(2)},0.,1.) * smoothstep(0.35, 0.8, vUpN); float drift = vnoise(vGP.xz*0.35)*0.6 + vnoise(vGP.xz*2.1)*0.4; sn *= smoothstep(0.08, 0.32, drift + sn * 0.6 - 0.3); vec3 sc = vec3(0.8,0.83,0.88) * (0.92 + 0.1*drift); diffuseColor.rgb = mix(diffuseColor.rgb, sc, sn); pmSnow = sn; pmWet *= 1. - sn; pmSpk = step(0.9975, h12(floor(vGP.xz * 31.) + floor(vGP.y * 31.))) * sn; }` : ''}
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
 if (pmRough >= 0.) roughnessFactor = pmRough;
 roughnessFactor = mix(roughnessFactor, 0.62, pmSnow); roughnessFactor = mix(roughnessFactor, 0.06, pmSpk);
 roughnessFactor = mix(roughnessFactor, 0.035, pmWet);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
${o.roof ? ` { vec3 Nw = normalize(vWN); vec3 Tw = abs(Nw.y) > 0.96 ? vec3(1., 0., 0.) : normalize(vec3(-Nw.z, 0., Nw.x)); vec3 Bw = cross(Nw, Tw); vec3 nw = normalize(Tw * pmN.x + Bw * pmN.y + Nw * pmN.z); nw = normalize(mix(nw, Nw, max(pmSnow, pmWet * 0.8))); normal = normalize((viewMatrix * vec4(nw, 0.)).xyz); }` : ''}
${T || o.water ? ` { vec3 nw = normalize(vec3(pmN.x, pmN.z, -pmN.y)); vec3 snw = normalize(vec3(vnoise(vGP.xz * 1.3) - 0.5, 2.2, vnoise(vGP.xz * 1.3 + 3.7) - 0.5) + vec3(vnoise(vGP.xz * 7.) - 0.5, 0., vnoise(vGP.xz * 7. + 1.3) - 0.5) * 0.5); nw = normalize(mix(nw, snw, pmSnow)); nw = normalize(mix(nw, vec3(0., 1., 0.), pmWet * 0.9)); normal = normalize((viewMatrix * vec4(nw, 0.)).xyz); }` : ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
 reflectedLight.indirectDiffuse *= pmAO; reflectedLight.indirectSpecular *= pmAO; reflectedLight.directDiffuse *= mix(1., pmAO, 0.35);`);
    sh.fragmentShader = F;
  };
  mat.customProgramCacheKey = () => 'pm3' + key;
  return mat;
}
const snowify = (mat, amount = 1) => patchMat(mat, { snow: amount });
// per-vertex roughness/metalness from a 'pbr' attribute (cars: glossy paint, glass, rubber)
function pbrMat(mat, snow = 0) {
  patchMat(mat, { snow, wet: false });
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 pbr; varying vec2 vPbr;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPbr = pbr;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPbr;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n roughnessFactor = mix(vPbr.x, 0.62, pmSnow); metalnessFactor = vPbr.y * (1. - pmSnow);'); };
  const pk = mat.customProgramCacheKey; mat.customProgramCacheKey = () => pk.call(mat) + 'pbr';
  return mat;
}

// ---------------------------------------------------------------- sky: Preetham daylight (from three.js Sky) + procedural cloud deck + night glow
const SKYU = {
  sunPosition: { value: V3(0, 1, 0) }, up: { value: V3(0, 1, 0) }, turbidity: { value: 2.5 }, rayleigh: { value: 1.2 }, mieCoefficient: { value: 0.005 }, mieDirectionalG: { value: 0.8 },
  uGain: { value: 1 }, uCloud: { value: 0.2 }, uWind: { value: new THREE.Vector2() }, uNight: { value: 0 }, uGround: { value: COL('#7d7a5e') }, uSunCol: { value: COL('#fff') }, uAmb: { value: COL('#9ab') }, uOvercast: { value: COL('#888') }, uFogCol: { value: COL('#bcd') }
};
const SKY_VS = `uniform vec3 sunPosition; uniform float rayleigh, turbidity, mieCoefficient; uniform vec3 up;
varying vec3 vWorldPosition, vSunDirection, vBetaR, vBetaM; varying float vSunfade, vSunE;
const float e = 2.71828182845904523536028747135266249775724709369995957; const float pi = 3.141592653589793238462643383279502884197169;
const vec3 totalRayleigh = vec3(5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5);
const vec3 MieConst = vec3(1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14);
const float cutoffAngle = 1.6110731556870734; const float steepness = 1.5; const float EE = 1000.0;
float sunIntensity(float zenithAngleCos){ zenithAngleCos = clamp(zenithAngleCos, -1.0, 1.0); return EE * max(0.0, 1.0 - pow(e, -((cutoffAngle - acos(zenithAngleCos)) / steepness))); }
vec3 totalMie(float T){ float c = (0.2 * T) * 10E-18; return 0.434 * c * MieConst; }
void main(){
  vec4 worldPosition = modelMatrix * vec4(position, 1.0); vWorldPosition = worldPosition.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w;
  vSunDirection = normalize(sunPosition); vSunE = sunIntensity(dot(vSunDirection, up));
  vSunfade = 1.0 - clamp(1.0 - exp((sunPosition.y / 450000.0)), 0.0, 1.0);
  float rayleighCoefficient = rayleigh - (1.0 * (1.0 - vSunfade));
  vBetaR = totalRayleigh * rayleighCoefficient; vBetaM = totalMie(turbidity) * mieCoefficient;
}`;
const SKY_FS = `varying vec3 vWorldPosition, vSunDirection, vBetaR, vBetaM; varying float vSunfade, vSunE;
uniform float mieDirectionalG, uGain, uCloud, uNight; uniform vec3 up, uGround, uSunCol, uAmb, uOvercast, uFogCol; uniform vec2 uWind;
const float pi = 3.141592653589793238462643383279502884197169;
const float rayleighZenithLength = 8.4E3; const float mieZenithLength = 1.25E3;
const float sunAngularDiameterCos = 0.99995;
const float THREE_OVER_SIXTEENPI = 0.05968310365946075; const float ONE_OVER_FOURPI = 0.07957747154594767;
float rayleighPhase(float c){ return THREE_OVER_SIXTEENPI * (1.0 + pow(c, 2.0)); }
float hgPhase(float c, float g){ float g2 = pow(g, 2.0); float inv = 1.0 / pow(1.0 - 2.0 * g * c + g2, 1.5); return ONE_OVER_FOURPI * ((1.0 - g2) * inv); }
float sh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(sh(i), sh(i + vec2(1, 0)), f.x), mix(sh(i + vec2(0, 1)), sh(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.; for (int i = 0; i < OCT; i++){ s += a * sn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s; }
void main(){
  vec3 direction = normalize(vWorldPosition - cameraPosition);
  vec3 dir = direction;
  float zenithAngle = acos(max(0.0, dot(up, direction)));
  float inverse = 1.0 / (cos(zenithAngle) + 0.15 * pow(93.885 - ((zenithAngle * 180.0) / pi), -1.253));
  float sR = rayleighZenithLength * inverse; float sM = mieZenithLength * inverse;
  vec3 Fex = exp(-(vBetaR * sR + vBetaM * sM));
  float cosTheta = dot(direction, vSunDirection);
  float rPhase = rayleighPhase(cosTheta * 0.5 + 0.5); vec3 betaRTheta = vBetaR * rPhase;
  float mPhase = hgPhase(cosTheta, mieDirectionalG); vec3 betaMTheta = vBetaM * mPhase;
  vec3 Lin = pow(vSunE * ((betaRTheta + betaMTheta) / (vBetaR + vBetaM)) * (1.0 - Fex), vec3(1.5));
  Lin *= mix(vec3(1.0), pow(vSunE * ((betaRTheta + betaMTheta) / (vBetaR + vBetaM)) * Fex, vec3(1.0 / 2.0)), clamp(pow(1.0 - dot(up, vSunDirection), 5.0), 0.0, 1.0));
  vec3 L0 = vec3(0.1) * Fex;
  float sundisk = smoothstep(sunAngularDiameterCos, sunAngularDiameterCos + 0.00002, cosTheta);
  L0 += (vSunE * 19000.0 * Fex) * sundisk * DISK;
  vec3 texColor = (Lin + L0) * 0.04 + vec3(0.0, 0.0003, 0.00075);
  vec3 col = pow(texColor, vec3(1.0 / (1.2 + (1.2 * vSunfade)))) * uGain;
  // night: deep blue gradient with a warm light-pollution glow at the horizon (Champaign-Urbana)
  float hy = max(dir.y, 0.);
  col += uNight * (mix(vec3(0.011, 0.0095, 0.011), vec3(0.0012, 0.002, 0.0055), smoothstep(0., 0.3, hy)) );
  // overcast flattens the sky toward grey
  col = mix(col, uOvercast * (0.85 + 0.25 * hy), smoothstep(0.55, 1.0, uCloud) * 0.85);
  // cloud deck
  if (dir.y > 0.) {
    vec2 cp = dir.xz / (dir.y + 0.1) * 1.25 + uWind;
    float d = fbm(cp * 0.9);
    float th = 1.02 - uCloud * 0.95;
    float cov = smoothstep(th - 0.06, th + 0.24, d) * smoothstep(0.0, 0.16, dir.y);
    float d2 = fbm(cp * 0.9 + vSunDirection.xz * 0.12);
    float lit = clamp(0.62 + (d - d2) * 4.0, 0.15, 1.25);
    float fwd = 0.6 + 1.6 * hgPhase(cosTheta, 0.62) * 4.;
    vec3 cc = uAmb * (0.78 + 0.22 * hy) + uSunCol * lit * fwd;
    cc *= mix(1., 0.55, smoothstep(0.6, 1., uCloud) * smoothstep(th, th + 0.5, d));
    col = mix(col, cc, cov * 0.96);
  }
  // below the horizon: ground bounce colour (matters for reflections and the environment light)
  col = mix(col, BELOW, smoothstep(0.0, -0.08, dir.y));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function skyMaterial(disk) {
  return new THREE.ShaderMaterial({ uniforms: SKYU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false, defines: { DISK: disk ? '1.0' : '0.0', OCT: String(Q.oct), BELOW: disk ? 'uFogCol' : 'uGround' } });
}
const sky = (() => {
  const g = new THREE.SphereGeometry(1, 48, 24);
  const m = skyMaterial(true);
  const mesh = new THREE.Mesh(g, m); mesh.scale.setScalar(3200); mesh.renderOrder = -100; mesh.frustumCulled = false; scene.add(mesh);
  // stars
  const sp = []; for (let i = 0; i < 2200; i++) { const u = Math.random(), v = Math.random() * 0.95 + 0.05, th = u * TAU, r = Math.sqrt(1 - v * v); sp.push(Math.cos(th) * r * 3000, v * 3000, Math.sin(th) * r * 3000); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  stars.renderOrder = -99; stars.frustumCulled = false; scene.add(stars);
  // moon
  const mc = document.createElement('canvas'); mc.width = mc.height = 128; const x = mc.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.42, 'rgba(240,240,225,1)'); gr.addColorStop(0.5, 'rgba(200,210,255,0.25)'); gr.addColorStop(1, 'rgba(200,210,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(mc), fog: false, depthWrite: false, transparent: true }));
  moon.scale.set(200, 200, 1); moon.renderOrder = -98; scene.add(moon);
  // environment: a second sky (no sun disc, which the sun light already covers) rendered into a cube map, PMREM-filtered by three
  const envScene = new THREE.Scene(); const em = new THREE.Mesh(g, skyMaterial(false)); em.scale.setScalar(1000); envScene.add(em);
  const cubeRT = new THREE.WebGLCubeRenderTarget(Q.post ? 128 : 64, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(1, 3000, cubeRT); envScene.add(cubeCam);
  return { mesh, m, stars, moon, envScene, cubeRT, cubeCam, last: null, fog: COL('#bcd') };
})();
scene.environment = sky.cubeRT.texture;
// re-render the environment when the sky has changed enough; also read back the horizon colour so fog matches the sky
const _hb = new Uint16Array(4 * 4);
function updateSkyEnv(force) {
  const s = [ENV.sunEl, ENV.cloud, ENV.night, SKYU.uWind.value.x];
  const L = sky.last;
  if (!force && L && Math.abs(s[0] - L[0]) < 0.6 && Math.abs(s[1] - L[1]) < 0.04 && Math.abs(s[2] - L[2]) < 0.04 && Math.abs(s[3] - L[3]) < 0.4) return;
  sky.last = s;
  sky.cubeCam.update(renderer, sky.envScene);
  sky.cubeRT.texture.needsPMREMUpdate = true;
  // horizon probe: four side faces, a row just above the middle
  const n = sky.cubeRT.width, row = Math.floor(n * 0.56); let r = 0, g = 0, b = 0, k = 0;
  try {
    for (const f of [0, 1, 4, 5]) for (const px of [0.25, 0.75]) {
      renderer.readRenderTargetPixels(sky.cubeRT, Math.floor(n * px), row, 2, 2, _hb, f);
      for (let i = 0; i < 4; i++) { r += THREE.DataUtils.fromHalfFloat(_hb[i * 4]); g += THREE.DataUtils.fromHalfFloat(_hb[i * 4 + 1]); b += THREE.DataUtils.fromHalfFloat(_hb[i * 4 + 2]); k++; }
    }
    if (k && isFinite(r + g + b)) sky.fog.setRGB(r / k, g / k, b / k);
  } catch (e) { }
}

const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b7a55, 0.2); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 4);
sun.castShadow = Q.shadow > 0;
sun.shadow.mapSize.set(Q.shadow || 1024, Q.shadow || 1024);
Object.assign(sun.shadow.camera, { left: -Q.sbox, right: Q.sbox, top: Q.sbox, bottom: -Q.sbox, near: 10, far: 900 });
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.35 * Q.sbox / 90 * (2048 / (Q.shadow || 2048)); sun.shadow.radius = 2;
scene.add(sun); scene.add(sun.target);

// ---------------------------------------------------------------- time / season / weather
const ENV = { min: 12 * 60, day: 0, dow: 2, season: 'fall', weather: 'clear', night: 0, sunEl: 40, sunDir: V3(0, 1, 0), dst: false, live: true, cloud: 0.2, rain: 0, snowfall: 0, fog: 0 };
function chicagoNow() {
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short', timeZoneName: 'short' });
    const p = {}; for (const x of f.formatToParts(new Date())) p[x.type] = x.value;
    const h = (+p.hour) % 24;
    return { min: h * 60 + (+p.minute) + (+p.second) / 60, month: +p.month, day: +p.day, year: +p.year, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), dst: /CDT/.test(p.timeZoneName || '') };
  } catch (e) { const d = new Date(); return { min: d.getHours() * 60 + d.getMinutes(), month: d.getMonth() + 1, day: d.getDate(), year: d.getFullYear(), dow: d.getDay(), dst: false }; }
}
const NOW0 = chicagoNow();
const LIVE0 = NOW0.min - performance.now() / 60000;
const liveMin = () => ((LIVE0 + performance.now() / 60000) % 1440 + 1440) % 1440;
function seasonOfMonth(m) { return m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'fall'; }
function dayOfYear(n) { return Math.floor((Date.UTC(n.year, n.month - 1, n.day) - Date.UTC(n.year, 0, 0)) / 864e5); }
const SEASON_DOY = { winter: 15, spring: 110, summer: 190, fall: 290 };
function curSeason() { return SET.season === 'auto' ? seasonOfMonth(NOW0.month) : SET.season; }
function rollWeather(dayIdx) {
  if (SET.weather !== 'auto') return SET.weather;
  const s = ENV.season, r = hash(dayIdx * 7919 + 17);
  if (s === 'winter') return r < 0.32 ? 'snow' : r < 0.66 ? 'cloudy' : 'clear';
  if (s === 'spring') return r < 0.25 ? 'rain' : r < 0.5 ? 'cloudy' : r < 0.55 ? 'fog' : 'clear';
  if (s === 'summer') return r < 0.15 ? 'rain' : r < 0.3 ? 'cloudy' : 'clear';
  return r < 0.18 ? 'rain' : r < 0.45 ? 'cloudy' : r < 0.5 ? 'fog' : 'clear';
}
function sunPos(min, doy, dst) {
  const lat = 40.11 * Math.PI / 180;
  const dec = -23.44 * Math.PI / 180 * Math.cos(TAU / 365 * (doy + 10));
  const solarH = min / 60 - (dst ? 1 : 0) + (90 - 88.227) / 15;
  const H = (solarH - 12) * 15 * Math.PI / 180;
  const el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)); // from south, + west
  const ce = Math.cos(el);
  // world: x east, z south(-north), y up
  return { el: el * 180 / Math.PI, dir: V3(-Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce).normalize() };
}
const KEYS = [-18, -8, -3, 3, 12, 30];
const TOPC = ['#04060e', '#111a3c', '#2a3d78', '#4a78c2', '#4b8be0', '#3a7ee0'].map(COL);
const HORC = ['#080b16', '#262b52', '#d9784e', '#f1b07a', '#c4dbf0', '#d3e6f7'].map(COL);
const SUNC = ['#000000', '#000000', '#ff6a30', '#ffae6a', '#fff0d6', '#fffaf2'].map(COL);
function keyCol(arr, e) {
  if (e <= KEYS[0]) return arr[0].clone(); if (e >= KEYS[KEYS.length - 1]) return arr[arr.length - 1].clone();
  for (let i = 0; i < KEYS.length - 1; i++) if (e < KEYS[i + 1]) return arr[i].clone().lerp(arr[i + 1], (e - KEYS[i]) / (KEYS[i + 1] - KEYS[i]));
}
const GREY = COL('#9aa3ad'), GREYN = COL('#20242c');
const TUNE = { post: true, sky: 0.5, sun: 6.5, expo: 0.9, env: 0.85, ray: 2.4, turb: 3.0, mie: 0.005 };
let envListeners = [];
function updateEnv(dt, center) {
  // advance clock
  if (ENV.live && !GAME.classRun) { const n = liveMin(); if (n < ENV.min - 600) newDay(); ENV.min = n; }
  else { ENV.min += dt * (GAME.classRun ? 6 : SET.timeScale) / 60; if (ENV.min >= 1440) { ENV.min -= 1440; newDay(); } }
  const doy = SET.season === 'auto' ? dayOfYear(NOW0) : SEASON_DOY[ENV.season];
  const sp = sunPos(ENV.min, doy, SET.season === 'auto' ? NOW0.dst : ENV.season === 'summer' || ENV.season === 'spring');
  ENV.sunEl = sp.el; ENV.sunDir.copy(sp.dir);
  const e = sp.el; ENV.night = 1 - smooth(-7, 3, e); U.night.value = ENV.night;
  // weather blend
  const W = ENV.weather;
  const tgtCloud = { clear: 0.15, cloudy: 0.75, rain: 0.95, snow: 0.9, fog: 0.8 }[W];
  ENV.cloud = lerp(ENV.cloud, tgtCloud, Math.min(1, dt * 0.5));
  ENV.rain = lerp(ENV.rain, W === 'rain' ? 1 : 0, Math.min(1, dt * 0.5));
  ENV.snowfall = lerp(ENV.snowfall, W === 'snow' ? 1 : 0, Math.min(1, dt * 0.5));
  ENV.fog = lerp(ENV.fog, W === 'fog' ? 1 : 0, Math.min(1, dt * 0.4));
  U.wet.value = ENV.rain;
  const cl = ENV.cloud;
  const top = keyCol(TOPC, e), hor = keyCol(HORC, e), sc = keyCol(SUNC, e);
  const grey = GREY.clone().lerp(GREYN, ENV.night);
  const day = smooth(-4, 10, e), md = ENV.sunDir.clone().multiplyScalar(-1); md.y = Math.abs(md.y) * 0.8 + 0.25; md.normalize();
  // physical sky
  const W2 = ENV.weather, wet = W2 === 'rain' || W2 === 'snow';
  SKYU.sunPosition.value.copy(ENV.sunDir);
  SKYU.turbidity.value = lerp(TUNE.turb, 9, cl); SKYU.rayleigh.value = lerp(TUNE.ray, 1.6, cl * 0.6 + ENV.fog * 0.4); SKYU.mieCoefficient.value = TUNE.mie;
  SKYU.uGain.value = TUNE.sky * (1 - cl * 0.25);
  SKYU.uCloud.value = clamp(cl * 1.02 + 0.1, 0, 1);
  SKYU.uWind.value.x += dt * (0.006 + cl * 0.01); SKYU.uWind.value.y += dt * 0.0025;
  SKYU.uNight.value = ENV.night;
  const sunI = e > -4 ? day * TUNE.sun * (1 - cl * 0.78) : 0.3 * (1 - cl * 0.7);
  const sunCol = e > -4 ? sc.clone().lerp(COL('#ffffff'), 0.2) : COL('#9fb4ff');
  SKYU.uSunCol.value.copy(sc).multiplyScalar(day * 0.55 * (1 - cl * 0.7));
  SKYU.uAmb.value.copy(top).lerp(COL('#ffffff'), 0.55).multiplyScalar(0.06 + day * 0.42).lerp(COL('#0b0a0b'), ENV.night * 0.9 * (1 - day));
  SKYU.uOvercast.value.copy(grey).multiplyScalar(0.05 + day * 0.42 * (1 - (wet ? 0.35 : 0)));
  const snowy = ENV.season === 'winter';
  SKYU.uGround.value.copy(snowy ? COL('#d9dee6') : COL('#6f7a52')).multiplyScalar(0.012 + day * (snowy ? 0.5 : 0.16) * (1 - cl * 0.5));
  sky.mesh.position.copy(camera.position); sky.stars.position.copy(camera.position);
  sky.stars.material.opacity = smooth(-4, -14, e) * (1 - cl * 0.9);
  sky.moon.position.copy(camera.position).addScaledVector(md, 2700); sky.moon.material.opacity = smooth(-2, -10, e) * (1 - cl * 0.85);
  updateSkyEnv();
  scene.environmentIntensity = TUNE.env * (1 + ENV.night * 0.6);
  // fog follows the sky's horizon colour (read back from the environment probe)
  const fogBase = 1.25 / Q.dd;
  scene.fog.density = fogBase * (1 + cl * 0.6 + ENV.rain * 1.3 + ENV.snowfall * 2.0) + ENV.fog * 0.0065;
  scene.fog.color.copy(sky.fog).lerp(grey.clone().multiplyScalar(0.06 + day * 0.5), ENV.fog * 0.5);
  SKYU.uFogCol.value.copy(scene.fog.color);
  // lights
  const lightDir = e > -4 ? ENV.sunDir : md;
  sun.intensity = sunI; sun.color.copy(sunCol);
  hemi.intensity = 0.05 + ENV.night * 0.35 + cl * 0.15;
  hemi.color.copy(top.clone().lerp(COL('#ffffff'), 0.45)); hemi.groundColor.copy(snowy ? COL('#c9ced6') : COL('#7d7a5e')).multiplyScalar(0.4 + day * 0.6);
  // shadow box follows the player, snapped to texels to stop shimmering
  const c = center;
  const ts = Q.sbox * 2 / (Q.shadow || 1024);
  const sx = Math.round(c.x / ts) * ts, sz = Math.round(c.z / ts) * ts;
  sun.position.set(sx + lightDir.x * 420, Math.max(40, lightDir.y * 420), sz + lightDir.z * 420);
  sun.target.position.set(sx, 0, sz); sun.target.updateMatrixWorld();
  renderer.toneMappingExposure = TUNE.expo * (1 + ENV.night * 0.7) * (1 + cl * 0.15);
  if (bloomPass) { bloomPass.strength = 0.1 + ENV.night * 0.55; bloomPass.threshold = lerp(1.6, 0.85, ENV.night); }
  if (gradePass) { gradePass.uniforms.uSat.value = 1.0 - cl * 0.08 - ENV.night * 0.08; }
  U.snow.value = ENV.season === 'winter' ? 1 : 0;
  for (const f of envListeners) f(dt);
}
const GAME = { classRun: null, started: false, mode: 'title' };
let dayCounter = 0;
function newDay() { dayCounter++; ENV.dow = (ENV.dow + 1) % 7; const w = rollWeather(dayCounter); if (w !== ENV.weather) setWeather(w); }
function setWeather(w) { ENV.weather = w; if (window.onWeather) onWeather(); }
function initEnv() {
  ENV.season = curSeason(); ENV.live = SET.timeMode === 'live';
  ENV.min = NOW0.min; ENV.dow = NOW0.dow; dayCounter = dayOfYear(NOW0);
  ENV.weather = rollWeather(dayCounter);
}
function clockStr(min, withDay) {
  const h = Math.floor(min / 60) % 24, m = Math.floor(min % 60), ap = h < 12 ? 'AM' : 'PM', h12 = h % 12 || 12;
  return (withDay ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][ENV.dow] + ' ' : '') + h12 + ':' + String(m).padStart(2, '0') + ' ' + ap;
}
