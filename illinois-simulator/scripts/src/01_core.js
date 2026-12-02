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
  const parts = list.map(g => { const n = g.index ? g.toNonIndexed() : g; n.userData.color = g.userData.color; return n; });
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = withColor ? new Float32Array(n * 3) : null;
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
    if (col) { const c = g.userData.color || new THREE.Color(1, 1, 1); for (let i = 0; i < g.attributes.position.count; i++) { col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b; } }
    o += g.attributes.position.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return m;
}
function G(geo, x = 0, y = 0, z = 0, color, rx = 0, ry = 0, rz = 0) {
  if (rx || ry || rz) geo.rotateX(rx).rotateY(ry).rotateZ(rz);
  geo.translate(x, y, z); if (color) geo.userData.color = COL(color); return geo;
}
const box = (w, h, d, x, y, z, c) => G(new THREE.BoxGeometry(w, h, d), x, y, z, c);
const cyl = (r1, r2, h, s, x, y, z, c) => G(new THREE.CylinderGeometry(r1, r2, h, s), x, y, z, c);
const sph = (r, x, y, z, c, ws = 10, hs = 8) => G(new THREE.SphereGeometry(r, ws, hs), x, y, z, c);

// ---------------------------------------------------------------- quality
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const QUAL = {
  low: { pr: 1, shadow: 0, npc: 45, cars: 16, dd: 1100, trees: 0.6 },
  medium: { pr: 1.25, shadow: 1024, npc: 90, cars: 28, dd: 1700, trees: 1 },
  high: { pr: 2, shadow: 2048, npc: 140, cars: 40, dd: 2600, trees: 1 }
};
const SET = Object.assign({ quality: IS_TOUCH ? 'low' : 'medium', timeMode: 'live', timeScale: 10, season: 'auto', weather: 'auto', sens: 1, invert: false, volume: 0.7, labels: true }, store.get('settings', {}));
let Q = QUAL[SET.quality] || QUAL.medium;

// ---------------------------------------------------------------- renderer / scene
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_TOUCH, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.pr));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = Q.shadow > 0;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 4000);
scene.fog = new THREE.FogExp2(0xbfd4ea, 0.0006);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (window.onMapResize) onMapResize(); });

// shared uniforms
const U = { snow: { value: 0 }, time: { value: 0 }, night: { value: 0 }, wet: { value: 0 } };
// composable material patches: snow on upward faces, ground noise, mowing stripes, canopy shading
const NOISE_GLSL = `float h12(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x), mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x), f.y); }`;
function patchMat(mat, o = {}) {
  const snow = o.snow ?? 0, key = JSON.stringify(o);
  mat.onBeforeCompile = sh => {
    sh.uniforms.uSnow = U.snow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUpN; varying vec3 vGP; varying float vLY;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
#ifdef USE_INSTANCING
 vUpN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal).y;
#else
 vUpN = normalize(mat3(modelMatrix) * objectNormal).y;
#endif
 vLY = objectNormal.y;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
 vGP = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
#else
 vGP = (modelMatrix * vec4(transformed, 1.)).xyz;
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUpN; varying vec3 vGP; varying float vLY; uniform float uSnow;\n' + NOISE_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
${o.ground ? `{ float gn = vnoise(vGP.xz*0.06)*0.55 + vnoise(vGP.xz*0.27)*0.3 + vnoise(vGP.xz*1.3)*0.15; diffuseColor.rgb *= ${(1 - o.ground).toFixed(3)} + ${(2 * o.ground).toFixed(3)}*gn; }` : ''}
${o.stripes ? 'diffuseColor.rgb *= 0.93 + 0.07*step(0.5, fract(vGP.x/7.0));' : ''}
${o.leaf ? 'diffuseColor.rgb *= mix(0.6, 1.12, smoothstep(-0.7, 0.9, vLY));' : ''}
${snow ? `{ float sn = clamp(uSnow*${snow.toFixed(2)},0.,1.) * smoothstep(0.35, 0.8, vUpN); vec3 sc = vec3(0.92,0.94,0.97) * (0.96 + 0.08*vnoise(vGP.xz*0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, sc, sn); }` : ''}`);
  };
  mat.customProgramCacheKey = () => 'pm' + key;
  return mat;
}
const snowify = (mat, amount = 1) => patchMat(mat, { snow: amount });

// ---------------------------------------------------------------- sky
const sky = (() => {
  const g = new THREE.SphereGeometry(3000, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: COL('#3b7fe0') }, hor: { value: COL('#cfe2f5') }, bot: { value: COL('#8a9aa8') }, sunDir: { value: V3(0, 1, 0) }, sunCol: { value: COL('#fff') }, cloud: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 top, hor, bot, sunDir, sunCol; uniform float cloud; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = d.y;
        vec3 c = h > 0. ? mix(hor, top, pow(clamp(h,0.,1.), 0.5)) : mix(hor, bot, clamp(-h*5.,0.,1.));
        float s = max(dot(d, sunDir), 0.);
        c += sunCol * (smoothstep(0.9993, 0.9997, s) * 8. * (1.-cloud*0.9) + pow(s, 10.) * 0.4 * (1.-cloud*0.7) + pow(s,3.)*0.12);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = -100; mesh.frustumCulled = false; scene.add(mesh);
  // stars
  const sp = []; for (let i = 0; i < 1400; i++) { const u = Math.random(), v = Math.random() * 0.95 + 0.05, th = u * TAU, r = Math.sqrt(1 - v * v); sp.push(Math.cos(th) * r * 2800, v * 2800, Math.sin(th) * r * 2800); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  stars.renderOrder = -99; stars.frustumCulled = false; scene.add(stars);
  // moon
  const mc = document.createElement('canvas'); mc.width = mc.height = 128; const x = mc.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.42, 'rgba(240,240,225,1)'); gr.addColorStop(0.5, 'rgba(200,210,255,0.25)'); gr.addColorStop(1, 'rgba(200,210,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(mc), fog: false, depthWrite: false, transparent: true }));
  moon.scale.set(220, 220, 1); moon.renderOrder = -98; scene.add(moon);
  // cloud deck
  const cc = document.createElement('canvas'); cc.width = cc.height = 256; const y = cc.getContext('2d');
  y.fillStyle = 'rgba(0,0,0,0)'; y.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 140; i++) {
    const px = Math.random() * 256, py = Math.random() * 256, r = 10 + Math.random() * 34;
    for (const [ox, oy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
      const g2 = y.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r); g2.addColorStop(0, 'rgba(255,255,255,0.32)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
      y.fillStyle = g2; y.beginPath(); y.arc(px + ox, py + oy, r, 0, TAU); y.fill();
    }
  }
  const ct = new THREE.CanvasTexture(cc); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(7, 7);
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshBasicMaterial({ map: ct, transparent: true, opacity: 0.4, depthWrite: false, color: 0xffffff }));
  clouds.rotation.x = Math.PI / 2; clouds.position.y = 650; clouds.renderOrder = -97; clouds.material.side = THREE.DoubleSide; scene.add(clouds);
  return { mesh, m, stars, moon, clouds, ct };
})();

const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b7a55, 1.0); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.castShadow = Q.shadow > 0;
sun.shadow.mapSize.set(Q.shadow || 1024, Q.shadow || 1024);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 700 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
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
  top.lerp(grey, cl * 0.75); hor.lerp(grey, cl * 0.6);
  sky.m.uniforms.top.value.copy(top); sky.m.uniforms.hor.value.copy(hor); sky.m.uniforms.bot.value.copy(hor).multiplyScalar(0.7);
  sky.m.uniforms.sunCol.value.copy(sc); sky.m.uniforms.sunDir.value.copy(ENV.sunDir); sky.m.uniforms.cloud.value = cl;
  sky.mesh.position.copy(camera.position); sky.stars.position.copy(camera.position);
  sky.stars.material.opacity = smooth(-4, -14, e) * (1 - cl * 0.85);
  const md = ENV.sunDir.clone().multiplyScalar(-1); md.y = Math.abs(md.y) * 0.8 + 0.25; md.normalize();
  sky.moon.position.copy(camera.position).addScaledVector(md, 2600); sky.moon.material.opacity = smooth(-2, -10, e) * (1 - cl * 0.8);
  sky.clouds.position.set(camera.position.x, 650, camera.position.z);
  sky.ct.offset.set((camera.position.x / 9000 * 7) + U.time.value * 0.0015, (-camera.position.z / 9000 * 7) + U.time.value * 0.0006);
  sky.clouds.material.opacity = 0.25 + cl * 0.65;
  sky.clouds.material.color.copy(hor).lerp(COL('#ffffff'), 0.35 * (1 - ENV.night)).multiplyScalar(1 - ENV.night * 0.6);
  // fog
  const fogBase = 1.6 / Q.dd;
  scene.fog.density = fogBase * (1 + cl * 0.5 + ENV.rain * 1.2 + ENV.snowfall * 1.8) + ENV.fog * 0.0065;
  scene.fog.color.copy(hor).lerp(grey, 0.3 + ENV.fog * 0.5);
  // lights
  const day = smooth(-4, 10, e);
  const lightDir = e > -4 ? ENV.sunDir : md;
  const sunI = e > -4 ? day * 2.8 * (1 - cl * 0.62) : 0.22 * (1 - cl * 0.7);
  sun.intensity = sunI;
  sun.color.copy(e > -4 ? sc.clone().lerp(COL('#ffffff'), 0.25) : COL('#9fb4ff'));
  hemi.intensity = 0.36 + day * (0.85 + cl * 0.35);
  hemi.color.copy(top.clone().lerp(COL('#ffffff'), 0.45)); hemi.groundColor.copy(ENV.season === 'winter' ? COL('#c9ced6') : COL('#7d7a5e')).multiplyScalar(0.4 + day * 0.6);
  // shadow box follows the player
  const c = center;
  const ts = 180 / (Q.shadow || 1024);
  const sx = Math.round(c.x / ts) * ts, sz = Math.round(c.z / ts) * ts;
  sun.position.set(sx + lightDir.x * 320, Math.max(40, lightDir.y * 320), sz + lightDir.z * 320);
  sun.target.position.set(sx, 0, sz); sun.target.updateMatrixWorld();
  renderer.toneMappingExposure = 1.0 + ENV.night * 0.25;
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
