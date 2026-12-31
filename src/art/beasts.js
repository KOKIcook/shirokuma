// 敵の形。m（色付け）と legs（動く脚4本）を返す約束
import * as THREE from 'three';
import { JUNGLE } from '../core/config.js';
import { build, part, blob, Part } from '../engine/parts.js';
import { makeBar } from '../engine/sprites.js';
import { rbox, ball, cyl, ring } from './people.js';

const EYE = 0x231d28;
const eyes = (x, y, z, r = 0.05, c = EYE) => [[ball(r, 7, 6), c, [x, y, z]], [ball(r, 7, 6), c, [-x, y, z]], [ball(r * 0.35, 5, 4), 0xffffff, [x + r * 0.3, y + r * 0.45, z + r * 0.75]], [ball(r * 0.35, 5, 4), 0xffffff, [-x + r * 0.3, y + r * 0.45, z + r * 0.75]]];
const paw = (c, claw, w = 0.3, h = 0.5) => build([[cyl(w * 0.46, w * 0.52, h * 0.8, 9), c, [0, 0.04, 0]], [rbox(w * 1.12, h * 0.34, w * 1.25, 0.07), c, [0, -h * 0.34, w * 0.1]],
  ...[-1, 0, 1].map(k => [new THREE.ConeGeometry(0.025, 0.09, 5), claw, [k * w * 0.3, -h * 0.42, w * 0.72], [Math.PI / 2, 0, 0]])], [-h * 0.5, h * 0.3, 0.8]);

function bearGeo() {
  const C = JUNGLE ? 0x8d5a3c : 0xf7f6f4, B = JUNGLE ? 0x6d432c : 0xe2ebf6, SN = JUNGLE ? 0xd9a38a : 0xf3ead9;
  return build([
    [rbox(1.02, 0.84, 1.4, 0.34), C, [0, 0.8, -0.02]], [ball(0.46), C, [0, 0.88, -0.42]], [ball(0.44), C, [0, 0.98, 0.42]],
    [rbox(0.72, 0.64, 0.62, 0.26), C, [0, 1.08, 0.88]], [rbox(0.36, 0.26, 0.32, 0.11), SN, [0, 0.96, 1.22]], [ball(0.075, 8, 6), EYE, [0, 1.04, 1.38], [0, 0, 0], [1.2, 0.85, 0.8]],
    ...eyes(0.17, 1.17, 1.16, 0.05),
    ...[-1, 1].flatMap(s => [[ball(0.13, 9, 7), C, [s * 0.27, 1.4, 0.8], [0, 0, 0], [1, 1, 0.6]], [ball(0.075, 7, 6), JUNGLE ? 0xc98a72 : 0xf2b9b4, [s * 0.27, 1.4, 0.87], [0, 0, 0], [1, 1, 0.5]]]),
    [ball(0.12, 8, 6), B, [0, 0.95, -0.8]],
    ...(JUNGLE ? [-1, 1].map(s => [new THREE.ConeGeometry(0.055, 0.32, 6), 0xfffbe8, [s * 0.18, 1.0, 1.3], [-0.5, 0, -s * 0.3]]) : []),
    ...(JUNGLE ? [0, 1, 2, 3].map(k => [new THREE.ConeGeometry(0.08, 0.24, 5), 0x4a2c1c, [0, 1.3, 0.4 - k * 0.28], [-0.3, 0, 0]]) : []),
  ], [0.35, 1.3, JUNGLE ? 0.62 : 0.6]);
}
function finish(g, body, legs, r, barY, sc) {
  g.add(body, ...legs, blob(r));
  const bar = makeBar(1.2); bar.position.y = barY; g.add(bar);
  g.scale.setScalar(sc);
  return { g, m: body, legs, bar };
}
const setLegs = (key, make, ps) => ps.map(([x, y, z]) => part(key, make, x, y, z));
export function makeBear() {
  return finish(new THREE.Group(), part('bear', bearGeo), setLegs('bearleg', () => paw(JUNGLE ? 0x6d432c : 0xf4f8fd, JUNGLE ? 0x3a2418 : 0x55606e), [[0.32, 0.26, 0.46], [-0.32, 0.26, 0.46], [0.32, 0.26, -0.48], [-0.32, 0.26, -0.48]]), 0.95, 2.0, 1.12);
}
const GEO = {
  wolf() {
    const C = JUNGLE ? 0x2f2f3a : 0x8996ab, L = JUNGLE ? 0x4a4a58 : 0xe6ebf2, Y = 0xffd030;
    return build([
      [rbox(0.54, 0.5, 1.1, 0.2), C, [0, 0.76, -0.02]], [ball(0.34, 10, 8), JUNGLE ? C : 0xa3aec0, [0, 0.86, 0.38]], [rbox(0.46, 0.42, 0.44, 0.16), C, [0, 1.05, 0.72]],
      [rbox(0.22, 0.18, 0.36, 0.07), L, [0, 0.95, 1.03]], [ball(0.055, 7, 6), EYE, [0, 1.02, 1.21]],
      [ball(0.05, 7, 6), Y, [0.12, 1.12, 0.92], [0, 0, 0], 1, 1.8], [ball(0.05, 7, 6), Y, [-0.12, 1.12, 0.92], [0, 0, 0], 1, 1.8],
      ...[-1, 1].map(s => [new THREE.ConeGeometry(0.1, 0.28, 5), C, [s * 0.15, 1.35, 0.64]]),
      [new THREE.CapsuleGeometry(0.1, 0.45, 3, 8), L, [0, 0.98, -0.75], [-0.9, 0, 0]],
    ], [0.35, 1.1, 0.62]);
  },
  walrus() {
    const C = JUNGLE ? 0x9590ad : 0xa9745a, D = JUNGLE ? 0xb9b4cc : 0xd3a586;
    return build([
      [ball(0.8, 14, 11), C, [0, 0.76, -0.05], [0, 0, 0], [1.12, 0.9, 1.5]], [ball(0.54, 12, 10), C, [0, 1.24, 0.95]], [ball(0.3, 10, 8), D, [0, 1.06, 1.38], [0, 0, 0], [1.5, 0.85, 0.85]], [ball(0.08, 7, 6), EYE, [0, 1.24, 1.58], [0, 0, 0], [1.3, 0.8, 0.7]],
      ...eyes(0.24, 1.44, 1.36, 0.055), ...[-1, 1].map(s => [new THREE.ConeGeometry(0.075, 0.62, 7), 0xfffbe8, [s * 0.17, 0.74, 1.5], [Math.PI + 0.12, 0, 0]]),
      ...(JUNGLE ? [-1, 1].map(s => [ball(0.1, 7, 6), C, [s * 0.3, 1.74, 0.85]]) : []),
    ], [0.1, 1.2, 0.62]);
  },
  snowman() {
    if (JUNGLE) return build([ // サル
      [ball(0.44), 0x8a5a35, [0, 0.76, 0], [0, 0, 0], [1, 1.12, 0.9]], [ball(0.3), 0xe8c39a, [0, 0.76, 0.2], [0, 0, 0], [0.9, 1.1, 0.7]], [ball(0.38), 0x8a5a35, [0, 1.42, 0.05]], [ball(0.27), 0xf2d2ab, [0, 1.36, 0.22], [0, 0, 0], [1.12, 0.9, 0.62]],
      ...[-1, 1].map(s => [ball(0.13, 8, 6), 0xf2d2ab, [s * 0.4, 1.46, 0], [0, 0, 0], [0.7, 1, 0.5]]), ...eyes(0.1, 1.45, 0.38, 0.045), [new THREE.TorusGeometry(0.26, 0.055, 6, 12, 4.4), 0x8a5a35, [0, 0.72, -0.4], [0, Math.PI / 2, 0]]], [0.2, 1.1, 0.68]);
    return build([
      [ball(0.64, 14, 11), 0xffffff, [0, 0.58, 0]], [ball(0.47, 13, 10), 0xffffff, [0, 1.42, 0]], [ball(0.35, 13, 10), 0xffffff, [0, 2.06, 0]], [new THREE.ConeGeometry(0.075, 0.42, 7), 0xff8a2a, [0, 2.04, 0.5], [Math.PI / 2, 0, 0]],
      ...eyes(0.13, 2.17, 0.3, 0.05), ...[1.6, 1.38, 1.16].map(y => [ball(0.05, 7, 5), 0x33303a, [0, y, 0.45]]),
      [cyl(0.42, 0.42, 0.06, 14), 0x34406b, [0, 2.32, 0]], [cyl(0.25, 0.29, 0.36, 14), 0x34406b, [0, 2.52, 0]], [cyl(0.295, 0.3, 0.08, 14), 0xe04848, [0, 2.4, 0]],
      [ring(0.35, 0.09), 0xe04848, [0, 1.8, 0]], [rbox(0.16, 0.5, 0.08, 0.03), 0xe04848, [0.2, 1.56, 0.4], [0.1, 0, 0.12]]], [0, 0.9, 0.76]);
  },
  yeti() {
    const C = JUNGLE ? 0x474756 : 0xeaf3ff, F = JUNGLE ? 0x77778a : 0x6f8bb8, B = JUNGLE ? 0x5c5c6c : 0xc9dcf4;
    return build([
      [rbox(1.24, 1.24, 0.92, 0.36), C, [0, 1.5, 0]], [rbox(0.86, 0.8, 0.2, 0.09), B, [0, 1.4, 0.42]], [ball(0.38), C, [0.55, 1.95, 0]], [ball(0.38), C, [-0.55, 1.95, 0]], [rbox(0.82, 0.78, 0.74, 0.28), C, [0, 2.48, 0.06]], [rbox(0.58, 0.48, 0.14, 0.06), F, [0, 2.42, 0.4]],
      [ball(0.07, 7, 6), 0xffe36a, [0.14, 2.52, 0.47], [0, 0, 0], 1, 2.2], [ball(0.07, 7, 6), 0xffe36a, [-0.14, 2.52, 0.47], [0, 0, 0], 1, 2.2], [rbox(0.34, 0.09, 0.06, 0.02), EYE, [0, 2.28, 0.47]],
      ...[-1, 1].map(s => [new THREE.ConeGeometry(0.045, 0.14, 5), 0xffffff, [s * 0.11, 2.3, 0.5]]),
      ...(JUNGLE ? [] : [-1, 1].map(s => [new THREE.ConeGeometry(0.1, 0.46, 6), 0xd8c78f, [s * 0.36, 2.95, 0], [0, 0, -s * 0.45]])),
    ], [0.6, 2.0, 0.68]);
  },
};
export function makeMonster(kind) {
  const g = new THREE.Group(), body = part(kind, GEO[kind]);
  if (kind === 'wolf') return finish(g, body, setLegs('wolfleg', () => paw(JUNGLE ? 0x25252e : 0x75829a, 0x30343c, 0.17, 0.5), [[0.18, 0.26, 0.4], [-0.18, 0.26, 0.4], [0.18, 0.26, -0.4], [-0.18, 0.26, -0.4]]), 0.6, 1.8, 1.05);
  if (kind === 'walrus') return finish(g, body, setLegs('flipper', () => build([[rbox(0.56, 0.14, 0.42, 0.06), JUNGLE ? 0x7d7896 : 0x8a5a44]]), [[0.82, 0.13, 0.55], [-0.82, 0.13, 0.55], [0.42, 0.12, -1.1], [-0.42, 0.12, -1.1]]), 1.3, 2.3, 1);
  if (kind === 'snowman') {
    const arm = JUNGLE ? () => build([[new THREE.CapsuleGeometry(0.08, 0.55, 3, 8), 0x8a5a35]]) : () => build([[cyl(0.03, 0.045, 0.85, 6), 0x7a5230], [cyl(0.02, 0.025, 0.25, 5), 0x7a5230, [0.08, 0.32, 0], [0, 0, -0.7]]]);
    const [aL, aR] = setLegs('snowarm', arm, JUNGLE ? [[0.47, 0.95, 0], [-0.47, 0.95, 0]] : [[0.64, 1.56, 0], [-0.64, 1.56, 0]]);
    aL.rotation.z = JUNGLE ? 0.5 : -1.0; aR.rotation.z = JUNGLE ? -0.5 : 1.0;
    const rest = JUNGLE ? setLegs('monkeyleg', () => build([[new THREE.CapsuleGeometry(0.09, 0.3, 3, 8), 0x7a4e2d]]), [[0.18, 0.25, 0], [-0.18, 0.25, 0]]) : [new THREE.Object3D(), new THREE.Object3D()];
    return finish(g, body, [aL, aR, ...rest], 0.7, JUNGLE ? 2.15 : 2.95, 1);
  }
  const C = JUNGLE ? 0x3d3d4a : 0xdce9f8;
  const lg = () => build([[rbox(0.44, 0.92, 0.48, 0.17), C], [rbox(0.5, 0.2, 0.64, 0.08), JUNGLE ? 0x2b2b34 : 0x9db6d8, [0, -0.36, 0.06]]]), ar = () => build([[rbox(0.36, 1.2, 0.4, 0.16), C], [ball(0.25, 9, 7), JUNGLE ? 0x2b2b34 : 0x9db6d8, [0, -0.62, 0.02]]]);
  return finish(g, body, [part('yleg', lg, 0.32, 0.46, 0), part('yleg', lg, -0.32, 0.46, 0), part('yarm', ar, 0.84, 1.42, 0.05), part('yarm', ar, -0.84, 1.42, 0.05)], 0.95, 3.4, 2.0);
}
export const makeCrown = () => part('bosscrown', () => build([[cyl(0.33, 0.3, 0.17, 12), 0xffc83a, [0, 0, 0], [0, 0, 0], 1, 1.15], ...[0, 1, 2, 3, 4].flatMap(k => { const a = k / 5 * Math.PI * 2; return [[new THREE.ConeGeometry(0.09, 0.24, 5), 0xffc83a, [Math.cos(a) * 0.27, 0.18, Math.sin(a) * 0.27], [0, 0, 0], 1, 1.15], [ball(0.045, 6, 5), 0xff4d6d, [Math.cos(a) * 0.32, 0.0, Math.sin(a) * 0.32], [0, 0, 0], 1, 1.5]]; })]));
