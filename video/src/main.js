import * as THREE from 'three';
import { createRenderer2x } from './render.js';
import { buildDog } from './dog.js';
import { buildMan } from './man.js';
import { buildPark, wind, groundY } from './park.js';
import { createAction, LOOP, BALL_R, SCENES, SPOT, STOP_AT } from './action.js';
import { clamp } from './util.js';
const $ = (id) => document.getElementById(id), D = Math.PI / 180, TAU = Math.PI * 2;

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const canvas = renderer.domElement; canvas.tabIndex = 0; canvas.setAttribute('aria-label', '공원에서 공놀이하는 말티폼 3D 장면'); $('stage').append(canvas);
const view = createRenderer2x(renderer), scene = new THREE.Scene(); scene.fog = new THREE.Fog('#D3E8EA', 26, 125);
const camera = new THREE.PerspectiveCamera(38, 1, 0.12, 400);
scene.add(new THREE.HemisphereLight('#EAF5FF', '#B9C48E', 1.75));
const sun = new THREE.DirectionalLight('#FFEFD2', 2.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.6; sun.shadow.intensity = 0.82;
const sunQ = new THREE.Quaternion(), sunI = new THREE.Quaternion(), TEXEL = 26 / 2048;
scene.add(sun, sun.target);

const park = buildPark(scene), dog = buildDog(), man = buildMan(); scene.add(dog.root, man.root);
// 장난감 공: 산호색에 크림색 줄
const ballGeo = new THREE.SphereGeometry(BALL_R, 64, 48).rotateZ(Math.PI / 2); { const p = ballGeo.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const y = Math.abs(p.getX(i)) / BALL_R, k = new THREE.Color(y < 0.2 ? '#FFF6E6' : y > 0.86 ? '#F6C453' : '#EE6B52'); c.push(k.r, k.g, k.b); } ballGeo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
const ball = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 })); ball.castShadow = ball.receiveShadow = true; scene.add(ball);
const act = createAction(dog, ball, man);

// ── 카메라 상태 (각도는 도) ──
const ORBIT0 = 95; // 쓰다듬는 장면이 옆에서 보이는 시작 각도
const CAM = { az: ORBIT0, el: 14, dist: 5.2, fov: 38, spin: 15 }, cur = { ...CAM }, pan = new THREE.Vector3(), curPan = new THREE.Vector3();
let auto = true, lock = false, lockBase = 0;
const PRESETS = [
  ['오르비트', { el: 14, dist: 5.2, fov: 38, spin: 15 }, true, false],
  ['가까이', { el: 8, dist: 3.1, fov: 34, spin: 12 }, true, false],
  ['공원 전체', { el: 24, dist: 12.5, fov: 48, spin: 15 }, true, false],
  ['정면', { az: 12, el: 7, dist: 4, fov: 36 }, false, true],
  ['옆모습', { az: 90, el: 7, dist: 4.6, fov: 34 }, false, true],
  ['뒤쫓기', { az: 180, el: 17, dist: 4.4, fov: 50 }, false, true],
  ['로우앵글', { el: 1.5, dist: 3.4, fov: 52, spin: 15 }, true, false],
  ['위에서', { el: 68, dist: 8, fov: 38, spin: 10 }, true, false],
  ['역회전', { el: 14, dist: 5.2, fov: 38, spin: -15 }, true, false],
];
const SL = [['az', '방향', -180, 180, 1, '°'], ['el', '높이', -2, 85, 0.5, '°'], ['dist', '거리', 1.8, 15, 0.1, 'm'], ['fov', '화각', 15, 80, 1, '°'], ['spin', '회전 속도', -60, 60, 1, '°/초']], outs = {};
for (const [k, n, a, b, s, u] of SL) { const l = document.createElement('label'); l.className = 's'; l.innerHTML = `<span>${n}</span><input type="range" min="${a}" max="${b}" step="${s}"><output></output>`; $('sliders').append(l); const i = l.children[1]; i.oninput = () => { CAM[k] = k === 'az' ? nearest(+i.value, CAM.az) : +i.value; mark(-1); }; outs[k] = [i, l.children[2], u, s]; }
const nearest = (v, ref) => v + Math.round((ref - v) / 360) * 360;
let group = true, pair = 0, heading = 0, active = 0;
function setLock(v) { if (v === lock) return; const h = heading / D; CAM.az += v ? -h : h; cur.az += v ? -h : h; lock = v; lockBase = heading; $('lock').checked = v; }
const setAuto = (v) => { auto = v; $('auto').checked = v; };
const mark = (n) => { active = n; [...$('presets').children].forEach((b, i) => b.setAttribute('aria-pressed', i === n)); };
PRESETS.forEach(([n, c, a, l], i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { setLock(l); setAuto(a); const { az, ...r } = c; Object.assign(CAM, r); if (i === 0) CAM.az = nearest(ORBIT0 + 15 * time, CAM.az); else if (az !== undefined) CAM.az = nearest(az, CAM.az); pan.set(0, 0, 0); mark(i); }; $('presets').append(b); });
mark(0);
$('auto').onchange = (e) => setAuto(e.target.checked); $('group').onchange = (e) => (group = e.target.checked); $('lock').onchange = (e) => { setLock(e.target.checked); mark(-1); };

// ── 마우스 / 터치 / 키보드 ──
const ptr = new Map(); let pinch = 0;
const move = (dx, dy) => { const s = CAM.dist * 0.0016, a = cur.az * D + (lock ? lockBase : 0); pan.x -= Math.cos(a) * dx * s; pan.z += Math.sin(a) * dx * s; pan.y += dy * s; pan.clampLength(0, 4); };
const zoom = (f) => { CAM.dist = clamp(CAM.dist * f, 1.8, 15); mark(-1); };
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button || (e.shiftKey ? 2 : 0) }); pinch = 0; });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { ptr.delete(e.pointerId); pinch = 0; });
canvas.addEventListener('pointermove', (e) => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(pinch / d); pinch = d; move(dx / 2, dy / 2); }
  else if (p.b) move(dx, dy); else { CAM.az -= dx * 0.35; CAM.el = clamp(CAM.el + dy * 0.25, -2, 85); mark(-1); }
});
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0012)); }, { passive: false });
canvas.addEventListener('dblclick', () => pan.set(0, 0, 0));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && recorder) return stopRec(true);
  if (e.target.matches('input[type=range],button,input[type=checkbox]') && e.key !== 'h' && e.key !== 'H') return;
  const K = { ArrowLeft: () => (CAM.az -= 5), ArrowRight: () => (CAM.az += 5), ArrowUp: () => (CAM.el = clamp(CAM.el + 3, -2, 85)), ArrowDown: () => (CAM.el = clamp(CAM.el - 3, -2, 85)), '+': () => zoom(0.92), '=': () => zoom(0.92), '-': () => zoom(1.08), ' ': () => !recorder && setPlay(!playing), h: hide, H: hide, 'ㅗ': hide };
  if (K[e.key]) { e.preventDefault(); K[e.key](); }
});
const hide = () => document.body.classList.toggle('off');
$('toggle').onclick = () => $('cam').classList.toggle('open');

// ── 재생 ──
let time = 0, playing = true, rate = 1, snap = true;
const setPlay = (v) => { playing = v; $('play').textContent = v ? '정지' : '재생'; };
$('play').onclick = () => setPlay(!playing);
$('seek').oninput = (e) => { time = Math.min(+e.target.value, LOOP - 0.01); snap = true; };
$('speed').onclick = () => { rate = { 1: 0.5, 0.5: 0.25, 0.25: 1 }[rate]; $('speed').textContent = rate + '배속'; };
const names = SCENES.map(([t, n]) => { const s = document.createElement('span'); s.textContent = n; s.style.left = (t / LOOP) * 100 + '%'; s.onclick = () => { time = t; snap = true; }; $('names').append(s); return s; });

// ── 녹화: 1920×1080 으로 한 바퀴(24초) 저장 ──
let recorder = null, recT = 0, cancelled = false, before = null;
$('rec').onclick = () => {
  if (!canvas.captureStream || !window.MediaRecorder) { $('msg').textContent = '이 브라우저는 녹화를 지원하지 않아요. Chrome이나 Edge에서 열어 주세요.'; return; }
  const type = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  before = { rate }; rate = 1; time = 0; snap = true; recT = 0; cancelled = false; setPlay(true); $('speed').textContent = '1배속';
  document.body.classList.add('off', 'recording');
  const chunks = [], r = new MediaRecorder(canvas.captureStream(60), { mimeType: type, videoBitsPerSecond: 24e6 });
  recorder = r; resize(); frame(performance.now(), true);
  r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  r.onstop = () => {
    document.body.classList.remove('off', 'recording'); recorder = null; resize();
    if (cancelled) { $('msg').textContent = '녹화를 취소했어요.'; return; }
    const blob = new Blob(chunks, { type }), a = document.createElement('a'), ext = type.includes('mp4') ? 'mp4' : 'webm';
    a.href = URL.createObjectURL(blob); a.download = `maltipom-park.${ext}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    $('msg').textContent = `maltipom-park.${ext} 파일로 저장했어요 (${(blob.size / 1e6).toFixed(0)}MB).`; window.__rec = blob;
  };
  r.start(1000);
};
function stopRec(c) { cancelled = c; if (recorder && recorder.state !== 'inactive') recorder.stop(); }

// ── 화면 크기와 자동 화질 ──
let quality = 1.5; // 화면보다 몇 배 크게 그릴지
function resize() {
  const W = innerWidth, H = innerHeight;
  if (recorder) { renderer.setPixelRatio(1); renderer.setSize(1920, 1080, false); view.setSize(1920, 1080, Math.max(1, quality)); const s = Math.min(W / 1920, H / 1080); canvas.style.width = 1920 * s + 'px'; canvas.style.height = 1080 * s + 'px'; camera.aspect = 16 / 9; }
  else { const pr = Math.min(devicePixelRatio, 2); renderer.setPixelRatio(pr); renderer.setSize(W, H); view.setSize(W * pr, H * pr, pr > 1.4 ? quality / 1.5 : quality); camera.aspect = W / H; }
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

const target = new THREE.Vector3(), look = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3(), MID = new THREE.Vector3(), SUN = new THREE.Vector3(12, 17, 9);
MID.copy(SPOT).lerp(new THREE.Vector3(...STOP_AT), 0.5).setY(1.25);
{ const o = new THREE.Object3D(); o.up.set(0, 1, 0); const m = new THREE.Matrix4().lookAt(SUN, new THREE.Vector3(), o.up); sunQ.setFromRotationMatrix(m); sunI.copy(sunQ).invert(); }
let last = 0, fN = 0, fT = 0;
function hideBlockers() {
  dir.copy(look).sub(camera.position); const L = dir.length(); dir.divideScalar(L);
  for (const q of park.occ) { if (q.dead) continue; v.copy(q.o.position); v.y += q.y; v.sub(camera.position); const s = clamp(v.dot(dir), 0, L); q.o.visible = v.addScaledVector(dir, -s).length() > q.r + 0.15; }
}
function frame(now, once) {
  if (!once) requestAnimationFrame(frame);
  const raw = last ? (now - last) / 1000 : 0; last = now; const dt = clamp(raw, 0, 0.1);
  if (recorder && !once) { recT += raw; if (recT >= LOOP) stopRec(false); $('rect').textContent = Math.min(LOOP, recT).toFixed(0) + ` / ${LOOP}초`; }
  if (playing) time = (time + (recorder ? clamp(raw, 0, 1) : dt) * rate) % LOOP;
  const r = act(time); heading = r.heading; park.update(time); wind.uDog.value.copy(dog.root.position);
  // 카메라
  if (auto && playing) { const s = CAM.spin * dt * (recorder ? 1 : 1); CAM.az += s; cur.az += s; }
  const k = snap ? 1 : 1 - Math.exp(-dt * 7);
  for (const n of ['az', 'el', 'dist', 'fov']) cur[n] += (CAM[n] - cur[n]) * k;
  curPan.lerp(pan, k);
  v.set(dog.root.position.x, 0.62 + Math.max(0, dog.root.position.y) * 0.3, dog.root.position.z);
  // 보호자와 함께 있는 동안은 둘 다 보이게 중심을 옮기고 조금 물러남
  pair += ((group ? r.together : 0) - pair) * (snap ? 1 : 1 - Math.exp(-dt * 4)); v.lerp(MID, pair * 0.9);
  if (snap) target.copy(v); else target.lerp(v, 1 - Math.exp(-dt * 9));
  if (lock) { const d = Math.atan2(Math.sin(heading - lockBase), Math.cos(heading - lockBase)); lockBase += d * (snap ? 1 : 1 - Math.exp(-dt * 5)); }
  snap = false;
  look.copy(target).add(curPan); const a = cur.az * D + (lock ? lockBase : 0), e = cur.el * D, dist = cur.dist * (1 + 0.3 * pair);
  camera.position.set(look.x + Math.sin(a) * Math.cos(e) * dist, look.y + Math.sin(e) * dist, look.z + Math.cos(a) * Math.cos(e) * dist);
  camera.position.y = Math.max(camera.position.y, groundY(camera.position.x, camera.position.z) + 0.24);
  camera.fov = cur.fov; camera.updateProjectionMatrix(); camera.lookAt(look); hideBlockers();
  v.copy(man.root.position); v.y = clamp(camera.position.y, 0.3, 2.8); man.root.visible = v.distanceTo(camera.position) > 0.75; // 카메라가 몸속에 들어갈 때만 숨김
  // 그림자 지도를 한 칸 단위로만 옮겨 가장자리가 기어다니지 않게 함
  v.copy(target).applyQuaternion(sunI); v.x = Math.round(v.x / TEXEL) * TEXEL; v.y = Math.round(v.y / TEXEL) * TEXEL; v.applyQuaternion(sunQ);
  sun.target.position.copy(v); sun.position.copy(v).add(SUN); 
  view.render(scene, camera);
  // 패널 값
  if (!recorder) {
    for (const [n] of SL) { const [i, o, u, s] = outs[n], val = n === 'az' ? ((CAM.az + 180) % 360 + 360) % 360 - 180 : CAM[n]; if (document.activeElement !== i || n === 'az') i.value = val; o.textContent = val.toFixed(s < 0.5 ? 1 : 0) + (n === 'spin' ? '°/s' : u); }
    $('seek').value = time; $('time').textContent = `${time.toFixed(1)} / ${LOOP}초`; let n = 0; SCENES.forEach(([t], i) => time >= t && (n = i)); names.forEach((s, i) => (s.className = i === n ? 'on' : ''));
    // 느린 컴퓨터에서는 해상도를 자동으로 낮춤
    if (raw && raw < 0.5) { fN++; fT += raw; if (fT > 2) { const fps = fN / fT; if (fps < 50 && quality > 0.75) { quality = Math.max(0.75, quality - 0.25); resize(); } fN = fT = 0; } }
  }
}
// 확인용 주소 옵션: #t=7&az=30&el=10&dist=4&still
const opt = new URLSearchParams(location.hash.slice(1));
for (const k of ['az', 'el', 'dist', 'fov']) if (opt.has(k)) CAM[k] = +opt.get(k);
if (opt.has('t')) time = +opt.get('t'); if (opt.has('lock')) { act(time); heading = act(time).heading; setLock(true); CAM.az = +opt.get('az') || 0; }
if (opt.has('still')) { setPlay(false); document.body.classList.add('off'); }
Object.assign(cur, CAM); resize(); requestAnimationFrame(frame);
