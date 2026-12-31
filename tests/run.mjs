// 全部のテストを走らせる：npm test（先に npm run build）。名前の一部を渡すとそれだけ走る
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { open, play, fixture, keyOf, ROOT } from './lib/browser.mjs';
import { structureOverlaps, hudOverlaps } from './lib/overlap.mjs';

const only = process.argv[2] || '', tests = [], test = (name, fn) => { if (name.includes(only)) tests.push({ name, fn }); };
const saves = readdirSync(`${ROOT}tests/fixtures`).filter(f => f !== 'expected.json').map(f => f.slice(0, -5));
const expected = JSON.parse(readFileSync(`${ROOT}tests/fixtures/expected.json`, 'utf8'));
const noErrors = (p) => assert.deepEqual(p.errors, []);
const stageOf = (n) => n.startsWith('jungle') ? 'jungle' : 'snow';

for (const stage of ['snow', 'jungle']) test(`起動 ${stage}：初めから始まり、動いてもエラーが出ない`, async (env) => {
  const p = await play(env, { stage, frozen: false });
  await p.waitForTimeout(1500);
  const r = await p.evaluate(() => ({ bears: __game.bears.length, clock: __game.W.clock, done: __game.done.size }));
  assert.ok(r.bears >= 20 && r.clock > 0 && r.done === 0, JSON.stringify(r)); noErrors(p);
});

const snap = (key) => { const g = window.__game; g.save(); return { save: JSON.parse(localStorage.getItem(key)), workers: g.workers.map(w => w.kind).sort().join(), cap: g.player.cap, maxHp: g.player.maxHp, zone: { ...g.zone }, trees: g.trees.length, priceLv: g.W.priceLv, craft: { ...g.craft } }; };
for (const n of saves) test(`セーブ ${n}：前の版と同じ中身で読み込み、保存し直しても変わらない`, async (env) => {
  const key = keyOf(stageOf(n)), p = await play(env, { stage: stageOf(n), save: fixture(n) });
  const a = await p.evaluate(snap, key), want = structuredClone(expected[n]); delete want.priceLv;
  const got = structuredClone(a); delete got.priceLv;
  for (const k of ['best', 'losses', 'pot']) delete got.save.cyc[k]; // 今の版で増えた項目
  assert.deepEqual(got, want);
  await p.close({ runBeforeUnload: false });
  const q = await play(env, { stage: stageOf(n), save: JSON.stringify(a.save) });
  assert.deepEqual(await q.evaluate(snap, key), a);
  await q.evaluate(() => { for (let i = 0; i < 600; i++) __game.step(1 / 30); });
  noErrors(p); noErrors(q);
});

for (const stage of ['snow', 'jungle']) test(`重なり 設備 ${stage}：建つ順のどの段階でも、設備・開放マス・置き場が重ならない`, async (env) => {
  const p = await play(env, { stage });
  const bad = await p.evaluate(structureOverlaps);
  assert.deepEqual(bad, []); noErrors(p);
});
for (const [w, h] of [[320, 568], [375, 667], [390, 844], [430, 932], [844, 390]]) test(`重なり 表示 ${w}x${h}：文字や枠が重ならず、画面からはみ出さない`, async (env) => {
  const p = await play(env, { w, h, save: fixture('snow-44') });
  assert.deepEqual(await p.evaluate(hudOverlaps), []); noErrors(p);
});

test('版番号：sw.js は公開ファイルの中身から決まっている', async () => {
  const h = createHash('sha256'); for (const f of ['index.html', 'icon.png', 'manifest.json']) h.update(readFileSync(ROOT + f));
  const sw = readFileSync(`${ROOT}sw.js`, 'utf8');
  assert.ok(sw.includes(`shirokuma-${h.digest('hex').slice(0, 10)}'`), 'npm run build をやり直してください');
  for (const f of sw.match(/FILES = \[(.*)\]/)[1].match(/'\.\/[^']+'/g)) readFileSync(ROOT + f.slice(3, -1));
});
test('外部通信なし：自分のファイル以外を取りに行かない', async (env) => {
  const p = await play(env, {}), out = []; p.on('request', r => { if (!r.url().startsWith(env.url) && !/^(data|blob):/.test(r.url())) out.push(r.url()); });
  await p.reload(); await p.waitForTimeout(800); assert.deepEqual(out, []);
});

test('操作：指でドラッグすると歩き、設定の中は押せて遊びが止まらない', async (env) => {
  const p = await play(env, { frozen: false }), at = () => p.evaluate(() => [__game.player.g.position.x, __game.player.g.position.z]);
  const a = await at(); await p.mouse.move(195, 600); await p.mouse.down(); await p.mouse.move(195, 700, { steps: 4 }); await p.waitForTimeout(900); await p.mouse.up();
  const b = await at(); assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.8, `${a} → ${b}`);
  await p.waitForTimeout(400); const c = await at(); await p.waitForTimeout(300); const d = await at(); assert.ok(Math.hypot(d[0] - c[0], d[1] - c[1]) < 0.3, '指を離しても歩き続ける');
  await p.click('#gear'); await p.click('#b-quality'); await p.click('#b-sound'); await p.click('#b-close'); assert.equal(await p.isVisible('#menu'), false); noErrors(p);
});
// ---- 仕組み ----
test('予告：構えの間に円の外へ出れば当たらず、直前なら見切りになる', async (env) => {
  const p = await play(env, {});
  const r = await p.evaluate(() => {
    const g = __game, out = {}; for (const b of g.bears) b.g.position.set(60, 0, 60);
    const put = (kind = 'bear') => { const h = { tx: 20, tz: 20, wait: 999, lair: true }, b = g.spawnBear(h, 20, 20, false, kind); b.g.position.set(20, 0, 20); b.cd = 0; g.player.g.position.set(20, 0, 21); return b; };
    const run = (b, leaveAt) => { const hp = g.player.hp; let t = 0, wind = 0; g.player.cd = 99; while (t < 2) { g.player.cd = 99; g.step(1 / 60); t += 1 / 60; if (b.atk) { wind += 1 / 60; if (leaveAt !== null && b.atk.phase === 'wind' && b.atk.t >= leaveAt) g.player.g.position.set(20, 0, 24.5); if (b.atk.phase === 'rest') break; } } return { hurt: hp - g.player.hp, counter: g.player.counter > 0, wind }; };
    let b = put(); out.stay = run(b, null); b.g.position.set(60, 0, 60); b.alive = false;
    b = put(); out.early = run(b, 0.05); b.g.position.set(60, 0, 60); b.alive = false; g.player.counter = 0;
    b = put(); out.late = run(b, 0.42);
    return out;
  });
  assert.ok(r.stay.hurt > 0 && r.stay.wind > 0.5, JSON.stringify(r)); assert.ok(r.early.hurt === 0 && !r.early.counter, JSON.stringify(r)); assert.ok(r.late.hurt === 0 && r.late.counter, JSON.stringify(r)); noErrors(p);
});
test('連続討伐：続けて倒すと肉が増え、間が空くと0に戻る', async (env) => {
  const p = await play(env, {});
  const r = await p.evaluate(() => {
    const g = __game, h = { tx: 20, tz: 20, wait: 999, lair: true }; const kill = () => { const b = g.spawnBear(h, 20, 20); g.hitBear(b, 999, 0, 0, true); };
    for (let i = 0; i < 12; i++) kill(); const n = g.combo.n; for (let i = 0; i < 100; i++) g.step(1 / 30); return { n, after: g.combo.n, on: document.getElementById('combo').classList.contains('on') };
  });
  assert.deepEqual(r, { n: 12, after: 0, on: false }); noErrors(p);
});
const tap = async (p, text) => { await p.waitForTimeout(450); await p.evaluate(t => [...document.querySelectorAll('#cards button')].find(b => b.textContent.includes(t)).click(), text); };
test('夜の賭け：勝てば倍、負ければ0。途中で閉じても、ごほうびは受け取れる', async (env) => {
  const p = await play(env, { save: fixture('snow-20') });
  const pot = () => p.evaluate(() => ({ pot: __game.cyc.pot, money: __game.S.money, night: __game.cyc.night, phase: __game.cyc.phase, bet: __game.cyc.bet }));
  await p.evaluate(() => { __game.startNight(); __game.endNight(true); }); const a = await pot();
  assert.ok(a.pot > 0 && a.night === 5);
  await tap(p, 'もう1波'); await p.evaluate(() => __game.endNight(true)); const b = await pot(); assert.equal(b.pot, a.pot * 2);
  // ここで閉じて開き直す
  const saved = await p.evaluate(k => { __game.save(); return localStorage.getItem(k); }, keyOf('snow'));
  const q = await play(env, { save: saved }), c = await q.evaluate(() => ({ money: __game.S.money, card: __game.cyc.card, night: __game.cyc.night }));
  assert.deepEqual(c, { money: a.money + b.pot, card: true, night: 5 });
  await tap(p, 'もう1波'); await p.evaluate(() => __game.endNight(false)); const d = await pot();
  assert.ok(d.pot === 0 && d.money === a.money && d.night === 5 && d.phase === 'day'); noErrors(p); noErrors(q);
});
test('負けた夜：到達度が出て、すぐ再挑戦でき、敵の体力が下がる', async (env) => {
  const p = await play(env, { save: fixture('snow-20') });
  await p.evaluate(() => { __game.startNight(); __game.cyc.killed = Math.round(__game.cyc.total * 0.9); __game.endNight(false); });
  assert.match(await p.evaluate(() => document.getElementById('cards').textContent), /90%|89%|91%/);
  await tap(p, '今すぐ再挑戦');
  const r = await p.evaluate(() => ({ phase: __game.cyc.phase, losses: __game.cyc.losses, night: __game.cyc.night, shown: document.getElementById('cards').style.display }));
  assert.deepEqual(r, { phase: 'night', losses: 1, night: 4, shown: 'none' }); noErrors(p);
});
test('強化の組み合わせ：火と氷で2倍、すきを突くと1.5倍', async (env) => {
  const p = await play(env, {});
  const r = await p.evaluate(() => {
    const g = __game, h = { tx: 20, tz: 20, wait: 999, lair: true }, hit = (prep) => { const b = g.spawnBear(h, 20, 20); b.hp = b.maxHp = 1000; prep && prep(b); g.hitBear(b, 10, 0, 0, true); return 1000 - b.hp; };
    const base = hit(), rest = hit(b => { b.atk = { phase: 'rest', t: 0, dur: 1 }; }); g.skills.ice = 1; g.skills.fire = 1; const mix = hit(b => { b.chill = 1; });
    return { base, rest, mix };
  });
  assert.deepEqual(r, { base: 10, rest: 15, mix: 20 }); noErrors(p);
});

const env = await open(), t0 = Date.now(), queue = [...tests]; let failed = 0;
await Promise.all([...Array(4)].map(async () => {
  for (let t; (t = queue.shift());) {
    try { await t.fn(env); console.log('✓', t.name); } catch (e) { failed++; console.log('✗', t.name, '\n   ', String(e.message || e).slice(0, 1800)); }
  }
}));
await env.close();
console.log(`${tests.length - failed}/${tests.length} 合格（${((Date.now() - t0) / 1000).toFixed(0)}秒）`);
process.exit(failed ? 1 : 0);
