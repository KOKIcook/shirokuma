// ---------------- 木（拡張後） ----------------
import { W, zone } from '../core/state.js';
import { scene } from '../engine/view.js';
import { blob } from '../engine/parts.js';
import { sfx } from '../engine/audio.js';
import { treeStump, treeTop } from '../art/things.js';
import { hideDecorInZone } from './scenery.js';
import { dropItem } from './items.js';
import { pop, puff } from './fx.js';
import { rebuildFence } from './fence.js';
import { addTower } from './towers.js';
import { stats, trait } from './village.js';
import { pushBearsOut } from './tiles.js';
import * as THREE from 'three';
export const trees = [];
export function makeTree(x, z) {
  const g = new THREE.Group(), top = new THREE.Group(), v = trees.length, model = treeTop(v), stump = treeStump();
  model.rotation.y = v * 1.7; top.scale.setScalar(1); top.add(model);
  stump.visible = false;
  g.add(top, stump, blob(0.9));
  g.position.set(x, 0, z);
  scene.add(g);
  const t = { g, top, stump, hp: 3, alive: true, regrow: 0, shakeT: 0, claim: null };
  trees.push(t);
  return t;
}
// 森を広げる：敷地を東へ伸ばして木を18本足す
export function growForest(instant) {
  W.forestBig = true;
  zone.maxX = 30;
  rebuildFence(); pushBearsOut(); hideDecorInZone();
  addTower(30, -10, instant);
  for (let gx = 0; gx < 3; gx++) for (let gz = 0; gz < 6; gz++) {
    const t = makeTree(24.4 + gx * 1.9, -7.2 + gz * 2 + (gx % 2) * 0.6);
    if (!instant) pop(t.g);
  }
}
export function hitTree(t, dmg, byPlayer) {
  if (!t.alive) return 0;
  t.hp -= dmg; t.shakeT = 0.2; sfx('chop');
  if (t.hp <= 0) {
    t.alive = false; t.stump.visible = true; t.fall = 0.001; t.fallA = Math.random() * 6.28; t.regrow = (trait().id === 'forest' ? 4 : 9) / W.treeGrow; stats.wood += 3;
    if (byPlayer) {
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        dropItem('wood', t.g.position.x, 1, t.g.position.z, Math.cos(a) * 1.5, 6, Math.sin(a) * 1.5);
      }
    }
    return 3;
  }
  return 0;
}
export function updateTrees(dt) {
  for (const t of trees) {
    if (t.shakeT > 0) { t.shakeT -= dt; t.top.rotation.z = Math.sin(t.shakeT * 60) * 0.06; }
    if (t.fall) { // 倒れて、雪けむりを上げて消える
      t.fall += dt; const k = Math.min(1, t.fall / 0.5), a = k * k * 1.5;
      t.top.rotation.set(Math.cos(t.fallA) * a, 0, -Math.sin(t.fallA) * a);
      if (k >= 1) { t.fall = 0; t.top.visible = false; t.top.rotation.set(0, 0, 0); puff(t.g.position.x + Math.sin(t.fallA) * 1.5, t.g.position.z + Math.cos(t.fallA) * 1.5, 0.8, 5); }
    }
    if (!t.alive) {
      t.regrow -= dt;
      if (t.regrow <= 0) {
        t.alive = true; t.hp = 3; t.fall = 0; t.top.rotation.set(0, 0, 0); t.top.visible = true; t.stump.visible = false;
        t.top.scale.setScalar(0.01); pop(t.top);
      }
    }
  }
}

