// テスト用：手元のサーバーとブラウザー
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(import.meta.url);
function playwright() {
  try { return require('playwright'); } catch (e) { return createRequire(execSync('npm root -g').toString().trim() + '/')('playwright'); }
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
export async function open() {
  const server = createServer(async (q, r) => {
    const p = new URL(q.url, 'http://x').pathname;
    try { const f = await readFile(ROOT + (p === '/' ? 'index.html' : p.slice(1))); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'text/html' }); r.end(f); } catch (e) { r.writeHead(404); r.end(); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await playwright().chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  return { url, browser, close: async () => { await browser.close(); server.close(); } };
}
export const fixture = (n) => readFileSync(`${ROOT}tests/fixtures/${n}.json`, 'utf8');
export const keyOf = (stage) => stage === 'jungle' ? 'shirokuma-jungle-v1' : 'shirokuma-v1';
// 遊びを1ページ開く。frozen なら描画の繰り返しを止め、テスト側が step() で時間を進める
export async function play(env, { stage = 'snow', save = null, w = 390, h = 844, frozen = true, query = '', reuse = null } = {}) {
  const ctx = reuse ? reuse.context() : await env.browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
  const page = await ctx.newPage(); page.errors = [];
  page.on('pageerror', e => page.errors.push(e.stack || String(e)));
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.addInitScript(([k, s, f]) => {
    if (f) window.requestAnimationFrame = () => 0;
    if (s && !localStorage.getItem(k)) localStorage.setItem(k, s);
  }, [keyOf(stage), save, frozen]);
  await page.goto(`${env.url}?stage=${stage}&q=low${query}`);
  await page.waitForFunction(() => window.__game && (!document.getElementById('loading') || document.getElementById('loading').classList.contains('done')), null, { timeout: 30000 });
  return page;
}
