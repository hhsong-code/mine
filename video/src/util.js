import * as THREE from 'three';
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const win = (t, a, b, f = 0.2) => smooth(a, a + f, t) * (1 - smooth(b - f, b, t));
export function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const s = (v) => v * v * (3 - 2 * v), u = s(x - X), v = s(y - Y), w = s(z - Z);
  const l = (k) => mix(mix(h3(X, Y, k), h3(X + 1, Y, k), u), mix(h3(X, Y + 1, k), h3(X + 1, Y + 1, k), u), v);
  return mix(l(Z), l(Z + 1), w);
}
// 키프레임 트랙: [[시간, 값], ...] 부드럽게 보간
export function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return mix(keys[i - 1][1], keys[i][1], smooth(keys[i - 1][0], keys[i][0], t));
  return keys[keys.length - 1][1];
}
// 단조 3차 보간(멈춘 구간에서 튀지 않음). wrap 이면 양 끝 기울기를 이어준다.
export function monotone(keys, wrap) {
  const n = keys.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
  const mid = (a, b) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  for (let i = 0; i < n; i++) m.push(i === 0 ? (wrap ? mid(d[n - 2], d[0]) : d[0]) : i === n - 1 ? (wrap ? mid(d[n - 2], d[0]) : d[n - 2]) : mid(d[i - 1], d[i]));
  return (t) => {
    let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], u = clamp((t - keys[i][0]) / h), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * keys[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * keys[i + 1][1] + (u3 - u2) * h * m[i + 1];
  };
}
export const col = (c) => new THREE.Color(c);
