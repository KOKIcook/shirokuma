// ---------------- 保存 ----------------
import { store } from '../core/store.js';
import { shops } from './shops.js';
import { SAVE_KEY } from '../core/config.js';
import { S, W } from '../core/state.js';
import { loadMetaState, metaState } from './move.js';
import { OLD_TILE_COUNT, TILE_DEFS, done, paid, tileDef } from './tiles.js';
import { toast } from './hud.js';
import { player } from './player.js';
import { homesState, loadHomes } from './homes.js';
export function save() {
  if (W.resetting) return;
  const data = {
    ...metaState(), v: 3, tc: TILE_DEFS.length, done: [...done], paid, S: { ...S },
    hopper: W.hopper ? W.hopper.count + W.hopper.coming + (W.meatBelt ? W.meatBelt.count() : 0) : 0,
    grill: W.grill ? { raw: W.grill.raw + W.grill.reserved, cooked: W.grill.cooked + W.grill.coming } : null,
    mine: W.mine ? { cash: W.mine.cash, cart: W.mine.cart.count + W.mine.cart.coming } : null,
    shops: Object.fromEntries(Object.entries(shops).map(([k, s]) => [k, { stock: s.stock + s.reserved, cash: s.cash }])),
    homes: homesState(), px: player.g.position.x, pz: player.g.position.z,
  };
  try { store.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* 保存できなくても続行 */ }
}
export function load() {
  let data = null;
  try { data = JSON.parse(store.getItem(SAVE_KEY) || 'null'); } catch (e) { data = null; }
  if (!data) return false;
  let savedTc = data.tc || ((data.v || 1) < 2 ? OLD_TILE_COUNT : 21);
  let refund = 0;
  if (savedTc === 38 || savedTc === 29) {
    // 外した設備（28 = 金庫、29〜37 = 派手な設備）は代金を返し、無限マスの番号を詰める
    const COST = [600, 750, 450, 1250, 1000, 600, 250, 1500, 2000, 1000], F = 28, cut = savedTc - F;
    const np = {};
    for (const i of data.done) if (i >= F && i < savedTc) refund += COST[i - F];
    for (const [k, v] of Object.entries(data.paid || {})) { const i = +k; if (Number.isNaN(i)) np[k] = v; else if (i >= F && i < savedTc) refund += v; else np[i >= savedTc ? i - cut : i] = v; }
    data.done = data.done.filter(i => i < F || i >= savedTc).map(i => i >= savedTc ? i - cut : i);
    data.paid = np; savedTc = F;
  }
  if (savedTc < TILE_DEFS.length) {
    // マスが増えた分、無限マスの番号をずらす
    const shift = TILE_DEFS.length - savedTc;
    data.done = data.done.map(i => i >= savedTc ? i + shift : i);
    const np = {};
    for (const [k, v] of Object.entries(data.paid || {})) { const i = +k; np[Number.isNaN(i) ? k : i >= savedTc ? i + shift : i] = v; }
    data.paid = np;
  }
  const list = [...data.done].sort((a, b) => a - b);
  for (const i of list) { done.add(i); tileDef(i).apply(true); }
  Object.assign(paid, data.paid || {});
  Object.assign(S, data.S || {});
  S.money += refund;
  if (refund) setTimeout(() => toast(`外した設備の代金 💵${refund} を返しました`), 1200);
  loadMetaState(data);
  loadHomes(data.homes);
  for (const [k, v] of Object.entries(data.shops || {})) if (shops[k]) {
    shops[k].stock = v.stock; shops[k].cash = v.cash; shops[k].syncStock(); shops[k].syncCash();
  }
  if (W.grill && data.grill) { W.grill.raw = data.grill.raw; W.grill.cooked = data.grill.cooked; W.grill.sync(); }
  if (W.hopper && data.hopper) { W.hopper.count = data.hopper; W.hopper.sync(); }
  if (W.mine && data.mine) { W.mine.cash = data.mine.cash; W.mine.cart.count = data.mine.cart; W.mine.syncCash(); W.mine.placeCart(); }
  player.g.position.set(data.px || 0, 0, data.pz || 3);
  return true;
}
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);

