// ---- 引っ越し：村を手放し、⭐で力を受け継ぐ ----
import { store } from '../core/store.js';
import { JUNGLE, META, SAVE_KEY, T, perk, saveMeta } from '../core/config.js';
import { S, W } from '../core/state.js';
import { sfx } from '../engine/audio.js';
import { pauseGame } from '../engine/input.js';
import { SKILLS, perksEl, sheetButton, skills, stats, trait, traitOf } from './village.js';
import { cyc } from './night.js';
import { quest } from './quest.js';
import { TILE_DEFS, done } from './tiles.js';
import { syncPlayer } from './hud.js';
import { save } from './save.js';
import { homesText } from './homes.js';
const MOVE_NIGHT = 10, MOVE_BUILD = 32;
const PERKS = {
  start: ['💵', '開始資金', '引っ越した村で +💵150', 5],
  cheap: ['🏷️', '値切り上手', '設備の値段 -6%', 5],
  sale: ['💰', '評判', '売値 +10%', 5],
  atk: ['⚔️', '鍛えた腕', '自分の攻撃 +1', 3],
  crew: ['🧑‍🔧', '良い仲間', '働き手の速さ +10%', 5],
};
export function canMove() { return done.size >= MOVE_BUILD && cyc.night >= MOVE_NIGHT; }
function moveStars() { return 2 + Math.floor(cyc.night / 5); }
export function updateMoveUI() {
  document.getElementById('b-perks').textContent = `⭐ 受け継ぐ力（⭐${META.stars}）`;
  const b = document.getElementById('b-move');
  b.disabled = !canMove();
  b.textContent = canMove() ? `🚚 次の村へ引っ越す（⭐+${moveStars()}）` : `🚚 引っ越し：設備${Math.min(done.size, MOVE_BUILD)}/${MOVE_BUILD}・夜${Math.min(cyc.night, MOVE_NIGHT)}/${MOVE_NIGHT}`;
  document.getElementById('b-stage-now').textContent = `今：${JUNGLE ? 'ジャングル' : '雪原'}・${T(trait().name)}`;
  document.getElementById('b-homes').textContent = homesText();
}
export function moveVillage(ask = true) {
  if (!canMove()) return;
  const nx = traitOf(W.village + 1), st = moveStars();
  if (ask && !confirm(T(`次は「${nx.name}」（${nx.desc}）。\n今の村の設備・お金・強化・住民は手放し、⭐${st}をもらって最初から始めます。敵は強くなりますが、売値も上がります。引っ越しますか？`))) return;
  META.stars += st; saveMeta();
  W.resetting = true;
  store.setItem(SAVE_KEY, JSON.stringify({ v: 3, tc: TILE_DEFS.length, done: [], paid: {}, S: { meat: 0, wood: 0, money: 150 * perk('start'), cooked: 0, gold: 0 }, shops: {}, px: 0, pz: 3, village: W.village + 1, movedIn: true }));
  location.reload();
}
export function openPerks() {
  document.getElementById('menu').style.display = 'none';
  let changed = false;
  const box = perksEl.firstElementChild;
  const draw = () => {
    box.innerHTML = `<h2>⭐ 受け継ぐ力</h2><p>${T(`${W.village}つ目の村「${trait().name}」<br>${trait().desc}`)}</p><p>持っている ⭐${META.stars}（引っ越すともらえる）</p>`;
    for (const [k, [icon, name, desc, max]] of Object.entries(PERKS)) {
      const lv = perk(k), cost = lv + 1;
      const b = sheetButton(box, icon, `${name} Lv${lv}`, lv >= max ? '最大' : `${desc}　⭐${cost}`, () => {
        if (META.stars < cost) return;
        META.stars -= cost; META.perks[k] = lv + 1; changed = true; saveMeta(); sfx('build');
        if (k === 'start') { S.money += 150; syncPlayer(); }
        draw();
      });
      b.disabled = lv >= max || META.stars < cost;
    }
    const c = document.createElement('button'); c.className = 'go'; c.textContent = '閉じる';
    c.addEventListener('click', () => {
      perksEl.style.display = 'none'; pauseGame(false);
      if (changed) { save(); location.reload(); } // 値段などを計算し直す
    });
    box.appendChild(c);
  };
  draw(); pauseGame(true); perksEl.style.display = 'flex';
}
document.getElementById('b-perks').addEventListener('click', openPerks);
document.getElementById('b-move').addEventListener('click', () => moveVillage());

export function metaState() { return { village: W.village, skills: { ...skills }, stats: { ...stats }, quest: { ...quest }, cyc: { night: cyc.night, card: cyc.card, offer: cyc.offer, best: cyc.best, losses: cyc.losses, pot: cyc.pot } }; }
export function loadMetaState(d) {
  W.village = d.village || 1; W.movedIn = !!d.movedIn;
  Object.assign(skills, d.skills || {}); Object.assign(stats, d.stats || {}); Object.assign(quest, d.quest || {}); Object.assign(cyc, d.cyc || {});
  if (cyc.pot > 0) { S.money += cyc.pot; cyc.pot = 0; } // 選ぶ前に閉じた分のごほうびは渡す
  cyc.offer = cyc.offer && cyc.offer.filter(k => SKILLS[k]);
}

