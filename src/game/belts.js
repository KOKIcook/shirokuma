// ================= 自動化：回収所・ベルトコンベア =================
import { shops } from './shops.js';
import { S, W } from '../core/state.js';
import { scene } from '../engine/view.js';
import { blob } from '../engine/parts.js';
import { bubbleTex, makeSprite, zoneMarker } from '../engine/sprites.js';
import { solidBox } from '../engine/physics.js';
import { sfx } from '../engine/audio.js';
import { ITEM, beltLeg, beltRail, makeHopperModel, newItem } from '../art/things.js';
import { fly, giveItemMesh, groundItems, removeGround, takeItemMesh } from './items.js';
import { pop } from './fx.js';
import { syncPlayer } from './hud.js';
import { player } from './player.js';
import * as THREE from 'three';
export const belts = [];
// 回収所：外に落ちた肉を自動で吸い寄せてためる
class Hopper {
  constructor(x, z) {
    this.x = x; this.z = z; this.count = 0; this.coming = 0; this.meshes = []; this.sucT = 0;
    this.drop = new THREE.Vector3(x + 1.2, 0, z);
    const g = new THREE.Group();
    g.add(makeHopperModel()); solidBox(x, z, 0.85, 0.75);
    const sign = makeSprite(bubbleTex('🧲🥩'), 1.3, 0.65); sign.position.y = 2.2; g.add(sign);
    this.label = makeSprite(bubbleTex('0'), 0.9, 0.45); this.label.position.y = 1.6; g.add(this.label);
    g.add(blob(1.2));
    g.position.set(x, 0, z); scene.add(g);
    this.g = g;
    const m = zoneMarker('🥩'); m.position.set(this.drop.x, 0.05, this.drop.z); scene.add(m);
    this.shown = -1;
  }
  spot(i, out = new THREE.Vector3()) {
    const layer = Math.floor(i / 6), r = i % 6;
    return out.set(this.x + (r % 3 - 1) * 0.45, 0.82 + layer * ITEM.meat.h, this.z + (Math.floor(r / 3) - 0.5) * 0.5);
  }
  sync() {
    const n = Math.min(this.count, 36);
    while (this.meshes.length < n) { const m = newItem('meat'); this.spot(this.meshes.length, m.position); scene.add(m); this.meshes.push(m); }
    while (this.meshes.length > n) scene.remove(this.meshes.pop());
    if (this.shown !== this.count) { this.shown = this.count; this.label.material.map = bubbleTex(String(this.count)); }
  }
  receive(from, dur = 0.25, arc = 1.2) {
    this.coming++;
    fly('meat', from, (o) => this.spot(Math.min(this.meshes.length, 35), o), dur, () => { this.coming--; this.count++; this.sync(); }, arc);
  }
  take() { if (this.count <= 0) return false; this.count--; this.sync(); return true; }
  update(dt) {
    // 地面に2.5秒以上ある肉を吸い寄せる（外で倒した分もそのまま回収）
    let n = 0;
    for (let j = groundItems.length - 1; j >= 0 && n < 4; j--) {
      const it = groundItems[j];
      if (it.type !== 'meat' || !it.settled || it.claim || it.age < 2.5) continue;
      const from = it.m.position.clone();
      const d = Math.hypot(from.x - this.x, from.z - this.z);
      removeGround(it); n++;
      this.receive(from, Math.min(1.3, 0.35 + d * 0.035), 1.5 + d * 0.12);
    }
    // プレイヤーが近くにいれば生肉を置ける
    const pp = player.g.position;
    if (Math.hypot(pp.x - this.drop.x, pp.z - this.drop.z) < 1.25 && S.meat > 0) {
      this.sucT -= dt;
      while (this.sucT <= 0 && S.meat > 0) { this.sucT += 0.035; const from = player.stack.topWorld('meat'); S.meat--; syncPlayer(); this.receive(from); sfx('pay'); }
    } else this.sucT = 0;
  }
}
// ベルトコンベア：src() で1個取り出し、終点で dst(from) に渡す
const beltSide = new THREE.MeshLambertMaterial({ color: 0x343a44 });
const beltTexBase = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#3d434b'; x.fillRect(0, 0, 64, 64);
  x.fillStyle = '#59616b'; for (let i = 0; i < 64; i += 16) x.fillRect(i, 0, 7, 64);
  return c;
})();
class Belt {
  constructor(type, points, src, dst) {
    this.type = type; this.src = src; this.dst = dst; this.items = []; this.spawnT = 0; this.group = null; this.texs = [];
    this.setPath(points);
  }
  setPath(points) {
    this.pts = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.seg = []; this.L = 0;
    for (let i = 0; i < this.pts.length - 1; i++) { const l = this.pts[i].distanceTo(this.pts[i + 1]); this.seg.push(l); this.L += l; }
    if (this.group) scene.remove(this.group);
    this.group = new THREE.Group(); this.texs = [];
    for (let i = 0; i < this.pts.length - 1; i++) {
      const a = this.pts[i], b = this.pts[i + 1], l = this.seg[i];
      const dx = b.x - a.x, dz = b.z - a.z, ang = -Math.atan2(dz, dx);
      const tex = new THREE.CanvasTexture(beltTexBase); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(l / 0.6, 1); tex.colorSpace = THREE.SRGBColorSpace;
      this.texs.push(tex);
      const top = new THREE.Mesh(new THREE.BoxGeometry(l + 0.7, 0.16, 0.7), [beltSide, beltSide, new THREE.MeshLambertMaterial({ map: tex }), beltSide, beltSide, beltSide]);
      top.position.set((a.x + b.x) / 2, 0.22, (a.z + b.z) / 2); top.rotation.y = ang;
      top.receiveShadow = top.castShadow = true; this.group.add(top);
      for (const off of [-0.4, 0.4]) {
        const rail = beltRail(l + 0.7);
        rail.position.set((a.x + b.x) / 2 + Math.sin(ang) * off, 0.33, (a.z + b.z) / 2 + Math.cos(ang) * off); rail.rotation.y = ang;
        this.group.add(rail);
      }
      for (let k = 0; k <= Math.floor(l / 1.2); k++) {
        const t = k / Math.max(1, Math.floor(l / 1.2));
        const leg = beltLeg(); leg.position.set(a.x + dx * t, 0.09, a.z + dz * t); leg.rotation.y = ang; this.group.add(leg);
      }
    }
    scene.add(this.group);
  }
  posAt(s, out) {
    let rest = s;
    for (let i = 0; i < this.seg.length; i++) {
      if (rest <= this.seg[i] || i === this.seg.length - 1) return out.lerpVectors(this.pts[i], this.pts[i + 1], Math.min(1, rest / this.seg[i]));
      rest -= this.seg[i];
    }
    return out.copy(this.pts[this.pts.length - 1]);
  }
  update(dt) {
    for (const t of this.texs) t.offset.x -= dt * W.beltSpeed / 0.6;
    const gap = 0.55;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && (!this.items.length || this.items[this.items.length - 1].s > gap) && this.src()) {
      const m = takeItemMesh(this.type); m.rotation.set(0, 0, 0);
      this.items.push({ s: 0, m });
      this.spawnT = 0.02;
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.s += W.beltSpeed * dt;
      this.posAt(it.s, it.m.position); it.m.position.y = 0.32 + ITEM[this.type].h / 2;
      if (it.s >= this.L) {
        const from = it.m.position.clone();
        giveItemMesh(this.type, it.m); this.items.splice(i, 1);
        this.dst(from);
      }
    }
  }
  count() { return this.items.length; }
}
// 生肉ライン：回収所 → 肉の売り場（焼き肉屋ができたら焼き台へ）
const MEAT_PATH_SHOP = [[-4.6, 3.3], [-4.6, 4.0], [1.6, 4.0]];
const MEAT_PATH_GRILL = [[-4.6, 3.3], [-4.6, 4.0], [3.3, 4.0], [3.3, 0.9], [3.8, 0.9]];
function meatBeltTarget() { return (W.grill && shops.cooked) ? 'grill' : 'shop'; }
export function addHopper(instant) {
  W.hopper = new Hopper(-4.6, 2.4);
  if (!instant) pop(W.hopper.g);
}
export function addMeatBelt(instant) {
  W.meatBeltMode = meatBeltTarget();
  W.meatBelt = new Belt('meat', W.meatBeltMode === 'grill' ? MEAT_PATH_GRILL : MEAT_PATH_SHOP,
    () => W.hopper && W.hopper.take(),
    (from) => { if (meatBeltTarget() === 'grill') W.grill.receive(from); else if (shops.meat) shops.meat.receive(from); else W.hopper.receive(from); });
  belts.push(W.meatBelt);
  if (!instant) pop(W.meatBelt.group);
}
export function addCookedBelt(instant) {
  W.cookedBelt = new Belt('cooked', [[6.5, 3.0], [6.5, 4.0], [7.9, 4.0]],
    () => { if (!W.grill || W.grill.cooked <= 0) return false; W.grill.cooked--; W.grill.sync(); return true; },
    (from) => shops.cooked.receive(from));
  belts.push(W.cookedBelt);
  if (!instant) pop(W.cookedBelt.group);
}
export function updateBelts(dt) {
  if (W.meatBelt && W.meatBeltMode !== meatBeltTarget()) { W.meatBeltMode = meatBeltTarget(); W.meatBelt.setPath(W.meatBeltMode === 'grill' ? MEAT_PATH_GRILL : MEAT_PATH_SHOP); }
  for (const b of belts) b.update(dt);
}
