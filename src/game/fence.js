// ---------------- 柵 ----------------
import { W, inZone, zone } from '../core/state.js';
import { scene } from '../engine/view.js';
import { freeze } from '../engine/parts.js';
import { makeBar, setBar } from '../engine/sprites.js';
import { sfx } from '../engine/audio.js';
import { fencePost, fenceRail } from '../art/things.js';
import { sk } from './village.js';
import { toast } from './hud.js';
import { homeFence } from './homes.js';
import * as THREE from 'three';
export const fenceSides = new Set();
export const fenceGaps = [];
const FENCE_MAX = 80;
export const fenceHp = { N: FENCE_MAX, S: FENCE_MAX, W: FENCE_MAX, E: FENCE_MAX };
export const fenceBroken = new Set();
const fenceBars = {};
function fenceSideMid(s) {
  if (s === 'N') return [(zone.minX + zone.maxX) / 2, zone.minZ];
  if (s === 'S') return [(zone.minX + zone.maxX) / 2, zone.maxZ];
  if (s === 'W') return [zone.minX, (zone.minZ + zone.maxZ) / 2];
  return [zone.maxX, (zone.minZ + zone.maxZ) / 2];
}
export function damageFence(side, n) {
  if (fenceBroken.has(side)) return;
  fenceHp[side] = Math.max(0, fenceHp[side] - n * Math.pow(0.8, sk('fence')) * homeFence());
  sfx('hit');
  if (fenceHp[side] <= 0) {
    fenceBroken.add(side); rebuildFence();
    W.shake = Math.max(W.shake, 0.2);
    toast('💥 柵が壊された！ 白熊が入ってくる！');
  }
  updateFenceBars();
}
function updateFenceBars() {
  for (const s of ['N', 'S', 'W', 'E']) {
    const bar = fenceBars[s]; if (!bar) continue;
    bar.visible = fenceSides.has(s) && !fenceBroken.has(s) && fenceHp[s] < FENCE_MAX;
    if (bar.visible) setBar(bar, fenceHp[s] / FENCE_MAX, 0x5bd96a);
  }
}
// 柵をまたぐか判定。壊れていない柵ならその面を返す
export function fenceBlock(ox, oz, nx, nz) {
  if (inZone(ox, oz, 0.2) || !inZone(nx, nz, 0.2)) return null;
  let side = null;
  if (oz < zone.minZ + 0.2) side = 'N'; else if (oz > zone.maxZ - 0.2) side = 'S';
  else if (ox < zone.minX + 0.2) side = 'W'; else if (ox > zone.maxX - 0.2) side = 'E';
  if (!side || !fenceSides.has(side) || fenceBroken.has(side)) return null;
  return side;
}
export function updateFences(dt, raiding) {
  if (raiding) return;
  let changed = false;
  for (const s of ['N', 'S', 'W', 'E']) if (fenceHp[s] < FENCE_MAX) {
    fenceHp[s] = Math.min(FENCE_MAX, fenceHp[s] + dt * 15); changed = true;
    if (fenceBroken.has(s) && fenceHp[s] >= FENCE_MAX) { fenceBroken.delete(s); rebuildFence(); }
  }
  if (changed) updateFenceBars();
}
let fenceGroup = new THREE.Group();
scene.add(fenceGroup);
export function rebuildFence() {
  scene.remove(fenceGroup);
  fenceGroup = new THREE.Group();
  const posts = [];
  const rails = [];
  const sides = {
    N: [[zone.minX, zone.minZ], [zone.maxX, zone.minZ]],
    S: [[zone.minX, zone.maxZ], [zone.maxX, zone.maxZ]],
    W: [[zone.minX, zone.minZ], [zone.minX, zone.maxZ]],
    E: [[zone.maxX, zone.minZ], [zone.maxX, zone.maxZ]],
  };
  for (const s of ['N', 'S', 'W', 'E']) {
    if (!fenceBars[s]) { fenceBars[s] = makeBar(3); fenceBars[s].visible = false; scene.add(fenceBars[s]); }
    const [mx, mz] = fenceSideMid(s); fenceBars[s].position.set(mx, 1.9, mz);
  }
  for (const s of fenceSides) {
    if (fenceBroken.has(s)) continue;
    const [[x1, z1], [x2, z2]] = sides[s];
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.round(len / 0.75);
    let run = null;
    for (let i = 0; i <= n; i++) {
      const x = x1 + (x2 - x1) * i / n, z = z1 + (z2 - z1) * i / n;
      const gap = s === 'S' && fenceGaps.some(g => Math.abs(g - x) < (W.shopLanes > 1 ? 1.8 : 1.4));
      if (gap) { if (run) { rails.push(run); run = null; } continue; }
      posts.push([x, z]);
      if (!run) run = { a: [x, z], b: [x, z] }; else run.b = [x, z];
    }
    if (run) rails.push(run);
  }
  for (const [x, z] of posts) { const p = fencePost(); p.position.set(x, 0, z); fenceGroup.add(freeze(p)); }
  for (const r of rails) {
    const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], len = Math.hypot(dx, dz);
    if (len < 0.1) continue;
    for (const y of [0.4, 0.8]) {
      const m = fenceRail(len); m.position.set((r.a[0] + r.b[0]) / 2, y, (r.a[1] + r.b[1]) / 2);
      m.rotation.y = -Math.atan2(dz, dx);
      fenceGroup.add(freeze(m));
    }
  }
  scene.add(fenceGroup);
}

