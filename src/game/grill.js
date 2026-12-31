// ================= 追加：焼き台・焼き肉屋 =================
import { shops } from './shops.js';
import { S, W } from '../core/state.js';
import { scene } from '../engine/view.js';
import { bubbleTex, makeSprite, zoneMarker } from '../engine/sprites.js';
import { solidBox } from '../engine/physics.js';
import { sfx } from '../engine/audio.js';
import { walkTo } from '../art/people.js';
import { ITEM, makeGrillModel, newItem } from '../art/things.js';
import { fly } from './items.js';
import { pop, smoke } from './fx.js';
import { syncPlayer } from './hud.js';
import { carried, player } from './player.js';
import * as THREE from 'three';
class Grill {
  constructor(x, z) {
    this.x = x; this.z = z; this.raw = 0; this.cooked = 0; this.reserved = 0; this.coming = 0;
    this.cookT = 0; this.dropT = 0; this.pickT = 0;
    this.drop = new THREE.Vector3(x, 0, z - 1.5);
    this.output = new THREE.Vector3(x + 1.9, 0, z);
    this.rawMeshes = []; this.cookedMeshes = [];
    const { g, fire } = makeGrillModel();
    solidBox(x, z, 0.98, 0.64);
    const sign = makeSprite(bubbleTex('🔥🍖'), 1.3, 0.65); sign.position.set(0, 2.4, 0); g.add(sign);
    g.position.set(x, 0, z);
    scene.add(g);
    this.g = g; this.fire = fire;
    const m1 = zoneMarker('🥩'); m1.position.set(this.drop.x, 0.05, this.drop.z);
    const m2 = zoneMarker('🍖'); m2.position.set(this.output.x, 0.05, this.output.z);
    scene.add(m1, m2);
  }
  topSpot(i, out = new THREE.Vector3()) {
    const r = i % 8;
    return out.set(this.x + (r % 4 - 1.5) * 0.42, 0.98 + Math.floor(i / 8) * 0.2, this.z + (Math.floor(r / 4) - 0.5) * 0.45);
  }
  outSpot(i, out = new THREE.Vector3()) {
    const layer = Math.floor(i / 4), r = i % 4;
    return out.set(this.output.x + (r % 2 - 0.5) * 0.6, 0.12 + layer * ITEM.cooked.h, this.output.z + (Math.floor(r / 2) - 0.5) * 0.44);
  }
  sync() {
    const n1 = Math.min(this.raw, 16), n2 = Math.min(this.cooked, 60);
    while (this.rawMeshes.length < n1) { const m = newItem('meat'); this.topSpot(this.rawMeshes.length, m.position); scene.add(m); this.rawMeshes.push(m); }
    while (this.rawMeshes.length > n1) scene.remove(this.rawMeshes.pop());
    while (this.cookedMeshes.length < n2) { const m = newItem('cooked'); this.outSpot(this.cookedMeshes.length, m.position); scene.add(m); this.cookedMeshes.push(m); }
    while (this.cookedMeshes.length > n2) scene.remove(this.cookedMeshes.pop());
  }
  receive(from) {
    const to = this.topSpot(Math.min(this.raw + this.reserved, 15));
    this.reserved++;
    fly('meat', from, (o) => o.copy(to), 0.22, () => { this.reserved--; this.raw++; this.sync(); }, 1.2);
  }
  takeOne(toFn, onDone) {
    if (this.cooked <= 0) return false;
    this.cooked--; this.sync();
    fly('cooked', this.outSpot(this.cookedMeshes.length), toFn, 0.22, onDone, 1.0);
    return true;
  }
  update(dt) {
    this.fire.tint.setScalar(this.raw > 0 ? 3 + Math.sin(W.clock * 20) * 0.8 : 0.7);
    this.smokeT = (this.smokeT || 0) - dt;
    if (this.raw > 0 && this.smokeT <= 0) { this.smokeT = 0.4; smoke(this.x + 0.78, 2.1, this.z - 0.48, 0.3, 0xcfd4dc); }
    if (this.raw > 0) {
      this.cookT -= dt;
      if (this.cookT <= 0) {
        this.cookT = 0.15;
        this.raw--; this.sync();
        this.coming++;
        const to = this.outSpot(Math.min(this.cooked + this.coming, 59));
        fly('cooked', this.topSpot(this.raw), (o) => o.copy(to), 0.3, () => { this.coming--; this.cooked++; this.sync(); sfx('pop'); }, 1.0);
      }
    }
    const pp = player.g.position;
    if (Math.hypot(pp.x - this.drop.x, pp.z - this.drop.z) < 1.25 && S.meat > 0) {
      this.dropT -= dt;
      while (this.dropT <= 0 && S.meat > 0) {
        this.dropT += 0.035;
        const from = player.stack.topWorld('meat');
        S.meat--; syncPlayer(); this.receive(from); sfx('pay');
      }
    } else this.dropT = 0;
    if (Math.hypot(pp.x - this.output.x, pp.z - this.output.z) < 1.25 && this.cooked > 0 && carried() < player.cap) {
      this.pickT -= dt;
      while (this.pickT <= 0 && this.cooked > 0 && carried() < player.cap) {
        this.pickT += 0.04;
        player.incoming++;
        this.takeOne((o) => player.stack.topWorld('cooked', o), () => { player.incoming--; S.cooked++; syncPlayer(); sfx('pop'); });
      }
    } else this.pickT = 0;
  }
}
export function addGrill(instant) {
  W.grill = new Grill(4.6, 2.4);
  if (!instant) pop(W.grill.g);
  document.getElementById('r-cooked').classList.remove('hide');
}
// 店員：焼き台の焼き肉を焼き肉屋へ運ぶ
export function updateServer(w, dt) {
  const shop = shops.cooked;
  if (!W.grill || !shop) return 0;
  if (w.carry.cooked >= 8 || (w.delivering && w.carry.cooked > 0) || (W.grill.cooked === 0 && w.carry.cooked > 0)) {
    w.delivering = true;
    const left = walkTo(w.g, shop.drop.x - 0.5, shop.drop.z, 4, dt, 0.1);
    if (left <= 0.15) {
      w.cd -= dt;
      if (w.cd <= 0) {
        w.cd = 0.06;
        const from = w.stack.topWorld('cooked');
        w.carry.cooked--; w.stack.sync(w.carry);
        shop.receive(from);
        if (w.carry.cooked <= 0) w.delivering = false;
      }
      return 0;
    }
    return 4;
  }
  w.delivering = false;
  const left = walkTo(w.g, W.grill.output.x + 0.6, W.grill.output.z + 0.3, 4, dt, 0.1);
  if (left <= 0.15) {
    w.cd -= dt;
    if (w.cd <= 0 && W.grill.cooked > 0) {
      w.cd = 0.08;
      w.coming = (w.coming || 0) + 1;
      W.grill.takeOne((o) => w.stack.topWorld('cooked', o), () => { w.coming--; w.carry.cooked++; w.stack.sync(w.carry); });
    }
    return 0;
  }
  return 4;
}

