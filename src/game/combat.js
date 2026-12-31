// 戦いの手ごたえ：攻撃の予告、見切り、連続討伐、火と氷、ぬし
import { JUNGLE, T } from '../core/config.js';
import { W, inZone, zone } from '../core/state.js';
import { camera, scene } from '../engine/view.js';
import { Part, build } from '../engine/parts.js';
import { bubbleTex, makeSprite } from '../engine/sprites.js';
import { sfx } from '../engine/audio.js';
import { ground } from '../engine/ground.js';
import { tmpV } from './items.js';
import { burst, puff, shockwave } from './fx.js';
import { cashShower, dmgP, saleMul, sk } from './village.js';
import { cyc } from './night.js';
import { done } from './tiles.js';
import { player } from './player.js';
import { bears, herds, hitBear, hurtPlayer, spawnBear, zoneCenterX, zoneCenterZ } from './enemies.js';
import * as THREE from 'three';

// ---- 予告の印（赤い円と「！」） ----
const discGeo = new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2), hoopGeo = new THREE.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2);
const bangGeo = build([[new THREE.CylinderGeometry(0.11, 0.055, 0.42, 8), 0xff3b30, [0, 0.36, 0], [0, 0, 0], 1, 2], [new THREE.SphereGeometry(0.085, 8, 6), 0xff3b30, [0, 0, 0], [0, 0, 0], 1, 2]]);
const warns = [];
// 円の中が満ちたら攻撃が来る
export function warnCircle(x, z, r, dur) {
  const hoop = new Part(hoopGeo, 'dangerRing'), disc = new Part(discGeo, 'danger');
  hoop.position.set(x, 0.07, z); disc.position.set(x, 0.065, z); hoop.scale.set(r, 1, r); disc.scale.set(0.01, 1, 0.01);
  scene.add(hoop, disc);
  const w = { hoop, disc, r, t: 0, dur }; warns.push(w); return w;
}
function endWarn(w) { const i = warns.indexOf(w); if (i >= 0) { warns.splice(i, 1); scene.remove(w.hoop, w.disc); } }
export function updateWarns(dt) {
  for (let i = warns.length - 1; i >= 0; i--) {
    const w = warns[i]; w.t += dt; const k = Math.min(1, w.t / w.dur) * w.r;
    w.disc.scale.set(k, 1, k);
    if (w.t > w.dur + 0.06) endWarn(w);
  }
}

// ---- 敵の攻撃：構え → 一撃 → すき ----
export const WIND = { bear: 0.6, wolf: 0.42, walrus: 0.85, yeti: 0.8 };
export const REST = { bear: 0.8, wolf: 0.55, walrus: 1.3, yeti: 1.1 };
// 攻撃の最中なら true（移動しない）
export function updateStrike(b, dt, d, reach) {
  if (!b.atk) return false;
  const a = b.atk, tilt = b.kind === 'walrus' ? 0.2 : 0.34;
  a.t += dt;
  if (a.phase === 'wind') {
    const k = Math.min(1, a.t / a.dur);
    b.g.rotation.x = -tilt * Math.sin(k * Math.PI / 2); // のけぞって構える
    b.bang.scale.setScalar((1 + Math.sin(a.t * 26) * 0.12) / b.baseS); 
    const inside = d < a.r + 0.15;
    if (a.inside && !inside) a.leftAt = a.t;
    a.inside = inside;
    if (k >= 1) {
      a.phase = 'rest'; a.t = 0; a.dur = REST[b.kind] || 0.8; b.bang.visible = false; b.g.rotation.x = 0.3;
      puff(b.g.position.x + Math.sin(b.g.rotation.y) * 0.8, b.g.position.z + Math.cos(b.g.rotation.y) * 0.8, 0.45, 3);
      if (inside) {
        hurtPlayer(b.dmg || (b.boss ? 3 : 1), b);
        if (b.boss) W.shake = Math.max(W.shake, 0.2);
      } else if (a.leftAt && a.full - a.leftAt < 0.32) perfectDodge();
    }
  } else {
    b.g.rotation.x *= 1 - Math.min(1, dt * 6);
    if (a.t >= a.dur) { b.atk = null; b.g.rotation.x = 0; }
  }
  return true;
}
export function startStrike(b, reach) {
  const dur = WIND[b.kind] || 0.6, p = b.g.position;
  b.atk = { phase: 'wind', t: 0, dur, full: dur, r: reach + 0.25, inside: true, leftAt: 0, w: warnCircle(p.x, p.z, reach + 0.25, dur) };
  if (!b.bang) { b.bang = new Part(bangGeo, 'flat'); b.g.add(b.bang); }
  b.bang.position.y = (b.kind === 'yeti' ? 3.3 : b.kind === 'walrus' ? 2.2 : 1.85); b.bang.visible = true;
  sfx('growl');
}
export function cancelStrike(b) { if (b.atk) { if (b.atk.w) endWarn(b.atk.w); b.atk = null; b.g.rotation.x = 0; } if (b.bang) b.bang.visible = false; }
// 見切り：当たる直前に円の外へ出ると、次の攻撃が大きくなる
function counterMul() { return 3 + sk('counter'); }
function perfectDodge() {
  if (player.counter > 0) return;
  player.counter = 2.5; sfx('perfect'); shockwave(player.g.position.x, player.g.position.z, 1.6, 0x7fe9ff);
  floatText('見切り！', player.g.position, '#8ff0ff');
}

// ---- 与えるダメージの決まり（どの攻撃にも同じように効く） ----
export function resolveDamage(b, dmg, byPlayer, how) {
  let k = 1;
  if (b.atk && b.atk.phase === 'rest') k *= b.kind === 'walrus' ? 2 : 1.5; // すきを突く。重い敵ほどよく効く
  if (byPlayer) {
    if (player.counter > 0 && how !== 'spin') { k *= counterMul(); player.counterHit = true; }
    if (sk('fire')) {
      if (!b.burn) b.burnT = 0.5;
      if (b.chill > 0) { k *= 2; b.chill = 0; puff(b.g.position.x, b.g.position.z, 1, 5); sfx('steam'); } // 氷が一気に溶けて爆ぜる
      b.burn = 2 + sk('fire') * 0.5;
    }
    if (sk('ice') && how !== 'spin' && !(sk('fire') && k > 1.9)) b.chill = 1.6 + sk('ice') * 0.4;
  }
  return Math.max(1, Math.round(dmg * k));
}
export const meltable = (b) => !JUNGLE && b.kind === 'snowman';
export function updateStatus(b, dt) {
  const p = b.g.position, near = Math.hypot(p.x, p.z) < ground.warm * 0.95;
  if (b.chill > 0) b.chill -= dt * (near ? 3 : 1); // ストーブのそばでは氷が早く溶ける
  if (meltable(b) && near) { b.meltT = (b.meltT || 0) + dt; if (b.meltT > 1) { b.meltT = 0; hitBear(b, 1, p.x, p.z, false, 'melt'); if (!b.alive) return; } }
  if (b.burn > 0) {
    b.burn -= dt; b.burnT -= dt;
    if (b.burnT <= 0) {
      b.burnT = 0.7; burst(p.x, 1.2, p.z, 2, 0xffa030);
      hitBear(b, sk('fire') * (meltable(b) ? 2 : 1), p.x, p.z, true, 'burn');
      if (!b.alive) return;
      if (sk('fire') >= 3) { const o = bears.find(c => c !== b && c.alive && !(c.burn > 0) && Math.hypot(c.g.position.x - p.x, c.g.position.z - p.z) < 2); if (o) { o.burn = 1.5; o.burnT = 0.5; } } // 火は燃え移る
    }
  }
}
export const slowOf = (b) => b.chill > 0 ? (b.kind === 'wolf' ? 0.4 : 0.6) : 1; // 速い敵ほど氷に弱い
export function paint(b) {
  const c = b.col;
  if (!b.alive) c.set(0x9aa3b0);
  else { c.copy(b.tone); if (b.chill > 0) { c.r *= 0.5; c.g *= 0.85; c.b *= 1.25; } if (b.burn > 0) { c.r *= 1.5; c.g *= 0.8 + Math.sin(W.clock * 22) * 0.15; c.b *= 0.45; } }
  if (b.flash > 0) c.setRGB(2.0, 0.95, 0.9);
}

// ---- 連続討伐：止まらず狩るほど、1頭の肉が増える ----
export const COMBO_T = 2.6, combo = { n: 0, t: 0, best: 0, last: null };
const comboEl = document.getElementById('combo'), comboN = comboEl.querySelector('b'), comboS = comboEl.querySelector('small'), comboBar = comboEl.querySelector('i');
export function comboMeat() { return Math.min(3, Math.floor(combo.n / 6)); }
export function comboHit(b) { if (combo.n && b !== combo.last) { combo.t = Math.max(combo.t, COMBO_T * 0.7); combo.last = b; } } // 同じ敵を叩き続けても延びない
export function comboKill(b) {
  combo.n++; combo.t = COMBO_T; combo.best = Math.max(combo.best, combo.n);
  sfx('combo', Math.min(18, combo.n));
  if (combo.n >= 2) {
    comboEl.classList.add('on'); comboN.textContent = combo.n;
    const m = comboMeat(); comboS.textContent = m ? `🥩+${m}` : '連続'; comboEl.dataset.lv = m;
    comboEl.classList.remove('bump'); void comboEl.offsetWidth; comboEl.classList.add('bump');
  }
  if (sk('chain') && combo.n % 5 === 0) { // 連なる刃：5頭ごとに周りへ衝撃
    const p = b.g.position; shockwave(p.x, p.z, 3.2, sk('fire') ? 0xff8a3a : 0xffe08a);
    for (const o of bears) if (o !== b && o.alive && Math.hypot(o.g.position.x - p.x, o.g.position.z - p.z) < 3.4) hitBear(o, sk('chain') * dmgP(), p.x, p.z, true, 'burn');
  }
}
export function updateCombo(dt) {
  if (player.counter > 0) player.counter -= dt;
  if (!combo.n) return;
  combo.t -= dt; comboBar.style.transform = `scaleX(${Math.max(0, combo.t / COMBO_T)})`;
  if (combo.t <= 0) { combo.n = 0; combo.last = null; comboEl.classList.remove('on'); }
}

// ---- ぬし：柵から離れた所に、強いが肉3倍の群れが1つだけ見える ----
let lairT = 12, lair = null;
const lairSign = makeSprite(bubbleTex('⚠️🥩×3', '#4a2540', '#ffe9b8'), 2.2, 1.1); lairSign.visible = false; lairSign.position.y = 4; scene.add(lairSign);
export function updateLair(dt) {
  if (lair) {
    const m = bears.filter(b => b.alive && b.herd === lair);
    if (!m.length) { lair = null; lairT = 50; lairSign.visible = false; return; }
    let x = 0, z = 0; for (const b of m) { x += b.g.position.x; z += b.g.position.z; }
    lairSign.position.set(x / m.length, 3.6, z / m.length); lairSign.visible = true;
    return;
  }
  if (done.size < 3 || cyc.phase === 'night') return;
  lairT -= dt; if (lairT > 0) return;
  for (let k = 0; k < 30; k++) {
    const a = Math.random() * Math.PI * 2, cx = zoneCenterX(), cz = zoneCenterZ(), r = Math.max(zone.maxX - zone.minX, zone.maxZ - zone.minZ) / 2 + 9 + Math.random() * 3;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (inZone(x, z, 6) || Math.abs(x) > 40 || z > 27 || z < -37 || Math.hypot(x - player.g.position.x, z - player.g.position.z) < 9) continue;
    lair = { tx: x, tz: z, wait: 999, lair: true }; herds.push(lair);
    for (let i = 0; i < 3; i++) {
      const b = spawnBear(lair, x, z); b.elite = true; b.hp = b.maxHp = Math.round(b.hp * 2.5); b.dmg = 3; b.r = 1; b.drop = 11;
      b.g.scale.setScalar(1.5); b.baseS = 1.5; b.tone.set(JUNGLE ? 0xff9a7a : 0xb8a2e8);
    }
    return;
  }
  lairT = 5;
}

// ---- まれな大物：20頭に1頭ほど、荷物を落とす。30頭続けて出なければ必ず出る ----
let miss = 0;
export function rareDrop(b) {
  miss++;
  if (Math.random() > 0.05 && miss < 30) return;
  miss = 0;
  cashShower(b.g.position.x, 1.2, b.g.position.z, 6, Math.max(8, Math.round(8 * saleMul('gold'))), 0.7);
  floatText('💵 落とし物！', b.g.position, '#ffe37a');
}

// ---- 短い文字を浮かべる ----
const floats = [];
function floatText(text, pos, color = '#fff') {
  const el = document.createElement('div'); el.className = 'float'; el.textContent = T(text); el.style.color = color; document.body.appendChild(el);
  floats.push({ el, p: new THREE.Vector3(pos.x, 2.6, pos.z), t: 0 });
}
export function updateFloats(dt) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt; const v = tmpV.copy(f.p); v.y += f.t * 1.4; v.project(camera);
    f.el.style.transform = `translate(-50%,-50%) translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px)`; f.el.style.opacity = Math.min(1, (1 - f.t) * 3);
    if (f.t >= 1) { f.el.remove(); floats.splice(i, 1); }
  }
}
