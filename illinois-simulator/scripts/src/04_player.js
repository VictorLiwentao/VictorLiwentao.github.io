// ===================================================================== player avatar, controls, camera
const SKINS = ['#f4d3b5', '#e8b98f', '#c99266', '#a86f45', '#7d4c2c', '#59341d'];
const HAIRC = ['#1d1612', '#3b2618', '#6b4126', '#b07b3e', '#d9b56a', '#8f8f8f', '#c0392b', '#3d5a9c'];
const TOPS = ['#ff5f05', '#13294b', '#f2f2ee', '#8a8d91', '#1d6b4f', '#7a2335', '#5b3a8c', '#e8c547', '#2b2b2b'];
const PANTS = ['#2f4b70', '#1c2431', '#c9b48a', '#5a5f66', '#2a2a2a', '#7a4f37'];
const HAIRS = ['short', 'long', 'bun', 'curly', 'cap', 'beanie', 'buzz'];
const DEF_CHAR = { name: 'Illini', skin: 1, hair: 'short', hairCol: 1, top: 0, style: 'hoodie', pants: 0, pack: 1, glasses: false };
let CHAR = Object.assign({}, DEF_CHAR, store.get('char', {}));

const lam = c => new THREE.MeshLambertMaterial({ color: c });
function makeAvatar(ch) {
  const g = new THREE.Group(); const P = {};
  const skin = lam(SKINS[ch.skin]), top = lam(TOPS[ch.top]), pants = lam(PANTS[ch.pants]), hair = lam(HAIRC[ch.hairCol]), shoe = lam('#f3f3f0'), dark = lam('#1b1b1b');
  const mk = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const hips = new THREE.Group(); hips.position.y = 0.92; g.add(hips); P.hips = hips;
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(0.11 * s, 0, 0); hips.add(leg);
    mk(new THREE.BoxGeometry(0.17, 0.82, 0.19).translate(0, -0.41, 0), pants, 0, 0, 0, leg);
    mk(new THREE.BoxGeometry(0.19, 0.1, 0.3).translate(0, -0.87, 0.05), shoe, 0, 0, 0, leg);
    P[s < 0 ? 'legL' : 'legR'] = leg;
  }
  const torso = new THREE.Group(); hips.add(torso); P.torso = torso;
  mk(new THREE.BoxGeometry(0.48, 0.62, 0.27).translate(0, 0.31, 0), top, 0, 0, 0, torso);
  if (ch.style === 'hoodie') { mk(new THREE.BoxGeometry(0.36, 0.2, 0.12), top, 0, 0.58, -0.17, torso); mk(new THREE.BoxGeometry(0.3, 0.14, 0.02), lam(new THREE.Color(TOPS[ch.top]).multiplyScalar(0.8)), 0, 0.2, 0.14, torso); }
  if (ch.style === 'jersey') { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'); x.fillStyle = TOPS[ch.top]; x.fillRect(0, 0, 64, 64); x.fillStyle = ch.top === 2 ? '#13294b' : '#ffffff'; x.font = '700 34px Montserrat, sans-serif'; x.textAlign = 'center'; x.fillText('67', 32, 46); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; mk(new THREE.PlaneGeometry(0.36, 0.36), new THREE.MeshLambertMaterial({ map: t }), 0, 0.33, -0.137, torso).rotation.y = Math.PI; }
  if (ch.pack >= 0) { const pc = [null, '#13294b', '#ff5f05', '#2b2b2b', '#6b8e5a', '#9c2a2a'][ch.pack] || '#13294b'; if (pc) mk(new THREE.BoxGeometry(0.38, 0.44, 0.17).translate(0, 0.3, -0.21), lam(pc), 0, 0, 0, torso); }
  P.scarf = mk(new THREE.BoxGeometry(0.42, 0.1, 0.32), lam('#ff5f05'), 0, 0.6, 0.0, torso); P.scarf.visible = false;
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(0.31 * s, 0.56, 0); torso.add(arm);
    mk(new THREE.BoxGeometry(0.13, 0.4, 0.15).translate(0, -0.2, 0), top, 0, 0, 0, arm);
    mk(new THREE.BoxGeometry(0.12, 0.22, 0.13).translate(0, -0.5, 0), ch.style === 'hoodie' ? top : skin, 0, 0, 0, arm);
    mk(new THREE.BoxGeometry(0.11, 0.1, 0.12).translate(0, -0.66, 0), skin, 0, 0, 0, arm);
    P[s < 0 ? 'armL' : 'armR'] = arm;
  }
  const head = new THREE.Group(); head.position.y = 0.66; torso.add(head); P.head = head;
  mk(new THREE.BoxGeometry(0.1, 0.08, 0.1), skin, 0, 0.0, 0, head);
  mk(new THREE.BoxGeometry(0.3, 0.32, 0.3).translate(0, 0.2, 0), skin, 0, 0, 0, head);
  mk(new THREE.BoxGeometry(0.05, 0.06, 0.02), dark, -0.07, 0.22, 0.151, head); mk(new THREE.BoxGeometry(0.05, 0.06, 0.02), dark, 0.07, 0.22, 0.151, head);
  mk(new THREE.BoxGeometry(0.08, 0.025, 0.02), lam('#b5654f'), 0, 0.11, 0.151, head);
  if (ch.glasses) { mk(new THREE.BoxGeometry(0.26, 0.08, 0.02), lam('#1a1a1a'), 0, 0.22, 0.165, head); }
  const hm = hair;
  const H = ch.hair;
  if (H === 'short' || H === 'long' || H === 'bun' || H === 'curly') { mk(new THREE.BoxGeometry(0.32, 0.1, 0.32).translate(0, 0.38, 0), hm, 0, 0, 0, head); mk(new THREE.BoxGeometry(0.32, 0.22, 0.08).translate(0, 0.27, -0.13), hm, 0, 0, 0, head); mk(new THREE.BoxGeometry(0.04, 0.12, 0.3).translate(-0.155, 0.31, 0), hm, 0, 0, 0, head); mk(new THREE.BoxGeometry(0.04, 0.12, 0.3).translate(0.155, 0.31, 0), hm, 0, 0, 0, head); }
  if (H === 'long') mk(new THREE.BoxGeometry(0.33, 0.42, 0.1).translate(0, 0.12, -0.15), hm, 0, 0, 0, head);
  if (H === 'bun') mk(new THREE.SphereGeometry(0.09, 8, 6), hm, 0, 0.45, -0.1, head);
  if (H === 'curly') for (let i = 0; i < 9; i++) mk(new THREE.SphereGeometry(0.08, 6, 5), hm, Math.cos(i * 0.7) * 0.12, 0.4 + Math.sin(i * 1.3) * 0.03, Math.sin(i * 0.7) * 0.12 - 0.02, head);
  if (H === 'buzz') mk(new THREE.BoxGeometry(0.31, 0.04, 0.31).translate(0, 0.37, 0), hm, 0, 0, 0, head);
  if (H === 'cap') { mk(new THREE.BoxGeometry(0.33, 0.12, 0.33).translate(0, 0.38, 0), lam('#13294b'), 0, 0, 0, head); mk(new THREE.BoxGeometry(0.3, 0.03, 0.18).translate(0, 0.34, 0.22), lam('#ff5f05'), 0, 0, 0, head); }
  if (H === 'beanie') { mk(new THREE.BoxGeometry(0.33, 0.17, 0.33).translate(0, 0.39, 0), lam('#ff5f05'), 0, 0, 0, head); mk(new THREE.SphereGeometry(0.06, 6, 5), lam('#13294b'), 0, 0.5, 0, head); }
  g.userData.P = P;
  return g;
}

// ---------------------------------------------------------------- player state
const PL = {
  pos: V3(0, 0, 0), vel: V3(), vy: 0, y: 0, heading: 0, mode: 'walk', stamina: 1, sprintLock: false, phase: 0, speed: 0,
  avatar: null, bike: null, tower: false, sit: null, onGround: true, dist: 0, riding: null, frozen: false, emote: 0
};
const CAM = { yaw: Math.PI * 0.9, pitch: 0.32, dist: 7, tdist: 7, pos: V3(), look: V3(), fpYaw: 0, fpPitch: 0 };
const KEY = {};
const JOY = { x: 0, y: 0, sprint: false };
function spawnAvatar() {
  if (PL.avatar) scene.remove(PL.avatar);
  PL.avatar = makeAvatar(CHAR); scene.add(PL.avatar);
  if (!PL.bike) { PL.bike = new THREE.Mesh(bikeGeom(), new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xff5f05 })); PL.bike.castShadow = true; scene.add(PL.bike); PL.bike.visible = false; }
  PL.avatar.userData.P.scarf.visible = ENV.season === 'winter';
}
function setMode(m) { if (PL.tower || PL.riding) return; PL.mode = m; PL.bike.visible = m === 'bike'; HUD.mode && HUD.mode(); }

// ---------------------------------------------------------------- input
addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
  const k = e.key.toLowerCase(); KEY[k] = true;
  if (GAME.mode !== 'play') { if (k === 'escape' && window.UI) UI.escape(); return; }
  if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
  if (k === ' ' && PL.onGround && !PL.tower && !PL.sit && !PL.riding) { PL.vy = PL.mode === 'bike' ? 3.5 : 4.6; PL.onGround = false; }
  if (k === 'b') setMode(PL.mode === 'bike' ? 'walk' : 'bike');
  if (k === 'e' || k === 'enter') GAMEPLAY.interact();
  if (k === 'm') UI.toggle('map');
  if (k === 'j') UI.toggle('list');
  if (k === 'c') UI.toggle('class');
  if (k === 'p') UI.photo();
  if (k === 'h') UI.toggleHud();
  if (k === 'v') { CAM.fp = !CAM.fp; if (CAM.fp) { CAM.fpYaw = CAM.yaw + Math.PI; CAM.fpPitch = 0; } UI.toast(CAM.fp ? 'First person' : 'Third person', 'Press V to switch back.'); }
  if (k === 'g') { NET.doWave(); const nearNpc = LIFE.crowd && LIFE.crowd.people.some(p => p.on && Math.hypot(p.x - PL.pos.x, p.z - PL.pos.z) < 12); const nearPeer = [...NET.peers.values()].some(p => Math.hypot(p.x - PL.pos.x, p.z - PL.pos.z) < 30); if (nearNpc || nearPeer) DAILY.bump('wave'); }
  if (k === 't') { e.preventDefault(); GUIDE.open(); }
  if (CAP.room && k >= '1' && k <= '8' && k.length === 1) NET.say(+k - 1);
  if (k === 'escape') UI.escape();
});
addEventListener('keyup', e => { KEY[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in KEY) KEY[k] = false; });
let drag = null;
canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!drag || e.pointerType === 'touch') return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; look(dx, dy); });
canvas.addEventListener('pointerup', e => { drag = null; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); CAM.tdist = clamp(CAM.tdist * (1 + Math.sign(e.deltaY) * 0.12), 2.5, PHOTO.on ? 120 : 40); }, { passive: false });
function look(dx, dy) {
  const s = 0.0045 * SET.sens, iv = SET.invert ? -1 : 1;
  if (PL.tower || CAM.fp) { CAM.fpYaw -= dx * s; CAM.fpPitch = clamp(CAM.fpPitch - dy * s * iv, -1.2, 0.9); if (CAM.fp) CAM.yaw = CAM.fpYaw + Math.PI; return; }
  CAM.yaw -= dx * s; CAM.pitch = clamp(CAM.pitch + dy * s * iv, -0.15, 1.35);
}

// ---------------------------------------------------------------- update
const _mv = V3();
function updatePlayer(dt) {
  const P = PL.avatar.userData.P;
  if (PL.riding) return; // bus controls the avatar
  if (LM.tower && LM.tower.slots) LM.tower.slots.visible = !PL.tower;
  if (PL.tower) { PL.avatar.visible = false; return; }
  PL.avatar.visible = !CAM.fp || !!PL.sit;
  let ix = 0, iy = 0;
  if (!PL.frozen && !PHOTO.on) {
    if (KEY.w || KEY.arrowup) iy += 1; if (KEY.s || KEY.arrowdown) iy -= 1; if (KEY.a || KEY.arrowleft) ix -= 1; if (KEY.d || KEY.arrowright) ix += 1;
    ix += JOY.x; iy += JOY.y;
  }
  const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
  const moving = il > 0.08;
  if (moving && PL.sit) { PL.sit = null; }
  const wantSprint = (KEY.shift || JOY.sprint) && moving;
  // stamina
  if (PL.mode === 'walk' && wantSprint && !PL.sprintLock) { PL.stamina -= dt / 9; if (PL.stamina <= 0) { PL.stamina = 0; PL.sprintLock = true; } }
  else PL.stamina = Math.min(1, PL.stamina + dt / (moving ? 7 : 4));
  if (PL.sprintLock && PL.stamina > 0.3) PL.sprintLock = false;
  const sprint = wantSprint && !PL.sprintLock;
  const speed = PL.mode === 'bike' ? (wantSprint ? 13.5 : 9.5) : (sprint ? 6.8 : 3.6);
  const sy = Math.sin(CAM.yaw), cy = Math.cos(CAM.yaw);
  _mv.set(-sy * iy + cy * ix, 0, -cy * iy - sy * ix).multiplyScalar(speed * Math.min(1, il));
  if (ENV.season === 'winter' && PL.mode === 'bike') _mv.multiplyScalar(0.85);
  const acc = PL.mode === 'bike' ? 2.8 : 10;
  PL.vel.lerp(_mv, 1 - Math.exp(-dt * acc));
  PL.speed = Math.hypot(PL.vel.x, PL.vel.z);
  // heading
  if (PL.speed > 0.3) {
    const th = Math.atan2(PL.vel.x, PL.vel.z); let d = th - PL.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
    PL.heading += d * Math.min(1, dt * (PL.mode === 'bike' ? 5 : 12));
  }
  // integrate with sub-steps
  const steps = Math.max(1, Math.ceil(PL.speed * dt / 0.25));
  const ox = PL.pos.x, oz = PL.pos.z;
  for (let i = 0; i < steps; i++) { PL.pos.x += PL.vel.x * dt / steps; PL.pos.z += PL.vel.z * dt / steps; if (PL.y < 3) collide(PL.pos, PL.mode === 'bike' ? 0.55 : 0.38); }
  const b = W.bounds; PL.pos.x = clamp(PL.pos.x, b.x0 + 5, b.x1 - 5); PL.pos.z = clamp(PL.pos.z, b.z0 + 5, b.z1 - 5);
  const moved = Math.hypot(PL.pos.x - ox, PL.pos.z - oz); PL.dist += moved; GAMEPLAY.onMove(moved);
  // vertical
  PL.vy -= 14 * dt; PL.y += PL.vy * dt; if (PL.y <= 0) { PL.y = 0; PL.vy = 0; PL.onGround = true; }
  // pose
  const A = PL.avatar; A.position.set(PL.pos.x, PL.y, PL.pos.z); A.rotation.y = PL.heading;
  const spd = PL.speed;
  if (PL.mode === 'bike') {
    PL.phase += dt * spd * 1.1;
    PL.bike.position.set(PL.pos.x, PL.y, PL.pos.z); PL.bike.rotation.y = PL.heading - Math.PI / 2;
    P.hips.position.y = 0.98; P.hips.position.z = -0.12; P.torso.rotation.x = 0.35;
    P.legL.rotation.x = -1.0 + Math.sin(PL.phase) * 0.5; P.legR.rotation.x = -1.0 - Math.sin(PL.phase) * 0.5;
    P.armL.rotation.x = P.armR.rotation.x = -1.1; P.hips.position.y += Math.abs(Math.sin(PL.phase)) * 0.02;
  } else if (PL.sit) {
    A.position.set(PL.sit.x, 0, PL.sit.z); A.rotation.y = PL.sit.ry;
    P.hips.position.set(0, 0.5, -0.05); P.torso.rotation.x = -0.05; P.legL.rotation.x = P.legR.rotation.x = -1.5; P.armL.rotation.x = P.armR.rotation.x = -0.4;
  } else {
    const k = clamp(spd / 6.8, 0, 1); const prev = Math.sin(PL.phase);
    PL.phase += dt * (3 + spd * 2.2) * (spd > 0.25 ? 1 : 0);
    if (spd < 0.25) PL.phase = lerp(PL.phase, Math.round(PL.phase / Math.PI) * Math.PI, dt * 8);
    const s = Math.sin(PL.phase); if (prev * s < 0 && spd > 0.5) GAMEPLAY.onStep(spd);
    const amp = 0.25 + k * 0.6;
    P.legL.rotation.x = s * amp; P.legR.rotation.x = -s * amp; P.armL.rotation.x = -s * amp * 0.9; P.armR.rotation.x = s * amp * 0.9;
    P.hips.position.set(0, 0.92 + Math.abs(Math.cos(PL.phase)) * 0.04 * k, 0); P.torso.rotation.x = k * 0.18;
    if (!PL.onGround) { P.legL.rotation.x = -0.5; P.legR.rotation.x = 0.3; P.armL.rotation.x = P.armR.rotation.x = -2.6; }
    if (PL.emote > 0) { PL.emote -= dt; P.armR.rotation.x = -2.8 + Math.sin(PL.emote * 12) * 0.3; P.armR.rotation.z = 0.3; } else P.armR.rotation.z = 0;
  }
  P.head.rotation.y = 0;
}
function updateCamera(dt) {
  if (PL.tower) {
    const T = LM.tower; camera.position.set(T.x, T.top + 1.6, T.z);
    _mv.set(Math.sin(CAM.fpYaw) * Math.cos(CAM.fpPitch), Math.sin(CAM.fpPitch), Math.cos(CAM.fpYaw) * Math.cos(CAM.fpPitch));
    camera.lookAt(camera.position.x + _mv.x, camera.position.y + _mv.y, camera.position.z + _mv.z); camera.fov = 70; camera.updateProjectionMatrix(); return;
  }
  if (CAM.fp && !PL.riding && !PL.sit) {
    const hy = PL.y + 1.62; camera.position.set(PL.pos.x + Math.sin(CAM.fpYaw) * 0.15, hy, PL.pos.z + Math.cos(CAM.fpYaw) * 0.15);
    _mv.set(Math.sin(CAM.fpYaw) * Math.cos(CAM.fpPitch), Math.sin(CAM.fpPitch), Math.cos(CAM.fpYaw) * Math.cos(CAM.fpPitch));
    camera.lookAt(camera.position.x + _mv.x, hy + _mv.y, camera.position.z + _mv.z);
    const f = 70 + (PL.speed > 6 ? 6 : 0); if (Math.abs(camera.fov - f) > 0.2) { camera.fov = lerp(camera.fov, f, 0.15); camera.updateProjectionMatrix(); }
    PL.avatar.visible = false; return;
  }
  if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
  const tgt = PL.riding ? PL.riding.obj.position : PL.avatar.position;
  if (PL.riding && !drag) { let d = PL.riding.obj.rotation.y + Math.PI - CAM.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); CAM.yaw += d * Math.min(1, dt * 1.5); CAM.pitch = lerp(CAM.pitch, 0.42, dt); }
  CAM.dist = lerp(CAM.dist, PL.riding ? Math.max(CAM.tdist, 16) : CAM.tdist, 1 - Math.exp(-dt * 6));
  const headY = (PL.riding ? 2.4 : PL.y + (PL.sit ? 1.1 : 1.55));
  const cp = Math.cos(CAM.pitch), d = CAM.dist;
  let cx = tgt.x + Math.sin(CAM.yaw) * cp * d, cz = tgt.z + Math.cos(CAM.yaw) * cp * d, cyy = headY + Math.sin(CAM.pitch) * d;
  // occlusion: walk from head toward camera, stop before entering a building
  if (!PHOTO.on || true) {
    const n = Math.ceil(d / 0.8);
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = lerp(tgt.x, cx, t), z = lerp(tgt.z, cz, t), y = lerp(headY, cyy, t);
      const B = insideBuilding(x, z, y);
      if (B && y < (B.roofTop || B.h) + 0.3) { const t2 = Math.max(0.12, (i - 1.3) / n); cx = lerp(tgt.x, cx, t2); cz = lerp(tgt.z, cz, t2); cyy = lerp(headY, cyy, t2); break; }
    }
  }
  cyy = Math.max(cyy, 0.4);
  CAM.pos.set(cx, cyy, cz);
  camera.position.lerp(CAM.pos, 1 - Math.exp(-dt * 14));
  CAM.look.set(tgt.x, headY - 0.15, tgt.z);
  camera.lookAt(CAM.look);
}
const PHOTO = { on: false };
