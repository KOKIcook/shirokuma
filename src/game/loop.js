// 起動と毎フレームの更新
import { YAW, applyNight, camera, draw, followCamera, probeFrame, quality, renderer, scene } from '../engine/view.js';
import { hideHint, input } from '../engine/input.js';
import { hud, syncPlayer, toast, updateArrow } from './hud.js';
import { DEBUG, META, perk } from '../core/config.js';
import { S, W, inZone, zone } from '../core/state.js';
import { boundsOf, flushParts } from '../engine/parts.js';
import { setBar } from '../engine/sprites.js';
import { physicsCount, pushOut, stepPhysics } from '../engine/physics.js';
import { updateWind } from '../engine/audio.js';
import { updateGroundLook, updateSnow } from '../engine/ground.js';
import { initScenery, stove } from './scenery.js';
import { dropItem, groundItems, updateFlyers, updateGround } from './items.js';
import { smoke, updateParts, updatePops, updatePrints, updateShocks } from './fx.js';
import { fenceBroken, fenceHp } from './fence.js';
import { towers, updateBullets, updateTowers } from './towers.js';
import { trees, updateTrees } from './trees.js';
import { shineCash, shops } from './shops.js';
import { updateWorkers, workers } from './workers.js';
import { belts, updateBelts } from './belts.js';
import { updateSpin } from './spin.js';
import { applySkills, openCards, saleMul, sk, skills, stats } from './village.js';
import { cyc, endNight, startNight, updateDayUI } from './night.js';
import { quest, startQuest, updateQuest } from './quest.js';
import { canMove, moveVillage, openPerks } from './move.js';
import { ENDLESS_SPOTS, TILE_DEFS, completeTile, craft, done, refreshTiles, tileDef, tileVisible, tiles, updateTiles } from './tiles.js';
import { load, save } from './save.js';
import { player, updatePlayer } from './player.js';
import { combo, updateCombo, updateFloats, updateWarns } from './combat.js';
import { bears, damageStove, herds, hitBear, spawnBear, spawnHerd, startRaid, stoveState, updateBears, updateRaids, updateSnowballs } from './enemies.js';
import { homes, joinVillage, spawnLost, updateHomes } from './homes.js';
import * as THREE from 'three';
let fpsT = 0, fpsN = 0, workMs = 0;
const fpsEl = DEBUG ? Object.assign(document.createElement('div'), { id: 'fps' }) : null;
if (fpsEl) document.body.appendChild(fpsEl);

function init() {
  initScenery();
  const loaded = load();
  if (!loaded) toast('白熊を倒して肉を集めよう！'); else hideHint();
  if (DEBUG) { S.money += 2000; S.meat += 30; S.wood += 150; }
  applySkills(); updateDayUI(); startQuest(true);
  if (cyc.card) openCards();
  else if (W.movedIn) openPerks();
  syncPlayer();
  refreshTiles(false);
  // 最初から画面に群れが見えるように、北と東の近くに置く
  for (const [hx, hz, n] of [[0, -9.5, 6], [9, 1, 5]]) {
    if (inZone(hx, hz, 2.5)) continue;
    const herd = { tx: hx, tz: hz, wait: 2 + Math.random() * 2 };
    herds.push(herd);
    for (let i = 0; i < n; i++) spawnBear(herd, hx, hz);
  }
  while (bears.length < W.bearTarget) spawnHerd(6 + Math.floor(Math.random() * 5), false);
  setBar(player.bar, player.hp / player.maxHp, 0x55dd55);
  pushOut(player.g.position, 0.34);
  updateGroundLook(0, true); applyNight(0, 1);
  followCamera(player.g.position, player.vel, 0, true);
}

const fire = stove.getObjectByName('fire');
let smokeT = 0, last = performance.now();
function render(dt) { flushParts(); draw(dt); }
// ゲームを dt 秒だけ進める
function step(dt) {
  W.clock += dt;
  updatePlayer(dt);
  updateBears(dt);
  updateRaids(dt);
  updateTowers(dt);
  updateBullets(dt);
  updateTrees(dt);
  updateWorkers(dt * (1 + 0.15 * sk('crew') + 0.1 * perk('crew')));
  for (const s of Object.values(shops)) s.update(dt);
  if (W.grill) W.grill.update(dt);
  if (W.mine) W.mine.update(dt);
  if (W.hopper) W.hopper.update(dt);
  updateBelts(dt);
  updateSpin(dt);
  updateHomes(dt);
  shineCash();
  updateSnowballs(dt);
  updateWarns(dt); updateCombo(dt); updateFloats(dt);
  updateQuest(dt);
  updateTiles(dt);
  stepPhysics(dt, player.g.position);
  updateGround(dt);
  updateFlyers(dt);
  updatePops(dt); updateParts(dt); updateShocks(dt); updatePrints(dt);
  updateGroundLook(dt);
  // 炎と煙
  const fl = 1 + Math.sin(W.clock * 9) * 0.08 + Math.sin(W.clock * 23) * 0.05;
  fire.scale.set(fl, fl * (1 + Math.sin(W.clock * 13) * 0.1), fl); fire.rotation.y = W.clock * 1.5;
  applyNight(W.nightK, fl);
  smokeT -= dt; if (smokeT <= 0) { smokeT = 0.38; const k = stove.scale.x; smoke(-0.95 * k, 3.6 * k, -0.75 * k, 0.42 * k, W.nightK > 0.5 ? 0x8f9ab5 : 0xe9eef5); }
  for (const t of tiles.values()) {
    const owned = t.def.cur === 'money' ? S.money : S[t.def.cur];
    t.mesh.material.opacity = owned > 0 ? 0.88 + Math.sin(W.clock * 6) * 0.12 : 0.75;
  }
  W.saveT += dt;
  if (W.saveT > 3) { W.saveT = 0; save(); }
}
function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last, rdt = Math.min(0.05, Math.max(0, ms / 1000));
  last = now;
  probeFrame(ms);
  const t0 = performance.now();
  if (!W.paused) { // 選んでいる間は止まる
    // ヒットストップ：当たった瞬間だけ時間をほぼ止める
    const dt = W.hitStop > 0 ? rdt * 0.12 : rdt;
    if (W.hitStop > 0) W.hitStop -= rdt;
    step(dt);
    followCamera(player.g.position, player.vel, rdt, false, 1 + 0.06 * W.nightK + (bears.some(b => b.boss && b.alive) ? 0.08 : 0));
    updateArrow(); updateWind();
  }
  updateSnow(rdt, renderer.domElement.height);
  render(rdt);
  workMs += performance.now() - t0;
  if (fpsEl) {
    fpsT += ms / 1000; fpsN++;
    if (fpsT > 0.5) { fpsEl.textContent = `${Math.round(fpsN / fpsT)}fps ${(workMs / fpsN).toFixed(1)}ms 描画${renderer.info.render.calls} 敵${bears.length} 荷物${groundItems.length} 物理${physicsCount()} ${quality.level}`; fpsT = fpsN = workMs = 0; }
  }
}
export function start() {
  init();
  render(0);
  document.getElementById('loading').classList.add('done');
  setTimeout(() => document.getElementById('loading').remove(), 500);
  last = performance.now();
  requestAnimationFrame(frame);
}

// 自動テストから使う入口
window.__game = { homes, joinVillage, spawnLost, W, THREE, scene, camera, renderer, quality, ENDLESS_SPOTS, TILE_DEFS, tileDef, cyc, skills, stats, quest, META, combo, startNight, endNight, openCards, openPerks, moveVillage, canMove, saleMul, save, belts, towers, fenceHp, fenceBroken, trees, zone, craft, spawnBear, hitBear, herds, startRaid, stoveState, damageStove, S, player, bears, done, tiles, shops, workers, completeTile, tileVisible, hud, input, YAW, follow: (dt) => followCamera(player.g.position, player.vel, dt, false, 1), groundItems, dropItem, boundsOf, step, stove, render };
