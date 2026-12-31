// 重なり検査。どちらもページの中で走る
// 設備：1つずつ建てながら、上から見た四角どうしが重なっていないかを毎回調べる
export function structureOverlaps() {
  const g = window.__game, bad = new Map();
  const rect = (name, o, pad = 0) => { const b = g.boundsOf(o); return { name, x0: b.min.x + pad, x1: b.max.x - pad, z0: b.min.z + pad, z1: b.max.z - pad }; };
  const spot = (name, v, r) => ({ name, x0: v.x - r, x1: v.x + r, z0: v.z - r, z1: v.z + r, flat: true });
  const collect = () => {
    const out = [rect('ストーブ', g.stove, 0.25)];
    for (const [k, s] of Object.entries(g.shops)) if (!s.closed && s.g.visible) { out.push(rect('売り場 ' + k, s.stand, 0.15), spot(`置き場 ${k}`, s.drop, 0.5), spot(`お金 ${k}`, s.cashPos, 0.6)); }
    const { grill, mine, hopper } = g.W;
    if (grill) out.push(rect('焼き台', grill.g, 0.1), spot('焼き台の受け口', grill.drop, 0.5), spot('焼き肉置き場', grill.output, 0.5));
    if (hopper) out.push(rect('回収所', hopper.g || hopper.group, 0.1));
    if (mine) { out.push(rect('金の買取所', mine.house, 0.1), spot('トロッコの積み場', mine.loadPos, 0.5), spot('お金 鉱山', mine.cashPos, 0.6)); mine.ores.forEach((o, i) => out.push(rect('鉱石' + i, o.g, 0.1))); }
    g.homes.houses.forEach((h, i) => out.push(rect('家' + i, h.g, 0.05), spot('お礼' + i, h.cashPos, 0.6)));
    g.towers.forEach((t, i) => out.push(rect('見張り台' + i, t.model, 0.2)));
    g.belts.forEach((b) => b.pts.slice(1).forEach((q, i) => { const p = b.pts[i], w = 0.38; out.push({ name: `ベルト ${b.type}`, belt: true, x0: Math.min(p.x, q.x) - w, x1: Math.max(p.x, q.x) + w, z0: Math.min(p.z, q.z) - w, z1: Math.max(p.z, q.z) + w }); }));
    for (const t of g.tiles.values()) out.push({ ...spot('開放マス ' + t.def.name, { x: t.def.x, z: t.def.z }, 1.12), tile: true });
    return out;
  };
  const EPS = 0.05;
  for (let n = 0; n <= 60; n++) {
    g.homes.n = 16; g.step(0.001);
    const a = collect();
    for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
      const p = a[i], q = a[j];
      if (p.belt && q.belt) continue; // 曲がり角
      if ((p.belt || q.belt) && !p.tile && !q.tile) continue; // ベルトは設備と設備をつなぐ
      if (p.flat && q.flat && !p.tile && !q.tile) continue;
      const ox = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), oz = Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0);
      if (ox > EPS && oz > EPS) { const k = `${p.name} × ${q.name}`; if (!bad.has(k)) bad.set(k, `${k}（${n}個目の時点、${ox.toFixed(2)}×${oz.toFixed(2)}）`); }
    }
    const next = g.tiles.has('home') ? 'home' : [...g.tiles.keys()].sort((x, y) => x - y)[0];
    if (next === undefined) break;
    g.completeTile(next); for (let i = 0; i < 40; i++) g.step(1 / 30);
    g.player.hp = g.player.maxHp; g.stoveState.hp = g.stoveState.max;
  }
  if (g.homes.houses.length !== 8) bad.set('家', `家が${g.homes.houses.length}軒しか建たない`);
  return [...bad.values()];
}
// 表示：いちばん多く出ている状態にして、枠どうしと画面の端を調べる
export function hudOverlaps() {
  const g = window.__game, W = innerWidth, H = innerHeight, bad = [];
  Object.assign(g.S, { meat: 99999, wood: 99999, cooked: 99999, gold: 99999, money: 123456789 }); g.hud();
  for (const id of ['r-meat', 'r-wood', 'r-cooked', 'r-gold', 'r-money']) document.getElementById(id).classList.remove('hide');
  document.querySelector('#day span').textContent = '☀️ 128日目・休息'; document.querySelector('#quest span').textContent = '🎯 オオカミを6匹倒す'; document.querySelector('#quest small').textContent = '4999/5000';
  document.querySelector('#combo b').textContent = '128'; document.querySelector('#combo small').textContent = '🥩+3';
  const toast = document.getElementById('toast'); toast.textContent = '🟨 お札が金の延べ棒になった！（1本 💵50） 設備も強化もまだまだ続くよ'; toast.style.opacity = 1;
  document.getElementById('b-homes').textContent = '住民 16/16人・家 8/8軒';
  document.getElementById('combo').style.cssText = 'opacity:1;transform:none;transition:none';
  const ids = ['title', 'gear', 'day', 'quest', 'combo', 'hud', 'toast'];
  const box = ids.map(id => [id, document.getElementById(id).getBoundingClientRect()]);
  box.forEach(([a, p], i) => {
    if (p.left < 0 || p.top < 0 || p.right > W || p.bottom > H) bad.push(`${a} が画面からはみ出す`);
    for (const [b, q] of box.slice(i + 1)) if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 0 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 0) bad.push(`${a} × ${b}`);
  });
  for (const id of ['day', 'quest']) { const e = document.getElementById(id); if (e.scrollWidth > e.clientWidth + 1) bad.push(`${id} の文字が枠からあふれる`); }
  // 選ぶ画面が画面に収まり、ボタンが押せる大きさか
  g.cyc.offer = null; g.openCards();
  const sheet = document.querySelector('#cards .box').getBoundingClientRect(); if (sheet.top < 0 || sheet.bottom > H || sheet.left < 0) bad.push('強化を選ぶ画面がはみ出す');
  for (const b of document.querySelectorAll('#cards button')) if (b.getBoundingClientRect().height < 44) bad.push('ボタンが小さい');
  return bad;
}
