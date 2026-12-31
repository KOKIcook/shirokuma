// 住民の救出と家づくり：外で凍えている人を助け、村まで連れ帰り、木で家を建てて住んでもらう
// 保存するのは「助けた人数・家の数・各家のお礼」だけ。名前と仕事は助けた順番で決まる
import { JUNGLE, T, perk } from '../core/config.js';
import { STOVE_R, W, inZone, zone } from '../core/state.js';
import { scene } from '../engine/view.js';
import { blob } from '../engine/parts.js';
import { bubbleTex, makeSprite, zoneMarker } from '../engine/sprites.js';
import { solidBox } from '../engine/physics.js';
import { sfx } from '../engine/audio.js';
import { animPerson, faceTo, makePerson, walkTo } from '../art/people.js';
import { makeCage, makeHouse } from '../art/things.js';
import { decorNear, stove } from './scenery.js';
import { burst, confetti, pop, puff, smoke } from './fx.js';
import { cashSpotOf, collectCash, syncCashPile } from './shops.js';
import { applySkills, saleMul } from './village.js';
import { cyc } from './night.js';
import { done, refreshTiles } from './tiles.js';
import { toast } from './hud.js';
import { save } from './save.js';
import { player } from './player.js';
import { bears, herds, spawnBear, zoneCenterX, zoneCenterZ } from './enemies.js';
import * as THREE from 'three';

const NAMES = ['ハナ', 'ゲン', 'ユキ', 'タロ', 'モモ', 'リク', 'ソラ', 'アオイ', 'ナギ', 'フク', 'コマ', 'ツムギ', 'レン', 'スズ', 'イチ', 'ミオ'];
// 仕事は家に住んでから効く。1人あたりの効きめ
export const ROLES = [
  { id: 'trade', name: '商人', icon: '💰', text: '売値 +3%', coat: 0xd9a21b },
  { id: 'fence', name: '大工', icon: '🔨', text: '柵が受けるダメージ -6%', coat: 0x9a5fc0 },
  { id: 'stove', name: '火の番', icon: '🔥', text: 'ストーブの耐久 +15', coat: 0xd9534a },
];
const ROOMS = 2, CAMP = 2; // 1軒に住む人数と、家がなくても待っていられる人数
const NEED_WOOD = 10, NEED_HOUSE = 14, NEED_NORTH = 19; // 敷地を東へ広げる・ストーブ強化・鉱夫
// 家の場所（村の北西）。奥の5軒は、鉱山で敷地が北へ広がってから
const LOTS = [[-0.2, -8.45], [-3.4, -8.45], [3.0, -8.45], [-3.9, -11.9], [-7.2, -11.9], [-3.9, -15.4], [-7.2, -15.4], [-0.6, -15.4]];
const ROOF = [0xc8504a, 0x3f7fb8, 0x4f9a5c, 0xd98a2e];
const CAMP_SPOTS = [[-3.1, 0.4], [-3.0, -1.0]];
export const homes = { n: 0, houses: [], people: [], lost: null, wait: 10 };
export const MAX_PEOPLE = LOTS.length * ROOMS;

export const housed = () => Math.min(homes.n, homes.houses.length * ROOMS);
const count = (id) => { let k = 0; for (let i = 0; i < housed(); i++) if (ROLES[i % ROLES.length].id === id) k++; return k; };
export const homeSale = () => 1 + 0.03 * count('trade');
export const homeFence = () => Math.pow(0.94, count('fence'));
export const homeStove = () => 15 * count('stove');

// ---- 家 ----
// 住む所のない人がいるときだけ、次の家のマスが出る
export function houseTileOpen() {
  const h = homes.houses.length;
  return h < LOTS.length && homes.n > h * ROOMS && done.has(h < 3 ? NEED_HOUSE : NEED_NORTH);
}
export function houseDef() {
  const h = homes.houses.length, [x, z] = LOTS[Math.min(h, LOTS.length - 1)];
  return { name: '住民の家', icon: '🏠', cur: 'wood', cost: Math.round((20 + 10 * h) * (1 - 0.06 * perk('cheap')) / 5) * 5, x, z, home: true, apply: buildHouse };
}
function addHouse(instant) {
  const i = homes.houses.length, [x, z] = LOTS[i], m = makeHouse(ROOF[i % ROOF.length]);
  m.g.position.set(x, 0, z); scene.add(m.g);
  solidBox(x, z, 1.05, 0.85, 2);
  const h = { ...m, x, z, cash: 0, cashMeshes: [], cashT: 0, pileMax: 24, cashPos: new THREE.Vector3(x, 0, z + 1.65), cashSpot(k, out) { return cashSpotOf(this, k, out); }, syncCash() { syncCashPile(this); } };
  h.mark = zoneMarker('💝'); h.mark.position.set(h.cashPos.x, 0.05, h.cashPos.z); scene.add(h.mark);
  const pp = player.g.position;
  if (!instant) { pop(m.g); if (Math.abs(pp.x - x) < 1.4 && Math.abs(pp.z - z) < 1.2) pp.z = z + 1.25; } // マスの上に立っている自分は家の前へ
  homes.houses.push(h);
}
function buildHouse() {
  const before = housed();
  addHouse(false); applySkills();
  const names = []; for (let i = before; i < housed(); i++) names.push(NAMES[i]);
  setTimeout(() => toast(`🏠 ${names.join('と')}が引っ越した！ 朝にお礼がもらえる`), 1300);
}
// 夜を越えた朝、住民が家の前にお礼を置く（自分で拾いに行く）
export function giveThanks() {
  const each = Math.round((4 + 2 * cyc.night) * saleMul('gold'));
  homes.houses.forEach((h, i) => { h.cash += each * Math.max(0, Math.min(ROOMS, homes.n - i * ROOMS)); h.syncCash(); });
}

// ---- 住民 ----
function addPerson(at = null) {
  const i = homes.people.length, role = ROLES[i % ROLES.length], p = makePerson(role.coat, 0x6b4a35, 0xfff3e2);
  const r = { i, p, g: p.g, tx: 0, tz: 0, rest: Math.random() * 3, waveT: 0, inside: false, home: null };
  if (at) r.g.position.copy(at); else { const [x, z] = place(r); r.g.position.set(x, 0, z); }
  if (at) { r.rest = 0; [r.tx, r.tz] = place(r); } else { r.tx = r.g.position.x; r.tz = r.g.position.z; } // 加わったら駆け足で自分の場所へ
  scene.add(r.g); homes.people.push(r);
}
const houseOf = (r) => homes.houses[Math.floor(r.i / ROOMS)] || null;
// 家の人は家の前、まだの人はストーブのそばで過ごす
function place(r) {
  const h = houseOf(r), side = r.i % 2 ? 1 : -1;
  if (h) return [h.x + side * (0.85 + Math.random() * 0.2), h.z + 1.35 + Math.random() * 0.6];
  return CAMP_SPOTS[r.i % CAMP_SPOTS.length];
}
// ストーブを突き抜けずに回り込む
function aroundStove(p) {
  const r = STOVE_R * stove.scale.x + 0.4, d = Math.hypot(p.x, p.z);
  if (d < r && d > 0.01) { const k = r / d, side = 0.03; p.set(p.x * k - p.z * side, 0, p.z * k + p.x * side); }
}
function updatePeople(dt) {
  const pp = player.g.position, night = W.nightK > 0.5;
  for (const r of homes.people) {
    const h = houseOf(r), pos = r.g.position;
    if (h !== r.home) { r.home = h;[r.tx, r.tz] = place(r); r.rest = 0; }
    if (h && night) { // 夜は家に入る
      if (r.inside) continue;
      if (walkTo(r.g, h.x, h.z + 1.0, 3.2, dt) < 0.1) { r.inside = true; r.g.visible = false; } else { aroundStove(pos); animPerson(r.p, 3.2, dt); }
      continue;
    }
    if (r.inside) { r.inside = false; r.g.visible = true; r.rest = Math.random() * 2; }
    const left = walkTo(r.g, r.tx, r.tz, r.rest <= 0 ? 2.6 : 1.1, dt);
    aroundStove(pos);
    const walking = left > 0.06;
    if (!walking) {
      r.rest -= dt; r.waveT -= dt;
      if (Math.hypot(pp.x - pos.x, pp.z - pos.z) < 2.6) { // 近くを通ると手をふる
        faceTo(r.g, pp.x - pos.x, pp.z - pos.z, dt, 8);
        if (r.waveT <= 0) { r.waveT = 1.1; r.p.swing = 0.22; }
      } else if (!h) faceTo(r.g, -pos.x, -pos.z, dt, 5); // 火にあたる
      if (r.rest <= 0) { [r.tx, r.tz] = place(r); r.rest = 2.5 + Math.random() * 4; }
    }
    animPerson(r.p, walking ? 1.6 : 0, dt);
  }
}

// ---- 救出 ----
const canRescue = () => done.has(NEED_WOOD) && homes.n < MAX_PEOPLE && homes.n < homes.houses.length * ROOMS + CAMP;
function findSpot() {
  const cx = zoneCenterX(), cz = zoneCenterZ(), half = Math.max(zone.maxX - zone.minX, zone.maxZ - zone.minZ) / 2;
  for (let k = 0; k < 60; k++) {
    const a = Math.random() * Math.PI * 2, r = half + 5 + Math.random() * 6, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (inZone(x, z, 5) || x < -36 || x > 46 || z < -34 || z > zone.maxZ) continue; // 南は客の列があるので避ける
    if (decorNear(x, z, 2.6) || Math.hypot(x - player.g.position.x, z - player.g.position.z) < 8) continue;
    if (herds.some(h => h.lair && Math.hypot(h.tx - x, h.tz - z) < 8)) continue;
    return [x, z];
  }
  return null;
}
export function spawnLost() {
  const at = findSpot(); if (!at) return false;
  const [x, z] = at, role = ROLES[homes.n % ROLES.length], p = makePerson(role.coat, 0x6b4a35, 0xfff3e2);
  p.g.position.set(x, 0, z); scene.add(p.g);
  const cage = JUNGLE ? makeCage() : new THREE.Mesh(iceGeo, iceMat);
  cage.position.set(x, 0, z); scene.add(cage);
  const sign = makeSprite(bubbleTex('🆘'), 1.5, 0.75); sign.position.set(x, 3.1, z); scene.add(sign);
  const herd = { tx: x, tz: z, wait: 999, lair: true }; herds.push(herd);
  for (let i = 0; i < 4; i++) { // 見張りの敵が囲む
    const a = i / 4 * Math.PI * 2 + 0.6, b = spawnBear(herd, x, z);
    b.ox = Math.cos(a) * 2.3; b.oz = Math.sin(a) * 2.3; b.g.position.set(x + b.ox, 0, z + b.oz);
  }
  homes.lost = { p, g: p.g, cage, sign, herd, state: 'wait', t: 0 };
  toast('🆘 助けを待つ人がいる！ 青い矢印へ');
  return true;
}
const iceGeo = new THREE.DodecahedronGeometry(1, 0).scale(0.72, 1.12, 0.72).translate(0, 0.95, 0);
const iceMat = new THREE.MeshPhongMaterial({ color: 0x9fdcff, emissive: 0x1c5a86, shininess: 90, transparent: true, opacity: 0.52, flatShading: true, depthWrite: false });
function clearLost() { const L = homes.lost; if (!L) return; scene.remove(L.g, L.cage, L.sign); homes.lost = null; }
function updateLost(dt) {
  const L = homes.lost;
  if (!L) {
    if (!canRescue() || cyc.phase === 'night') return;
    homes.wait -= dt;
    if (homes.wait <= 0 && !spawnLost()) homes.wait = 3;
    return;
  }
  const pos = L.g.position, pp = player.g.position, d = Math.hypot(pp.x - pos.x, pp.z - pos.z);
  if (L.state === 'wait') {
    if (inZone(pos.x, pos.z, 2.5)) { clearLost(); homes.wait = 3; return; } // 敷地が広がって届いたら、別の場所で出し直す
    animPerson(L.p, 0, dt);
    const guard = bears.some(b => b.alive && b.herd === L.herd && Math.hypot(b.g.position.x - pos.x, b.g.position.z - pos.z) < 6);
    // 見張りを倒してそばに立つと、1.2秒で助け出せる
    L.t = !guard && d < 2.4 ? L.t + dt : Math.max(0, L.t - dt);
    L.cage.scale.setScalar(1 - 0.35 * Math.min(1, L.t / 1.2));
    if (L.t < 1.2) return;
    L.state = 'follow'; scene.remove(L.cage); L.sign.material.map = bubbleTex('🏠❗');
    burst(pos.x, 1.1, pos.z, 12, JUNGLE ? 0xb57a48 : 0x9fdcff); puff(pos.x, pos.z, 0.8, 5); sfx('perfect');
    const i = homes.n; toast(`🙌 ${NAMES[i]}を助けた！ 村まで連れて帰ろう`);
    return;
  }
  // ついて来る。はぐれない（遠いほど速く走る）
  const v = d < 1.4 ? 0 : player.speed * (d > 5 ? 1.5 : 1.05);
  if (v) walkTo(L.g, pp.x, pp.z, v, dt, 1.3);
  aroundStove(pos);
  animPerson(L.p, v, dt); L.sign.position.set(pos.x, 2.6, pos.z);
  if (inZone(pos.x, pos.z, -0.4)) joinVillage(pos);
}
export function joinVillage(at) {
  const i = homes.n, role = ROLES[i % ROLES.length], from = at.clone();
  clearLost(); homes.n++; homes.wait = 40;
  addPerson(from); applySkills(); refreshTiles();
  confetti(from.x, from.z); sfx('build');
  const has = housed() > i;
  toast(`${role.icon} ${role.name}の${NAMES[i]}が村に加わった！ ${has ? role.text : houseTileOpen() ? '木で家を建てよう' : '家ができるまで火のそばで待つ'}`);
  save();
}

let smokeT = 0;
export function updateHomes(dt) {
  updateLost(dt);
  updatePeople(dt);
  for (const h of homes.houses) {
    collectCash(h, dt);
    h.mark.visible = h.cash > 0;
    h.window.setTint(0xffffff).tint.multiplyScalar(0.55 + 1.6 * W.nightK);
  }
  smokeT -= dt;
  if (smokeT <= 0 && homes.houses.length) { smokeT = 0.8; const h = homes.houses[Math.floor(Math.random() * homes.houses.length)]; smoke(h.x + 0.6, 2.75, h.z - 0.35, 0.26, W.nightK > 0.5 ? 0x8f9ab5 : 0xe9eef5); }
}
export function homesText() { return done.has(NEED_WOOD) || homes.n ? T(`住民 ${homes.n}/${MAX_PEOPLE}人・家 ${homes.houses.length}/${LOTS.length}軒`) : ''; }

// ---- 保存 ----
export function homesState() { return { n: homes.n, cash: homes.houses.map(h => h.cash) }; }
export function loadHomes(d) {
  if (!d) return; // この機能より前のセーブは0人から
  homes.n = Math.max(0, Math.min(MAX_PEOPLE, d.n | 0));
  for (const c of (d.cash || []).slice(0, LOTS.length)) { addHouse(true); const h = homes.houses[homes.houses.length - 1]; h.cash = c || 0; h.syncCash(); }
  for (let i = 0; i < homes.n; i++) addPerson();
}
