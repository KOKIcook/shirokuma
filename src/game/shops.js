import { S, W } from '../core/state.js';
import { scene } from '../engine/view.js';
import { blob } from '../engine/parts.js';
import { bubbleTex, makeSprite, zoneMarker } from '../engine/sprites.js';
import { removeSolid, solidBox } from '../engine/physics.js';
import { sfx } from '../engine/audio.js';
import { animPerson, faceTo, makePerson, walkTo } from '../art/people.js';
import { ICON_ITEM, ITEM, makeStall, newItem } from '../art/things.js';
import { fly, giveItemMesh, takeItemMesh } from './items.js';
import { pop, puff } from './fx.js';
import { fenceGaps, rebuildFence } from './fence.js';
import { placeCashier, workers } from './workers.js';
import { rangeK, saleMul, stats } from './village.js';
import { syncPlayer, toast } from './hud.js';
import { player } from './player.js';
import * as THREE from 'three';
export const shops = {};
// お金の山：金額によらず約0.6秒で一気に吸い込む。山は残りに合わせて減って見える
const CASH_SEC = 0.6;
// from 円たまったら、その姿に換算して積み直す（unit = 1個の値打ち、cols×rows = 1段の並び）
const CASH_TIERS = [
  { type: 'cash', from: 0, unit: 3, max: 100, cols: 2, rows: 2, dx: 0.62, dz: 0.38 },
  { type: 'ingot', from: 300, unit: 50, max: 60, cols: 2, rows: 3, dx: 0.66, dz: 0.4, name: '🟨 お札が金の延べ棒になった！（1本 💵50）' },
  { type: 'gem', from: 3000, unit: 500, max: 60, cols: 3, rows: 3, dx: 0.5, dz: 0.5, name: '💎 金の延べ棒がダイヤになった！（1個 💵500）' },
  { type: 'crystal', from: 30000, unit: 5000, max: 24, cols: 2, rows: 2, dx: 0.68, dz: 0.68, name: '🔮 ダイヤが虹の結晶になった！（1個 💵5000）' },
  { type: 'crown', from: 300000, unit: 50000, max: 24, cols: 2, rows: 2, dx: 0.74, dz: 0.74, name: '👑 虹の結晶が王冠になった！（1個 💵5万）' },
];
function cashTier(cash) { let k = 0; while (k + 1 < CASH_TIERS.length && cash >= CASH_TIERS[k + 1].from) k++; return k; }
function cashPile(s) {
  const t = CASH_TIERS[s.tier || 0], n = Math.min(t.max, s.pileMax || t.max, Math.ceil(s.cash / t.unit));
  return s.takeRate ? Math.min(n, Math.ceil(s.takeN * Math.min(1, s.cash / s.takeCash))) : n;
}
export function cashSpotOf(s, i, out = new THREE.Vector3()) {
  const t = CASH_TIERS[s.tier || 0], per = t.cols * t.rows, r = i % per;
  return out.set(s.cashPos.x + (r % t.cols - (t.cols - 1) / 2) * t.dx, 0.06 + Math.floor(i / per) * ITEM[t.type].h, s.cashPos.z + (Math.floor(r / t.cols) - (t.rows - 1) / 2) * t.dz);
}
const toldTier = new Set();
export function syncCashPile(s) {
  // 拾っている間は姿を変えない（ダイヤが途中で延べ棒に戻って増えて見えるのを防ぐ）
  const k = s.takeRate ? s.tier : cashTier(s.cash), t = CASH_TIERS[k], up = s.tier !== undefined && k > s.tier;
  if (k !== s.tier) {
    while (s.cashMeshes.length) giveItemMesh(CASH_TIERS[s.tier].type, s.cashMeshes.pop());
    s.tier = k;
  }
  const n = cashPile(s);
  while (s.cashMeshes.length < n) {
    const m = takeItemMesh(t.type);
    cashSpotOf(s, s.cashMeshes.length, m.position);
    s.cashMeshes.push(m);
    if (up) pop(m, 0.35);
  }
  while (s.cashMeshes.length > n) giveItemMesh(t.type, s.cashMeshes.pop());
  if (up) {
    puff(s.cashPos.x, s.cashPos.z, 1, 6); sfx('sell');
    if (!toldTier.has(k)) { toldTier.add(k); toast(t.name); }
  }
}
export function shineCash() { ITEM.crystal.tint.setHSL((W.clock * 0.12) % 1, 0.8, 0.66).multiplyScalar(1.5); }
export function collectCash(s, dt) {
  const pp = player.g.position;
  if (s.cash <= 0 || Math.hypot(pp.x - s.cashPos.x, pp.z - s.cashPos.z) > 2 * rangeK()) { if (s.takeRate) { s.takeRate = 0; s.syncCash(); } s.cashT = 0; return; }
  const rate = Math.max(60, s.cash / CASH_SEC);
  if (!s.takeRate || rate > s.takeRate) { s.takeRate = 0; s.takeN = cashPile(s); s.takeCash = s.cash; s.takeRate = rate; }
  s.cashT -= dt;
  while (s.cashT <= 0 && s.cash > 0) {
    s.cashT += 0.03;
    const chunk = Math.min(s.cash, Math.ceil(s.takeRate * 0.03)), before = s.cashMeshes.length;
    s.cash -= chunk; s.syncCash();
    // 減った分の束がまとめて飛ぶ（最大4つ）。金額は最初の1つに載せる
    const n = Math.max(1, Math.min(4, before - s.cashMeshes.length)), type = CASH_TIERS[s.tier].type;
    for (let k = 0; k < n; k++) fly(type, s.cashSpot(s.cashMeshes.length + k), (o) => player.stack.topWorld('cash', o), 0.2 + k * 0.03,
      k ? null : () => { S.money += chunk; syncPlayer(); sfx('coin'); }, 1.0 + k * 0.3);
  }
}
// 売り場の列：全部の売り場に同時に効く（1〜3列）
const LANE_GAP = 1.15, LANE_MAX = [11, 11, 8, 6];
export function setLanes(n) {
  W.shopLanes = Math.max(W.shopLanes, n);
  for (const s of Object.values(shops)) { s.syncLanes(); }
  rebuildFence();
}
export class Shop {
  constructor(item, x, z, price) {
    this.item = item; this.price = price; this.x = x; this.z = z;
    this.stock = 0; this.cash = 0; this.reserved = 0;
    this.stockMeshes = []; this.cashMeshes = [];
    this.lanes = [{ q: [], saleT: 0 }]; this.leaving = [];
    this.spawnT = 0; this.dropT = 0; this.cashT = 0; this.fast = false;
    this.drop = new THREE.Vector3(x, 0, z - 1.35);
    this.cashPos = new THREE.Vector3(x + 2.1, 0, z - 1.3);
    const g = new THREE.Group();
    this.stand = makeStall(item); g.add(this.stand);
    const sign = makeSprite(bubbleTex(ICON_ITEM[item]), 1.1, 0.55);
    sign.position.set(0, 3.25, 0.4); g.add(sign);
    g.add(blob(1.4));
    g.position.set(x, 0, z);
    scene.add(g);
    this.g = g;
    this.dropMark = zoneMarker(ICON_ITEM[item]); this.dropMark.position.set(x, 0.05, z - 1.35);
    this.cashMark = zoneMarker('💵'); this.cashMark.position.set(x + 2.1, 0.05, z - 1.3);
    scene.add(this.dropMark, this.cashMark);
    this.syncLanes();
  }
  syncLanes() {
    while (this.lanes.length < W.shopLanes) this.lanes.push({ q: [], saleT: 0 });
    this.stand.scale.x = this.lanes.length > 1 ? 1.34 : 1;
    if (this.solid) removeSolid(this.solid);
    this.solid = this.closed ? null : solidBox(this.x, this.z, 1.3 * this.stand.scale.x, 0.58);
    this.stockMeshes.forEach((m, i) => this.tableTop(i, m.position));
  }
  slot(i, l = 0) { return [this.x + (l - (this.lanes.length - 1) / 2) * LANE_GAP, this.z + 1.5 + i * 1.05]; }
  tableTop(i, out = new THREE.Vector3()) {
    const layer = Math.floor(i / 6), r = i % 6;
    const col = r % 3, row = Math.floor(r / 3);
    const h = ITEM[this.item].h;
    return out.set(this.x + (col - 1) * 0.65 * this.stand.scale.x, 0.98 + layer * h, this.z + (row - 0.5) * 0.44);
  }
  syncStock() {
    const n = Math.min(this.stock, 36);
    while (this.stockMeshes.length < n) {
      const m = newItem(this.item);
      this.tableTop(this.stockMeshes.length, m.position);
      scene.add(m); this.stockMeshes.push(m);
    }
    while (this.stockMeshes.length > n) scene.remove(this.stockMeshes.pop());
  }
  cashSpot(i, out) { return cashSpotOf(this, i, out); }
  syncCash() { syncCashPile(this); }
  // 閉店：台と列をなくし、残りの品とお金は焼き台・焼き肉屋へ移す（焼き肉屋ができたら生肉は売らない）
  close() {
    if (this.closed) return;
    this.closed = true;
    if (this.solid) { removeSolid(this.solid); this.solid = null; }
    this.g.visible = this.dropMark.visible = this.cashMark.visible = false;
    for (const L of this.lanes) for (const c of L.q) { c.leaveT = 0; c.bubble.visible = false; this.leaving.push(c); }
    this.lanes.forEach(L => { L.q = []; });
    const k = fenceGaps.indexOf(this.x); if (k >= 0) fenceGaps.splice(k, 1);
    rebuildFence();
    for (const w of workers) if (w.kind === 'cashier') placeCashier(w);
  }
  moveOut() {
    if (this.stock > 0 && W.grill) { W.grill.raw += this.stock; this.stock = 0; this.syncStock(); W.grill.sync(); }
    if (this.cash > 0 && shops.cooked) { shops.cooked.cash += this.cash; this.cash = 0; this.syncCash(); shops.cooked.syncCash(); }
  }
  // 荷物を受け取る（プレイヤーや作業員から）
  receive(fromPos) {
    if (this.closed && W.grill) { W.grill.receive(fromPos); return; }
    const idx = this.stock + this.reserved;
    this.reserved++;
    const to = this.tableTop(Math.min(idx, 35));
    fly(this.item, fromPos, (o) => o.copy(to), 0.22, () => { this.reserved--; this.stock++; this.syncStock(); }, 1.2);
  }
  serve(dt) {
    // 客を呼ぶ
    this.spawnT -= dt;
    // 一番短い列に並ぶ
    let li = 0; this.lanes.forEach((L, i) => { if (L.q.length < this.lanes[li].q.length) li = i; });
    if (this.spawnT <= 0 && this.lanes[li].q.length < LANE_MAX[this.lanes.length]) {
      this.spawnT = 0.9 / this.lanes.length;
      const p = makePerson(({ meat: 0xc0392b, wood: 0x7d4fa0, cooked: 0x2c7fb8 })[this.item], 0x5a1d1d, 0xffe0e0);
      const [sx, sz] = this.slot(this.lanes[li].q.length + 2, li);
      p.g.position.set(sx + 2.5, 0, sz + 1.5);
      scene.add(p.g);
      const want = this.item === 'meat' ? 2 + Math.floor(Math.random() * 4) : 2 + Math.floor(Math.random() * 3);
      const bubble = makeSprite(bubbleTex(`${ICON_ITEM[this.item]}${want}`), this.lanes.length > 1 ? 1.0 : 1.2, this.lanes.length > 1 ? 0.5 : 0.6);
      bubble.position.y = 2.25; bubble.visible = false; p.g.add(bubble);
      this.lanes[li].q.push({ p, want, got: 0, coming: 0, bubble, shownLeft: -1 });
    }
    this.lanes.forEach((lane, l) => {
    // 並ぶ
    lane.q.forEach((c, i) => {
      const [tx, tz] = this.slot(i, l);
      const left = walkTo(c.p.g, tx, tz, 2.6, dt);
      animPerson(c.p, left > 0.06 ? 2.6 : 0, dt);
      if (left <= 0.06) faceTo(c.p.g, 0, -1, dt, 8);
      c.arrived = left <= 0.06;
    });
    // 先頭の客に売る
    const c = lane.q[0];
    if (c && c.arrived) {
      const remain = c.want - c.got;
      if (c.shownLeft !== remain) {
        c.shownLeft = remain;
        c.bubble.material.map = bubbleTex(`${ICON_ITEM[this.item]}${remain}`);
        c.bubble.visible = true;
      }
      lane.saleT -= dt;
      if (lane.saleT <= 0 && this.stock > 0 && c.got + c.coming < c.want) {
        lane.saleT = this.fast ? 0.1 : 0.22;
        this.stock--; this.syncStock();
        c.coming++;
        const from = this.tableTop(this.stock);
        fly(this.item, from, (o) => o.set(c.p.g.position.x, 1.0, c.p.g.position.z), 0.2, () => { c.coming--; c.got++; sfx('pop'); }, 0.8);
      }
      if (c.got >= c.want) {
        lane.q.shift();
        const pay = Math.round(c.want * this.price * saleMul(this.item)); stats.sold += pay;
        c.bubble.material.map = bubbleTex('✅', '#ffffff');
        const pieces = Math.min(c.want, 5);
        for (let k = 0; k < pieces; k++) {
          const share = Math.floor(pay / pieces) + (k < pay % pieces ? 1 : 0);
          const from = new THREE.Vector3(c.p.g.position.x, 1.2, c.p.g.position.z);
          setTimeout(() => fly('cash', from, (o) => this.cashSpot(this.cashMeshes.length, o), 0.3,
            () => { this.cash += share; this.syncCash(); sfx('coin'); }, 1.6), k * 60);
        }
        sfx('sell');
        c.leaveT = 0;
        this.leaving.push(c);
      }
    }
    });
  }
  update(dt) {
    if (this.closed) this.moveOut(); else this.serve(dt);
    // 帰る客
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const L = this.leaving[i]; L.leaveT += dt;
      const left = walkTo(L.p.g, this.x - 6, this.z + 4, 2.8, dt);
      animPerson(L.p, 2.8, dt);
      if (L.leaveT > 0.8) L.bubble.visible = false;
      if (left < 0.1 || L.leaveT > 6) { scene.remove(L.p.g); this.leaving.splice(i, 1); }
    }
    if (this.closed) return;
    // プレイヤーが近くにいれば荷物を置く・お金を拾う
    const pp = player.g.position;
    if (Math.hypot(pp.x - this.drop.x, pp.z - this.drop.z) < 1.25 && S[this.item] > 0 && !(this.item === 'meat' && W.grill && shops.cooked)) {
      this.dropT -= dt;
      while (this.dropT <= 0 && S[this.item] > 0) {
        this.dropT += 0.035;
        const from = player.stack.topWorld(this.item);
        S[this.item]--; syncPlayer();
        this.receive(from);
        sfx('pay');
      }
    } else this.dropT = 0;
    collectCash(this, dt);
  }
}

