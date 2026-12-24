import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, noise, smooth, mix, col, clamp } from './util.js';
import { LOOP } from './action.js';
const TAU = Math.PI * 2;
export const wind = { uTime: { value: 0 }, uDog: { value: new THREE.Vector3() } };
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const walk = (a) => 12.2 + 0.5 * Math.sin(a * 2 + 1) + 0.3 * Math.sin(a * 5); // 산책로 중심 반지름
const POND = { x: -19, z: -13, r: 5.6 };
const inPond = (x, z, m = 0) => Math.hypot(x - POND.x, (z - POND.z) * 1.25) < POND.r + m + 0.5 * Math.sin(Math.atan2(z - POND.z, x - POND.x) * 3);
export function groundY(x, z) { const r = Math.hypot(x, z); return smooth(24, 60, r) * (2 + 5 * noise(x * 0.035 + 50, 0, z * 0.035 + 50)); }
const paint = (g, fn) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), k = col('#fff'); for (let i = 0; i < p.count; i++) { fn(k, p.getX(i), p.getY(i), p.getZ(i), i); c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };

function leafy(rand, blobs, count, size, lo, hi, bloom) {
  // 잎 다발: 구 표면에 흩뿌린 잎 + 속을 채우는 둥근 덩어리
  const pos = [], nor = [], cs = [], idx = [], LO = col(lo), HI = col(hi), BL = bloom && col(bloom), v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), k = col('#fff');
  const ys = blobs.map((q) => [q[1] - q[3], q[1] + q[3]]), y0 = Math.min(...ys.map((y) => y[0])), y1 = Math.max(...ys.map((y) => y[1]));
  const tot = blobs.reduce((s, q) => s + q[3] ** 2, 0), cores = [];
  for (const [x, y, z, r] of blobs) {
    const g = new THREE.IcosahedronGeometry(r * 0.93, 3); g.translate(x, y, z); g.deleteAttribute('uv');
    paint(g, (c, X, Y) => c.copy(LO).lerp(HI, clamp((Y - y0) / (y1 - y0)) * 0.6)); cores.push(g);
    for (let i = 0, m = Math.round(count * r * r / tot); i < m; i++) {
      const u = rand() * 2 - 1, t = rand() * TAU, s = Math.sqrt(1 - u * u); n.set(s * Math.cos(t), u, s * Math.sin(t));
      v.copy(n).multiplyScalar(r * (0.93 + rand() * 0.16)).add(a.set(x, y, z));
      a.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(n).normalize(); b.copy(n).cross(a).addScaledVector(n, 0.5 + rand() * 0.5).normalize();
      const w = size * (0.7 + rand() * 0.7), base = pos.length / 3;
      for (const [p, q] of [[0, -0.7], [0.5, 0], [0, 0.8], [-0.5, 0]]) { pos.push(v.x + (a.x * p + b.x * q) * w, v.y + (a.y * p + b.y * q) * w, v.z + (a.z * p + b.z * q) * w); nor.push(n.x, n.y, n.z); }
      k.copy(LO).lerp(HI, clamp((v.y - y0) / (y1 - y0) * 0.85 + rand() * 0.25)); if (BL && rand() < 0.35) k.lerp(BL, 0.85);
      for (let j = 0; j < 4; j++) cs.push(k.r, k.g, k.b); idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const L = new THREE.BufferGeometry(); L.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); L.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); L.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); L.setIndex(idx);
  return mergeGeometries([...cores, L.toNonIndexed()]);
}
function swayMat(amt) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = wind.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `vec3 transformed=position; vec3 wp=(modelMatrix*vec4(position,1.)).xyz;
      transformed.x+=${amt.toFixed(3)}*(sin(uTime*1.2566+wp.x*.8+wp.y)+.5*sin(uTime*3.1416+wp.z*2.3)); transformed.z+=${amt.toFixed(3)}*cos(uTime*.9425+wp.z*.9+wp.y);`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);');
  };
  m.customProgramCacheKey = () => 'sway' + amt; return m;
}

export function buildPark(scene) {
  const R = rng(20241), occ = [];
  // 하늘
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;void main(){float h=normalize(d).y;vec3 c=mix(vec3(.80,.91,.93),vec3(.36,.66,.88),smoothstep(-.02,.65,h));c=mix(c,vec3(1.,.93,.80),.45*pow(max(0.,dot(normalize(d),normalize(vec3(.55,.42,.35)))),6.));gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}` }));
  scene.add(sky);
  const cloudM = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.88, fog: false }), clouds = new THREE.Group();
  for (let i = 0; i < 13; i++) {
    const parts = []; for (let j = 0; j < 7; j++) { const r = 2.5 + R() * 3.4, g = new THREE.IcosahedronGeometry(r, 3); g.scale(1.25, 0.55, 0.9); g.translate((j - 3) * 3 + R() * 2, r * 0.32, R() * 3); parts.push(g); }
    const c = new THREE.Mesh(mergeGeometries(parts), cloudM), a = i / 13 * TAU + R() * 0.3; c.position.set(Math.cos(a) * 135, 32 + R() * 38, Math.sin(a) * 135); c.rotation.y = -a + Math.PI / 2; clouds.add(c);
  }
  scene.add(clouds);

  // 땅 (잔디, 산책로, 연못가)
  const g = new THREE.PlaneGeometry(170, 170, 340, 340); g.rotateX(-Math.PI / 2);
  { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, groundY(x, z) - (inPond(x, z, 0.1) ? 0.5 : 0)); } g.computeVertexNormals(); }
  const ground = new THREE.Mesh(g, lam('#fff')); ground.receiveShadow = true;
  ground.material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}`)
      .replace('#include <color_fragment>', `float ff=length(fwidth(vW.xz)); float s3=1.-smoothstep(.12,.4,ff*3.),s14=1.-smoothstep(.12,.4,ff*14.),s30=1.-smoothstep(.12,.4,ff*30.);
      float rr=length(vW.xz),an=atan(vW.z,vW.x);
      vec3 gr=mix(vec3(.17,.36,.09),vec3(.33,.52,.15),nn(vW.xz*.35)*.7+mix(.5,nn(vW.xz*3.),s3)*.3); gr*=.88+.24*mix(.5,nn(vW.xz*14.),s14);
      float pr=abs(rr-(12.2+.5*sin(an*2.+1.)+.3*sin(an*5.)))+(mix(.5,nn(vW.xz*3.),s3)-.5)*.16;
      vec3 sand=mix(vec3(.72,.58,.41),vec3(.82,.70,.53),nn(vW.xz*2.))*(.92+.14*mix(.5,nn(vW.xz*30.),s30));
      vec3 cc=mix(sand,gr,smoothstep(.86-ff,.98+ff,pr)); cc=mix(cc,vec3(.62,.60,.55)*(.8+.3*nn(vW.xz*5.)),smoothstep(.82-ff,.86+ff,pr)*(1.-smoothstep(.96-ff,1.+ff,pr)));
      cc=mix(vec3(.45,.42,.33),cc,smoothstep(-.35,-.02,vW.y)); diffuseColor.rgb=cc;`);
  };
  scene.add(ground);

  // 잔디 블레이드
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([-0.011, 0, 0, 0.011, 0, 0, -0.008, 0.55, 0, 0.008, 0.55, 0, 0, 1, 0], 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(Array(5).fill([0, 1, 0]).flat(), 3)); bg.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const gm = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  gm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, wind);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;uniform vec3 uDog;varying float vH;varying float vD;').replace('#include <begin_vertex>', `vec3 transformed=position; vec3 ip=instanceMatrix[3].xyz; vH=position.y; float cd=distance(cameraPosition,ip); vD=smoothstep(4.,15.,cd); transformed.x*=max(1.,cd*.3); transformed.y*=1.-.45*vD; float b=position.y*position.y;
      transformed.z+=b*.35;`).replace('#include <project_vertex>', `vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
      float ww=sin(uTime*1.885+ip.x*.9+ip.z*.6)+.4*sin(uTime*4.398+ip.x*3.); mvPosition.x+=b*.035*ww; mvPosition.z+=b*.02*ww;
      vec2 dd=ip.xz-uDog.xz; float pu=1.-smoothstep(.1,.55,length(dd)); mvPosition.xz+=normalize(dd+1e-4)*pu*b*.1; mvPosition.y-=pu*b*.07;
      mvPosition=modelViewMatrix*mvPosition; gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;varying float vD;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(mix(.72,1.14,vH),.96,vD);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);');
  };
  const NB = 130000, blades = new THREE.InstancedMesh(bg, gm, NB), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), C = col('#fff'), c1 = col('#5E9A34'), c2 = col('#9CC456');
  for (let i = 0; i < NB;) {
    const a = R() * TAU, r = Math.sqrt(R()) * 17.5, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(r - walk(a)) < 0.98 || inPond(x, z, 0.3)) continue;
    const n = noise(x * 0.35 + 9, 0, z * 0.35 + 9), h = 0.08 + 0.1 * R() + 0.05 * n;
    M.compose(P.set(x, 0, z), Q.setFromEuler(E.set((R() - 0.5) * 0.5, R() * TAU, 0)), Sc.set(1, h, h)); blades.setMatrixAt(i, M); blades.setColorAt(i, C.copy(c1).lerp(c2, clamp(n * 0.8 + R() * 0.35))); i++;
  }
  blades.receiveShadow = true; blades.frustumCulled = false; scene.add(blades);

  // 들꽃
  const petals = []; for (let i = 0; i < 6; i++) { const q = new THREE.SphereGeometry(0.02, 6, 4); q.scale(1, 0.35, 0.65); q.translate(0.024, 0, 0); q.rotateY(i / 6 * TAU); petals.push(paint(q, (c) => c.set('#fff'))); }
  const ctr = new THREE.SphereGeometry(0.014, 8, 6); ctr.translate(0, 0.006, 0); petals.push(paint(ctr, (c) => c.set('#F5C542')));
  const fg = mergeGeometries(petals), NF = 900, flowers = new THREE.InstancedMesh(fg, lam('#fff', { vertexColors: true }), NF), fc = ['#FFFFFF', '#FFF3C9', '#F9B8C6', '#C9B6EE', '#FFD86B'].map(col);
  for (let i = 0; i < NF;) {
    const a = R() * TAU, r = 1 + Math.sqrt(R()) * 18, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(r - walk(a)) < 1.05 || inPond(x, z, 0.4) || noise(x * 0.5, 3, z * 0.5) < 0.48) continue;
    const s = 0.9 + R() * 0.9; M.compose(P.set(x, 0.13 + R() * 0.07, z), Q.setFromEuler(E.set((R() - 0.5) * 0.7, R() * 6, (R() - 0.5) * 0.7)), Sc.set(s, s, s)); flowers.setMatrixAt(i, M); flowers.setColorAt(i, fc[Math.floor(noise(x * 0.4, 7, z * 0.4) * 4.99)]); i++;
  }
  scene.add(flowers);

  // 나무
  const bark = lam('#8A6A50'), leafM = swayMat(0.03);
  const kinds = [['#3F7A36', '#A6CC5C'], ['#2F6B3E', '#86BC58'], ['#4F8436', '#C2D564'], ['#D77F98', '#FFDDE4', '#FFF2F4'], ['#E08FA4', '#FFE6EA', '#FFF7F7']].map(([lo, hi, bl]) => {
    const n = 6 + Math.floor(R() * 3), b = [[0, 4.3, 0, 1.6]]; for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * 0.5; b.push([Math.cos(a) * (1.1 + R() * 0.5), 3.1 + R() * 1.3, Math.sin(a) * (1.1 + R() * 0.5), 0.95 + R() * 0.45]); }
    return leafy(R, b, 5200, 0.17, lo, hi, bl);
  });
  const trunk = (() => { const t = new THREE.CylinderGeometry(0.15, 0.3, 3.2, 10, 6); const p = t.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 1.3) * 0.1); } t.translate(0, 1.55, 0); const l = [t]; for (const s of [-1, 1]) { const q = new THREE.CylinderGeometry(0.06, 0.11, 1.5, 7); q.translate(0, 0.75, 0); q.rotateZ(s * 0.75); q.translate(0, 2.2, 0); l.push(q); } const g = mergeGeometries(l); g.computeVertexNormals(); return g; })();
  const tree = (x, z, k, s) => { const t = new THREE.Group(), l = new THREE.Mesh(kinds[k], leafM), b = new THREE.Mesh(trunk, bark); const near = Math.hypot(x, z) < 24; l.castShadow = b.castShadow = near; l.receiveShadow = false; t.add(l, b); t.position.set(x, groundY(x, z) - 0.05, z); t.rotation.y = R() * TAU; t.scale.set(s, s * (0.92 + R() * 0.2), s); scene.add(t); occ.push({ o: t, r: 2.3 * s, y: 3.6 * s }); };
  const placed = [];
  for (let i = 0; i < 900 && placed.length < 74; i++) {
    const a = R() * TAU, r = 15.2 + Math.pow(R(), 1.4) * 38, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (inPond(x, z, 2.2) || placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 4.2)) continue;
    placed.push([x, z]); tree(x, z, r < 25 && R() < 0.42 ? 3 + Math.floor(R() * 2) : Math.floor(R() * 3), 0.85 + R() * 0.55);
  }
  // 덤불
  const bushes = [['#3F7F3B', '#93C257'], ['#4B8A3B', '#A9CF62', '#FF9DB5'], ['#3C7A41', '#8FC062', '#FFFFFF']].map(([a, b, c]) => leafy(R, [[0, 0.32, 0, 0.5], [0.5, 0.26, 0.1, 0.38], [-0.48, 0.25, -0.05, 0.4], [0.1, 0.25, 0.4, 0.36]], 1300, 0.09, a, b, c));
  for (let i = 0; i < 46; i++) { const a = i / 46 * TAU + R() * 0.1, r = walk(a) + 1.7 + R() * 1.4, x = Math.cos(a) * r, z = Math.sin(a) * r; if (inPond(x, z, 0.8)) continue; const m = new THREE.Mesh(bushes[i % 3], leafM); m.position.set(x, 0, z); m.rotation.y = R() * 6; m.scale.setScalar(0.85 + R() * 0.5); m.castShadow = true; scene.add(m); }

  // 소품
  const box = (w, h, d, x, y, z, rx = 0) => { const b = new THREE.BoxGeometry(w, h, d); b.rotateX(rx); b.translate(x, y, z); return b; };
  const put = (o, a, r, face = 0, rad = 0.9) => { o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); o.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)) + face; o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); scene.add(o); occ.push({ o, r: rad, y: 0.7 }); return o; };
  const wood = lam('#C08A5A'), iron = lam('#3E5558');
  const benchW = mergeGeometries([0, 1, 2, 3].map((i) => box(1.7, 0.05, 0.12, 0, 0.45, -0.2 + i * 0.145)).concat([0, 1, 2].map((i) => box(1.7, 0.12, 0.045, 0, 0.62 + i * 0.15, -0.29 - i * 0.035, -0.2))));
  const benchI = mergeGeometries([-0.7, 0.7].flatMap((x) => [box(0.06, 0.45, 0.06, x, 0.22, 0.2), box(0.06, 1.02, 0.06, x, 0.5, -0.32, -0.16), box(0.06, 0.05, 0.6, x, 0.41, -0.05), box(0.06, 0.05, 0.5, x, 0.68, -0.02)]));
  for (const a of [0.55, 2.0, 3.35, 5.25]) { const b = new THREE.Group(); b.add(new THREE.Mesh(benchW, wood), new THREE.Mesh(benchI, iron)); put(b, a, walk(a) + 1.35); }
  const pole = mergeGeometries([new THREE.CylinderGeometry(0.045, 0.06, 2.8, 10).translate(0, 1.4, 0), new THREE.CylinderGeometry(0.12, 0.15, 0.2, 12).translate(0, 0.1, 0), new THREE.CylinderGeometry(0.2, 0.09, 0.08, 14).translate(0, 2.8, 0), new THREE.ConeGeometry(0.27, 0.2, 14).translate(0, 3.27, 0)]);
  const globe = new THREE.MeshLambertMaterial({ color: '#FFF6DC', emissive: '#FFE9B8', emissiveIntensity: 0.45 });
  for (const a of [0.15, 1.35, 2.65, 3.85, 4.75, 5.8]) { const l = new THREE.Group(), s = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14), globe); s.position.y = 3.02; l.add(new THREE.Mesh(pole, iron), s); put(l, a, walk(a) + 1.15, 0, 0.3); }
  // 피크닉
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x2 = cv.getContext('2d'); x2.fillStyle = '#FFF7EC'; x2.fillRect(0, 0, 256, 256); x2.fillStyle = 'rgba(226,92,84,.55)'; for (let i = 0; i < 8; i += 2) { x2.fillRect(i * 32, 0, 32, 256); x2.fillRect(0, i * 32, 256, 32); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const pic = new THREE.Group(), mat = new THREE.Mesh(new THREE.BoxGeometry(2, 0.03, 1.7), new THREE.MeshLambertMaterial({ map: tex })); mat.position.y = 0.17;
  const bas = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.3, 20), lam('#B9834F')); bas.position.set(0.45, 0.33, -0.3);
  const hdl = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 8, 24, Math.PI), lam('#96673B')); hdl.position.set(0.45, 0.46, -0.3);
  const appl = [[0.36, -0.24], [0.52, -0.22], [0.46, -0.4]].map(([x, z], i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), lam(['#E2574C', '#F0B93A', '#8CBF4B'][i])); m.position.set(x, 0.5, z); return m; });
  pic.add(mat, bas, hdl, ...appl); put(pic, 4.25, 2.2, 0.4, 0.1); occ.pop();
  // 놀이터: 미끄럼틀 + 그네
  const play = new THREE.Group(), red = lam('#EE7B62'), yel = lam('#F6C453'), blu = lam('#5BA9C9');
  const mesh = (g, m) => { const o = new THREE.Mesh(g, m); play.add(o); return o; };
  mesh(mergeGeometries([[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].map(([x, z]) => box(0.12, 2.9, 0.12, x, 1.45, z))), yel); mesh(box(1.4, 0.1, 1.4, 0, 1.5, 0), wood);
  const roof = mesh(new THREE.ConeGeometry(1.25, 0.8, 4), red); roof.position.y = 3.25; roof.rotation.y = Math.PI / 4;
  mesh(mergeGeometries([box(0.8, 0.06, 2.6, 0, 0.85, 1.7, 0.6), box(0.07, 0.25, 2.6, 0.42, 0.95, 1.7, 0.6), box(0.07, 0.25, 2.6, -0.42, 0.95, 1.7, 0.6)]), blu);
  mesh(mergeGeometries([0, 1, 2, 3, 4].map((i) => box(0.8, 0.06, 0.1, 0, 0.25 + i * 0.27, -0.75)).concat([box(1.2, 0.5, 0.06, 0, 1.85, -0.6).translate(0, 0, 0), box(0.06, 0.5, 1.2, 0.6, 1.85, 0), box(0.06, 0.5, 1.2, -0.6, 1.85, 0)])), red);
  const sw = []; for (const x of [2.3, 5.3]) for (const s of [-1, 1]) { const b = new THREE.CylinderGeometry(0.05, 0.05, 2.75, 8); b.rotateX(s * 0.32); b.translate(x, 1.3, -s * 0.42); sw.push(b); } const bar = new THREE.CylinderGeometry(0.05, 0.05, 3.1, 8); bar.rotateZ(Math.PI / 2); bar.translate(3.8, 2.6, 0); mesh(mergeGeometries([...sw, bar]), blu);
  const swings = [3.2, 4.4].map((x) => { const s = new THREE.Group(); s.position.set(x, 2.6, 0); s.add(new THREE.Mesh(mergeGeometries([-0.22, 0.22].map((q) => box(0.018, 2, 0.018, q, -1, 0))), iron), new THREE.Mesh(box(0.55, 0.05, 0.24, 0, -2, 0), red)); play.add(s); return s; });
  put(play, 1.05, 18.2, 0.15, 2.5);
  for (const t of occ) if (t.y > 1.5 && t.o.position.distanceTo(play.position) < 5.5) t.o.visible = false, t.dead = true;
  // 연못
  const pondG = new THREE.CircleGeometry(1, 72); { const p = pondG.attributes.position; for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getY(i), p.getX(i)), r = POND.r + 0.5 + 0.5 * Math.sin(a * 3); p.setXY(i, Math.cos(a) * r, Math.sin(a) * r / 1.25); } pondG.rotateX(Math.PI / 2); }
  const water = new THREE.Mesh(pondG, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: wind, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: `uniform float uTime;varying vec3 w;void main(){float a=sin(w.x*2.+uTime*.9425)+sin(w.z*2.7-uTime*.6283+w.x)+sin((w.x+w.z)*4.1+uTime*1.2566)*.6;vec3 v=normalize(cameraPosition-w);float f=pow(1.-max(v.y,0.),2.);vec3 c=mix(vec3(.24,.56,.60),vec3(.70,.88,.92),f);c+=smoothstep(1.7,2.3,a)*.22;gl_FragColor=vec4(pow(c,vec3(2.2)),1.);}` }));
  water.position.set(POND.x, -0.05, POND.z); scene.add(water);
  const stones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.3, 1), lam('#fff'), 58); for (let i = 0; i < 58; i++) { const a = i / 58 * TAU, r = POND.r + 0.55 + 0.5 * Math.sin(a * 3) + R() * 0.15; M.compose(P.set(POND.x + Math.cos(a) * r, 0, POND.z + Math.sin(a) * r / 1.25), Q.setFromEuler(E.set(R() * 3, R() * 3, 0)), Sc.set(0.8 + R() * 0.6, 0.5 + R() * 0.4, 0.8 + R() * 0.5)); stones.setMatrixAt(i, M); stones.setColorAt(i, C.set('#B9B6A8').multiplyScalar(0.8 + R() * 0.3)); } stones.castShadow = stones.receiveShadow = true; scene.add(stones);

  // 벚꽃잎과 나비
  const pg = new THREE.CircleGeometry(0.035, 6); pg.scale(1, 0.65, 1); const NP = 160, pm = new THREE.InstancedMesh(pg, new THREE.MeshLambertMaterial({ color: '#FFC9D5', side: THREE.DoubleSide, emissive: '#FFB9C9', emissiveIntensity: 0.25 }), NP), ps = [...Array(NP)].map(() => [R() * 34 - 17, R() * 6, R() * 34 - 17, R() * TAU, 0.8 + R() * 0.7]); pm.frustumCulled = false; scene.add(pm);
  const wing = new THREE.CircleGeometry(0.07, 12); wing.scale(1, 0.8, 1); wing.rotateX(-Math.PI / 2); wing.translate(0.065, 0, 0);
  const flies = ['#FFE07A', '#FFFFFF', '#9BD0F0', '#FFB4C4'].map((c, i) => { const b = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.2 }); const l = new THREE.Mesh(wing, m), r = new THREE.Mesh(wing, m); b.add(l, r); scene.add(b); return { b, l, r, i }; });

  // t = 0..LOOP 반복 시간, 모든 움직임이 이음새 없이 반복됨
  const update = (t) => {
    const k = TAU / LOOP; wind.uTime.value = t * 20 / LOOP;
    for (let i = 0; i < NP; i++) { const p = ps[i], f = ((p[1] / 6 + 1 - t / LOOP * (i % 2 ? 1 : 2)) % 1 + 1) % 1; M.compose(P.set(p[0] + Math.sin(k * 2 * t + p[3]) * 0.9, f * 6, p[2] + Math.cos(k * t + p[3]) * 0.9), Q.setFromEuler(E.set(k * 6 * t + p[3], p[3] * 2, k * 4 * t)), Sc.setScalar(p[4] * smooth(0, 0.04, f) * smooth(1, 0.95, f))); pm.setMatrixAt(i, M); } pm.instanceMatrix.needsUpdate = true;
    for (const { b, l, r, i } of flies) { const a = k * t * (i % 2 ? 1 : -1) + i * 1.6, q = 4 + i * 1.3; b.position.set(Math.cos(a) * q + Math.sin(k * 5 * t) * 0.4, 0.9 + 0.35 * Math.sin(k * 7 * t + i), Math.sin(a) * q + Math.cos(k * 4 * t) * 0.4); b.rotation.y = -a + (i % 2 ? 0 : Math.PI); const w = 0.2 + 0.9 * Math.abs(Math.sin(Math.PI * t * 4 + i)); l.rotation.z = w; r.rotation.set(0, 0, Math.PI - w); }
    swings.forEach((s, i) => (s.rotation.x = 0.16 * Math.sin(k * 7 * t + i)));
  };
  return { occ, update };
}
