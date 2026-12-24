// 남자 보호자. 단위: 미터, 앞쪽 = +Z, 오른손 = -X
import * as THREE from 'three';
import { ellipsoid, furry } from './dog.js';
import { track, smooth, clamp, win, col } from './util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const G = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
// 천과 살결: 그늘을 살짝 밝히고 가장자리에 보송한 빛을 더한 부드러운 재질
const soft = (m, lift, rim) => {
  m.emissive = new THREE.Color(m.color); m.emissiveIntensity = lift;
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rimF=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.2); outgoingLight+=mix(diffuseColor.rgb,vec3(1.),.25)*rimF*${rim.toFixed(2)};\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'soft' + rim; return m;
};
const mat = (c, r = 0.95) => soft(new THREE.MeshStandardMaterial({ color: c, roughness: r, side: THREE.DoubleSide }), 0.13, 0.3);
// 팔다리: 관절에 이음선이 없는 한 줄기 관. 매 프레임 굽은 모양으로 다시 만든다
const ROWS = 34, SEG = 22;
class Tube extends THREE.Mesh {
  constructor(m, radii, round) {
    const g = new THREE.BufferGeometry(), n = ROWS * (SEG + 1), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    for (let i = 0; i < ROWS - 1; i++) for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, b = a + SEG + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    g.setIndex(idx); super(g, m); this.radii = radii; this.round = round; this.frustumCulled = false; this.castShadow = this.receiveShadow = true;
  }
  bend(a, b, c, sideV) {
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), k = Math.min(this.round, l1 * 0.8, l2 * 0.8), p0 = V().lerpVectors(b, a, k / l1), p2 = V().lerpVectors(b, c, k / l2);
    const L0 = l1 - k, Lc = k * 1.75, T = L0 + Lc + l2 - k, P = V(), D = V(), N = V(), A = this.geometry.attributes, S = V().copy(sideV).normalize();
    for (let i = 0; i < ROWS; i++) {
      const f = i / (ROWS - 1), x = f * T;
      if (x < L0) { P.lerpVectors(a, p0, x / L0); D.subVectors(b, a); }
      else if (x < L0 + Lc) { const u = (x - L0) / Lc, v = 1 - u; P.set(0, 0, 0).addScaledVector(p0, v * v).addScaledVector(b, 2 * u * v).addScaledVector(p2, u * u); D.set(0, 0, 0).addScaledVector(p0, -v).addScaledVector(b, v - u).addScaledVector(p2, u); }
      else { P.lerpVectors(p2, c, (x - L0 - Lc) / (T - L0 - Lc)); D.subVectors(c, b); }
      D.normalize(); N.crossVectors(D, S).normalize();
      const r = track(this.radii, f) * Math.sqrt(clamp(1 - Math.pow(1 - Math.min(1, x / 0.07), 2), 0.0001, 1));
      for (let j = 0; j <= SEG; j++) { const t = j / SEG * TAU, cs = Math.cos(t), sn = Math.sin(t), nx = S.x * cs + N.x * sn, ny = S.y * cs + N.y * sn, nz = S.z * cs + N.z * sn, q = i * (SEG + 1) + j; A.position.setXYZ(q, P.x + nx * r, P.y + ny * r, P.z + nz * r); A.normal.setXYZ(q, nx, ny, nz); }
    }
    A.position.needsUpdate = A.normal.needsUpdate = true;
  }
}
const UP = 0.42, FORE = 0.38, THIGH = 0.56, SHIN = 0.54, HIP = 1.2, MAN = 1.14;
// 키프레임 [시간, x, y, z]
const vtrack = (k, t, out) => out.set(track(k.map((q) => [q[0], q[1]]), t), track(k.map((q) => [q[0], q[2]]), t), track(k.map((q) => [q[0], q[3]]), t));

export function buildMan() {
  const M = { skin: soft(new THREE.MeshStandardMaterial({ color: '#F9D5B8', roughness: 0.85 }), 0.25, 0.22), hood: mat('#4F7CA3'), hoodD: mat('#41698C'), pants: mat('#CDB08A'), shoe: mat('#F6F3EC'), sole: mat('#D9583F'), dark: new THREE.MeshStandardMaterial({ color: '#2B1D1A', roughness: 0.3 }), string: mat('#F3EDE2') };
  const root = new THREE.Group(); root.scale.setScalar(MAN);
  const put = (p, g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const ell = (p, m, x, y, z, a, b, c) => { const o = put(p, new THREE.SphereGeometry(1, 28, 20), m, x, y, z); o.scale.set(a, b, c); return o; };
  const lathe = (pts, seg = 36, a = 0, l = TAU) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(28), seg, a, l);
  const tube = (m, radii, round) => { const t = new Tube(m, radii, round); root.add(t); return t; };

  const hips = G(root, 0, HIP, 0);
  ell(hips, M.pants, 0, 0.0, 0, 0.235, 0.17, 0.175);
  const chest = G(hips, 0, 0, 0);
  const prof = [[0.225, 0.0], [0.262, 0.05], [0.262, 0.2], [0.272, 0.38], [0.29, 0.52], [0.24, 0.64], [0.12, 0.71], [0.085, 0.73]];
  const torso = put(chest, lathe(prof), M.hood); torso.scale.z = 0.72;
  const hem = put(chest, lathe([[0.226, -0.045], [0.24, -0.03], [0.243, 0.02], [0.23, 0.045]]), M.hoodD); hem.scale.z = 0.74;
  const pocket = put(chest, lathe([[0.262, 0.09], [0.274, 0.1], [0.276, 0.18], [0.274, 0.27], [0.26, 0.28]], 24, -0.62, 1.24), M.hoodD); pocket.scale.z = 0.735;
  const hood = put(chest, new THREE.TorusGeometry(0.135, 0.055, 14, 32), M.hood, 0, 0.705, -0.02); hood.rotation.x = Math.PI / 2 + 0.28; hood.scale.set(1.08, 1, 1.15);
  ell(chest, M.hoodD, 0, 0.64, -0.17, 0.15, 0.14, 0.085);
  for (const s of [-1, 1]) { const q = put(chest, new THREE.CapsuleGeometry(0.008, 0.15, 4, 8), M.string, s * 0.055, 0.55, 0.192); q.rotation.x = -0.12; ell(chest, M.hood, s * 0.262, 0.585, 0, 0.115, 0.115, 0.11); }

  // 머리
  const neck = G(chest, 0, 0.7, 0.0); put(neck, new THREE.CylinderGeometry(0.072, 0.08, 0.2, 20), M.skin, 0, 0.05, 0);
  const head = G(neck, 0, 0.32, 0.03); head.scale.setScalar(0.86);
  ell(head, M.skin, 0, 0, 0, 0.225, 0.26, 0.235); ell(head, M.skin, 0, -0.12, 0.035, 0.165, 0.14, 0.175);
  for (const s of [-1, 1]) { ell(head, M.skin, s * 0.225, -0.03, -0.01, 0.032, 0.055, 0.04); const b = ell(head, new THREE.MeshLambertMaterial({ color: '#F0A992', transparent: true, opacity: 0.55, depthWrite: false }), s * 0.125, -0.085, 0.176, 0.042, 0.026, 0.02); b.castShadow = false; b.rotation.y = s * 0.6; }
  const eyes = [-1, 1].map((s) => {
    const g = G(head, s * 0.086, -0.012, 0.215); g.rotation.y = s * 0.32; const open = G(g), arc = G(g, 0, -0.008, 0.012);
    ell(open, M.dark, 0, 0, 0, 0.026, 0.036, 0.016); const h = ell(open, new THREE.MeshBasicMaterial({ color: '#fff' }), -0.007, 0.013, 0.014, 0.008, 0.009, 0.004); h.castShadow = false;
    const a = put(arc, new THREE.TorusGeometry(0.03, 0.0065, 8, 18, Math.PI * 0.8), M.dark); a.rotation.z = Math.PI * 0.1;
    const br = put(head, new THREE.CapsuleGeometry(0.0085, 0.05, 4, 8), mat('#3A271F'), s * 0.09, 0.068, 0.213); br.rotation.set(0, s * 0.35, Math.PI / 2 - s * 0.14); return { open, arc, br };
  });
  ell(head, M.skin, 0, -0.055, 0.235, 0.022, 0.024, 0.024);
  const smile = put(head, new THREE.TorusGeometry(0.05, 0.0065, 8, 20, Math.PI * 0.75), M.dark, 0, -0.098, 0.214); smile.rotation.set(0.15, 0, Math.PI * 1.125);
  const laugh = G(head, 0, -0.118, 0.198); const lg = new THREE.SphereGeometry(1, 24, 14, 0, TAU, Math.PI / 2, Math.PI / 2); const lm = put(laugh, lg, mat('#8A3F42')); lm.scale.set(0.052, 0.048, 0.024); const tt = ell(laugh, mat('#FFFDF8'), 0, -0.004, 0.012, 0.042, 0.009, 0.013); tt.castShadow = false;
  // 머리카락: 강아지 털과 같은 방식, 짧고 어둡게
  const HC = col('#4A3126'), H2 = col('#6B4937');
  const hair = (a, b, c, len, x, y, z, rz = 0, rx = 0) => { const m = furry(ellipsoid(a, b, c, 40, (v, u, L, k) => { k.copy(HC).lerp(H2, smooth(0.1, 0.95, u.y) * 0.7); return L; }), { len, dens: 46, droop: len * 0.35, shells: 20, glow: 0 }); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); head.add(m); };
  hair(0.236, 0.235, 0.238, 0.05, 0, 0.075, -0.045);
  hair(0.12, 0.058, 0.075, 0.05, -0.075, 0.205, 0.135, 0.28, 0.5); hair(0.115, 0.058, 0.075, 0.05, 0.085, 0.21, 0.13, -0.3, 0.5); hair(0.15, 0.06, 0.15, 0.055, 0.01, 0.28, 0.0);

  const arms = [-1, 1].map((s) => {
    const a = G(root), b = G(root), h = G(root);
    const tb = tube(M.hood, [[0, 0.108], [0.45, 0.088], [0.85, 0.078], [0.93, 0.06], [1, 0.05]], 0.15);
    put(b, new THREE.CylinderGeometry(0.062, 0.058, 0.06, 20), M.hoodD, 0, -FORE + 0.02, 0);
    ell(h, M.skin, 0, -0.055, 0, 0.048, 0.066, 0.034);
    for (let i = 0; i < 4; i++) { const f = put(h, new THREE.CapsuleGeometry(0.0135, 0.05, 4, 8), M.skin, (i - 1.5) * 0.024, -0.125 + Math.abs(i - 1.4) * 0.007, 0.008); f.rotation.x = -0.25; }
    const th = put(h, new THREE.CapsuleGeometry(0.0155, 0.045, 4, 8), M.skin, -s * 0.05, -0.065, 0.02); th.rotation.z = -s * 0.6;
    return { s, a, b, h, tb, sh: G(chest, s * 0.292, 0.585, 0) };
  });
  const palm = G(arms[0].h, 0, -0.17, 0.06); // 오른손에 쥔 공의 중심
  const legs = [-1, 1].map((s) => {
    const a = G(root), b = G(root), f = G(root);
    const tb = tube(M.pants, [[0, 0.128], [0.45, 0.102], [0.82, 0.088], [0.86, 0.086], [0.875, 0.05], [1, 0.045]], 0.17);
    put(b, new THREE.CylinderGeometry(0.05, 0.05, 0.14, 16), M.shoe, 0, -SHIN + 0.05, 0);
    ell(f, M.shoe, 0, -0.015, 0.06, 0.078, 0.066, 0.155); const so = ell(f, M.sole, 0, -0.058, 0.06, 0.083, 0.028, 0.163);
    return { s, a, b, f, so, tb };
  });
  return { root, hips, chest, neck, head, eyes, smile, laugh, arms, legs, palm };
}

// 두 마디 IK: a(원점) → 목표, 관절은 pole 쪽으로 굽음. 모두 root 좌표
const d = V(), side = V(), bend = V(), mid = V(), end = V(), mx = new THREE.Matrix4(), yy = V(), zz = V(), xx = V();
function aim(g, from, to) { yy.subVectors(from, to).normalize(); xx.copy(side).negate(); zz.crossVectors(xx, yy); mx.makeBasis(xx, yy, zz); g.quaternion.setFromRotationMatrix(mx); g.position.copy(from); }
function ik(A, B, from, to, l1, l2, pole) {
  d.subVectors(to, from); const L = clamp(d.length(), 0.12, (l1 + l2) * 0.998); d.normalize();
  const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), h = l1 * Math.sqrt(1 - c * c);
  side.crossVectors(d, pole).normalize(); bend.crossVectors(side, d).normalize();
  mid.copy(from).addScaledVector(d, l1 * c).addScaledVector(bend, h); end.copy(from).addScaledVector(d, L);
  aim(A, from, mid); aim(B, mid, end); return end;
}

const K = {
  // 앞으로 다가가 한쪽 무릎 꿇기
  step: [[17.95, 0], [18.45, 0.72], [21.0, 0.72], [21.45, 0]],
  hip: [[0, 1.17], [10.8, 1.17], [11.5, 1.03], [15.6, 1.03], [16.3, 1.12], [17.9, 1.14], [18.5, 0.64], [20.95, 0.64], [21.45, 1.15], [21.8, 1.12], [22.2, 1.17], [24, 1.17]],
  lean: [[0, 0.03], [6.2, 0.05], [6.8, 0.18], [8.4, 0.18], [9.3, -0.04], [10.8, 0], [11.5, 0.38], [15.6, 0.38], [16.3, 0.2], [17.75, 0.08], [18.5, 0.34], [20.95, 0.34], [21.45, 0], [21.8, -0.16], [22.2, 0.18], [22.5, 0.3], [23.2, 0.05], [24, 0.03]],
  twist: [[21.2, 0], [21.8, -0.6], [22.2, 0.3], [22.5, 0.45], [23.2, 0]],
  R: [[0, -0.36, 1.0, 0.1], [0.8, -0.36, 1.0, 0.1], [1.4, -0.09, 1.55, 0.4], [4.8, -0.09, 1.55, 0.4], [5.4, -0.3, 1.95, 0.3], [6.2, -0.3, 1.95, 0.3], [6.8, -0.09, 1.45, 0.45], [8.6, -0.09, 1.45, 0.45], [9.35, -0.42, 2.4, 0.1], [10.4, -0.42, 2.4, 0.1], [11.4, -0.44, 1.2, 0.62], [15.6, -0.42, 1.2, 0.62], [16.4, -0.06, 1.2, 0.52], [17.0, -0.05, 1.32, 0.5], [17.75, -0.05, 1.3, 0.5], [18.5, -0.3, 0.72, 0.42], [20.95, -0.3, 0.72, 0.42], [21.45, -0.4, 1.35, 0.15], [21.8, -0.46, 2.08, -0.32], [22.02, -0.38, 2.3, 0.05], [22.2, -0.24, 2.18, 0.5], [22.5, 0.05, 1.25, 0.55], [23.3, -0.36, 1.0, 0.1], [24, -0.36, 1.0, 0.1]],
  L: [[0, 0.36, 1.0, 0.1], [0.8, 0.36, 1.0, 0.1], [1.4, 0.09, 1.55, 0.4], [4.8, 0.09, 1.55, 0.4], [5.4, 0.3, 1.95, 0.3], [6.2, 0.3, 1.95, 0.3], [6.8, 0.09, 1.45, 0.45], [8.6, 0.09, 1.45, 0.45], [9.35, 0.42, 2.4, 0.1], [10.4, 0.42, 2.4, 0.1], [11.4, 0.44, 1.2, 0.62], [15.6, 0.42, 1.2, 0.62], [16.4, 0.12, 1.2, 0.52], [17.75, 0.13, 1.24, 0.5], [18.4, 0.28, 1.05, 0.6], [21.0, 0.28, 1.05, 0.5], [21.45, 0.34, 1.2, 0.3], [21.8, 0.3, 1.75, 0.5], [22.2, 0.38, 1.2, 0.15], [23.3, 0.36, 1.0, 0.1], [24, 0.36, 1.0, 0.1]],
};
export function createManAction(man, dog) {
  const t1 = V(), t2 = V(), from = V(), pole = V(), foot = V(), q = new THREE.Quaternion(), fwd = V();
  // pos: 서 있는 자리, yaw: 바라보는 각도, spin: 도는 속도
  function body(t, pos, yaw, spin) {
    const step = track(K.step, t), kneel = win(t, 18.0, 21.4, 0.45), breath = Math.sin(t * TAU / 3) * 0.006;
    man.root.position.set(pos.x + Math.sin(yaw) * step, 0, pos.z + Math.cos(yaw) * step); man.root.rotation.y = yaw; man.root.updateMatrixWorld(true);
    const clap = win(t, 1.5, 4.7, 0.2) + win(t, 6.9, 8.5, 0.2), cheer = win(t, 9.35, 10.5, 0.2), call = win(t, 11.4, 15.6, 0.3), beat = Math.sin(t * TAU * 2.5);
    const bob = cheer * Math.abs(Math.sin(t * TAU * 1.5)) * 0.07 + breath;
    man.hips.position.set(0, track(K.hip, t) + bob, -track(K.lean, t) * 0.12);
    man.chest.rotation.set(track(K.lean, t), track(K.twist, t), 0);
    man.root.updateMatrixWorld(true);
    const local = (o, v) => man.root.worldToLocal(o.getWorldPosition(v));
    for (const A of man.arms) {
      vtrack(A.s < 0 ? K.R : K.L, t, t1);
      t1.x += A.s * clap * (0.065 + 0.075 * beat); t1.y += bob + call * 0.09 * Math.sin(t * TAU * 1.5); t1.z += call * 0.06 * Math.cos(t * TAU * 1.5); t1.x += A.s * cheer * 0.05 * beat;
      if (A.s > 0) { // 쓰다듬기: 왼손이 말티폼 머리를 따라감
        const k = win(t, 18.3, 21.05, 0.4), a = Math.sin(t * TAU * 0.85);
        dog.head.localToWorld(t2.set(0.1, 1.3 - 0.1 * a * a, 0.0 + 0.32 * a)); man.root.worldToLocal(t2); t1.lerp(t2, k);
      }
      local(A.sh, from); pole.set(A.s * 0.75, -0.75, -0.35);
      const e = ik(A.a, A.b, from, t1, UP, FORE, pole); A.tb.bend(from, mid, e, side); A.h.position.copy(e); A.h.quaternion.copy(A.b.quaternion);
      if (A.s > 0) { q.setFromAxisAngle(t2.set(1, 0, 0), -win(t, 18.4, 21, 0.3) * 0.5); A.h.quaternion.multiply(q); }
    }
    const mv = clamp(Math.abs(spin) * 0.7) * (1 - kneel) + win(t, 17.95, 18.45, 0.12) * 0.8 + win(t, 21.0, 21.45, 0.12) * 0.8;
    for (const L of man.legs) {
      const p = Math.sin(t * TAU * 1.75 + (L.s > 0 ? 0 : Math.PI)), up = Math.max(0, p) * 0.075 * mv, throwing = win(t, 21.5, 22.9, 0.3);
      foot.set(L.s * 0.145, 0.085 + up, L.s > 0 ? 0.02 : -0.02);
      foot.z += kneel * (L.s > 0 ? 0.3 : -0.42) + throwing * (L.s > 0 ? 0.16 : -0.14); foot.y += kneel * (L.s < 0 ? 0.05 : 0);
      from.copy(man.hips.position); from.x += L.s * 0.115; from.y -= 0.03;
      pole.set(L.s * 0.12, 0.1, 1); const e = ik(L.a, L.b, from, foot, THIGH, SHIN, pole);
      L.tb.bend(from, mid, e, side); L.f.position.copy(e); L.f.rotation.set(up * 3 + (L.s < 0 ? kneel * 0.95 : 0), L.s * 0.16, 0);
    }
    man.root.updateMatrixWorld(true);
  }
  // 시선과 표정
  function face(t, look) {
    man.neck.rotation.set(0, 0, 0); man.neck.updateMatrixWorld(true); man.neck.worldToLocal(t1.copy(look)); t1.y -= 0.32;
    const yaw = clamp(Math.atan2(t1.x, t1.z), -1.0, 1.0), pit = clamp(-Math.atan2(t1.y, Math.hypot(t1.x, t1.z)), -0.55, 0.6);
    man.neck.rotation.set(pit, yaw, 0.07 * win(t, 18.6, 20.9, 0.4) * Math.sin(t * 2), 'YXZ');
    const joy = (t > 1.6 && t < 4.6) || (t > 9.4 && t < 10.9) || (t > 18.7 && t < 20.8), wide = joy || (t > 6.6 && t < 8.5) || (t > 11.4 && t < 15.8) || (t > 17.7 && t < 18.7);
    const bl = Math.max(...[0.9, 5.3, 7.7, 12.4, 14.6, 17.1, 21.3, 23.3].map((b) => win(t, b, b + 0.18, 0.07)));
    for (const e of man.eyes) { e.arc.visible = joy; e.open.visible = !joy; e.open.scale.y = clamp(1 - bl, 0.1, 1); e.br.position.y = 0.068 + (wide ? 0.012 : 0); }
    man.smile.visible = !wide; man.laugh.visible = wide; man.root.updateMatrixWorld(true);
  }
  return { body, face };
}
