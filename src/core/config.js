// 設定：ステージ、色、文言、引っ越しで受け継ぐもの
import { store } from './store.js';
export const params = new URLSearchParams(location.search);
export const DEBUG = params.has('debug');
// ステージ：snow（雪原）／ jungle（ジャングル）。セーブは別々
export const STAGE = params.get('stage') || store.getItem('shirokuma-stage') || 'snow';
export const JUNGLE = STAGE === 'jungle';
export const SAVE_KEY = JUNGLE ? 'shirokuma-jungle-v1' : 'shirokuma-v1';
export const TH = JUNGLE ? {
  sky: 0xa6dcc4, skyNight: 0x10303a, ground: 0x86c463, groundShade: 0x5fa650, dirt: 0xc79a62, dirtDark: 0xa97b4a, bank: 0x4f8f42,
  rock: 0x9a9184, moss: 0x6fae4c, pine: 0x2f8f45, pineCap: 0x5cc25c,
  hemiSky: 0xe8fff0, hemiGround: 0x7a9a58, sun: 0xfff0cc,
  snow: 0xfff3a0, snowSize: 0.7, snowSpeed: 0.18, bearHp: 4, priceMul: 1.5,
} : {
  sky: 0xcfe0f0, skyNight: 0x16233f, ground: 0xf4f8fd, groundShade: 0xcbdcf0, dirt: 0xd9a06b, dirtDark: 0xb97f50, bank: 0xffffff,
  rock: 0x93a0b0, moss: 0xf6faff, pine: 0x2f7a6a, pineCap: 0xffffff,
  hemiSky: 0xdcebff, hemiGround: 0x9fb2cc, sun: 0xffeed8,
  snow: 0xffffff, snowSize: 1, snowSpeed: 1, bearHp: 3, priceMul: 1,
};
// 文言の置き換え（ジャングルでは敵の名前が変わる）
const WORDS = JUNGLE ? [['雪男イエティ', '大ゴリラ'], ['イエティ', 'ゴリラ'], ['白熊', 'イノシシ'], ['雪だるま', 'サル'], ['雪玉', 'ヤシの実'], ['ストーブ', 'たき火'], ['❄️', '🦍'], ['オオカミ', '黒ヒョウ'], ['セイウチ', 'カバ']] : [];
export function T(str) { for (const [a, b] of WORDS) str = str.split(a).join(b); return str; }

const META_KEY = 'shirokuma-meta';
export const META = (() => { try { return Object.assign({ stars: 0, perks: {} }, JSON.parse(store.getItem(META_KEY) || '{}')); } catch (e) { return { stars: 0, perks: {} }; } })();
export function perk(k) { return META.perks[k] || 0; }
export function saveMeta() { try { store.setItem(META_KEY, JSON.stringify(META)); } catch (e) { /* 続行 */ } }

if (JUNGLE) {
  document.title = 'ジャングルたき火村';
  document.getElementById('title').innerHTML = 'ジャングル<small>たき火村</small>';
}
