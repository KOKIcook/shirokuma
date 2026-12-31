// 飾り（岩・木・雪の山）とストーブ
import { zone, inZone, STOVE_R } from '../core/state.js';
import { scene } from '../engine/view.js';
import { blob, freeze } from '../engine/parts.js';
import { makeBar } from '../engine/sprites.js';
import { solidCylinder, removeSolid } from '../engine/physics.js';
import { makeDecor, makeStove } from '../art/things.js';

const decor = [];
export function hideDecorInZone() { for (const o of decor) o.visible = !inZone(o.position.x, o.position.z, 2.2); }
export function decorNear(x, z, r) { return decor.some(o => o.visible && Math.hypot(o.position.x - x, o.position.z - z) < r); }
export const stove = makeStove(); scene.add(stove);
export const stoveBar = makeBar(2.6); stoveBar.position.y = 5.4; stove.add(stoveBar);
let solid = null;
export function setStoveSize(k) { stove.scale.setScalar(k); if (solid) removeSolid(solid); solid = solidCylinder(0, 0, STOVE_R * k); }
export function initScenery() {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 240; i++) {
    const x = -48 + rnd() * 100, z = -44 + rnd() * 82, r = rnd(), v = Math.floor(rnd() * 3), s = 0.8 + rnd() * 0.6, a = rnd() * 6;
    if (x > -14 && x < 26 && z > -14 && z < 12) continue;
    const m = makeDecor(r, v); m.position.set(x, 0, z); m.scale.setScalar(s); m.rotation.y = a; m.add(blob(0.9)); freeze(m);
    scene.add(m); decor.push(m);
  }
  setStoveSize(1); hideDecorInZone();
}
