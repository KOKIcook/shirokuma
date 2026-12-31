// 荷物：背中の塔、飛ぶ荷物、落ちている荷物
import { scene } from '../engine/view.js';
import { dropBox, endBody } from '../engine/physics.js';
import { ITEM, newItem } from '../art/things.js';
import * as THREE from 'three';
const pools = { meat: [], wood: [], cash: [], cooked: [], gold: [], ingot: [], gem: [], crystal: [], crown: [] };
export function takeItemMesh(t) {
  const m = pools[t].pop() || newItem(t);
  m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); m.visible = true;
  scene.add(m);
  return m;
}
export function giveItemMesh(t, m) { scene.remove(m); pools[t].push(m); }

// 背中に積む塔（種類ごとに列を分ける）
const STACK_MAX = 60; // これより上は画面の外なので描かない（数は右上に出る）
const STACK_TYPES = ['meat', 'cooked', 'wood', 'gold', 'cash'];
export class Stack {
  constructor(parent, baseY = 0.75, backZ = -0.5) {
    this.parent = parent; this.baseY = baseY; this.backZ = backZ;
    this.cols = {}; for (const t of STACK_TYPES) this.cols[t] = [];
    this.sx = 0; this.sz = 0; this.vx = 0; this.vz = 0;
  }
  sync(counts) {
    for (const t of STACK_TYPES) {
      const arr = this.cols[t], n = Math.min(counts[t] || 0, STACK_MAX);
      while (arr.length < n) {
        const m = newItem(t);
        this.parent.add(m); arr.push(m);
      }
      while (arr.length > n) this.parent.remove(arr.pop());
    }
  }
  colX(t) {
    const act = STACK_TYPES.filter(k => this.cols[k].length > 0);
    const i = act.indexOf(t);
    if (act.length <= 1 || i < 0) return 0;
    return (i - (act.length - 1) / 2) * 0.44;
  }
  update(dt, localVx, localVz) {
    // 動いた方向と逆に、上ほど遅れて揺れる
    const tx = -localVx * 0.11, tz = -localVz * 0.11;
    this.vx += ((tx - this.sx) * 32 - this.vx * 3.6) * dt;
    this.vz += ((tz - this.sz) * 32 - this.vz * 3.6) * dt;
    this.sx += this.vx * dt; this.sz += this.vz * dt;
    for (const t of STACK_TYPES) {
      const arr = this.cols[t]; if (!arr.length) continue;
      const cx = this.colX(t), h = ITEM[t].h;
      for (let i = 0; i < arr.length; i++) {
        const y = i * h;
        // 上ほど大きく遅れて曲がる（広告の「しなる塔」）
        const k = y * y / (8 + y) * 0.16;
        const sl = y * (16 + y) / ((8 + y) * (8 + y)) * 0.16;
        arr[i].position.set(cx + this.sx * k, this.baseY + y, this.backZ + this.sz * k);
        arr[i].rotation.set(this.sz * sl, (i % 2) * 0.08, -this.sx * sl);
      }
    }
  }
  topWorld(t, out = new THREE.Vector3()) {
    const n = this.cols[t].length;
    out.set(this.colX(t), this.baseY + n * ITEM[t].h, this.backZ);
    return this.parent.localToWorld(out);
  }
  height() {
    let h = 0;
    for (const t of STACK_TYPES) h = Math.max(h, this.cols[t].length * ITEM[t].h);
    return h;
  }
}

// ---------------- 飛ぶ荷物・落ちている荷物 ----------------
const flyers = [];
export function fly(type, from, toFn, dur, onDone, arc = 1.4) {
  const m = takeItemMesh(type);
  m.position.copy(from);
  m.rotation.set(0, Math.random() * 6, 0);
  flyers.push({ type, m, from: from.clone(), toFn, t: 0, dur, onDone, arc, spin: (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 6) });
}
export const tmpV = new THREE.Vector3();
export function updateFlyers(dt) {
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i];
    f.t += dt;
    const k = Math.min(1, f.t / f.dur);
    const e = k * k * (3 - 2 * k);
    const p = f.toFn(tmpV);
    f.m.position.lerpVectors(f.from, p, e);
    f.m.position.y += f.arc * 4 * k * (1 - k);
    f.m.rotation.y += dt * 9;
    f.m.rotation.x += dt * f.spin; // くるくる回りながら飛ぶ
    if (k >= 1) {
      f.m.rotation.set(0, 0, 0);
      giveItemMesh(f.type, f.m);
      flyers.splice(i, 1);
      f.onDone && f.onDone();
    }
  }
}

// 地面に落ちた荷物。落ちる間だけ物理で転がし、止まったら計算をやめる
export const groundItems = [];
const HALF = { meat: [0.28, 0.1, 0.21], cooked: [0.28, 0.1, 0.21], wood: [0.31, 0.12, 0.12], cash: [0.28, 0.055, 0.16], gold: [0.25, 0.11, 0.17] };
const EUL = new THREE.Euler();
export function dropItem(type, x, y, z, vx, vy, vz) {
  const m = takeItemMesh(type), h = HALF[type];
  m.position.set(x, y, z); m.rotation.set(Math.random() * 3, Math.random() * 6, 0);
  const it = { type, m, settled: false, alive: true, claim: null, age: 0, body: null };
  it.body = dropBox(m, h[0], h[1], h[2], { x: vx, y: vy, z: vz }, { x: (Math.random() - 0.5) * 22, y: (Math.random() - 0.5) * 12, z: (Math.random() - 0.5) * 22 });
  groundItems.push(it);
  if (groundItems.length > 320) removeGround(groundItems[0]);
  return it;
}
export function removeGround(it) {
  it.alive = false;
  if (it.body) { endBody(it.body); it.body = null; }
  giveItemMesh(it.type, it.m);
  const i = groundItems.indexOf(it);
  if (i >= 0) groundItems.splice(i, 1);
}
export function updateGround(dt) {
  for (const it of groundItems) {
    it.age += dt;
    const p = it.m.position;
    if (it.body) {
      if (it.body.still < 0.12 && it.age < 2.2) continue;
      endBody(it.body); it.body = null; it.settled = true;
      EUL.setFromQuaternion(it.m.quaternion, 'YXZ'); it.rx = EUL.x; it.rz = EUL.z; it.ry = EUL.y;
    } else if (it.age > 4) continue;
    // 上に積もったまま宙に浮かないよう、静かに地面へなじませる
    const fl = HALF[it.type][1] + 0.02, k = Math.min(1, dt * 7);
    if (p.y > fl + 0.12) p.y += (fl - p.y) * k; else if (p.y < fl) p.y = fl;
  }
}
