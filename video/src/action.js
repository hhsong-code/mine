// 24초 반복 연기: 공 쫓기 → 덮치기 → 놀자! → 물고 달리기 → 보호자에게 건네기 → 쓰담쓰담 → 보호자가 던지기
import * as THREE from 'three';
import { createManAction } from './man.js';
import { track, monotone, smooth, win, mix, clamp } from './util.js';
export const LOOP = 24, DOG = 0.4, BALL_R = 0.12;
export const SCENES = [[0, '공 쫓기'], [5.1, '덮치기'], [6.2, '놀자!'], [8.5, '공 물기'], [10.3, '물고 달리기'], [16.0, '공 건네기'], [18.1, '쓰담쓰담'], [21.2, '공 던지기']];
const TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function pathAt(a, out = V()) { const w = 1 + 0.06 * Math.sin(3 * a); return out.set(7.5 * w * Math.cos(a), 0, 6 * w * Math.sin(a)); }
const headingAt = (a) => { const p = pathAt(a - 0.01), q = pathAt(a + 0.01); return Math.atan2(q.x - p.x, q.z - p.z); };
const dogA = monotone([[0, 0.35], [2.6, 1.85], [5.2, 3.22], [6.1, 3.55], [10.2, 3.55], [12.7, 4.8], [15.1, 6.03], [16.0, 6.25], [22.7, 6.25], [24, 0.35 + TAU]], true);
const ballA = monotone([[23, 6.72], [23.3, 6.85], [24, 7.05], [27, 8.7], [28.9, 9.68], [29.4, 9.97], [34, 9.97]]);
const bounces = [[23, 23.7, 0.75], [23.7, 24.35, 0.6], [24.35, 24.9, 0.42], [24.9, 25.35, 0.28], [25.35, 25.7, 0.15], [25.7, 25.95, 0.07]];

// 이동 거리 → 발걸음 위상(반복 이음새가 맞도록 정수 걸음)
const STEPS = 2400, dist = [0]; { let p = pathAt(dogA(0)); for (let i = 1; i <= STEPS; i++) { const q = pathAt(dogA(i / STEPS * LOOP)); dist.push(dist[i - 1] + p.distanceTo(q)); p = q; } }
const total = dist[STEPS], strides = Math.round(total / 1.75);
const distAt = (t) => { const x = clamp(t / LOOP) * STEPS, i = Math.min(STEPS - 1, Math.floor(x)); return mix(dist[i], dist[i + 1], x - i); };
const speedAt = (t) => { const e = 0.03, a = (t + LOOP - e) % LOOP, b = (t + e) % LOOP; let d = distAt(b) - distAt(a); if (d < 0) d += total; return d / (2 * e); };

const BITE = 9.05; // 공을 무는 순간
let GRAB = 0.8; // 그때의 고개 각도(아래에서 공 높이에 맞춰 계산)
const tracks = () => ({
  pitch: [[5.05, 0], [5.3, -0.42], [5.7, 0.05], [6.1, 0.35], [6.5, 0.62], [8.3, 0.62], [8.8, 0.34], [9.4, 0.34], [9.8, 0], [16.1, 0], [16.6, 0.2], [16.95, -0.18], [17.5, -0.1], [18.1, 0], [18.6, -0.4], [20.9, -0.4], [21.3, 0], [21.8, 0.12], [22.45, 0.15], [22.8, 0]],
  frontLeg: [[5.05, 0], [5.4, 1.1], [5.85, 0.9], [6.4, 1.95], [8.3, 1.95], [8.8, 1.36], [9.4, 1.36], [9.8, 0], [16.1, 0], [16.6, 0.72], [16.95, -0.1], [17.5, 0], [18.1, 0], [18.6, -0.4], [20.9, -0.4], [21.3, 0], [21.8, 0.25], [22.45, 0.3], [22.8, 0]],
  hindLeg: [[5.05, 0], [5.3, -0.7], [5.75, -0.5], [6.1, 0.4], [6.5, 0.62], [8.3, 0.62], [8.8, 0.34], [9.4, 0.34], [9.8, 0], [16.1, 0], [16.6, 0.2], [16.95, -0.18], [17.5, -0.1], [18.1, 0], [18.6, 1.17], [20.9, 1.17], [21.3, 0], [21.8, 0.12], [22.45, 0.15], [22.8, 0]],
  hindKnee: [[18.1, 0], [18.6, 1.5], [20.9, 1.5], [21.3, 0]],
  turn: [[15.0, 0], [15.95, 1], [22.3, 1], [22.85, 0]],
  headPitch: [[0, 0.08], [5.0, 0.12], [5.7, 0.3], [6.4, 0.02], [8.3, 0.02], [8.72, GRAB], [9.25, GRAB], [9.65, -0.08], [16.1, -0.05], [16.6, 0.45], [16.95, -0.58], [17.75, -0.5], [18.3, -0.3], [18.8, -0.2], [20.8, -0.2], [21.2, -0.45], [22.2, -0.5], [22.6, 0], [24, 0.08]],
});
let T = tracks();
const hop = (t, a, b, h) => { const f = clamp((t - a) / (b - a)); return 4 * h * f * (1 - f); };

// 보호자가 서 있는 자리: 말티폼이 멈추는 곳의 안쪽 앞
const STOP = 6.25, CATCH = 17.75, RELEASE = 22.2, LAND = 23;
const stopP = pathAt(STOP), sh = headingAt(STOP), F = V(Math.sin(sh), 0, Math.cos(sh)), IN = V(-F.z, 0, F.x);
if (IN.dot(stopP) > 0) IN.negate();
export const SPOT = stopP.clone().addScaledVector(F, 1.0).addScaledVector(IN, 1.8);
export const STOP_AT = stopP.toArray();
const toMan = Math.atan2(SPOT.x - stopP.x, SPOT.z - stopP.z), wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a)), TURN = wrapA(toMan - sh);
const landP = pathAt(ballA(LAND)); landP.y = BALL_R;
// 보호자가 바라보는 방향(부드럽게 이어 붙인 표)
const YN = 480, yawT = []; {
  const raw = []; let last = null;
  for (let i = 0; i < YN; i++) { const t = i / YN * LOOP, p = pathAt(dogA(t)).lerp(landP, win(t, 21.2, 23.6, 0.5)), a = Math.atan2(p.x - SPOT.x, p.z - SPOT.z); last = last === null ? a : last + wrapA(a - last); raw.push(last); }
  const lap = Math.round((last + wrapA(raw[0] - last) - raw[0]) / TAU) * TAU, at = (i) => raw[((i % YN) + YN) % YN] + Math.floor(i / YN) * lap;
  for (let i = 0; i <= YN; i++) { let s = 0; for (let j = -8; j <= 8; j++) s += at(i + j); yawT.push(s / 17); }
}
const manYaw = (t) => { const x = clamp(t / LOOP) * YN, i = Math.min(YN - 1, Math.floor(x)); return mix(yawT[i], yawT[i + 1], x - i); };

export function createAction(dog, ball, man) {
  const guard = createManAction(man, dog), poseMan = (t) => guard.body(t, SPOT, manYaw(t), (manYaw(Math.min(LOOP, t + 0.05)) - manYaw(Math.max(0, t - 0.05))) / 0.1);
  dog.root.scale.setScalar(DOG);
  const w = V(), box = { toss: V(), hand: V(), throw: V() }, q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0);

  function poseDog(t) {
    const a = dogA(t), base = headingAt(a), heading = base + TURN * track(T.turn, t), sp = speedAt(t), leap = win(t, 5.1, 6.15, 0.18);
    const run = smooth(0.3, 2.4, sp) * (1 - leap), ph = distAt(t) / total * strides * TAU;
    const turn = Math.sin(headingAt(a + 0.05) - base);
    pathAt(a, dog.root.position);
    dog.root.rotation.set(0, heading, 0);
    const pitch = track(T.pitch, t), bow = win(t, 6.2, 8.5, 0.35), wiggle = Math.sin(t * TAU * 2.4) * bow, pet = win(t, 18.5, 21, 0.35);
    const breath = Math.sin(t * TAU * 1.5) * (1 - run);
    dog.body.rotation.set(pitch + run * 0.15 * Math.sin(ph + 0.6), wiggle * 0.1, clamp(-turn * 1.6 * run, -0.2, 0.2) + wiggle * 0.06);
    const flex = run * 0.2 * Math.sin(ph - 0.4);
    dog.front.rotation.x = -flex; dog.rear.rotation.set(flex, wiggle * 0.22, 0);
    const fl = track(T.frontLeg, t), hl = track(T.hindLeg, t), dance = win(t, 21.35, 22.6, 0.2);
    for (const L of dog.legs) {
      const p = ph + (L.hind ? 2.7 : 0) + L.side * 0.28, sw = Math.sin(p), lift = Math.max(0, Math.cos(p));
      const step = dance * (L.hind ? 0 : Math.max(0, Math.sin(t * TAU * 2 + (L.side > 0 ? 0 : Math.PI))));
      const pat = !L.hind && L.side > 0 ? win(t, 6.9, 7.9, 0.15) * Math.max(0, Math.sin((t - 6.9) * TAU * 2)) : 0;
      L.hip.rotation.set(-((L.hind ? hl : fl) + run * (sw * 0.85 + (L.hind ? 0.05 : 0.1)) + step * 0.5 + pat * 0.35), 0, 0);
      L.knee.rotation.x = run * lift * (L.hind ? 0.95 : 1.15) + step * 0.8 + (L.hind ? 0.06 + track(T.hindKnee, t) : 0);
      L.paw.rotation.x = -(dog.body.rotation.x + (L.hind ? flex : -flex) + L.hip.rotation.x + L.knee.rotation.x) * mix(0.9, 0.35, run) * (1 - leap * 0.6);
    }
    // 머리: 몸이 기울어도 시선을 유지
    const shake = win(t, 9.5, 10.5, 0.2) * Math.sin((t - 9.5) * TAU * 4.2);
    dog.neck.rotation.set(track(T.headPitch, t) - dog.body.rotation.x + flex + run * 0.07 * Math.sin(ph + 2) + breath * 0.012, shake * 0.5 + clamp(turn * 1.5, -0.25, 0.25) * run + 0.12 * Math.sin(t * 5) * bow, shake * 0.16 + win(t, 6.6, 7.6, 0.25) * 0.2 - win(t, 7.6, 8.4, 0.25) * 0.18 + pet * 0.1 * Math.sin(t * TAU * 0.85));
    // 고개를 뒤로 당겼다가 얼굴 방향으로 곧게 내밀어 공이 벌린 입 앞쪽으로 들어오게 함
    const pull = 0.5 * smooth(8.3, 8.6, t) * (1 - smooth(8.72, BITE, t)), np = dog.neck.rotation.x;
    dog.neck.position.set(0, 0.5 + pull * Math.sin(np), 0.55 - pull * Math.cos(np));
    const wagA = mix(0.42, 0.75, Math.max(bow, pet, dance)) * (1 - run * 0.4), wag = Math.sin(t * TAU * 3);
    dog.tail[0].rotation.set(-0.25 - run * 0.1 * Math.sin(ph), 0, wag * wagA * 0.6);
    dog.tail[1].rotation.set(0.75, 0, Math.sin(t * TAU * 3 - 0.6) * wagA * 0.45);
    dog.tail[2].rotation.set(0.85, 0, Math.sin(t * TAU * 3 - 1.2) * wagA * 0.4);
    for (const e of dog.ears) e.g.rotation.set(0.05 - run * (0.22 + 0.16 * Math.sin(ph - 1)) - leap * 0.3, e.s * 0.18, -e.s * (0.62 + run * 0.14 * Math.sin(ph - 0.6) + shake * 0.2 * e.s));
    const held = t >= BITE && t < 16.93;
    const blink = Math.max(...[1.7, 4.2, 11.6, 14.1, 17.4, 21.6, 23.4].map((b) => win(t, b, b + 0.2, 0.08)));
    dog.setFace({ happy: (t > 6.7 && t < 8.3) || (t > 12.2 && t < 13.8) || (t > 18.75 && t < 20.9), blink, jaw: track([[8.45, 0], [8.7, 1.15], [9.0, 1.15], [BITE + 0.06, 0.9], [16.88, 0.9], [16.96, 1.1], [17.2, 0]], t), open: held ? 0 : t > 8.5 && t < 9.1 ? 1.2 : track([[0, 1], [5.2, 1], [5.5, 0.7], [6.4, 1], [8.4, 1], [8.8, 1.25], [16.9, 1.2], [17.2, 0.6], [18.6, 1], [24, 1]], t) });
    dog.tongue.rotation.x = -0.25 + run * 0.35 * Math.sin(ph + 1); dog.tongue.scale.y = 0.85 + 0.25 * Math.sin(t * TAU * 3);
    // 가장 낮은 발을 땅에 맞춘 뒤 점프 높이를 더함
    dog.root.position.y = 0; dog.root.updateMatrixWorld(true);
    let low = 1e9; for (const L of dog.legs) low = Math.min(low, L.paw.getWorldPosition(w).y);
    const air = run * 0.13 * Math.max(0, Math.sin(ph + 0.9)) + hop(t, 5.2, 6.02, 0.62) + hop(t, 21.4, 21.72, 0.13) + hop(t, 21.9, 22.22, 0.16);
    dog.root.position.y = 0.15 * DOG - low + air;
    dog.root.updateMatrixWorld(true);
    return { heading, speed: sp };
  }

  // 무는 순간 입 속 공의 높이가 땅에 놓인 공과 같아지는 고개 각도를 찾고, 그 자리에 공을 둔다
  let lo = 0.2, hi = 1.4;
  for (let i = 0; i < 24; i++) { GRAB = (lo + hi) / 2; T = tracks(); poseDog(BITE); if (dog.hold.getWorldPosition(w).y > BALL_R) lo = GRAB; else hi = GRAB; }
  const rest = dog.hold.getWorldPosition(V()), fwd = V();
  poseDog(16.93); fwd.set(0, 0, 1).transformDirection(dog.head.matrixWorld); dog.hold.getWorldPosition(box.toss);
  poseDog(CATCH); poseMan(CATCH); man.palm.getWorldPosition(box.hand);
  poseDog(RELEASE); poseMan(RELEASE); man.palm.getWorldPosition(box.throw); const qThrow = man.palm.getWorldQuaternion(new THREE.Quaternion());

  const roll = (ua) => { q1.setFromAxisAngle(Y, headingAt(ua)); q2.setFromAxisAngle(X, (ua * 6.7) / BALL_R * 0.55); return q1.multiply(q2); };
  function poseBall(t) {
    const u = t < 12 ? t + LOOP : t, held = t >= BITE && t < 16.93;
    if (t >= 16.93 && t < CATCH) { // 말티폼 → 보호자
      const f = (t - 16.93) / (CATCH - 16.93);
      ball.position.lerpVectors(box.toss, box.hand, f); ball.position.y += 4 * 0.5 * f * (1 - f);
      ball.position.addScaledVector(fwd, 0.3 * (1 - Math.exp(-f * 14)) * (1 - f)); // 코에 걸리지 않게 앞으로 먼저 빠져나옴
      ball.rotation.set(-f * 5, toMan, 0); ball.quaternion.slerp(man.palm.getWorldQuaternion(q1), smooth(0.5, 1, f)); return;
    }
    if (t >= CATCH && t < RELEASE) { man.palm.getWorldPosition(ball.position); man.palm.getWorldQuaternion(ball.quaternion); return; }
    if (t >= RELEASE && t < LAND) { // 보호자 → 잔디밭
      const f = (t - RELEASE) / (LAND - RELEASE);
      ball.position.lerpVectors(box.throw, landP, f); ball.position.y += 4 * 0.45 * f * (1 - f);
      ball.quaternion.setFromAxisAngle(X, f * 6).multiply(qThrow).slerp(roll(ballA(LAND)), smooth(0.5, 1, f)); return;
    }
    const ua = held ? 9.97 : ballA(u), h = headingAt(ua);
    pathAt(ua, ball.position); ball.position.y = BALL_R;
    if (!held) {
      for (const [a, b, ht] of bounces) if (u >= a && u < b) ball.position.y += hop(u, a, b, ht);
    }
    if (u < 34) { const k = smooth(28.2, 29.4, u); ball.position.x += (rest.x - ball.position.x) * k; ball.position.z += (rest.z - ball.position.z) * k; }
    const nudge = win(t, 6.9, 8.3, 0.3) * Math.sin((t - 6.9) * TAU) * 0.09;
    ball.position.x += Math.cos(h) * nudge; ball.position.z -= Math.sin(h) * nudge;
    ball.quaternion.copy(roll(ua));
    if (nudge) { q2.setFromAxisAngle(V(0, 0, 1), -nudge / BALL_R); ball.quaternion.premultiply(q2); }
    if (held) { dog.hold.getWorldPosition(ball.position); dog.hold.getWorldQuaternion(q1); ball.quaternion.slerp(q1, smooth(BITE, 9.6, t)); }
  }
  return (t) => { t = ((t % LOOP) + LOOP) % LOOP; const r = poseDog(t); poseMan(t); poseBall(t);
    const b = Math.max(win(t, 16.8, 18.2, 0.25), win(t, 22.1, 23.4, 0.2)); dog.head.getWorldPosition(w).lerp(ball.position, b); guard.face(t, w);
    r.together = win(t, 15.0, 23.4, 0.9); return r; };
}
