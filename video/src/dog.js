// 캐릭터 시트의 말티폼을 3D 로 옮긴 모델. 단위: 시트 100px = 1, 앞쪽 = +Z
import * as THREE from 'three';
import { noise, smooth, mix, col, clamp } from './util.js';

const SHELLS = 32;
const FUR = col('#FFFCF5'), SHADE = col('#F3E4D4'), PINK = col('#EFB39C'), BLUSH = col('#F6CDBD');
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function furMaterial(len, dens, droop, shells, glow, bend) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#FFEBDD', emissiveIntensity: glow, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uLen = { value: len }; s.uniforms.uDens = { value: dens }; s.uniforms.uDroop = { value: droop }; s.uniforms.uBend = { value: V(...bend) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLen; uniform float uLen,uDroop; uniform vec3 uBend; varying float vT; varying float vLen; varying vec3 vP;')
      .replace('#include <defaultnormal_vertex>', 'vec3 furN=objectNormal; objectNormal=normalize(objectNormal*.9+uBend+1e-4); // 이어진 부위끼리 밝기를 맞춤\n#include <defaultnormal_vertex>')
      .replace('#include <begin_vertex>', `float ft=float(gl_InstanceID)/${(shells - 1).toFixed(1)};
        vec3 transformed=position+furN*aLen*uLen*(.34+.66*ft)+vec3(0.,-1.,-.35)*ft*ft*uDroop*aLen+ft*ft*uLen*aLen*.2*(sin(position.yzx*8.+2.)+.6*sin(position.zxy*17.));
        vT=ft; vP=position; vLen=aLen;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uDens; varying float vT; varying float vLen; varying vec3 vP;
        vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 vR=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6)*vP; vR+=.035*sin(vR.yzx*9.+1.7)+.02*sin(vR.zxy*17.);
        vec3 q=vR*uDens*.27; vec3 qb=floor(q-.5); float cd=9.; vec3 qh;
        for(int i=0;i<8;i++){vec3 o=qb+vec3(i&1,(i>>1)&1,(i>>2)&1); vec3 hh=h33(o+7.); float dd=length(q-o-.5-(hh-.5)*.7); if(dd<cd){cd=dd;qh=hh;}}
        float top=mix(1.,.5,smoothstep(.1,.85,cd))*(.8+.2*qh.x);
        vec3 p=vR*uDens*1.5; float fw=length(fwidth(p)); vec3 pc=floor(p); vec3 ph=h33(pc); float r=length(fract(p)-.5-(ph-.5)*.35);
        float H=top*mix(.55,1.,ph.y);
        // 털 한 올의 가장자리를 화면 점 크기에 맞춰 흐리고, 점보다 가늘어지면 평균값으로 바꿔 지글거림을 막음
        float R=.9*(1.-pow(min(vT/H,1.),2.4)*.75), aw=max(fw*.6,.16);
        float al=smoothstep(R+aw*.5,R-aw*.5,r)*(1.-smoothstep(H-.1,H+.02,vT));
        float av=1.-smoothstep(top*.45,top*.98,vT);
        al=mix(al,av,smoothstep(.45,1.1,fw)); if(vT<=0.) al=1.;
        if(al<.04) discard; diffuseColor.a=al;
        diffuseColor.rgb*=mix(mix(vec3(.90,.81,.74),vec3(1.),smoothstep(.0,.7,vT)),vec3(1.),1.-clamp(vLen*3.,0.,1.));`);
  };
  m.customProgramCacheKey = () => 'fur' + shells;
  return m;
}

// 타원체 + 정점별 털 길이/색
export function ellipsoid(rx, ry, rz, seg, fn, warp) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7));
  const p = g.attributes.position, n = p.count, len = new Float32Array(n), c = new Float32Array(n * 3), v = V(), k = col('#fff');
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i); const u = v.clone();
    v.set(v.x * rx, v.y * ry, v.z * rz); if (warp) warp(v, u);
    p.setXYZ(i, v.x, v.y, v.z);
    k.copy(FUR).lerp(SHADE, smooth(0.3, -0.95, u.y));
    let L = 0.72 + 0.5 * noise(v.x * 5 + 9, v.y * 5 + 9, v.z * 5 + 9);
    if (fn) L = fn(v, u, L, k) ?? L;
    len[i] = L; c.set([k.r, k.g, k.b], i * 3);
  }
  g.computeVertexNormals();
  // 구의 이음새 법선 맞추기
  const N = g.attributes.normal, w = seg + 1, rows = n / w;
  for (let r = 0; r < rows; r++) {
    const a = r * w, b = a + seg; v.fromBufferAttribute(N, a).add(V().fromBufferAttribute(N, b)).normalize();
    N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z);
  }
  for (const r of [0, rows - 1]) for (let i = 0; i < w; i++) N.setXYZ(r * w + i, 0, r ? -1 : 1, 0);
  g.setAttribute('aLen', new THREE.BufferAttribute(len, 1));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const coreMat = new THREE.MeshLambertMaterial({ colorWrite: false, depthWrite: false });
export function furry(geo, { len = 0.2, dens = 17, droop = 0.05, shells = SHELLS, glow = 0.24, bend = [0, 0, 0] } = {}) {
  const m = new THREE.InstancedMesh(geo, furMaterial(len, dens, droop, shells, glow, bend), shells);
  m.frustumCulled = false; m.receiveShadow = false; // 털 사이로 그림자 경계가 얼룩지지 않도록
  const core = new THREE.Mesh(geo, coreMat); core.castShadow = true; core.scale.setScalar(1.08); m.add(core);
  return m;
}
const G = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
const std = (c, r = 0.5) => new THREE.MeshStandardMaterial({ color: c, roughness: r });

export function buildDog() {
  const root = new THREE.Group();
  const body = G(root, 0, 1.05, 0);              // 몸통 회전 중심
  const front = G(body, 0, 0, 0.1), rear = G(body, 0, 0, -0.1);
  const add = (p, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); p.add(m); return m; };
  add(body, furry(ellipsoid(0.6, 0.55, 0.85, 36), { len: 0.38, droop: 0.15 }), 0, 0.05, 0);
  add(front, furry(ellipsoid(0.6, 0.6, 0.56, 36), { len: 0.44, droop: 0.17 }), 0, 0.12, 0.42);
  add(rear, furry(ellipsoid(0.6, 0.56, 0.56, 36), { len: 0.42, droop: 0.15 }), 0, 0.05, -0.5);

  // 다리
  const legs = [];
  const mkLeg = (p, x, z, hind) => {
    const hip = G(p, x, -0.12, z);
    add(hip, furry(ellipsoid(hind ? 0.25 : 0.21, 0.32, hind ? 0.29 : 0.23, 22, (v, u, L, k) => { k.copy(FUR).lerp(SHADE, 0.25); return L; }), { bend: [0, -0.3, 0], len: 0.22, droop: 0.08 }), 0, -0.14, 0);
    const knee = G(hip, 0, -0.38, 0);
    add(knee, furry(ellipsoid(0.17, 0.27, 0.18, 20, (v, u, L, k) => { k.copy(FUR).lerp(SHADE, 0.25); return L; }), { bend: [0, -0.3, 0], len: 0.16, droop: 0.05 }), 0, -0.14, 0);
    const paw = G(knee, 0, -0.38, 0.03);
    add(paw, furry(ellipsoid(0.2, 0.14, 0.25, 22), { len: 0.06, dens: 20, droop: 0.01 }), 0, 0.02, 0.05);
    for (const s of [-1, 1]) { const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.08, 3, 6), std('#A98C7A')); t.rotation.x = -0.5; add(paw, t, s * 0.065, 0.02, 0.325); }
    legs.push({ hip, knee, paw, hind, side: Math.sign(x) });
  };
  mkLeg(front, -0.3, 0.55, false); mkLeg(front, 0.3, 0.55, false);
  mkLeg(rear, -0.32, -0.62, true); mkLeg(rear, 0.32, -0.62, true);

  // 등 위로 말린 꼬리
  const t1 = G(rear, 0, 0.42, -0.86); t1.rotation.x = -0.25;
  add(t1, furry(ellipsoid(0.24, 0.42, 0.26, 24, (v, u, L, k) => { k.copy(FUR).lerp(SHADE, 0.25); return L; }), { bend: [0, 0.5, -0.7], len: 0.5, droop: 0.08 }), 0, 0.28, 0);
  const t2 = G(t1, 0, 0.6, 0); t2.rotation.x = 0.75;
  add(t2, furry(ellipsoid(0.3, 0.42, 0.28, 24, (v, u, L, k) => { k.copy(FUR).lerp(SHADE, 0.25); return L; }), { bend: [0, 0.2, -0.8], len: 0.58, droop: 0.1 }), 0, 0.22, 0);
  const t3 = G(t2, 0, 0.46, 0); t3.rotation.x = 0.85;
  add(t3, furry(ellipsoid(0.24, 0.34, 0.24, 24, (v, u, L, k) => { k.copy(FUR).lerp(SHADE, 0.25); return L; }), { bend: [0, -0.5, -0.7], len: 0.58, droop: 0.12 }), 0, 0.16, 0);

  // 머리: 목 기준 그룹
  const neck = G(front, 0, 0.5, 0.55);
  add(front, furry(ellipsoid(0.54, 0.5, 0.42, 30, (v, u, L, k) => { k.copy(FUR).lerp(SHADE, 0.8); return L; }), { bend: [0, -1.1, 0.4], len: 0.34, droop: 0.12 }), 0, 0.54, 0.44);
  const head = G(neck, 0, 0.76, 0.3);
  const eyes = [V(-0.37, 0.0, 0.8), V(0.37, 0.0, 0.8)], cheeks = [V(-0.62, -0.27, 0.6), V(0.62, -0.27, 0.6)];
  const R = [0.95, 0.85, 0.84];
  const headGeo = ellipsoid(...R, 72, (v, u, L, c) => {
    const e = Math.min(...eyes.map((p) => p.distanceTo(v))), ch = Math.min(...cheeks.map((p) => p.distanceTo(v)));
    c.lerp(BLUSH, smooth(0.26, 0.04, ch) * 0.75);
    c.lerp(PINK, smooth(0.27, 0.12, e) * 0.22);
    const face = smooth(0.2, 0.8, u.z) * smooth(0.55, -0.1, u.y);
    return L * mix(1.0, 0.27, face) * mix(0.08, 1, smooth(0.18, 0.42, e)) * (1 + 0.1 * smooth(0.45, 1, u.y) + 0.4 * smooth(0.55, 1, Math.abs(u.x)) * smooth(0.5, -0.3, u.y));
  });
  add(head, furry(headGeo, { len: 0.4, dens: 18, droop: 0.11 }));
  add(head, furry(ellipsoid(0.36, 0.25, 0.32, 40, (v, u, L) => L * mix(1, 0.35, smooth(0.1, 0.8, u.z))), { len: 0.11, dens: 22, droop: 0.03 }), 0, -0.23, 0.77);

  // 눈
  const eyeG = eyes.map((p) => {
    const g = G(head, p.x, p.y, p.z); g.rotation.y = p.x * 0.75;
    const open = G(g), arc = G(g, 0, -0.02, 0.09);
    const b = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshStandardMaterial({ color: '#2B1D1A', roughness: 0.12 }));
    b.scale.set(0.125, 0.145, 0.095); open.add(b);
    const hl = (x, y, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), new THREE.MeshBasicMaterial({ color: '#fff' })); m.scale.z = 0.4; m.position.set(x, y, 0.085); open.add(m); };
    hl(-0.035, 0.05, 0.036); hl(0.045, -0.045, 0.017);
    const a = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.024, 8, 20, Math.PI * 0.8), std('#2B1D1A', 0.4)); a.rotation.z = Math.PI * 0.1; a.position.y = -0.04; arc.add(a);
    return { open, arc };
  });
  // 코와 입
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), std('#352826', 0.25)); nose.scale.set(0.125, 0.09, 0.085); add(head, nose, 0, -0.12, 1.1);
  const lip = std('#2B1D1A');
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 8, 16, Math.PI), lip); m.rotation.set(0.25, s * 0.3, Math.PI); add(head, m, s * 0.075, -0.28, 1.115); }
  const mouth = G(head, 0, -0.33, 0.98);
  const inner = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), std('#8A3F42', 0.6)); inner.scale.set(0.13, 0.15, 0.1); inner.position.y = -0.05; mouth.add(inner);
  const tongue = G(mouth, 0, -0.08, 0.07);
  const tg = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), std('#F08F93', 0.4)); tg.scale.set(0.085, 0.16, 0.035); tg.position.y = -0.09; tongue.add(tg);

  // 아래턱: 공을 물 때 벌어짐
  const jaw = G(head, 0, -0.36, 0.62);
  add(jaw, furry(ellipsoid(0.2, 0.09, 0.22, 24), { len: 0.07, dens: 22, droop: 0.01 }), 0, -0.05, 0.25);
  const gum = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), std('#8A3F42', 0.6)); gum.scale.set(0.09, 0.04, 0.12); add(jaw, gum, 0, 0.02, 0.25);

  // 귀
  const ears = [-1, 1].map((s) => {
    const g = G(head, s * 0.56, 0.52, 0.02); const e = ellipsoid(0.36, 0.46, 0.13, 32, (v, u, L, c) => {
      const inside = smooth(0.35, 0.7, u.z) * smooth(0.8, 0.45, u.y);
      c.lerp(PINK, inside * 0.95); return L * mix(0.95, 0.12, inside);
    }, (v, u) => { v.x *= 1 - 0.55 * smooth(-0.3, 1, u.y); v.z -= 0.1 * u.y * u.y; });
    add(g, furry(e, { len: 0.22, dens: 20, droop: 0.03 }), 0, 0.26, 0);
    g.rotation.set(0.05, s * 0.18, -s * 0.62); return { g, s };
  });
  const hold = G(head, 0, -0.54, 1.12), noseTip = G(head, 0, -0.05, 1.25);

  const api = { root, body, front, rear, neck, head, legs, tail: [t1, t2, t3], ears, eyeG, mouth, jaw, tongue, hold, noseTip };
  api.setFace = ({ happy, blink, open, jaw: j }) => {
    for (const e of eyeG) { e.arc.visible = happy; e.open.visible = !happy; e.open.scale.y = clamp(1 - blink, 0.08, 1); }
    jaw.visible = j > 0.01; jaw.rotation.x = j;
    mouth.visible = open > 0.05; mouth.scale.set(1, Math.max(open, 0.05), 1);
  };
  return api;
}
