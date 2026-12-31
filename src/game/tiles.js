// ---------------- 開放マス ----------------
import { TH, perk } from '../core/config.js';
import { S, W, inZone, zone } from '../core/state.js';
import { scene } from '../engine/view.js';
import { FONT, roundRect } from '../engine/sprites.js';
import { sfx } from '../engine/audio.js';
import { ground, showBase } from '../engine/ground.js';
import { hideDecorInZone, setStoveSize } from './scenery.js';
import { fly } from './items.js';
import { confetti, pop, puff } from './fx.js';
import { fenceGaps, fenceSides, rebuildFence } from './fence.js';
import { addTower } from './towers.js';
import { growForest, makeTree } from './trees.js';
import { Shop, setLanes, shops } from './shops.js';
import { addWorker, workers } from './workers.js';
import { addGrill } from './grill.js';
import { openMine } from './mine.js';
import { addCookedBelt, addHopper, addMeatBelt } from './belts.js';
import { setSpin } from './spin.js';
import { syncPlayer, toast } from './hud.js';
import { save } from './save.js';
import { player } from './player.js';
import { houseDef, houseTileOpen } from './homes.js';
import { bears, herdSpot, herds, spawnHerd } from './enemies.js';
import * as THREE from 'three';
const ICON = { meat: '🥩', money: '💵', wood: '🪵', cooked: '🍖', gold: '🪙' };
export const TILE_DEFS = [
  { name: '見張り台', icon: '🗼', cur: 'meat', cost: 10, x: -3.2, z: -3.2, apply: (i) => { addTower(-6, -6, i); } },
  { name: '北の柵', icon: '🚧', cur: 'meat', cost: 15, x: 0.5, z: -4.2, apply: (i) => { fenceSides.add('N'); showBase(i); rebuildFence(); } },
  { name: '西の柵', icon: '🚧', cur: 'meat', cost: 15, x: -4.2, z: 0.5, apply: () => { fenceSides.add('W'); rebuildFence(); } },
  { name: '東の柵と見張り台', icon: '🗼', cur: 'meat', cost: 20, x: 4.2, z: 0, apply: (i) => { fenceSides.add('E'); rebuildFence(); addTower(6, -6, i); } },
  { name: '肉の売り場', icon: '🏪', cur: 'meat', cost: 20, x: 2.5, z: 3.4, apply: (i) => { addShop('meat', 2.5, 6, 3, i); } },
  { name: '運び屋', icon: '🧑‍🔧', cur: 'money', cost: 20, x: -2.2, z: 3.4, needs: 4, apply: (i) => addWorker('carrier', i) },
  { name: '背負える数 40', icon: '🎒', cur: 'money', cost: 40, x: -3.8, z: -1.5, apply: () => { player.cap = 40; } },
  { name: '狩人', icon: '🪓', cur: 'money', cost: 60, x: -1.2, z: -3.6, apply: (i) => addWorker('hunter', i) },
  { name: 'レジ係', icon: '🧾', cur: 'money', cost: 80, x: -0.4, z: 3.4, needs: 4, apply: (i) => addWorker('cashier', i) },
  { name: '銃に持ち替え', icon: '🔫', cur: 'money', cost: 120, x: -3.8, z: 2.2, apply: () => setWeapon('gun') },
  { name: '敷地を東へ広げる', icon: '🌲', cur: 'money', cost: 200, x: 3.8, z: -3.0, apply: (i) => expandEast(i) },
  { name: '木こり', icon: '🪓', cur: 'money', cost: 150, x: 8.3, z: -0.6, needs: 10, always: true, apply: (i) => addWorker('lumberjack', i) },
  { name: '木材の売り場', icon: '🏪', cur: 'wood', cost: 30, x: 12.5, z: 3.4, needs: 10, always: true, apply: (i) => addShop('wood', 12.5, 6, 4, i) },
  { name: '背負える数 80＋運び屋', icon: '🎒', cur: 'money', cost: 300, x: -3.6, z: -4.9, needs: 10, apply: (i) => { player.cap = 80; addWorker('carrier', i); } },
  { name: 'ストーブ強化', icon: '🔥', cur: 'wood', cost: 100, x: 2.5, z: -3.1, needs: 12, apply: (i) => stoveUpgrade(i) },
  { name: '回転する斧', icon: '🌀', cur: 'money', cost: 400, x: 16.5, z: 2.0, needs: 10, always: true, apply: () => setSpin(3, 2.2) },
  { name: '焼き台', icon: '🔥', cur: 'money', cost: 250, x: 4.6, z: 2.4, needs: 10, always: true, apply: (i) => addGrill(i) },
  { name: '焼き肉屋＋店員（生肉の売り場は閉店）', icon: '🍖', cur: 'money', cost: 350, x: 8.5, z: 3.4, needs: 16, always: true, apply: (i) => { addShop('cooked', 8.5, 6, 8, i); addWorker('server', i); shops.meat.close(); } },
  { name: '鉱山を開く', icon: '⛏️', cur: 'money', cost: 800, x: 6, z: -8.5, needs: 14, apply: (i) => openMine(i) },
  { name: '鉱夫', icon: '⛏️', cur: 'money', cost: 500, x: -3, z: -12, needs: 18, always: true, apply: (i) => addWorker('miner', i) },
  { name: '回転する斧 ×5', icon: '🌀', cur: 'money', cost: 1500, x: 16.5, z: 2.0, needs: 15, apply: () => setSpin(5, 2.7) },
];
TILE_DEFS.push(
  { name: '肉の回収所', icon: '🧲', cur: 'money', cost: 300, x: -4.6, z: 2.4, needs: 10, always: true, apply: (i) => addHopper(i) },
  { name: 'ベルトコンベア', icon: '🛤️', cur: 'money', cost: 400, x: -7.3, z: 0.6, needs: 21, always: true, apply: (i) => addMeatBelt(i) },
  { name: '焼き肉コンベア', icon: '🛤️', cur: 'money', cost: 500, x: 5.8, z: -1.0, needs: [22, 17], always: true, apply: (i) => addCookedBelt(i) },
  { name: '運び屋の大きなかご', icon: '🧺', cur: 'money', cost: 250, x: -4.6, z: -0.2, needs: 10, always: true, apply: () => { W.carrierLv = 1; } },
  { name: '運び屋を2人増やす', icon: '🧑‍🔧', cur: 'money', cost: 300, x: -4.6, z: -0.2, needs: 24, always: true, apply: (i) => { addWorker('carrier', i); addWorker('carrier', i); } },
  { name: '磁石（拾う範囲 2倍）', icon: '🧲', cur: 'money', cost: 350, x: -1.0, z: -4.6, needs: 10, always: true, apply: () => { player.magnet = 6; } },
  { name: 'コンベアの速さ 2倍', icon: '⚡', cur: 'money', cost: 800, x: -7.3, z: 0.6, needs: 22, always: true, apply: () => { W.beltSpeed = 4.4; } },
  { name: '売り場を全部2列に', icon: '🧍🧍', cur: 'money', cost: 400, x: 8.2, z: -3.6, needs: 10, always: true, apply: () => setLanes(2) },
  { name: '売り場を全部3列に', icon: '👨‍👩‍👦', cur: 'money', cost: 1200, x: 8.2, z: -3.6, needs: 28, always: true, apply: () => setLanes(3) },
  { name: '森を広げる（木 +18本・木こり +2人）', icon: '🌲', cur: 'money', cost: 800, x: 20, z: 3, needs: 14, always: true, apply: (i) => { growForest(i); addWorker('lumberjack', i); addWorker('lumberjack', i); } },
  { name: '木の育つ速さ 2倍', icon: '🌱', cur: 'money', cost: 1000, x: 20, z: 3, needs: 30, always: true, apply: () => { W.treeGrow = 2; } },
);
// 値段を全体的に安く（お金と木は3割、肉は5割）
const PRICE_RATE = { money: 0.3, wood: 0.3, meat: 0.5 };
for (const d of TILE_DEFS) d.cost = Math.max(5, Math.round(d.cost * PRICE_RATE[d.cur] * (1 - 0.06 * perk('cheap')) / 5) * 5);
export const OLD_TILE_COUNT = 15; // 保存データ v1 のときの数（無限マスの番号を付け替えるため）
function needsMet(d) { return d.needs === undefined || (Array.isArray(d.needs) ? d.needs.every(n => done.has(n)) : done.has(d.needs)); }
// 全設備のあとに続く強化。売値は掛け算で伸び続けるので、収入が頭打ちにならない
export const PRICE_UP = 1.15, CREW_MAX = { hunter: 8, lumberjack: 8, miner: 6, carrier: 8 };
export const craft = { hunter: 0, lumberjack: 0, miner: 0, carrier: 0 }; // 人数が上限になった後の腕前（速さ +20% ずつ、最大3倍）
const ENDLESS = [
  { name: '売値 +15%（全部の売り場と鉱山）', icon: '💹', kind: 'price' },
  { name: '狩人', icon: '🪓', kind: 'hunter' },
  { name: '木こり', icon: '🌲', kind: 'lumberjack' },
  { name: '売値 +15%（全部の売り場と鉱山）', icon: '💹', kind: 'price' },
  { name: '鉱夫', icon: '⛏️', kind: 'miner' },
  { name: '運び屋', icon: '🧑‍🔧', kind: 'carrier' },
];
function crewFull(kind) { return workers.filter(w => w.kind === kind).length >= CREW_MAX[kind]; }
function applyEndless(kind, inst) {
  if (kind === 'price') { W.priceLv++; if (!inst) setTimeout(() => toast(`💹 売値が上がった！ 今は最初の ${Math.pow(PRICE_UP, W.priceLv).toFixed(1)}倍`), 900); return; }
  if (kind === 'carrier') player.cap += 60;
  if (crewFull(kind)) craft[kind]++; else addWorker(kind, inst);
}
export function fmt(n) { return n < 100000 ? String(n) : n < 1e8 ? (n / 1e4).toFixed(n < 1e6 ? 1 : 0) + '万' : (n / 1e8).toFixed(1) + '億'; }
export const ENDLESS_SPOTS = [[-7, -3], [15, -8.6], [20, 3]];
export function tileDef(i) {
  if (i === 'home') return houseDef(); // 住民の家は設備の数に入れない
  if (i < TILE_DEFS.length) return TILE_DEFS[i];
  const k = i - TILE_DEFS.length, e = ENDLESS[k % ENDLESS.length], [x, z] = ENDLESS_SPOTS[k % ENDLESS_SPOTS.length];
  return {
    name: e.kind === 'price' ? e.name : crewFull(e.kind) ? `${e.name}の腕を上げる（速さ +20%）` : `${e.name}を増やす`, icon: e.icon, cur: 'money', cost: Math.round(80 * Math.pow(1.13, k) * (1 - 0.06 * perk('cheap')) / 10) * 10, x, z, needs: TILE_DEFS.length - 1,
    apply: (inst) => applyEndless(e.kind, inst),
  };
}
export const done = new Set();
export const paid = {};
export const tiles = new Map(); // i -> {def, mesh, ctx, tex}
export function tileVisible() {
  const out = [];
  for (let i = 0; out.length < 2 && i < 400; i++) {
    if (done.has(i)) continue;
    const d = tileDef(i);
    if (!needsMet(d)) { if (out.length === 0) continue; else break; }
    out.push(i);
  }
  // 森の木こり・木材の売り場は、敷地を広げたらすぐ出す（前のマスが残っていても）
  for (let i = 0; i < TILE_DEFS.length; i++) {
    const d = TILE_DEFS[i];
    if (d.always && !done.has(i) && needsMet(d) && !out.includes(i)) out.push(i);
  }
  if (houseTileOpen()) out.push('home');
  return out;
}
function drawTile(t) {
  const { ctx, def } = t;
  const remain = Math.max(0, def.cost - (paid[t.i] || 0));
  ctx.clearRect(0, 0, 256, 256);
  const k = 1 - remain / def.cost;
  ctx.fillStyle = 'rgba(58,38,30,0.62)'; roundRect(ctx, 14, 14, 228, 228, 44); ctx.fill();
  if (k > 0) { ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(255,190,70,.6)'; ctx.fillRect(14, 242 - 228 * k, 228, 228 * k); ctx.restore(); } // 払った分だけ下から満ちる
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.setLineDash([30, 22]); roundRect(ctx, 16, 16, 224, 224, 42); ctx.stroke(); ctx.setLineDash([]);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '84px sans-serif';
  ctx.fillText(def.icon, 128, 98);
  ctx.fillStyle = '#fff';
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText(`${ICON[def.cur]}${fmt(remain)}`, 128, 192);
  t.tex.needsUpdate = true;
}
function removeTile(i, t) { scene.remove(t.mesh); t.tex.dispose(); t.mesh.material.dispose(); t.mesh.geometry.dispose(); tiles.delete(i); }
export function refreshTiles(animate = true) {
  const vis = new Set(tileVisible());
  for (const [i, t] of tiles) if (!vis.has(i)) removeTile(i, t);
  for (const i of vis) {
    if (tiles.has(i)) continue;
    const def = tileDef(i);
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.position.set(def.x, 0.06, def.z); m.renderOrder = 3;
    scene.add(m);
    const t = { i, def, mesh: m, ctx: c.getContext('2d'), tex, payT: 0, shown: -1 };
    tiles.set(i, t);
    drawTile(t);
    if (animate) pop(m);
  }
}
export function updateTiles(dt) {
  const pp = player.g.position;
  for (const [i, t] of tiles) {
    const def = t.def;
    const on = Math.abs(pp.x - def.x) < 1.25 && Math.abs(pp.z - def.z) < 1.25;
    // 枠がふわふわ脈打つ。乗ると少し沈む
    const sc = on ? 0.93 + Math.sin(W.clock * 18) * 0.02 : 1 + Math.sin(W.clock * 5 + (+i || 0)) * 0.04;
    t.mesh.scale.set(sc, 1, sc);
    if (!on) { t.payT = 0; continue; }
    if ((paid[i] || 0) >= def.cost) { completeTile(i); return; } // 値下げ前に払い過ぎていた分
    t.payT -= dt;
    while (t.payT <= 0) {
      t.payT += 0.035;
      const remain = def.cost - (paid[i] || 0);
      const owned = def.cur === 'money' ? S.money : S[def.cur];
      if (remain <= 0 || owned <= 0) break;
      const step = Math.max(1, Math.ceil(def.cost / 30));
      const amt = Math.min(step, owned, remain);
      S[def.cur] -= amt;
      paid[i] = (paid[i] || 0) + amt;
      const type = def.cur === 'money' ? 'cash' : def.cur;
      const from = player.stack.topWorld(def.cur === 'money' ? 'cash' : def.cur);
      syncPlayer();
      fly(type, from, (o) => o.set(def.x, 0.2, def.z), 0.2, null, 1.0);
      sfx('pay');
      drawTile(t);
      if (paid[i] >= def.cost) { completeTile(i); return; }
    }
  }
}
export function completeTile(i) {
  const def = tileDef(i);
  if (!def.home) done.add(i);
  delete paid[i];
  const t = tiles.get(i);
  if (t) removeTile(i, t);
  def.apply(false);
  puff(def.x, def.z, 1.4, 9);
  sfx('build'); W.shake = Math.max(W.shake, 0.15);
  toast(`${def.icon} ${def.name} ができた！`);
  confetti(def.x, def.z);
  refreshTiles();
  save();
}

// ---------------- 拡張・強化 ----------------
function addShop(item, x, z, price, instant) {
  const s = new Shop(item, x, z, Math.round(price * TH.priceMul));
  shops[item] = s;
  fenceGaps.push(x);
  fenceSides.add('S');
  rebuildFence();
  if (!instant) pop(s.g);
  document.getElementById('r-' + item).classList.remove('hide');
}
function setWeapon(w) {
  player.weapon = w;
  player.axe.visible = w === 'axe';
  player.gun.visible = w === 'gun';
  player.p.sweep = w === 'axe';
}
export function pushBearsOut() {
  for (const h of herds) {
    if (h.raid || !inZone(h.tx, h.tz, 2.5)) continue;
    const [nx, nz] = herdSpot(true);
    for (const b of bears) if (b.herd === h) b.g.position.set(nx + b.ox, 0, nz + b.oz);
    h.tx = nx; h.tz = nz;
  }
  for (const b of bears) if (!b.raid && inZone(b.g.position.x, b.g.position.z, 1)) {
    b.g.position.set(b.herd.tx + b.ox, 0, b.herd.tz + b.oz);
  }
}
function expandEast(instant) {
  zone.maxX = 18;
  fenceSides.add('N'); fenceSides.add('E'); fenceSides.add('S'); fenceSides.add('W');
  rebuildFence(); pushBearsOut(); hideDecorInZone();
  addTower(18, -6, instant);
  for (let gx = 0; gx < 4; gx++) for (let gz = 0; gz < 3; gz++) {
    const tx = 10.5 + gx * 1.9 + (gz % 2) * 0.6, tz = -4.6 + gz * 1.9;
    if (Math.hypot(tx - 18, tz + 6) < 2.8) continue; // 見張り台と重ならない
    const t = makeTree(tx, tz);
    if (!instant) pop(t.g);
  }
  document.getElementById('r-wood').classList.remove('hide');
}
function stoveUpgrade(instant) {
  zone.minX = -10; zone.maxX = 22; zone.minZ = -10;
  rebuildFence(); pushBearsOut(); hideDecorInZone();
  addTower(-10, -10, instant); addTower(22, -10, instant);
  setStoveSize(1.3);
  ground.warmTo = 12;
  W.bearTarget = 56;
  player.cap = Math.max(player.cap, 200);
  if (!instant) {
    for (let k = 0; k < 3; k++) spawnHerd(8, true);
    setTimeout(() => toast('🎉 本丸が大きくなった！ 白熊の大群が来た！'), 1500);
  }
}
