// 端末への保存。保存が禁じられている開き方でも、遊べる状態は保つ
let box = null;
try { box = window.localStorage; } catch (e) { box = null; }
export const store = {
  getItem(k) { try { return box ? box.getItem(k) : null; } catch (e) { return null; } },
  setItem(k, v) { try { if (box) box.setItem(k, v); } catch (e) { /* 保存できなくても続行 */ } },
  removeItem(k) { try { if (box) box.removeItem(k); } catch (e) { /* 続行 */ } },
};
