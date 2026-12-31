// ---- 目標：いつも1つ、すぐ届くものを出す ----
import { T } from '../core/config.js';
import { S, W } from '../core/state.js';
import { sfx } from '../engine/audio.js';
import { stats } from './village.js';
import { cyc } from './night.js';
import { PRICE_UP, done, fmt } from './tiles.js';
import { syncPlayer, toast } from './hud.js';
import { save } from './save.js';
const QUESTS = [
  ['kill', 10, 30], ['build', 5, 50], ['night', 1, 100], ['wolf', 6, 80], ['build', 10, 150], ['kill', 80, 150], ['night', 3, 250],
  ['sold', 500, 200], ['wood', 60, 200], ['boss', 1, 400], ['build', 15, 400], ['night', 5, 500], ['sold', 2000, 600], ['gold', 20, 600],
  ['build', 22, 800], ['night', 8, 900], ['boss', 1, 900], ['build', 32, 1500], ['night', 10, 2000],
];
const LOOP_QUESTS = [['kill', 300, 1000], ['sold', 5000, 1200], ['nights', 2, 1500], ['wood', 150, 1000], ['gold', 50, 1200], ['boss', 1, 1500]];
const Q_TEXT = {
  kill: n => `敵を${n}頭倒す`, wolf: n => `オオカミを${n}匹倒す`, boss: n => `ボスを${n}頭倒す`, sold: n => `売上 💵${fmt(n)}`, wood: n => `木材を${n}本切る`,
  gold: n => `金を${n}個掘る`, build: n => `設備を${n}個つくる`, night: n => `${n}回目の夜を越える`, nights: n => `夜をあと${n}回越える`,
};
export const quest = { i: 0, base: null, mul: 1 }; // mul = 始めた時点の売値の倍率（売上の目標とごほうびに掛ける）
function questDef() {
  if (quest.i < QUESTS.length) { const [type, n, reward] = QUESTS[quest.i]; return { type, n, reward }; }
  const k = quest.i - QUESTS.length, [type, n, reward] = LOOP_QUESTS[k % LOOP_QUESTS.length], m = 1 + 0.4 * Math.floor(k / LOOP_QUESTS.length);
  return { type, n: type === 'boss' || type === 'nights' ? n : Math.round(n * m * (type === 'sold' ? quest.mul : 1)), reward: Math.round(reward * m * quest.mul) };
}
function questValue(type) { return type === 'build' ? done.size : type === 'night' || type === 'nights' ? cyc.night : stats[type]; }
export function startQuest(resume) {
  for (;;) {
    const d = questDef();
    const locked = (d.type === 'wood' && !done.has(10)) || (d.type === 'gold' && !done.has(18));
    const already = (d.type === 'build' || d.type === 'night') && questValue(d.type) >= d.n;
    if (!locked && !already) break;
    quest.i++; quest.base = null;
  }
  if (!resume || quest.base === null) { quest.mul = Math.pow(PRICE_UP, W.priceLv); const d = questDef(); quest.base = d.type === 'build' || d.type === 'night' ? 0 : questValue(d.type); }
  W.questShown = '';
}
const questEl = document.getElementById('quest'), questTx = questEl.querySelector('span'), questRw = questEl.querySelector('small'), questBar = questEl.querySelector('i');
export function updateQuest() {
  const d = questDef(), v = Math.max(0, questValue(d.type) - quest.base);
  if (v >= d.n) {
    S.money += d.reward; syncPlayer(); sfx('build');
    toast(`🎯 目標達成！ 💵${fmt(d.reward)}`);
    quest.i++; startQuest(false); save();
    return;
  }
  const key = quest.i + ':' + v;
  if (key === W.questShown) return;
  W.questShown = key;
  questTx.textContent = '🎯 ' + T(Q_TEXT[d.type](d.n)); questRw.textContent = `${fmt(v)}/${fmt(d.n)}`;
  questBar.style.width = 100 * v / d.n + '%';
}

