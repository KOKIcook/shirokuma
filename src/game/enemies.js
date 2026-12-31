// 敵：群れ、襲撃、ボス、雪だるま、イエティ
import { REST, WIND, cancelStrike, combo, comboHit, comboKill, comboMeat, meltable, paint, rareDrop, resolveDamage, slowOf, startStrike, updateLair, updateStatus, updateStrike, warnCircle } from './combat.js';
import { shops } from './shops.js';
import { JUNGLE, TH } from '../core/config.js';
import { STOVE_R, W, inZone, zone } from '../core/state.js';
import { scene } from '../engine/view.js';
import { Part } from '../engine/parts.js';
import { setBar } from '../engine/sprites.js';
import { dropBox, endBody } from '../engine/physics.js';
import { sfx } from '../engine/audio.js';
import { faceTo } from '../art/people.js';
import { makeBear, makeCrown, makeMonster } from '../art/beasts.js';
import { stove, stoveBar } from './scenery.js';
import { dropItem } from './items.js';
import { burst, confetti, puff, shockwave } from './fx.js';
import { damageFence, fenceBlock, updateFences } from './fence.js';
import { bearLegs, onBearKilled, sk, trait } from './village.js';
import { comeback, cyc, endNight, updateCycle } from './night.js';
import { done } from './tiles.js';
import { toast } from './hud.js';
import { player } from './player.js';
import * as THREE from 'three';
export const bears = [];
const MONSTER = {
  wolf: { hp: 2, spd: 1.7, sight: 9, atkCd: 1.0, dmg: 1, r: 0.6, drop: 2, dropType: 'meat', wander: 1.9, legRate: 16 },
  walrus: { hp: 10, spd: 0.5, sight: 3, atkCd: 2.0, dmg: 2, r: 1.1, drop: 9, dropType: 'meat', wander: 0.7, legRate: 6 },
  snowman: { hp: 4, spd: 0.5, sight: 0, r: 0.7, drop: 5, dropType: 'cash' },
  yeti: { hp: 70, spd: 0.6, sight: 7, atkCd: 1.4, dmg: 4, r: 1.8, drop: 30, dropType: 'meat', boss: true, legRate: 7 },
};
// 白熊は群れで出る（広告と同じく、画面に何頭もかたまっている）
export const herds = [];
export function herdSpot(near) {
  let x = 0, z = 0;
  for (let tries = 0; tries < 40; tries++) {
    const a = Math.random() * Math.PI * 2;
    const cx = (zone.minX + zone.maxX) / 2, cz = (zone.minZ + zone.maxZ) / 2;
    const half = Math.max(zone.maxX - zone.minX, zone.maxZ - zone.minZ) / 2;
    const r = half + (near ? 2.5 : 3.5) + Math.random() * (near ? 4 : 10);
    x = cx + Math.cos(a) * r; z = cz + Math.sin(a) * r;
    if (inZone(x, z, 2.5)) continue;
    if (!near && Math.hypot(x - player.g.position.x, z - player.g.position.z) < 8) continue;
    break;
  }
  return [x, z];
}
export function spawnHerd(n, near) {
  const [hx, hz] = herdSpot(near);
  const herd = { tx: hx, tz: hz, wait: 1 + Math.random() * 2 };
  herds.push(herd);
  const kind = pickKind();
  const cnt = kind === 'wolf' ? 5 + Math.floor(Math.random() * 3) : kind === 'walrus' ? 3 : kind === 'snowman' ? 4 : n;
  for (let i = 0; i < cnt; i++) spawnBear(herd, hx, hz, false, kind);
}
export function spawnBear(herd, hx, hz, boss = false, kind = 'bear') {
  const ox = boss ? 0 : (Math.random() - 0.5) * 3.2, oz = boss ? 0 : (Math.random() - 0.5) * 3.2;
  const b = kind === 'bear' ? makeBear() : makeMonster(kind);
  b.g.position.set(hx + ox, 0, hz + oz);
  b.g.rotation.y = Math.random() * 6;
  Object.assign(b, { squash: 0, baseS: b.g.scale.x, hp: TH.bearHp, maxHp: TH.bearHp, alive: true, state: 'wander', herd, ox, oz, cd: Math.random(), flash: 0, dieT: 0, phase: Math.random() * 6, boss, r: 0.75, spinCd: 0, kind });
  // 色は敵ごとに1つ持ち、体と脚で共有する
  b.tone = new THREE.Color(1, 1, 1); b.col = new THREE.Color(1, 1, 1); b.burn = b.chill = 0;
  b.m.tint = b.col; for (const l of b.legs) if (l.isPart) l.tint = b.col;
  if (kind !== 'bear') {
    Object.assign(b, MONSTER[kind]); b.maxHp = b.hp;
    if (kind === 'snowman') b.custom = snowmanAI;
    if (kind === 'yeti') b.custom = yetiAI;
  }
  if (boss) {
    // ボス：大きく、王冠つき、体力40
    b.g.scale.setScalar(2.5); b.baseS = 2.5;
    b.hp = b.maxHp = 40; b.r = 1.7;
    const crown = makeCrown();
    crown.position.set(0, 1.5, 0.82);
    b.g.add(crown);
  }
  b.hp = b.maxHp = Math.round(b.hp * (1 + 0.25 * (W.village - 1)));
  scene.add(b.g);
  bears.push(b);
  return b;
}
function updateHerds(dt) {
  for (let i = herds.length - 1; i >= 0; i--) {
    const h = herds[i];
    if (!bears.some(b => b.alive && b.herd === h)) { herds.splice(i, 1); continue; }
    if (h.raid || h.lair) continue;
    h.wait -= dt;
    if (h.wait <= 0) {
      h.wait = 3 + Math.random() * 3;
      for (let t = 0; t < 10; t++) {
        const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 5;
        const nx = h.tx + Math.cos(a) * r, nz = h.tz + Math.sin(a) * r;
        if (!inZone(nx, nz, 2.5) && Math.hypot(nx - zoneCenterX(), nz - zoneCenterZ()) < 34) { h.tx = nx; h.tz = nz; break; }
      }
    }
  }
}
// ---- 襲撃：群れが本丸へ攻めてくる ----
export const stoveState = { hp: 100, max: 100, flash: 0 };
export function startRaid(n = 6, opt = {}) {
  // 画面で見えるよう、南・東・西から来る（北から来るとストーブの陰になる）
  const a = (-0.15 + Math.random() * 1.3) * Math.PI;
  const half = Math.max(zone.maxX - zone.minX, zone.maxZ - zone.minZ) / 2;
  const r = half + 6;
  const hx = zoneCenterX() + Math.cos(a) * r, hz = Math.max(zone.maxZ + 5, zoneCenterZ() + Math.sin(a) * r * 0.8) * (Math.sin(a) > 0.2 ? 1 : 0) + (Math.sin(a) > 0.2 ? 0 : zoneCenterZ() + Math.sin(a) * r);
  const herd = { tx: hx, tz: hz, wait: 999, raid: true };
  herds.push(herd);
  for (let i = 0; i < n; i++) { const b = spawnBear(herd, hx, hz, false, done.size >= 6 && i % 4 === 3 ? 'wolf' : done.size >= 14 && i % 8 === 6 ? 'walrus' : 'bear'); b.raid = true; b.state = 'raid'; }
  if (done.size >= 10) for (let i = 0; i < 2; i++) { const b = spawnBear(herd, hx, hz, false, 'snowman'); b.raid = true; b.state = 'raid'; }
  if (opt.boss) { const b = opt.boss === 'yeti' ? spawnBear(herd, hx, hz, false, 'yeti') : spawnBear(herd, hx, hz, true); b.raid = true; b.state = 'raid'; }
  // 夜が進むほど固くなる
  const nn = Math.min(cyc.night, 30), k = 1 + 0.1 * nn + 0.04 * nn * nn;
  const help = opt.scout ? 1 : comeback();
  for (const b of bears) if (b.herd === herd) { b.hp = b.maxHp = Math.max(1, Math.round(b.hp * k * help * (opt.hard || 1))); b.night = !opt.scout && cyc.phase === 'night'; }
  toast(opt.boss === 'yeti' ? '❄️ イエティが攻めてくる！' : opt.boss ? '👑 ボス白熊が攻めてくる！' : opt.scout ? `⚠️ 白熊${n}頭が様子を見に来た` : `⚠️ 白熊${n}頭が本丸に攻めてくる！`);
  sfx('hurt');
  W.raidAlert = { x: hx, z: hz, t: 6 };
}
export function damageStove(n, b) {
  stoveState.hp -= n; stoveState.flash = 0.12;
  sfx('hit'); W.shake = Math.max(W.shake, 0.06);
  setBar(stoveBar, Math.max(0, stoveState.hp / stoveState.max), 0xffa53a);
  if (stoveState.hp <= 0) {
    stoveState.hp = stoveState.max;
    setBar(stoveBar, 1);
    let lost = 0;
    for (const sh of Object.values(shops)) {
      const take = Math.floor(sh.stock / 2), takeC = Math.floor(sh.cash / 2);
      sh.stock -= take; sh.cash -= takeC; lost += takeC;
      sh.syncStock(); sh.syncCash();
      for (let k = 0; k < Math.min(take, 12); k++) {
        const a = Math.random() * 6.28;
        dropItem(sh.item, b.g.position.x, 1, b.g.position.z, Math.cos(a) * 3, 6, Math.sin(a) * 3);
      }
    }
    toast(lost > 0 ? `💥 ストーブが荒らされた！ 売り場のお金が${lost}取られた` : '💥 ストーブが荒らされた！');
    W.shake = 0.3;
    if (cyc.phase === 'night') endNight(false);
  }
}
export function updateRaids(dt) {
  if (W.calm > 0) W.calm -= dt;
  updateLair(dt);
  updateCycle(dt);
  if (stoveState.flash > 0) stoveState.flash -= dt;
  const raiding = bears.some(b => b.alive && b.raid);
  updateFences(dt, raiding);
  if (!raiding && stoveState.hp < stoveState.max) {
    stoveState.hp = Math.min(stoveState.max, stoveState.hp + dt * 8);
    setBar(stoveBar, stoveState.hp / stoveState.max, 0xffa53a);
  }
  if (W.raidAlert) W.raidAlert.t -= dt;
}
export function zoneCenterX() { return (zone.minX + zone.maxX) / 2; }
export function zoneCenterZ() { return (zone.minZ + zone.maxZ) / 2; }
export function hitBear(b, dmg, fromX, fromZ, byPlayer = false, how = 'hit') {
  if (!b.alive) return;
  const quiet = how === 'burn' || how === 'melt';
  if (!quiet) { dmg = resolveDamage(b, dmg, byPlayer, how); if (byPlayer) comboHit(b); }
  b.hp -= dmg; b.flash = 0.16; b.squash = 0.14;
  if (!quiet) burst(b.g.position.x, (b.boss ? 2.2 : 1.0), b.g.position.z, b.boss ? 10 : dmg >= 5 ? 9 : 5, meltable(b) ? 0xffffff : 0xff5a5f);
  setBar(b.bar, Math.max(0, b.hp / b.maxHp), 0xff4444);
  sfx('hit');
  if (b.hp <= 0) {
    b.alive = false; b.dieT = b.boss ? 1.8 : 1.2; b.bar.visible = false; cancelStrike(b);
    // 叩かれた向きへ転がって倒れる
    const kx = b.g.position.x - fromX, kz = b.g.position.z - fromZ, kd = Math.hypot(kx, kz) || 1, sc = b.baseS, big = b.boss ? 0.45 : 1;
    b.body = dropBox(b.g, 0.42 * sc, 0.45 * sc, 0.62 * sc, { x: kx / kd * 5.5 * big, y: 5.5 * big + 1, z: kz / kd * 5.5 * big }, { x: kz / kd * 6 * big, y: (Math.random() - 0.5) * 4, z: -kx / kd * 6 * big }, { corpse: true, lift: 0.75 * sc });
    if (byPlayer) { comboKill(b); if (!b.boss && !b.raid) rareDrop(b); }
    const n = (b.drop != null ? b.drop : b.boss ? 24 : 3 + (Math.random() < 0.5 ? 1 : 0)) + (b.dropType === 'cash' ? 0 : sk('meat') + (byPlayer ? comboMeat() : 0));
    if (b.boss) { toast(b.kind === 'yeti' ? '❄️ イエティを倒した！ 肉とお金どっさり！' : '👑 ボス白熊を倒した！ 肉どっさり！'); confetti(b.g.position.x, b.g.position.z); W.shake = 0.4; sfx('build'); }
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (b.boss ? 2.5 : 1.5) + Math.random() * 2;
      const it = dropItem(b.dropType === 'cash' ? 'cash' : 'meat', b.g.position.x, b.boss ? 2.6 : 1.3, b.g.position.z, Math.cos(a) * s * 0.7, 7 + Math.random() * 3, Math.sin(a) * s * 0.7);
      if (b.dropType === 'cash') it.val = 15;
    }
    W.shake = Math.max(W.shake, 0.12);
    if (b.night) cyc.killed++;
    onBearKilled(b);
  } else if (!b.boss && !quiet) {
    // ノックバック
    const dx = b.g.position.x - fromX, dz = b.g.position.z - fromZ, d = Math.hypot(dx, dz) || 1;
    const kb = 0.25;
    tryMoveBear(b, dx / d * kb, dz / d * kb);
  }
}
function tryMoveBear(b, dx, dz) {
  const nx = b.g.position.x + dx, nz = b.g.position.z + dz;
  if (!b.raid && inZone(nx, nz, 0.9)) return false;
  if (b.raid) { const fs = fenceBlock(b.g.position.x, b.g.position.z, nx, nz); if (fs) { b.atFence = fs; return false; } }
  if (Math.hypot(nx, nz) < STOVE_R * stove.scale.x + 0.9 + (b.boss ? 1 : 0)) return false;
  b.g.position.x = nx; b.g.position.z = nz;
  return true;
}
export function updateBears(dt) {
  const px = player.g.position.x, pz = player.g.position.z;
  const playerOut = !inZone(px, pz, 0.3);
  for (let i = bears.length - 1; i >= 0; i--) {
    const b = bears[i];
    if (b.flash > 0) b.flash -= dt;
    if (b.alive) { updateStatus(b, dt); }
    paint(b);
    if (!b.alive) {
      b.dieT -= dt;
      if (b.dieT < 0.3) b.g.scale.setScalar(Math.max(0.01, b.baseS * b.dieT / 0.3));
      if (b.dieT <= 0) { if (b.g.visible) puff(b.g.position.x, b.g.position.z, 0.6, 4); if (b.body) endBody(b.body); scene.remove(b.g); bears.splice(i, 1); }
      continue;
    }
    if (b.custom && b.custom(b, dt)) continue;
    const dx = px - b.g.position.x, dz = pz - b.g.position.z, d = Math.hypot(dx, dz);
    const spd = (b.spd || (b.boss ? 0.75 : 1)) * slowOf(b), reachP = b.boss ? 2.8 : b.kind === 'walrus' ? 1.8 : b.elite ? 1.7 : 1.35;
    b.atFence = null;
    if (updateStrike(b, dt, d, reachP)) continue;
    if (b.raid) b.state = d < 7 ? 'chase' : 'raid';
    else if (playerOut && (W.calm <= 0 || b.elite) && d < (b.sight === undefined ? 6 : b.sight)) b.state = 'chase';
    else if (b.state === 'chase' && (d > 10 || !playerOut || W.calm > 0)) { b.state = 'wander'; b.herd.tx = b.g.position.x - b.ox; b.herd.tz = b.g.position.z - b.oz; }
    let moving = false;
    if (b.state === 'chase') {
      if (d > reachP) {
        moving = tryMoveBear(b, dx / d * 2.6 * spd * dt, dz / d * 2.6 * spd * dt);
        if (!moving && b.raid) moving = tryMoveBear(b, -dz / d * 2.6 * spd * dt, dx / d * 2.6 * spd * dt);
        faceTo(b.g, dx, dz, dt, 8);
      } else {
        faceTo(b.g, dx, dz, dt, 8);
        b.cd -= dt;
        if (b.cd <= 0 && (b.boss || bears.filter(o => o.atk && o.atk.phase === 'wind').length < 3)) { // 予告が読めるように、同時に構えるのは3頭まで
          b.cd = Math.max(0.2, (b.atkCd || 1.6) - (WIND[b.kind] || 0.6) - (REST[b.kind] || 0.8)); startStrike(b, reachP);
        }
      }
    } else if (b.state === 'raid') {
      // 本丸（ストーブ）を襲う
      const sx = -b.g.position.x, sz = -b.g.position.z, sd = Math.hypot(sx, sz);
      const reach = STOVE_R * stove.scale.x + (b.boss ? 2.6 : 1.3);
      if (sd > reach) {
        moving = tryMoveBear(b, sx / sd * 2.2 * spd * dt, sz / sd * 2.2 * spd * dt);
        if (!moving && !b.atFence) moving = tryMoveBear(b, -sz / sd * 2.2 * spd * dt, sx / sd * 2.2 * spd * dt); // 回り込む
        faceTo(b.g, sx, sz, dt, 6);
      } else {
        faceTo(b.g, sx, sz, dt, 8);
        b.cd -= dt;
        if (b.cd <= 0) { b.cd = 1.6; damageStove(b.boss ? 6 : 2, b); }
      }
    } else {
      const tx = b.herd.tx + b.ox - b.g.position.x, tz = b.herd.tz + b.oz - b.g.position.z, td = Math.hypot(tx, tz);
      if (td > 0.3) {
        moving = tryMoveBear(b, tx / td * (b.wander || 1.3) * dt, tz / td * (b.wander || 1.3) * dt);
        faceTo(b.g, tx, tz, dt, 5);
      }
    }
    // 柵に止められたら柵を叩く
    if (b.atFence && !moving) {
      b.cd -= dt;
      b.g.position.y = Math.max(0, Math.sin(Math.max(0, b.cd - 0.9) * 10) * 0.25);
      if (b.cd <= 0) { b.cd = 1.2; damageFence(b.atFence, b.boss ? 10 : 2); }
    } else if (b.g.position.y > 0) b.g.position.y = 0;
    // 叩かれたら一瞬つぶれる・歩くと左右に揺れる
    if (b.squash > 0) {
      b.squash -= dt; const q = Math.max(0, b.squash) / 0.14;
      b.g.scale.set(b.baseS * (1 + 0.12 * q), b.baseS * (1 - 0.18 * q), b.baseS * (1 + 0.12 * q));
    }
    b.g.rotation.z = moving ? Math.sin(b.phase) * 0.08 : b.g.rotation.z * 0.8;
    // 歩きの脚
    b.phase += dt * (moving ? (b.legRate || 10) : 0);
    const s = moving ? Math.sin(b.phase) * 0.5 : 0;
    b.legs[0].rotation.x = s; b.legs[3].rotation.x = s; b.legs[1].rotation.x = -s; b.legs[2].rotation.x = -s;
  }
  // 白熊同士が重ならないように
  for (let i = 0; i < bears.length; i++) for (let j = i + 1; j < bears.length; j++) {
    const A = bears[i], C = bears[j];
    const a = A.g.position, c = C.g.position;
    const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz), want = (A.r + C.r) * 1.0;
    if (d > 0 && d < want) {
      const push = (want - d) * 0.5;
      tryMoveBear(A, -dx / d * push, -dz / d * push);
      tryMoveBear(C, dx / d * push, dz / d * push);
    }
  }
  // 自分の上には乗らせない（自分が群れに隠れないように）
  for (const b of bears) if (b.alive) {
    const dx = b.g.position.x - px, dz = b.g.position.z - pz, d = Math.hypot(dx, dz), want = b.r + 0.55;
    if (d > 0.01 && d < want) tryMoveBear(b, dx / d * (want - d), dz / d * (want - d));
  }
  // 補充
  W.spawnTimer -= dt;
  const living = bears.filter(b => b.alive).length;
  if (W.calm <= 0 && living <= (cyc.phase === 'night' ? 20 : W.bearTarget) - 5 && W.spawnTimer <= 0) { spawnHerd(6 + Math.floor(Math.random() * 5), false); W.spawnTimer = 1; }
  updateHerds(dt);
}
function respawnPlayer(by) {
  const left = by && by.boss && by.alive ? Math.max(1, Math.ceil(by.hp / by.maxHp * 100)) : 0;
  player.hp = player.maxHp;
  setBar(player.bar, 1);
  player.g.position.set(0, 0, 3);
  for (const b of bears) if (!b.raid) cancelStrike(b);
  toast(left ? `ストーブで温まって復活！ ボスの体力はあと${left}%` : 'ストーブで温まって復活！');
}
function pickKind() {
  const r = Math.random(), d = done.size;
  if (d >= 3 && r < (trait().id === 'wolf' ? 0.6 : 0.22)) return 'wolf';
  if (d >= 6 && r < 0.36) return 'walrus';
  if (d >= 10 && r < 0.5) return 'snowman';
  return 'bear';
}
export function hurtPlayer(n, by) {
  combo.t = Math.min(combo.t, 0.6); puff(player.g.position.x, player.g.position.z, 0.4, 3);
  player.hp -= n; player.hurtT = 0.15; sfx('hurt');
  setBar(player.bar, Math.max(0, player.hp / player.maxHp), 0x55dd55);
  if (player.hp <= 0) respawnPlayer(by);
}
// 雪だるま：近づくと雪玉を投げてくる。襲撃のときはストーブを狙う
const snowballs = [];
const snowballGeo = new THREE.SphereGeometry(0.2, 8, 6);
function snowmanAI(b, dt) {
  const bp = b.g.position, pp = player.g.position;
  b.throwT = (b.throwT === undefined ? 1.5 : b.throwT) - dt;
  let tx = 0, tz = 0, target = null, moving = false;
  if (b.raid) {
    const sd = Math.hypot(bp.x, bp.z);
    if (sd > 9) {
      moving = tryMoveBear(b, -bp.x / sd * 1.4 * dt, -bp.z / sd * 1.4 * dt);
      faceTo(b.g, -bp.x, -bp.z, dt, 6);
    }
    if (!moving) target = 'stove';
  } else {
    const d = Math.hypot(pp.x - bp.x, pp.z - bp.z);
    if (d < 10 && !inZone(pp.x, pp.z, 0.3)) { tx = pp.x; tz = pp.z; target = 'player'; }
  }
  if (target) {
    faceTo(b.g, tx - bp.x, tz - bp.z, dt, 8);
    if (b.throwT <= 0) {
      b.throwT = 2.2;
      const from = new THREE.Vector3(bp.x, 1.9, bp.z), d = Math.hypot(tx - bp.x, tz - bp.z);
      const sm = new Part(snowballGeo).setTint(JUNGLE ? 0x6b4423 : 0xffffff); if (target === 'player') warnCircle(tx, tz, 1.4, 0.45 + d * 0.05); sm.position.copy(from); scene.add(sm);
      snowballs.push({ m: sm, from, tx, tz, t: 0, dur: 0.45 + d * 0.05, arc: 1.5 + d * 0.15, target, b });
      b.legs[0].rotation.x = -1.6; b.squash = 0.1;
    }
  }
  b.legs[0].rotation.x *= 0.9;
  bearLegs(b, moving, dt, 6);
  return true;
}
export function updateSnowballs(dt) {
  for (let i = snowballs.length - 1; i >= 0; i--) {
    const s = snowballs[i]; s.t += dt; const k = Math.min(1, s.t / s.dur);
    s.m.position.set(s.from.x + (s.tx - s.from.x) * k, s.from.y * (1 - k) + 0.3 * k + s.arc * 4 * k * (1 - k), s.from.z + (s.tz - s.from.z) * k);
    if (k >= 1) {
      scene.remove(s.m); snowballs.splice(i, 1);
      burst(s.tx, 0.5, s.tz, 6, JUNGLE ? 0x8a5a33 : 0xffffff); puff(s.tx, s.tz, 0.6, 4);
      if (s.target === 'stove') damageStove(2, s.b);
      else if (Math.hypot(player.g.position.x - s.tx, player.g.position.z - s.tz) < 1.4) { hurtPlayer(1); W.shake = Math.max(W.shake, 0.08); }
    }
  }
}
// イエティ：近くを踏みつけて衝撃波
function yetiAI(b, dt) {
  if (b.stompWind) { b.stompWind -= dt; b.g.position.y = Math.max(0, Math.sin((0.8 - b.stompWind) / 0.8 * Math.PI)) * 0.9; }
  b.stompT = (b.stompT === undefined ? 2 : b.stompT) - dt;
  const bp = b.g.position, pp = player.g.position, d = Math.hypot(pp.x - bp.x, pp.z - bp.z);
  if (b.stompT <= 0 && d < 4.5 && !b.stompWind && !b.atk) { b.stompWind = 0.8; warnCircle(bp.x, bp.z, 4.2, 0.8); sfx('growl'); return true; }
  if (b.stompWind > 0) return true;
  if (b.stompWind < 0) { // 着地
    b.stompWind = 0; bp.y = 0; b.stompT = 3.6; b.squash = 0.14; b.atk = { phase: 'rest', t: 0, dur: 1.1 };
    shockwave(bp.x, bp.z, 4.5, 0xbfe8ff); puff(bp.x, bp.z, 2, 10); W.shake = Math.max(W.shake, 0.35); sfx('boom');
    if (d < 4.2) hurtPlayer(4, b);
  }
  return false; // 移動はふつうの襲撃と同じ
}
