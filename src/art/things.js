// 荷物・木・岩・建物の形
import * as THREE from 'three';
import { JUNGLE, TH } from '../core/config.js';
import { Part, build, part, blob, model } from '../engine/parts.js';
import { rbox, ball, cyl, ring } from './people.js';

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
const WOOD = 0xb57a48, WOOD2 = 0x8a5a33, PALE = 0xe0ad74, IRON = 0x5b6675, CAP = JUNGLE ? 0x5cb04e : 0xffffff;

// ---- 荷物（h = 積む高さ） ----
export const ITEM = {
  meat: { geo: build([[rbox(0.56, 0.2, 0.42, 0.08), 0xe5484f], [rbox(0.5, 0.06, 0.36, 0.03), 0xff8f8c, [0, 0.085, 0]], [rbox(0.09, 0.215, 0.43, 0.03), 0xffe9dd, [0.2, 0, 0]]]), h: 0.205 },
  wood: { geo: build([[cyl(0.13, 0.13, 0.6, 9), 0x9a6238, [0, 0, 0], [0, 0, Math.PI / 2]], [cyl(0.108, 0.108, 0.625, 9), 0xf0c890, [0, 0, 0], [0, 0, Math.PI / 2]]]), h: 0.255 },
  cash: { geo: build([[box(0.56, 0.11, 0.32), 0x4fc466], [box(0.13, 0.118, 0.328), 0xfff6d8], [cyl(0.085, 0.085, 0.118, 10), 0xd5f7c8, [0.19, 0, 0]], [cyl(0.085, 0.085, 0.118, 10), 0xd5f7c8, [-0.19, 0, 0]]]), h: 0.115 },
  cooked: { geo: build([[rbox(0.54, 0.2, 0.42, 0.09), 0x9a5226], ...[-0.15, 0, 0.15].map(x => [box(0.05, 0.03, 0.36), 0x4a2412, [x, 0.095, 0], [0, 0.4, 0]]), [cyl(0.035, 0.035, 0.72, 7), 0xfff0d8, [0, 0, 0], [0, 0, Math.PI / 2]]]), h: 0.205 },
  gold: { geo: build([[new THREE.DodecahedronGeometry(0.2, 0), 0xffc62e, [0.05, 0, 0], [0.3, 0.2, 0], [1.3, 0.62, 0.9], 1.15], [new THREE.DodecahedronGeometry(0.12, 0), 0xffdf70, [-0.16, 0.02, 0.06], [0, 0, 0], 0.9, 1.15]]), h: 0.225 },
  // お金の山が貯まったときの姿（お札 → 金の延べ棒 → ダイヤ → 虹の結晶 → 王冠）
  ingot: { geo: build([[cyl(0.17, 0.25, 0.18, 4).rotateY(Math.PI / 4), 0xffc21f, [0, 0, 0], [0, 0, 0], [1.6, 1, 0.92], 1.2]]), kind: 'shiny', h: 0.19 },
  gem: { geo: build([[cyl(0.14, 0.24, 0.12, 8), 0x7fe6ff, [0, 0.27, 0], [0, 0, 0], 1, 1.15], [cyl(0.24, 0.001, 0.26, 8), 0x56c8f0, [0, 0.08, 0], [0, 0, 0], 1, 1.1]]), kind: 'shiny', h: 0.36 },
  crystal: { geo: build([[new THREE.IcosahedronGeometry(0.34, 0), 0xffffff, [0, 0.33, 0], [0, 0, 0], [0.85, 1.15, 0.85]]]), kind: 'shiny', h: 0.72, tint: new THREE.Color(1, 0.5, 0.9) },
  crown: { geo: build([[cyl(0.34, 0.3, 0.2, 10), 0xffd23a, [0, 0.1, 0], [0, 0, 0], 1, 1.2], ...[0, 1, 2, 3, 4].map(k => { const a = k / 5 * Math.PI * 2; return [cone(0.11, 0.28, 5), 0xffd23a, [Math.cos(a) * 0.25, 0.32, Math.sin(a) * 0.25], [0, 0, 0], 1, 1.2]; })]), kind: 'shiny', h: 0.42 },
};
export const ICON_ITEM = { meat: '🥩', wood: '🪵', cooked: '🍖', gold: '🪙' };
export function newItem(t) { const m = new Part(ITEM[t].geo, ITEM[t].kind || 'lit'); if (ITEM[t].tint) m.tint = ITEM[t].tint; return m; }

// ---- 木・岩 ----
function pineGeo(v) {
  const L = [[cyl(0.13, 0.2, 0.8, 8), 0x7d5233, [0, 0.4, 0]]];
  const tiers = [[1.08, 1.15, 1.0], [0.88, 1.05, 1.6], [0.64, 0.95, 2.2], [0.38, 0.7, 2.72]];
  tiers.forEach(([r, h, y], i) => {
    L.push([cone(r, h, 9), new THREE.Color(TH.pine).multiplyScalar(0.82 + i * 0.13 + v * 0.05).getHex(), [0, y, 0], [0, i * 0.7 + v, 0]]);
    L.push([cone(r * 0.68, h * 0.5, 9), TH.pineCap, [Math.sin(i * 2 + v) * 0.04, y + h * 0.29, Math.cos(i * 2 + v) * 0.04], [0, i * 0.7 + v, 0]]);
  });
  return build(L, [0, 2.4, 0.66]);
}
function palmGeo() {
  const L = []; let x = 0, y = 0;
  for (let k = 0; k < 6; k++) { L.push([cyl(0.14 - k * 0.012, 0.18 - k * 0.012, 0.52, 8), k % 2 ? 0x9a7448 : 0xb08a5a, [x, y + 0.26, 0], [0, 0, -0.07 * k]]); x += 0.045 * k; y += 0.47; }
  for (let k = 0; k < 8; k++) for (let j = 0; j < 3; j++) { // 垂れる葉
    const a = k / 8 * Math.PI * 2, r = 0.3 + j * 0.46, w = [0.34, 0.4, 0.24][j];
    L.push([box(w, 0.05, 0.56), k % 2 ? 0x46b552 : 0x349a45, [x + Math.sin(a) * r, y + 0.12 - j * j * 0.13, Math.cos(a) * r], [0.15 + j * 0.32, a, 0]]);
  }
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; L.push([ball(0.14, 9, 7), 0x6b4526, [x + Math.cos(a) * 0.18, y - 0.1, Math.sin(a) * 0.18]]); }
  return build(L.map(l => (l[3] && l[3][1] ? [l[0], l[1], l[2], l[3]] : l)), [0, 2.4, 0.72]);
}
export const treeTop = (v = 0) => JUNGLE ? part('palm', palmGeo) : part('pine' + (v % 3), () => pineGeo(v % 3));
export const treeStump = () => part('stump', () => build([[cyl(0.2, 0.26, 0.28, 9), 0x7d5233, [0, 0.14, 0]], [cyl(0.17, 0.17, 0.02, 9), 0xf0c890, [0, 0.285, 0]]]));
const rockGeo = (v) => build([[new THREE.DodecahedronGeometry(0.8, 0), TH.rock, [0, 0.35, 0], [v, v * 2, 0], [1.3, 0.85, 1]], [new THREE.DodecahedronGeometry(0.45, 0), TH.rock, [0.85, 0.18, 0.3], [v * 3, 1, 0]], [new THREE.SphereGeometry(0.72, 9, 5, 0, 7, 0, 1.5), TH.moss, [0, 0.72, -0.02], [0, 0, 0], [1.25, 0.42, 0.95]]], [0, 0.9, 0.7]);
const moundGeo = () => build([[new THREE.SphereGeometry(1, 14, 6, 0, 7, 0, 1.6), JUNGLE ? 0x74b356 : 0xf8fbff, [0, -0.12, 0], [0, 0, 0], [1.5, 0.42, 1.1]], [new THREE.SphereGeometry(0.7, 12, 6, 0, 7, 0, 1.6), JUNGLE ? 0x7fbf5e : 0xffffff, [0.95, -0.1, 0.4], [0, 0, 0], [1.2, 0.4, 1]]]);
const bareGeo = () => build([[cyl(0.06, 0.14, 2.3, 7), 0x7a5a4c, [0, 1.15, 0], [0, 0, 0.05]], [cyl(0.03, 0.06, 0.95, 6), 0x7a5a4c, [0.32, 1.65, 0], [0, 0, -0.8]], [cyl(0.03, 0.05, 0.75, 6), 0x7a5a4c, [-0.26, 1.9, 0.1], [0.2, 0, 0.8]], [ball(0.13, 7, 5), CAP, [0.62, 1.98, 0], [0, 0, 0], [1.3, 0.6, 1]], [ball(0.12, 7, 5), CAP, [-0.05, 2.3, 0], [0, 0, 0], [1.2, 0.6, 1]]]);
export function makeDecor(r, v) {
  if (r < 0.26) return part('rock' + v, () => rockGeo(v));
  if (r < 0.74) return treeTop(v);
  return r < 0.9 ? part('mound', moundGeo) : part('bare', bareGeo);
}

// ---- 建物 ----
export function makeStove() {
  const g = new THREE.Group(), F = 0xff8a24, T1 = JUNGLE ? 0x8f7757 : 0x4b6485, T2 = JUNGLE ? 0x5f4326 : 0x35475f, ROOF = JUNGLE ? 0x4c9443 : 0xc8453d;
  const win = (a, y) => [[rbox(0.62, 0.62, 0.12, 0.05), T2, [Math.sin(a) * 1.16, y, Math.cos(a) * 1.16], [0, a, 0]], [rbox(0.44, 0.44, 0.12, 0.05), F, [Math.sin(a) * 1.2, y, Math.cos(a) * 1.2], [0, a, 0], 1, 3.2], [box(0.05, 0.46, 0.04), T2, [Math.sin(a) * 1.27, y, Math.cos(a) * 1.27], [0, a, 0]], [box(0.46, 0.05, 0.04), T2, [Math.sin(a) * 1.27, y, Math.cos(a) * 1.27], [0, a, 0]]];
  g.add(part('stove', () => build([
    [cyl(1.72, 1.9, 0.34, 20), 0x7f8a99, [0, 0.17, 0]], [cyl(1.5, 1.66, 0.26, 20), 0x9aa5b3, [0, 0.45, 0]],
    [cyl(1.05, 1.24, 2.25, 20), T1, [0, 1.65, 0]], ...[0.72, 1.98, 2.68].map(y => [ring(1.2 - y * 0.035, 0.07, 22), T2, [0, y, 0]]),
    ...Array.from({ length: 12 }, (_, k) => { const a = k / 12 * Math.PI * 2; return [ball(0.055, 6, 5), 0xcfd8e2, [Math.sin(a) * 1.2, 1.98, Math.cos(a) * 1.2]]; }),
    ...win(0.52, 1.38), ...win(2.62, 1.38), ...win(-1.57, 1.38),
    [cyl(0.5, 1.5, 0.72, 20), ROOF, [0, 3.1, 0]], [ring(1.44, 0.09, 22), JUNGLE ? 0x3b7a35 : 0xffffff, [0, 2.8, 0]],
    [cyl(0.52, 0.58, 0.42, 16), 0xd9a441, [0, 3.62, 0], [0, 0, 0], 1, 1.1], [cyl(0.44, 0.44, 0.44, 16), F, [0, 3.64, 0], [0, 0, 0], 1, 3.6],
    [cyl(0.16, 0.16, 1.5, 10), T2, [-0.95, 2.6, -0.75]], [cyl(0.22, 0.22, 0.16, 10), IRON, [-0.95, 3.4, -0.75]],
  ], [0, 2.2, 0.72])));
  const fire = part('flame', () => build([[new THREE.ConeGeometry(0.36, 0.95, 9), 0xff7a18, [0, 0.36, 0], [0, 0, 0], 1, 4.2], [new THREE.ConeGeometry(0.22, 0.66, 8), 0xffd45a, [0.05, 0.36, 0.12], [0, 0, 0], 1, 5]]), 0, 3.72, 0);
  fire.name = 'fire'; g.add(fire, blob(2.1));
  return g;
}
const AWN = { meat: 0xe2504d, wood: 0x3f9d68, cooked: 0xf08a2c };
export function makeStall(item) {
  const c = AWN[item], stripes = Array.from({ length: 6 }, (_, k) => [rbox(0.45, 0.07, 1.0, 0.03), k % 2 ? 0xfffaf0 : c, [(k - 2.5) * 0.44, 2.2, 0.5], [0.32, 0, 0]]);
  return part('stall' + item, () => build([
    [rbox(2.4, 0.82, 1.0, 0.07), WOOD, [0, 0.42, 0]], ...[-0.8, 0, 0.8].map(x => [rbox(0.62, 0.5, 0.06, 0.03), PALE, [x, 0.42, 0.5]]), [rbox(2.6, 0.12, 1.16, 0.04), PALE, [0, 0.88, 0]],
    ...[-1.16, 1.16].flatMap(x => [[cyl(0.055, 0.06, 2.1, 8), WOOD2, [x, 1.25, 0.86]], [cyl(0.055, 0.06, 2.4, 8), WOOD2, [x, 1.25, 0.12]]]),
    ...stripes, ...Array.from({ length: 6 }, (_, k) => [ball(0.215, 8, 5), k % 2 ? 0xfffaf0 : c, [(k - 2.5) * 0.44, 2.04, 0.97], [0, 0, 0], [1, 0.7, 0.25]]),
    [ball(0.09, 8, 6), 0xffc860, [1.16, 1.78, 0.98], [0, 0, 0], 1, 2.4], [ball(0.09, 8, 6), 0xffc860, [-1.16, 1.78, 0.98], [0, 0, 0], 1, 2.4],
  ], [0, 0.9, 0.72]));
}
export function makeGrillModel() {
  const g = new THREE.Group();
  g.add(part('grill', () => build([
    [rbox(1.9, 0.62, 1.2, 0.08), 0xa35a42, [0, 0.33, 0]], ...[[-0.6, 0.2], [0, 0.2], [0.6, 0.2], [-0.3, 0.42], [0.3, 0.42]].map(([x, y]) => [rbox(0.5, 0.17, 0.05, 0.02), 0xc67657, [x, y, 0.6]]), [rbox(1.98, 0.14, 1.28, 0.04), 0x4a515c, [0, 0.72, 0]],
    ...[-3, -2, -1, 0, 1, 2, 3].map(k => [cyl(0.025, 0.025, 1.1, 6), 0x23262c, [k * 0.25, 0.89, 0], [Math.PI / 2, 0, 0]]), [cyl(0.13, 0.15, 1.3, 10), IRON, [0.78, 1.3, -0.48]], [cyl(0.2, 0.2, 0.1, 10), 0x3a414c, [0.78, 1.98, -0.48]]], [0, 0.7, 0.75])));
  const fire = part('coals', () => build([[rbox(1.66, 0.08, 0.96, 0.03), 0xff5a10, [0, 0, 0], [0, 0, 0], 1, 1], ...Array.from({ length: 9 }, (_, k) => [new THREE.DodecahedronGeometry(0.11, 0), k % 2 ? 0xffa030 : 0xff6a18, [(k % 5 - 2) * 0.33, 0.04, (k % 2 - 0.5) * 0.5]])]), 0, 0.79, 0);
  fire.setTint(0xffffff); g.add(fire, blob(1.3));
  return { g, fire };
}
export const makeTowerModel = () => part('tower', () => build([
  ...[[0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]].map(([x, z]) => [cyl(0.09, 0.13, 2.6, 8), WOOD2, [x, 1.3, z]]),
  ...[0, 1, 2, 3].map(k => [rbox(1.5, 0.09, 0.07, 0.02), WOOD, [Math.sin(k * Math.PI / 2) * 0.62, 1.3, Math.cos(k * Math.PI / 2) * 0.62], [0, k * Math.PI / 2, 0.75 * (k % 2 ? 1 : -1)]]),
  [rbox(1.8, 0.2, 1.8, 0.05), WOOD, [0, 2.62, 0]], ...[[0, 0.86, 1.84, 0.1], [0, -0.86, 1.84, 0.1], [0.86, 0, 0.1, 1.84], [-0.86, 0, 0.1, 1.84]].map(([x, z, w, d]) => [rbox(w, 0.42, d, 0.03), PALE, [x, 2.94, z]]),
  ...[[0, 0.86, 1.9, 0.15], [0, -0.86, 1.9, 0.15], [0.86, 0, 0.15, 1.9], [-0.86, 0, 0.15, 1.9]].map(([x, z, w, d]) => [rbox(w, 0.08, d, 0.03), CAP, [x, 3.18, z]]),
  [ball(0.1, 8, 6), 0xffc860, [0.86, 3.32, 0.86], [0, 0, 0], 1, 2.6]], [0, 1.6, 0.7]));
export const fencePost = () => part('post', () => build([[cyl(0.1, 0.13, 1.1, 8), 0xc08850, [0, 0.55, 0]], [new THREE.SphereGeometry(0.16, 8, 5, 0, 7, 0, 1.6), JUNGLE ? 0x7a5230 : 0xffffff, [0, 1.08, 0]]], [0, 0.8, 0.7]));
const unitRail = () => build([[rbox(1, 0.13, 0.08, 0.03), 0xd89c62]]);
export function fenceRail(len) { const p = part('rail', unitRail); p.scale.x = len; return p; }
export const makeHopperModel = () => part('hopper', () => build([
  [rbox(1.6, 0.62, 1.4, 0.07), 0xa9713f, [0, 0.33, 0]], ...[-0.72, 0.72].map(z => [rbox(1.76, 0.16, 0.12, 0.04), 0x7a4e2b, [0, 0.66, z]]), ...[-0.82, 0.82].map(x => [rbox(0.12, 0.16, 1.5, 0.04), 0x7a4e2b, [x, 0.66, 0]]),
  ...[-0.5, 0.5].map(x => [rbox(0.1, 0.66, 1.46, 0.03), IRON, [x, 0.33, 0]]), [new THREE.TorusGeometry(0.2, 0.075, 7, 12, Math.PI), 0xe84545, [0, 0.42, 0.72], [0, 0, Math.PI]], [rbox(0.15, 0.09, 0.15, 0.02), 0xffffff, [0.2, 0.46, 0.72]], [rbox(0.15, 0.09, 0.15, 0.02), 0xffffff, [-0.2, 0.46, 0.72]]], [0, 0.7, 0.72]));
export function makeOreModel(v) {
  const g = new THREE.Group(), top = new THREE.Group();
  top.add(part('ore' + v % 3, () => build([[new THREE.DodecahedronGeometry(0.9, 0), 0x8995a6, [0, 0.55, 0], [v % 3, v % 3 * 2, 0], [1.25, 0.85, 1.1]], [new THREE.DodecahedronGeometry(0.42, 0), 0x76818f, [0.95, 0.22, 0.3]],
    ...[[0.6, 0.85, 0.45], [-0.55, 1.0, 0.35], [0.1, 1.24, -0.1], [-0.2, 0.65, 0.88], [0.75, 0.55, -0.4]].map(([x, y, z]) => [new THREE.OctahedronGeometry(0.19, 0), 0xffc22a, [x, y, z], [x, y, z], [1, 1.35, 1], 1.7])], [0, 1, 0.68])));
  const rubble = part('rubble', () => build([[new THREE.DodecahedronGeometry(0.32, 0), 0x8995a6, [0.3, 0.12, 0.1]], [new THREE.DodecahedronGeometry(0.26, 0), 0x76818f, [-0.3, 0.1, 0.25]], [new THREE.DodecahedronGeometry(0.22, 0), 0x8995a6, [0, 0.08, -0.35]]]));
  rubble.visible = false; g.add(top, rubble, blob(1.1));
  return { g, top, rubble };
}
export const makeCartModel = () => part('cart', () => build([[rbox(1.2, 0.5, 0.9, 0.07), 0x8a5a33, [0, 0.52, 0]], [rbox(1.32, 0.12, 1.02, 0.04), IRON, [0, 0.78, 0]], [rbox(1.24, 0.08, 0.94, 0.03), IRON, [0, 0.34, 0]],
  ...[[0.4, 0.45], [-0.4, 0.45], [0.4, -0.45], [-0.4, -0.45]].map(([x, z]) => [cyl(0.17, 0.17, 0.09, 12), 0x343a44, [x, 0.19, z], [Math.PI / 2, 0, 0]])]));
export const makeGoldHouse = () => part('goldhouse', () => build([[rbox(2.2, 1.5, 1.6, 0.07), WOOD, [0, 0.75, 0]], ...[-1.05, 1.05].flatMap(x => [0.76, -0.76].map(z => [rbox(0.17, 1.56, 0.17, 0.04), WOOD2, [x, 0.78, z]])),
  [cone(1.75, 0.95, 4).rotateY(Math.PI / 4), 0x9c3f35, [0, 1.98, 0], [0, 0, 0], [1.05, 1, 0.82]], [cone(1.0, 0.56, 4).rotateY(Math.PI / 4), CAP, [0, 2.22, 0], [0, 0, 0], [1.05, 1, 0.82]], [rbox(0.62, 0.92, 0.06, 0.03), 0x6b4126, [-0.55, 0.48, 0.81]], [rbox(0.6, 0.5, 0.06, 0.03), 0xffc860, [0.5, 0.86, 0.81], [0, 0, 0], 1, 1.8]], [0, 1, 0.75]));
export const sleeper = () => part('sleeper', () => build([[rbox(0.22, 0.06, 1.0, 0.02), 0x8a5a33]]));
export function ironRail(len) { const p = part('iron', () => build([[box(1, 0.09, 0.08), 0x7b8796]])); p.scale.x = len; return p; }
export function beltRail(len) { const p = part('beltrail', () => build([[box(1, 0.12, 0.08), 0xffb52e]])); p.scale.x = len; return p; }
export const beltLeg = () => part('beltleg', () => build([[box(0.13, 0.18, 0.5), 0x343a44]]));
export const makeSpinAxeModel = () => part('spinaxe', () => build([[cyl(0.07, 0.07, 1.4, 8), 0x9a6433, [0, 0, 0], [Math.PI / 2, 0, 0]], [cyl(0.42, 0.42, 0.09, 12), 0xdfe9f5, [0.16, 0, 0.56], [0, 0, 0], [1, 1, 0.75], 1.05], [cyl(0.42, 0.42, 0.09, 12), 0xdfe9f5, [-0.16, 0, -0.56], [0, 0, 0], [1, 1, 0.75], 1.05]]));
// 住民の家：丸太の壁、色つきの屋根、夜に明るくなる窓
const roofGeo = () => build([...[-1, 1].map(s => [rbox(2.4, 0.12, 1.2, 0.04, 1), 0xffffff, [0, 1.72, s * 0.47], [s * 0.62, 0, 0]])]);
const houseGeo = () => build([
  ...[0, 1, 2, 3, 4].map(k => [rbox(2.0 + (k % 2) * 0.12, 0.27, 1.6 + ((k + 1) % 2) * 0.12, 0.09, 1), k % 2 ? WOOD : 0xa86c3d, [0, 0.16 + k * 0.255, 0]]),
  [new THREE.CylinderGeometry(0.93, 0.93, 1.9, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.55, 0.92), PALE, [0, 1.53, 0]],
  [rbox(0.52, 0.86, 0.08, 0.03, 1), 0x6b4126, [0, 0.45, 0.86]], [ball(0.04, 6, 5), 0xffc83a, [0.17, 0.45, 0.92]],
  [rbox(0.66, 0.1, 0.34, 0.03, 1), 0x8a93a0, [0, 0.05, 0.95]],
  [rbox(0.3, 0.95, 0.3, 0.04, 1), 0x8a7468, [0.6, 2.05, -0.35]], [rbox(0.38, 0.1, 0.38, 0.03, 1), CAP, [0.6, 2.55, -0.35]],
  [rbox(2.42, 0.13, 0.42, 0.05, 1), CAP, [0, 2.06, 0]],
], [0, 0.8, 0.74]);
const windowGeo = () => build([-0.66, 0.66].flatMap(x => [[rbox(0.38, 0.38, 0.05, 0.02), 0xffc860, [x, 0.76, 0.875], [0, 0, 0], 1, 1.4]]));
export function makeHouse(roof) {
  const g = new THREE.Group(), r = part('houseroof', roofGeo).setTint(roof), window = part('housewindow', windowGeo);
  g.add(part('house', houseGeo), r, window, blob(1.4));
  return { g, window };
}
// 檻（ジャングルで助ける人が入っている）
export const makeCage = () => part('cage', () => build([
  ...[0.06, 1.95].map(y => [rbox(1.5, 0.12, 1.5, 0.04), WOOD2, [0, y, 0]]),
  ...[-0.66, -0.22, 0.22, 0.66].flatMap(a => [[a, 0.66], [a, -0.66]]).concat([-0.22, 0.22].flatMap(a => [[0.66, a], [-0.66, a]])).map(([x, z]) => [cyl(0.05, 0.05, 1.85, 7), WOOD, [x, 1, z]]),
]));
