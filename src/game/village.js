// ================= 夜・強化カード・目標・引っ越し =================
import { T, perk } from '../core/config.js';
import { S, W } from '../core/state.js';
import { setBar } from '../engine/sprites.js';
import { sfx } from '../engine/audio.js';
import { pauseGame } from '../engine/input.js';
import { dropItem } from './items.js';
import { cyc } from './night.js';
import { PRICE_UP } from './tiles.js';
import { syncPlayer, toast } from './hud.js';
import { save } from './save.js';
import { player } from './player.js';
import { stoveState } from './enemies.js';
import { homeSale, homeStove } from './homes.js';
export const CASH_VAL = 15;
const bannerEl = document.getElementById('banner');
export function banner(text) {
  bannerEl.textContent = T(text);
  bannerEl.classList.remove('show'); void bannerEl.offsetWidth; bannerEl.classList.add('show');
}
export function cashShower(x, y, z, n, val, spread = 1) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = (1 + Math.random() * 3.5) * spread;
    const it = dropItem('cash', x, y, z, Math.cos(a) * s, 7 + Math.random() * 5, Math.sin(a) * s);
    it.val = val;
  }
}
export function bearLegs(b, moving, dt, rate = 10) {
  if (b.squash > 0) {
    b.squash -= dt; const q = Math.max(0, b.squash) / 0.14;
    b.g.scale.set(b.baseS * (1 + 0.12 * q), b.baseS * (1 - 0.18 * q), b.baseS * (1 + 0.12 * q));
  }
  b.phase += dt * (moving ? rate : 0);
  const s = moving ? Math.sin(b.phase) * 0.6 : 0;
  b.legs[0].rotation.x = s; b.legs[3].rotation.x = s; b.legs[1].rotation.x = -s; b.legs[2].rotation.x = -s;
  b.g.rotation.z = moving ? Math.sin(b.phase) * 0.1 : 0;
}

export const stats = { kill: 0, wolf: 0, boss: 0, sold: 0, wood: 0, gold: 0 };
export function onBearKilled(b) {
  stats.kill++;
  if (b.kind === 'wolf') stats.wolf++;
  if (b.boss) { stats.boss++; cashShower(b.g.position.x, 2.2, b.g.position.z, 12, 20); }
}

// ---- 村の特徴（引っ越すたびに変わる） ----
const TRAITS = [
  { id: 'none', name: 'はじまりの村', desc: 'ふつうの村' },
  { id: 'wolf', name: 'オオカミの谷', desc: 'オオカミが多い。肉が1.3倍で売れる' },
  { id: 'forest', name: '深い森', desc: '木がすぐ生える。木材が2倍で売れる' },
  { id: 'night', name: '長い夜の村', desc: '夜の波が1つ多い。強化は4つから選べる' },
  { id: 'gold', name: '金脈の村', desc: '鉱石がすぐ復活する。夜の敵が1.3倍' },
];
export function traitOf(v) { return v <= 1 ? TRAITS[0] : TRAITS[1 + (v - 2) % 4]; }
export function trait() { return traitOf(W.village); }

// ---- 夜明けに選ぶ強化（この村にいる間ずっと効く） ----
export const skills = {};
const SKILL_MAX = 5;
export const SKILLS = {
  atk: ['⚔️', '武器の威力', '自分の攻撃 +1'],
  rate: ['💨', '攻撃の速さ', '攻撃の間隔 -15%'],
  range: ['🎯', '届く範囲', '攻撃と拾う範囲 +15%'],
  foot: ['👟', '足の速さ', '移動 +10%'],
  hp: ['❤️', '体力', '自分の体力 +15'],
  sale: ['💰', '商売上手', '売値 +12%'],
  meat: ['🥩', 'さばき上手', '敵1頭の肉 +1'],
  crew: ['🧑‍🔧', '働き者', '働き手全員の速さ +15%'],
  tower: ['🗼', '見張りの腕', '見張り台の威力 +1'],
  stove: ['🔥', 'ストーブの守り', 'ストーブの耐久 +40'],
  fence: ['🚧', '頑丈な柵', '柵が受けるダメージ -20%'],
  // 戦い方が変わる強化
  fire: ['🔥', '火の刃', '攻撃した敵が燃え続ける。雪だるまは2倍溶ける', '氷の刃と合わせると爆ぜて2倍'],
  ice: ['🧊', '氷の刃', '攻撃した敵の足が鈍る。オオカミによく効く', '火の刃と合わせると爆ぜて2倍'],
  chain: ['💫', '連なる刃', '続けて5頭倒すたび、周りの敵にも当たる', '攻撃力が高いほど強い'],
  counter: ['👁️', '見切りの極意', '見切った後の一撃をさらに +1倍', '攻撃力に掛かる'],
};
export function sk(k) { return skills[k] || 0; }
export function dmgP() { return 1 + sk('atk') + perk('atk'); }
export function atkMul() { return Math.pow(0.85, sk('rate')); }
export function rangeK() { return 1 + 0.15 * sk('range'); }
export function saleMul(item) {
  const t = trait().id;
  return Math.pow(PRICE_UP, W.priceLv) * (1 + 0.12 * sk('sale') + 0.1 * perk('sale')) * (1 + 0.2 * (W.village - 1)) * homeSale() *
    (t === 'wolf' && item !== 'wood' && item !== 'gold' ? 1.3 : 1) * (t === 'forest' && item === 'wood' ? 2 : 1);
}
export function applySkills() {
  player.speed = 5.2 * (1 + 0.1 * sk('foot'));
  const gain = 40 + 15 * sk('hp') - player.maxHp;
  player.maxHp += gain; player.hp += gain;
  setBar(player.bar, player.hp / player.maxHp, 0x55dd55);
  const g2 = 100 + 40 * sk('stove') + homeStove() - stoveState.max;
  stoveState.max += g2; stoveState.hp += g2;
}
export const cardsEl = document.getElementById('cards'), perksEl = document.getElementById('perks');
export function sheetButton(box, icon, title, sub, onClick) {
  const b = document.createElement('button');
  b.innerHTML = `<span class="e">${icon}</span><span>${T(title)}<small>${T(sub)}</small></span>`;
  b.addEventListener('click', onClick); box.appendChild(b);
  return b;
}
const TAG = { atk: '攻', rate: '攻', range: '攻', fire: '攻', ice: '攻', chain: '攻', counter: '攻', foot: '動', hp: '守', tower: '守', stove: '守', fence: '守', sale: '商', meat: '商', crew: '商' };
function drawOffer(n) {
  const pool = Object.keys(SKILLS).filter(k => sk(k) < SKILL_MAX), out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  // 全部同じ系統にならないようにする
  if (out.length > 1 && out.every(k => TAG[k] === TAG[out[0]])) { const o = pool.find(k => TAG[k] !== TAG[out[0]]); if (o) out[out.length - 1] = o; }
  return out;
}
export function openSheet(html) {
  const box = cardsEl.firstElementChild; box.innerHTML = html;
  pauseGame(true); cardsEl.style.display = 'flex';
  const opened = performance.now();
  return [box, (fn) => () => { if (performance.now() - opened < 400) return; cardsEl.style.display = 'none'; pauseGame(false); fn(); }]; // 押し間違い防止
}
export function openCards() {
  cyc.card = true;
  // 読み込み直しても同じ候補が出るように、候補も保存する
  if (!cyc.offer) cyc.offer = drawOffer(trait().id === 'night' ? 4 : 3);
  const [box, close] = openSheet(`<h2>🌅 ${cyc.night}回目の夜を越えた！</h2><p>強化を1つ選ぼう</p>`);
  const choose = (fn) => close(() => { if (!cyc.card) return; fn(); cyc.card = false; cyc.offer = null; sfx('build'); save(); });
  for (const k of cyc.offer) {
    const [icon, name, desc, mix] = SKILLS[k];
    sheetButton(box, icon, `${name} Lv${sk(k) + 1}`, desc + (mix ? `<em>${mix}</em>` : ''), choose(() => { skills[k] = sk(k) + 1; applySkills(); toast(`${icon} ${name} が Lv${sk(k)} になった！`); }));
  }
  if (!cyc.offer.length) sheetButton(box, '💵', 'ごほうび', '強化は全部最大！ お金 +1000', choose(() => { S.money += 1000; syncPlayer(); }));
}
