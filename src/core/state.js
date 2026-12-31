// ファイルをまたいで書き換える値はここに集める（W = 村全体の状態）
export const W = {
  clock: 0, shake: 0, hitStop: 0, paused: false, resetting: false, saveT: 0, hinted: false,
  // 村の設備
  grill: null, mine: null, hopper: null, meatBelt: null, cookedBelt: null, meatBeltMode: '', beltSpeed: 2.2,
  shopLanes: 1, treeGrow: 1, forestBig: false, carrierLv: 0, spinN: 0, spinR: 2.2, priceLv: 0,
  // 敵と夜
  bearTarget: 38, raidT: 25, raidAlert: null, spawnTimer: 0, nightK: 0, calm: 0,
  // 引っ越しと目標
  village: 1, movedIn: false, questShown: '',
};
// 拠点の範囲
export const zone = { minX: -6, maxX: 6, minZ: -6, maxZ: 6 };
export function inZone(x, z, m = 0) {
  return x > zone.minX - m && x < zone.maxX + m && z > zone.minZ - m && z < zone.maxZ + m;
}
export const S = { meat: 0, wood: 0, money: 0, cooked: 0, gold: 0 };
export const STOVE_R = 1.9;
