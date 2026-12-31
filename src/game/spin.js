// ================= 追加：回転する斧 =================
import { W } from '../core/state.js';
import { scene } from '../engine/view.js';
import { makeSpinAxeModel } from '../art/things.js';
import { hitTree, trees } from './trees.js';
import { hitOre } from './mine.js';
import { dmgP } from './village.js';
import { player } from './player.js';
import { bears, hitBear } from './enemies.js';
import * as THREE from 'three';
const spinAxes = [];
function makeSpinAxe() {
  const pivot = new THREE.Group(), g = makeSpinAxeModel();
  pivot.add(g);
  pivot.userData.inner = g;
  scene.add(pivot);
  return pivot;
}
export function setSpin(n, r) {
  W.spinN = n; W.spinR = r;
  while (spinAxes.length < n) spinAxes.push(makeSpinAxe());
}
export function updateSpin(dt) {
  for (const b of bears) if (b.spinCd > 0) b.spinCd -= dt;
  for (const t of trees) if (t.spinCd > 0) t.spinCd -= dt;
  if (W.mine) for (const o of W.mine.ores) if (o.spinCd > 0) o.spinCd -= dt;
  if (!W.spinN) return;
  const pp = player.g.position;
  for (let i = 0; i < W.spinN; i++) {
    const ang = W.clock * 4.2 + i * Math.PI * 2 / W.spinN;
    const x = pp.x + Math.cos(ang) * W.spinR, z = pp.z + Math.sin(ang) * W.spinR;
    const ax = spinAxes[i];
    ax.position.set(x, 0.9, z);
    ax.userData.inner.rotation.y = W.clock * 16;
    for (const b of bears) if (b.alive && b.spinCd <= 0 && Math.hypot(b.g.position.x - x, b.g.position.z - z) < 1.0 + b.r) {
      b.spinCd = 0.3; hitBear(b, dmgP(), pp.x, pp.z, true, 'spin');
    }
    for (const t of trees) if (t.alive && (t.spinCd || 0) <= 0 && Math.hypot(t.g.position.x - x, t.g.position.z - z) < 1.1) {
      t.spinCd = 0.35; hitTree(t, 1, true);
    }
    if (W.mine) for (const o of W.mine.ores) if (o.alive && o.spinCd <= 0 && Math.hypot(o.g.position.x - x, o.g.position.z - z) < 1.3) {
      o.spinCd = 0.35; hitOre(o, 1, true);
    }
  }
}

