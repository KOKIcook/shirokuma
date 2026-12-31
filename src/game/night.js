// ---- 昼と夜 ----
import { S, W } from '../core/state.js';
import { setBar } from '../engine/sprites.js';
import { sfx } from '../engine/audio.js';
import { puff } from './fx.js';
import { banner, openCards, openSheet, saleMul, sheetButton, trait } from './village.js';
import { done, fmt } from './tiles.js';
import { syncPlayer, toast } from './hud.js';
import { save } from './save.js';
import { player } from './player.js';
import { cancelStrike } from './combat.js';
import { bears, startRaid } from './enemies.js';
import { giveThanks } from './homes.js';
const DAY_LEN = 60, WAVE_GAP = 14;
export const cyc = { phase: 'early', t: 0, night: 0, wave: 0, scout: false, card: false, offer: null, killed: 0, total: 1, best: 0, losses: 0, bet: 0, betT: 0, pot: 0 };
function nightWaves() { return trait().id === 'night' ? 4 : 3; }
function waveSize() { return Math.min(20, Math.round((6 + (cyc.night + 1) * 1.3) * (trait().id === 'gold' ? 1.3 : 1))); }
// 続けて負けたら、敵の体力を1割ずつ下げて立て直しを助ける（最大3割。勝てば元に戻る）
export function comeback() { return cyc.phase === 'night' ? 1 - 0.1 * Math.min(3, cyc.losses) : 1; }
export function startNight() {
  cyc.phase = 'night'; cyc.t = 0; cyc.wave = 0; cyc.killed = 0; cyc.bet = 0; W.calm = 0;
  cyc.total = nightWaves() * (waveSize() + (done.size >= 10 ? 2 : 0)) + ((cyc.night + 1) % 3 === 0 ? 1 : 0);
  banner('🌙 夜が来た！ 本丸を守ろう'); sfx('hurt');
  if (cyc.losses) setTimeout(() => toast(`🤝 村人が助太刀：敵の体力 -${10 * Math.min(3, cyc.losses)}%`), 1600);
}
function clearRaiders() { for (const b of bears) if (b.alive && b.raid) { puff(b.g.position.x, b.g.position.z, 1, 4); cancelStrike(b); b.alive = false; b.g.visible = false; b.dieT = 0; } }
function backToDay() { cyc.phase = 'day'; cyc.t = 0; cyc.scout = false; cyc.bet = 0; W.calm = 22; } // 夜の後は22秒、敵が寄ってこない
export function endNight(win) {
  clearRaiders();
  if (cyc.bet) { // 賭けの波の決着
    if (win) { cyc.pot *= 2; askBet(); return; }
    toast(`💨 賭けに負けた… 💵${fmt(cyc.pot)} は消えた`); cyc.pot = 0; backToDay(); openCards(); save();
    return;
  }
  if (!win) { loseNight(); return; }
  cyc.night++; cyc.losses = 0; cyc.best = 0; cyc.card = true; cyc.pot = Math.round((50 + 30 * cyc.night) * saleMul('gold'));
  giveThanks();
  sfx('dawn'); save();
  askBet();
}
// もう1波の賭け：勝てばごほうび2倍、ストーブが荒らされたらごほうびなし
function askBet() {
  const more = cyc.bet < 3;
  if (!more) { bankPot(); return; }
  const [box, close] = openSheet(`<h2>🌅 夜を越えた！</h2><p class="pot">ごほうび 💵${fmt(cyc.pot)}</p>`);
  sheetButton(box, '🏠', `受け取って朝を迎える`, `💵${fmt(cyc.pot)} を確実にもらう`, close(bankPot));
  sheetButton(box, '⚔️', `もう1波だけ戦う（${cyc.bet + 1}/3）`, `勝てば 💵${fmt(cyc.pot * 2)}。ストーブが荒らされたら0になる`, close(() => {
    cyc.bet++; cyc.betT = 0; banner(`⚔️ もう1波！ 💵${fmt(cyc.pot * 2)} を賭けた戦い`);
    startRaid(Math.min(22, waveSize() + cyc.bet * 2), { hard: 1 + 0.2 * cyc.bet });
  })).classList.add('risk');
}
function bankPot() {
  S.money += cyc.pot; syncPlayer(); toast(`🌅 朝が来た！ ごほうび 💵${fmt(cyc.pot)}`);
  cyc.pot = 0; backToDay(); openCards(); save();
}
// 負けたとき：どこまで守れたかを見せて、すぐ再挑戦できる
function loseNight() {
  const pct = Math.min(99, Math.round(100 * cyc.killed / Math.max(1, cyc.total))), best = Math.max(cyc.best, pct), rec = pct > cyc.best && cyc.best > 0;
  cyc.losses++;
  const [box, close] = openSheet(`<h2>🌙 守りきれなかった…</h2><p>夜の<b>${pct}%</b>まで倒した${rec ? '（自己最高！）' : ''}</p><div class="reach"><i style="width:${pct}%"></i>${best > pct ? `<u style="left:${best}%"></u>` : ''}</div>`);
  cyc.best = best;
  const b = sheetButton(box, '🔁', '今すぐ再挑戦', `敵の体力 -${10 * Math.min(3, cyc.losses)}%。ストーブは直っている`, close(() => { player.hp = player.maxHp; setBar(player.bar, 1); player.g.position.set(0, 0, 3.4); startNight(); }));
  b.classList.add('go2');
  sheetButton(box, '☀️', '昼に戻って立て直す', '設備や強化を整えてから、次の夜に挑む', close(() => { backToDay(); save(); }));
  save();
}
export function updateCycle(dt) {
  if (cyc.phase === 'early') {
    // 設備5つまでは練習：少しずつ攻めてくるだけ
    if (done.size >= 5) { cyc.phase = 'day'; cyc.t = 0; }
    else { W.raidT -= dt; if (W.raidT <= 0) { W.raidT = 35; startRaid(4 + done.size); } }
  } else if (cyc.phase === 'day') {
    cyc.t += dt;
    if (!cyc.scout && cyc.t > DAY_LEN / 2) { cyc.scout = true; startRaid(Math.min(10, 4 + Math.floor(cyc.night / 2)), { scout: true }); }
    if (cyc.t >= DAY_LEN) startNight();
  } else {
    cyc.t += dt;
    if (cyc.bet) {
      cyc.betT += dt;
      if (!bears.some(b => b.alive && b.raid) || cyc.betT > 90) endNight(true);
    } else {
    const waves = nightWaves();
    if (cyc.wave < waves && cyc.t > 2 + cyc.wave * WAVE_GAP) {
      cyc.wave++;
      const last = cyc.wave === waves, no = cyc.night + 1;
      const boss = last && no % 3 === 0 ? (no % 6 === 0 ? 'yeti' : 'bear') : null;
      startRaid(waveSize(), { boss });
    }
    if (cyc.wave >= waves && (!bears.some(b => b.alive && b.raid) || cyc.t > 2 + waves * WAVE_GAP + 60)) endNight(true);
    }
  }
  const target = cyc.phase === 'night' ? 1 : 0;
  if (Math.abs(W.nightK - target) > 0.001) {
    W.nightK += Math.sign(target - W.nightK) * Math.min(Math.abs(target - W.nightK), dt / 2);
  }
  updateDayUI();
}
const dayEl = document.getElementById('day'), dayTx = dayEl.querySelector('span'), dayBar = dayEl.querySelector('i');
let dayShown = null;
export function updateDayUI() {
  const waves = nightWaves();
  const tx = cyc.phase === 'early' ? '' : cyc.phase === 'day' ? `☀️ ${cyc.night + 1}日目${W.calm > 0 ? '・休息' : ''}` : cyc.bet ? `⚔️ 賭け ${cyc.bet}/3` : `🌙 夜 波${Math.max(1, cyc.wave)}/${waves}`;
  if (tx !== dayShown) { dayShown = tx; dayTx.textContent = tx; dayEl.style.display = tx ? 'block' : 'none'; }
  dayBar.style.width = Math.min(100, 100 * (cyc.phase === 'day' ? cyc.t / DAY_LEN : cyc.bet ? 1 : cyc.wave / waves)) + '%';
}

