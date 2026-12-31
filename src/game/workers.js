// ---------------- 作業員 ----------------
import { shops } from './shops.js';
import { W } from '../core/state.js';
import { scene } from '../engine/view.js';
import { sfx } from '../engine/audio.js';
import { addTrail, animPerson, faceTo, makeAxe, makePerson, walkTo } from '../art/people.js';
import { Stack, dropItem, fly, groundItems, removeGround } from './items.js';
import { pop } from './fx.js';
import { hitTree, trees } from './trees.js';
import { updateServer } from './grill.js';
import { updateMiner } from './mine.js';
import { craft } from './tiles.js';
import { bears, hitBear } from './enemies.js';
import * as THREE from 'three';
export const workers = [];
const WORKER_COLOR = { carrier: 0x2f6fb5, hunter: 0x51606f, lumberjack: 0x3f8f5a, cashier: 0xf2b134, server: 0xe67e22, miner: 0x8c6d3f };
export function placeCashier(w) {
  const s = shops.meat && !shops.meat.closed ? shops.meat : shops.cooked;
  if (!s) return;
  w.g.position.set(s.x - 1.5, 0, s.z - 0.8);
  s.fast = true;
}
export function addWorker(kind, instant) {
  const p = makePerson(WORKER_COLOR[kind], 0x1f3550, 0xffffff);
  const w = { kind, p, g: p.g, carry: { meat: 0, wood: 0, cooked: 0, gold: 0 }, target: null, cd: 0, t: 0 };
  w.stack = new Stack(p.g, 0.75, -0.45);
  if (kind === 'hunter' || kind === 'lumberjack' || kind === 'miner') { const axe = makeAxe(); p.aR.add(axe); addTrail(p); }
  if (kind === 'cashier') {
    placeCashier(w);
  } else if (kind === 'miner') p.g.position.set(6, 0, -11);
  else p.g.position.set(1.5, 0, 2.5);
  scene.add(p.g);
  if (!instant) pop(p.g);
  workers.push(w);
}
export function updateWorkers(dtAll) {
  for (const w of workers) {
    const dt = dtAll * Math.min(3, 1 + 0.2 * (craft[w.kind] || 0));
    const pos = w.g.position;
    let speed = 0;
    if (w.kind === 'cashier') { faceTo(w.g, 1, 0.3, dt); animPerson(w.p, 0, dt); continue; }
    if (w.kind === 'carrier') {
      const shop = shops.meat;
      const total = w.carry.meat;
      const CAP = W.carrierLv ? 30 : 15, SPD = W.carrierLv ? 5.8 : 4.6, VAC = W.carrierLv ? 2.8 : 1.6;
      if (w.target && (!w.target.alive || w.target.claim !== w)) w.target = null;
      // 近くの肉はまとめて吸い寄せる
      if (total < CAP && !w.delivering) {
        let n = 0;
        for (let j = groundItems.length - 1; j >= 0 && n < 2; j--) {
          const it = groundItems[j];
          if (it.type !== 'meat' || !it.settled || (it.claim && it.claim !== w)) continue;
          if (Math.hypot(it.m.position.x - pos.x, it.m.position.z - pos.z) > VAC) continue;
          if (w.target === it) w.target = null;
          const from = it.m.position.clone(); removeGround(it); n++;
          w.coming = (w.coming || 0) + 1;
          fly('meat', from, (o) => w.stack.topWorld('meat', o), 0.22, () => { w.coming--; w.carry.meat++; w.stack.sync(w.carry); }, 1.0);
        }
      }
      if (total < CAP && !w.delivering) {
        if (!w.target) {
          let best = null, bd = 1e9;
          for (const it of groundItems) if (it.type === 'meat' && it.settled && !it.claim) {
            const d = Math.hypot(it.m.position.x - pos.x, it.m.position.z - pos.z);
            if (d < bd) { bd = d; best = it; }
          }
          if (best) { best.claim = w; w.target = best; }
        }
      }
      if (!w.target && total > 0 && total < CAP && !w.delivering && !groundItems.some(it => it.type === 'meat' && it.settled && !it.claim)) w.delivering = true;
      if (w.target && total < CAP && !w.delivering) {
        const left = walkTo(w.g, w.target.m.position.x, w.target.m.position.z, SPD, dt, 0.4);
        speed = SPD;
        if (left <= 0.45) { removeGround(w.target); w.target = null; w.carry.meat++; w.stack.sync(w.carry); sfx('pop'); }
      } else if (total > 0 && shop) {
        if (!w.delivering) w.dest = W.hopper ? W.hopper : (W.grill && shops.cooked) ? W.grill : shop; // 回収所があればそこへ
        w.delivering = true;
        const dshop = w.dest || shop;
        const left = walkTo(w.g, dshop.drop.x - 0.5, dshop.drop.z, SPD, dt, 0.1);
        speed = left > 0.1 ? SPD : 0;
        if (left <= 0.15) {
          w.cd -= dt;
          if (w.cd <= 0) {
            w.cd = 0.06;
            const from = w.stack.topWorld('meat');
            w.carry.meat--; w.stack.sync(w.carry);
            (w.dest || shop).receive(from);
            if (w.carry.meat <= 0) w.delivering = false;
          }
        }
      } else {
        w.delivering = false;
        if (shop) { const k = workers.filter(o => o.kind === 'carrier').indexOf(w); const l = walkTo(w.g, shop.drop.x - 1.5 - (k % 5) * 0.85, shop.drop.z - 1.5 + Math.floor(k / 5) * 0.85, 3, dt, 0.1); speed = l > 0.1 ? 3 : 0; }
      }
    } else if (w.kind === 'server') {
      speed = updateServer(w, dt);
    } else if (w.kind === 'miner') {
      speed = updateMiner(w, dt);
    } else if (w.kind === 'hunter') {
      if (!w.target || !w.target.alive) {
        let best = null, bd = 1e9;
        for (const b of bears) if (b.alive && !b.elite) {
          // 他の狩人が狙っている敵は後回し（みんなで同じ1頭に群がらない）
          const d = Math.hypot(b.g.position.x - pos.x, b.g.position.z - pos.z) + (b.hunter && b.hunter !== w && b.hunter.target === b ? 12 : 0);
          if (d < bd) { bd = d; best = b; }
        }
        w.target = best; if (best) best.hunter = w;
      }
      if (w.target) {
        const bp = w.target.g.position;
        const left = walkTo(w.g, bp.x, bp.z, 3.6, dt, 1.4);
        speed = left > 1.45 ? 3.6 : 0;
        w.cd -= dt;
        if (left <= 1.5 && w.cd <= 0) {
          w.cd = 0.75; w.p.swing = 0.22;
          faceTo(w.g, bp.x - pos.x, bp.z - pos.z, 1, 1);
          hitBear(w.target, 1, pos.x, pos.z);
        }
      }
    } else if (w.kind === 'lumberjack') {
      const shop = shops.wood;
      const dest = shop ? shop.drop : woodPile;
      if (w.carry.wood >= (W.forestBig ? 18 : 9) || (w.delivering && w.carry.wood > 0)) {
        w.delivering = true;
        const left = walkTo(w.g, dest.x + 0.5, dest.z, 4, dt, 0.1);
        speed = left > 0.1 ? 4 : 0;
        if (left <= 0.15) {
          w.cd -= dt;
          if (w.cd <= 0) {
            w.cd = 0.06;
            const from = w.stack.topWorld('wood');
            w.carry.wood--; w.stack.sync(w.carry);
            if (shop) shop.receive(from);
            else {
              const a = Math.random() * 6;
              const it = dropItem('wood', from.x, from.y, from.z, Math.cos(a) * 0.8, 3, Math.sin(a) * 0.8);
              void it;
            }
            if (w.carry.wood <= 0) w.delivering = false;
          }
        }
      } else {
        w.delivering = false;
        if (!w.target || !w.target.alive || (w.target.claim && w.target.claim !== w)) {
          let best = null, bd = 1e9;
          for (const t of trees) if (t.alive && (!t.claim || t.claim === w)) {
            const d = Math.hypot(t.g.position.x - pos.x, t.g.position.z - pos.z);
            if (d < bd) { bd = d; best = t; }
          }
          if (w.target && w.target.claim === w) w.target.claim = null;
          w.target = best; if (best) best.claim = w;
        }
        if (w.target) {
          const tp = w.target.g.position;
          const left = walkTo(w.g, tp.x, tp.z, 3.6, dt, 1.0);
          speed = left > 1.05 ? 3.6 : 0;
          w.cd -= dt;
          if (left <= 1.1 && w.cd <= 0) {
            w.cd = 0.7; w.p.swing = 0.22;
            const got = hitTree(w.target, 1, false);
            if (got) { w.carry.wood += got; w.stack.sync(w.carry); w.target.claim = null; w.target = null; }
          }
        }
      }
    }
    w.stack.update(dt, 0, speed);
    animPerson(w.p, speed, dt);
  }
}
const woodPile = new THREE.Vector3(9.5, 0, 2.5);

