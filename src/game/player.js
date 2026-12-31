// ---------------- 状態 ----------------
import { S, W, inZone } from '../core/state.js';
import { YAW, scene } from '../engine/view.js';
import { bubbleTex, makeBar, makeSprite, setBar } from '../engine/sprites.js';
import { pushOut } from '../engine/physics.js';
import { sfx } from '../engine/audio.js';
import { hideHint, moveInput } from '../engine/input.js';
import { addTrail, animPerson, faceTo, makeAxe, makeGun, makePerson } from '../art/people.js';
import { Stack, fly, groundItems, removeGround, tmpV } from './items.js';
import { burst, footprint } from './fx.js';
import { shoot } from './towers.js';
import { hitTree, trees } from './trees.js';
import { hitOre } from './mine.js';
import { CASH_VAL, atkMul, dmgP, rangeK } from './village.js';
import { syncPlayer } from './hud.js';
import { bears, hitBear } from './enemies.js';
import * as THREE from 'three';
export const player = {
  p: makePerson(0xff7a2a, 0xe8452c, 0xffffff, true), counter: 0, counterHit: false, stepT: 0,
  hp: 40, maxHp: 40, cap: 20, weapon: 'axe', speed: 5.2,
  incoming: 0, cd: 0, vel: new THREE.Vector3(), want: new THREE.Vector3(), hurtT: 0, magnet: 3.2, strike: null,
};
player.g = player.p.g;
player.g.position.set(0, 0, 3);
scene.add(player.g);
player.stack = new Stack(player.g);
player.axe = makeAxe(); player.p.aR.add(player.axe);
addTrail(player.p);
// 足元の水色の輪
const playerRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 28).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x3fe0ff, transparent: true, opacity: 0.8, depthWrite: false, depthTest: false }));
playerRing.renderOrder = 4;
playerRing.position.y = 0.04; player.g.add(playerRing);
player.gun = makeGun(); player.gun.visible = false; player.p.aR.add(player.gun);
player.bar = makeBar(1.1); player.bar.position.y = 2.3; player.g.add(player.bar);
const maxSprite = makeSprite(bubbleTex('MAX', '#ff4d4d', '#fff'), 1.1, 0.55);
maxSprite.visible = false; scene.add(maxSprite);

export function carried() { return S.meat + S.wood + S.cooked + S.gold + player.incoming; }


// ---------------- プレイヤーの更新 ----------------
let attackTargetsTmp = [];
export function updatePlayer(dt) {
  const [ix, iy] = moveInput();
  const mag = Math.min(1, Math.hypot(ix, iy));
  const pos = player.g.position;
  let vx = 0, vz = 0;
  if (mag > 0.08) {
    const n = Math.hypot(ix, iy);
    const sx = ix / n, sy = iy / n, cy = Math.cos(YAW), sn = Math.sin(YAW);
    vx = (sx * cy + sy * sn) * player.speed * mag; vz = (-sx * sn + sy * cy) * player.speed * mag;
  }
  // 走り出しと止まりに少しだけ重さを付ける
  const ease = 1 - Math.exp(-dt * (mag > 0.08 ? 16 : 22));
  player.want.x += (vx - player.want.x) * ease; player.want.z += (vz - player.want.z) * ease;
  vx = player.want.x; vz = player.want.z;
  if (Math.hypot(vx, vz) > 0.05) {
    pos.x += vx * dt; pos.z += vz * dt;
    pushOut(pos, 0.34); // 建物にはめり込まない
    pos.x = Math.max(-40, Math.min(50, pos.x)); pos.z = Math.max(-40, Math.min(30, pos.z));
    faceTo(player.g, vx, vz, dt, 16);
    if (mag > 0.2) hideHint();
    player.stepT += Math.hypot(vx, vz) * dt;
    if (player.stepT > 0.62) { player.stepT = 0; player.side = -(player.side || 1); const r = player.g.rotation.y; footprint(pos.x + Math.cos(r) * 0.13 * player.side, pos.z - Math.sin(r) * 0.13 * player.side, r); }
  }
  player.vel.set(vx, 0, vz);
  // 背中の揺れ（体の向きに合わせて変換）
  const r = player.g.rotation.y, c = Math.cos(r), s = Math.sin(r);
  const lvx = vx * c - vz * s, lvz = vx * s + vz * c;
  player.stack.update(dt, lvx, lvz);
  animPerson(player.p, Math.hypot(vx, vz), dt);

  // 自動攻撃
  player.cd -= dt;
  if (player.cd <= 0) {
    const range = (player.weapon === 'gun' ? 6 : 1.9) * rangeK();
    attackTargetsTmp.length = 0;
    let nearest = null, nd = 1e9;
    for (const b of bears) if (b.alive) {
      const d = Math.hypot(b.g.position.x - pos.x, b.g.position.z - pos.z);
      if (d < range + (b.boss ? 1.4 : 0)) attackTargetsTmp.push(b);
      if (d < nd) { nd = d; nearest = b; }
    }
    if (attackTargetsTmp.length) {
      if (player.weapon === 'gun') {
        player.cd = 0.3 * atkMul(); player.p.swing = 0.12;
        const tgt = attackTargetsTmp.sort((a, b) =>
          Math.hypot(a.g.position.x - pos.x, a.g.position.z - pos.z) - Math.hypot(b.g.position.x - pos.x, b.g.position.z - pos.z))[0];
        faceTo(player.g, tgt.g.position.x - pos.x, tgt.g.position.z - pos.z, 1, 1);
        shoot(new THREE.Vector3(pos.x, 1.1, pos.z), tgt, dmgP(), true);
        if (attackTargetsTmp[1]) shoot(new THREE.Vector3(pos.x, 1.1, pos.z), attackTargetsTmp[1], dmgP(), true);
      } else {
        player.cd = 0.42 * atkMul(); player.p.swing = player.p.swingDur = 0.36;
        if (mag <= 0.08 && nearest) faceTo(player.g, nearest.g.position.x - pos.x, nearest.g.position.z - pos.z, 1, 1);
        // 振り抜いた瞬間に当たる（斧は周りをまとめて）
        player.strike = { t: 0.14, bears: attackTargetsTmp.slice() };
      }
    } else {
      // 白熊がいなければ木を切る
      let hit = false;
      for (const t of trees) if (t.alive && Math.hypot(t.g.position.x - pos.x, t.g.position.z - pos.z) < 1.6) {
        player.cd = 0.42; player.p.swing = player.p.swingDur = 0.36;
        faceTo(player.g, t.g.position.x - pos.x, t.g.position.z - pos.z, 1, 1);
        player.strike = { t: 0.14, tree: t }; hit = true;
        break;
      }
      if (!hit && W.mine) for (const o of W.mine.ores) if (o.alive && Math.hypot(o.g.position.x - pos.x, o.g.position.z - pos.z) < 1.9) {
        player.cd = 0.42; player.p.swing = player.p.swingDur = 0.36;
        faceTo(player.g, o.g.position.x - pos.x, o.g.position.z - pos.z, 1, 1);
        player.strike = { t: 0.14, ore: o };
        break;
      }
    }
  }
  // 斧が当たる瞬間
  if (player.strike) {
    player.strike.t -= dt;
    if (player.strike.t <= 0) {
      const st = player.strike; player.strike = null;
      let any = false;
      if (st.bears) for (const b of st.bears) if (b.alive && Math.hypot(b.g.position.x - pos.x, b.g.position.z - pos.z) < 2.6 * rangeK() + (b.boss ? 1.4 : 0)) { hitBear(b, dmgP(), pos.x, pos.z, true); any = true; }
      if (st.tree) { hitTree(st.tree, 1, true); burst(st.tree.g.position.x, 1.0, st.tree.g.position.z, 5, 0xc8955a); any = true; }
      if (st.ore) { hitOre(st.ore, 1, true); burst(st.ore.g.position.x, 1.0, st.ore.g.position.z, 5, 0xbfc6cf); any = true; }
      if (any) { W.hitStop = 0.05; W.shake = Math.max(W.shake, 0.06); }
    }
  }
  if (player.counterHit) { player.counterHit = false; player.counter = 0; W.shake = Math.max(W.shake, 0.22); W.hitStop = 0.09; sfx('boom'); }
  playerRing.material.color.setHex(player.counter > 0 ? 0xfff27a : 0x3fe0ff); playerRing.scale.setScalar(player.counter > 0 ? 1.35 + Math.sin(W.clock * 18) * 0.12 : 1);
  // 拾う
  let picks = 0;
  for (let i = groundItems.length - 1; i >= 0 && picks < 4; i--) {
    const it = groundItems[i];
    if (!it.alive) break;
    const isCash = it.type === 'cash';
    if (!isCash && carried() >= player.cap) continue;
    const d = Math.hypot(it.m.position.x - pos.x, it.m.position.z - pos.z);
    if (d > player.magnet * rangeK() + (isCash ? 3 : 0) || it.age < 0.3) continue; // 少し宙に浮いてから吸い寄せられる
    picks++;
    const type = it.type;
    const from = it.m.position.clone();
    if (it.claim && it.claim.target === it) it.claim.target = null;
    removeGround(it);
    player.incoming++;
    if (isCash) { player.incoming--; const v = it.val || CASH_VAL; fly('cash', from, (o) => player.stack.topWorld('cash', o), 0.3, () => { S.money += v; syncPlayer(); sfx('coin'); }, 1.6); }
    else fly(type, from, (o) => player.stack.topWorld(type, o), 0.3, () => { player.incoming--; S[type]++; syncPlayer(); sfx('pop'); }, 1.6);
  }
  // 体力（拠点の中では回復）
  if (player.hurtT > 0) player.hurtT -= dt;
  const bearNear = bears.some(b => b.alive && Math.hypot(b.g.position.x - pos.x, b.g.position.z - pos.z) < 6);
  if (!bearNear && (inZone(pos.x, pos.z, 0) || Math.hypot(pos.x, pos.z) < 8)) {
    if (player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + dt * 6);
      setBar(player.bar, player.hp / player.maxHp, 0x55dd55);
    }
  }
  // MAX 表示
  const full = carried() >= player.cap;
  maxSprite.visible = full;
  if (full) {
    player.g.localToWorld(tmpV.set(0, 0.95 + player.stack.height(), -0.5));
    maxSprite.position.copy(tmpV);
  }
}

