// ---------------- HUD・トースト・メニュー ----------------
import { store } from '../core/store.js';
import { JUNGLE, SAVE_KEY, T } from '../core/config.js';
import { S, W } from '../core/state.js';
import { camera, quality, setQuality } from '../engine/view.js';
import { blobsOn } from '../engine/parts.js';
import { setSound, sound } from '../engine/audio.js';
import { updateMoveUI } from './move.js';
import { fmt, tileDef, tileVisible } from './tiles.js';
import { save } from './save.js';
import { player } from './player.js';
import { bears } from './enemies.js';
import { homes } from './homes.js';
import * as THREE from 'three';
const HUD_KEYS = ['meat', 'cooked', 'wood', 'gold', 'money'];
const hudEls = Object.fromEntries(HUD_KEYS.map(k => [k, document.querySelector(`#r-${k} .v`)]));
const shownHud = Object.fromEntries(HUD_KEYS.map(k => [k, -1]));
export function hud() {
  for (const k of HUD_KEYS) {
    if (shownHud[k] !== S[k]) {
      const up = S[k] > shownHud[k];
      shownHud[k] = S[k];
      hudEls[k].textContent = k === 'money' && S[k] >= 1e6 ? fmt(S[k]) : S[k];
      if (up) {
        const el = hudEls[k].parentElement; el.classList.add('bump');
        clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('bump'), 120);
      }
    }
  }
}
export function syncPlayer() { stackCounts.meat = S.meat; stackCounts.cooked = S.cooked; stackCounts.wood = S.wood; stackCounts.gold = S.gold; stackCounts.cash = Math.min(S.money, 260); player.stack.sync(stackCounts); hud(); }
const stackCounts = {};
let toastT = null;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = T(msg); el.style.opacity = 1;
  clearTimeout(toastT); toastT = setTimeout(() => { el.style.opacity = 0; }, 2200);
}
const menu = document.getElementById('menu');
document.getElementById('gear').addEventListener('click', () => { updateMoveUI(); menu.style.display = 'flex'; });
document.getElementById('b-close').addEventListener('click', () => { menu.style.display = 'none'; });
const bSound = document.getElementById('b-sound'), soundLabel = () => { bSound.textContent = sound.on ? '🔊 音：オン' : '🔇 音：オフ'; };
soundLabel();
bSound.addEventListener('click', () => { setSound(!sound.on); soundLabel(); });
const bQuality = document.getElementById('b-quality'), QN = { auto: '自動', high: 'きれい', mid: 'ふつう', low: '軽い' };
const qualityLabel = () => { bQuality.textContent = `✨ 画質：${QN[quality.mode]}${quality.mode === 'auto' ? `（今は${QN[quality.level]}）` : ''}`; blobsOn.value = quality.level === 'low'; };
quality.onChange = qualityLabel; qualityLabel();
bQuality.addEventListener('click', () => { const o = ['auto', 'high', 'mid', 'low']; setQuality(o[(o.indexOf(quality.mode) + 1) % 4]); qualityLabel(); });
const bStage = document.getElementById('b-stage');
bStage.textContent = JUNGLE ? '🏔️ 雪原ステージへ' : '🌴 ジャングルステージへ';
document.getElementById('b-stage-now').textContent = (JUNGLE ? '今：ジャングル' : '今：雪原');
bStage.addEventListener('click', () => {
  save();
  store.setItem('shirokuma-stage', JUNGLE ? 'snow' : 'jungle');
  location.href = location.pathname;
});
document.getElementById('b-reset').addEventListener('click', () => {
  if (confirm('このステージを最初からやり直しますか？（今の進み具合は消えます。⭐と受け継ぐ力は残ります）')) {
    W.resetting = true; store.removeItem(SAVE_KEY); location.reload();
  }
});

// 画面の外にある次のマスへの矢印
const arrowEl = document.getElementById('arrow');
const arrow2El = document.getElementById('arrow2'); // 助けを待つ人への青い矢印
export function updateArrow() {
  const vis = tileVisible(), raider = bears.find(b => b.alive && b.raid), L = homes.lost;
  arrowEl.style.borderBottomColor = raider ? '#ff4d4d' : '#ffd54a';
  const a = pointTo(arrowEl, raider ? raider.g.position : vis.length ? tileDef(vis[0]) : null);
  // 連れて帰る間は村の方を指す。もう1つの矢印と重なるときは出さない
  pointTo(arrow2El, L ? (L.state === 'wait' ? L.g.position : { x: 0, z: 0 }) : null, a);
}
function pointTo(el, d, avoid = null) {
  el.style.display = 'none';
  if (!d) return null;
  const v = new THREE.Vector3(d.x, 0, d.z).project(camera);
  if (Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.85 && v.z < 1) return null;
  const ang = Math.atan2(v.y, v.x), ex = Math.cos(ang), ey = Math.sin(ang);
  const k = Math.min(0.85 / Math.abs(ex || 1e-6), 0.8 / Math.abs(ey || 1e-6));
  const sx = (ex * k + 1) / 2 * window.innerWidth, sy = (1 - ey * k) / 2 * window.innerHeight;
  if (avoid && Math.hypot(avoid[0] - sx, avoid[1] - sy) < 34) return null;
  el.style.display = 'block';
  el.style.left = sx + 'px'; el.style.top = sy + 'px';
  el.style.transform = `rotate(${Math.PI / 2 - ang}rad)`;
  return [sx, sy];
}
