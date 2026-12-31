// ================= 追加：鉱山・トロッコ・金 =================
import { S, W, zone } from '../core/state.js';
import { scene } from '../engine/view.js';
import { blob } from '../engine/parts.js';
import { bubbleTex, makeSprite, zoneMarker } from '../engine/sprites.js';
import { solidBox } from '../engine/physics.js';
import { sfx } from '../engine/audio.js';
import { walkTo } from '../art/people.js';
import { ironRail, makeCartModel, makeGoldHouse, makeOreModel, newItem, sleeper } from '../art/things.js';
import { hideDecorInZone } from './scenery.js';
import { dropItem, fly } from './items.js';
import { pop } from './fx.js';
import { rebuildFence } from './fence.js';
import { addTower } from './towers.js';
import { cashSpotOf, collectCash, syncCashPile } from './shops.js';
import { saleMul, stats, trait } from './village.js';
import { pushBearsOut } from './tiles.js';
import { syncPlayer } from './hud.js';
import { player } from './player.js';
import * as THREE from 'three';
const ORE_SPOTS = [[2, -13], [4.4, -15.6], [6.2, -12.6], [8.3, -15.2], [10.2, -12.8], [2.1, -17.4], [6.8, -17.2], [11, -16.6]];
function makeOre(x, z) {
  const { g, top, rubble } = makeOreModel(Math.abs(Math.round(x)));
  g.position.set(x, 0, z);
  scene.add(g);
  return { g, top, rubble, hp: 4, alive: true, regrow: 0, shakeT: 0, claim: null, spinCd: 0 };
}
export function hitOre(o, dmg, drop) {
  if (!o.alive) return 0;
  o.hp -= dmg; o.shakeT = 0.2; sfx('chop');
  if (o.hp <= 0) {
    o.alive = false; o.top.visible = false; o.rubble.visible = true; o.regrow = trait().id === 'gold' ? 6 : 12; stats.gold += 2;
    if (drop) for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      dropItem('gold', o.g.position.x, 1, o.g.position.z, Math.cos(a) * 1.5, 6, Math.sin(a) * 1.5);
    }
    return 2;
  }
  return 0;
}
class Mine {
  constructor(instant) {
    this.ores = ORE_SPOTS.map(([x, z]) => { const o = makeOre(x, z); if (!instant) pop(o.g); return o; });
    this.path = [new THREE.Vector3(14, 0, -14), new THREE.Vector3(20, 0, -14), new THREE.Vector3(20, 0, -3.5)];
    this.segLen = [6, 10.5]; this.L = 16.5;
    // 線路
    const rails = new THREE.Group();
    for (let k = 0; k < 2; k++) {
      const a = this.path[k], b = this.path[k + 1];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), ang = -Math.atan2(dz, dx);
      for (const off of [-0.35, 0.35]) {
        const r = ironRail(len + 0.7); r.position.set((a.x + b.x) / 2 + (dz ? off : 0), 0.1, (a.z + b.z) / 2 + (dx ? off : 0));
        r.rotation.y = ang; rails.add(r);
      }
      const n = Math.round(len / 0.7);
      for (let i = 0; i <= n; i++) {
        const sl = sleeper(); sl.position.set(a.x + dx * i / n, 0.05, a.z + dz * i / n);
        sl.rotation.y = ang; rails.add(sl);
      }
    }
    scene.add(rails);
    // トロッコ
    const cart = new THREE.Group(); cart.add(makeCartModel());
    scene.add(cart);
    this.cart = { g: cart, s: 0, state: 'wait', count: 0, coming: 0, idle: 0, meshes: [] };
    this.loadPos = new THREE.Vector3(14, 0, -12.4);
    // 金の買取所
    const st = this.house = new THREE.Group(); st.add(makeGoldHouse()); solidBox(21.0, -1.6, 1.1, 0.8, 2);
    const sign = makeSprite(bubbleTex('🪙→💵'), 1.4, 0.7); sign.position.y = 3.1; st.add(sign);
    st.add(blob(1.6));
    st.position.set(21.0, 0, -1.6);
    scene.add(st);
    if (!instant) { pop(st); pop(cart); }
    this.cash = 0; this.cashMeshes = []; this.cashT = 0; this.loadT = 0;
    this.cashPos = new THREE.Vector3(18.0, 0, -2.0);
    const m1 = zoneMarker('🪙'); m1.position.set(this.loadPos.x, 0.05, this.loadPos.z);
    const m2 = zoneMarker('💵'); m2.position.set(this.cashPos.x, 0.05, this.cashPos.z);
    scene.add(m1, m2);
    this.placeCart();
  }
  posAt(s, out) {
    if (s <= this.segLen[0]) return out.lerpVectors(this.path[0], this.path[1], s / this.segLen[0]);
    return out.lerpVectors(this.path[1], this.path[2], Math.min(1, (s - this.segLen[0]) / this.segLen[1]));
  }
  placeCart() {
    const c = this.cart;
    this.posAt(c.s, c.g.position);
    c.g.rotation.y = c.s < this.segLen[0] ? 0 : Math.PI / 2;
    const n = Math.min(c.count, 16);
    while (c.meshes.length < n) { const m = newItem('gold'); const i = c.meshes.length; m.position.set((i % 2 - 0.5) * 0.5, 0.82 + Math.floor(i / 4) * 0.2, (Math.floor(i / 2) % 2 - 0.5) * 0.36); c.g.add(m); c.meshes.push(m); }
    while (c.meshes.length > n) c.g.remove(c.meshes.pop());
  }
  cartTop(out) { return this.cart.g.localToWorld(out.set(0, 1.0 + Math.min(this.cart.count, 16) / 4 * 0.2, 0)); }
  canLoad() { return this.cart.state === 'wait' && this.cart.count + this.cart.coming < 30; }
  loadFrom(from) {
    const c = this.cart; c.coming++; c.idle = 0;
    fly('gold', from, (o) => this.cartTop(o), 0.22, () => { c.coming--; c.count++; this.placeCart(); sfx('pop'); }, 1.2);
  }
  cashSpot(i, out) { return cashSpotOf(this, i, out); }
  syncCash() { syncCashPile(this); }
  update(dt) {
    for (const o of this.ores) {
      if (o.shakeT > 0) { o.shakeT -= dt; o.top.position.x = Math.sin(o.shakeT * 70) * 0.06; }
      if (!o.alive) { o.regrow -= dt; if (o.regrow <= 0) { o.alive = true; o.hp = 4; o.top.visible = true; o.rubble.visible = false; pop(o.top); } }
    }
    const c = this.cart;
    if (c.state === 'wait') {
      if (c.count > 0 && c.coming === 0) { c.idle += dt; if (c.count >= 30 || c.idle > 2.5) { c.state = 'go'; sfx('build'); } }
    } else if (c.state === 'go') {
      c.s = Math.min(this.L, c.s + dt * 5);
      if (c.s >= this.L) {
        const pay = Math.round(c.count * 15 * saleMul('gold')), pieces = Math.min(c.count, 6);
        for (let k = 0; k < pieces; k++) {
          const share = Math.floor(pay / pieces) + (k < pay % pieces ? 1 : 0);
          const from = c.g.position.clone(); from.y = 1;
          setTimeout(() => fly('cash', from, (o) => this.cashSpot(this.cashMeshes.length, o), 0.35,
            () => { this.cash += share; this.syncCash(); sfx('coin'); }, 1.6), k * 70);
        }
        stats.sold += pay;
        c.count = 0; c.state = 'back'; sfx('sell');
      }
    } else if (c.state === 'back') {
      c.s = Math.max(0, c.s - dt * 6);
      if (c.s <= 0) { c.state = 'wait'; c.idle = 0; }
    }
    this.placeCart();
    const pp = player.g.position;
    if (Math.hypot(pp.x - this.loadPos.x, pp.z - this.loadPos.z) < 1.25 && S.gold > 0 && this.canLoad()) {
      this.loadT -= dt;
      while (this.loadT <= 0 && S.gold > 0 && this.canLoad()) {
        this.loadT += 0.04;
        const from = player.stack.topWorld('gold');
        S.gold--; syncPlayer(); this.loadFrom(from); sfx('pay');
      }
    } else this.loadT = 0;
    collectCash(this, dt);
  }
}
export function openMine(instant) {
  zone.minZ = -18;
  rebuildFence(); pushBearsOut(); hideDecorInZone();
  addTower(-10, -18, instant); addTower(22, -18, instant);
  W.mine = new Mine(instant);
  document.getElementById('r-gold').classList.remove('hide');
}
// 鉱夫：金の岩を掘ってトロッコに積む
export function updateMiner(w, dt) {
  if (!W.mine) return 0;
  const pos = w.g.position;
  if (w.carry.gold >= 10 || (w.delivering && w.carry.gold > 0)) {
    w.delivering = true;
    const left = walkTo(w.g, W.mine.loadPos.x - 0.5, W.mine.loadPos.z, 4, dt, 0.1);
    if (left <= 0.15) {
      w.cd -= dt;
      if (w.cd <= 0 && W.mine.canLoad()) {
        w.cd = 0.06;
        const from = w.stack.topWorld('gold');
        w.carry.gold--; w.stack.sync(w.carry);
        W.mine.loadFrom(from);
        if (w.carry.gold <= 0) w.delivering = false;
      }
      return 0;
    }
    return 4;
  }
  w.delivering = false;
  if (!w.target || !w.target.alive || (w.target.claim && w.target.claim !== w)) {
    if (w.target && w.target.claim === w) w.target.claim = null;
    let best = null, bd = 1e9;
    for (const o of W.mine.ores) if (o.alive && (!o.claim || o.claim === w)) {
      const d = Math.hypot(o.g.position.x - pos.x, o.g.position.z - pos.z);
      if (d < bd) { bd = d; best = o; }
    }
    w.target = best; if (best) best.claim = w;
  }
  if (!w.target) return 0;
  const tp = w.target.g.position;
  const left = walkTo(w.g, tp.x, tp.z, 3.6, dt, 1.3);
  w.cd -= dt;
  if (left <= 1.35 && w.cd <= 0) {
    w.cd = 0.7; w.p.swing = 0.22;
    const got = hitOre(w.target, 1, false);
    if (got) { w.carry.gold += got; w.stack.sync(w.carry); w.target.claim = null; w.target = null; }
  }
  return left > 1.35 ? 3.6 : 0;
}


