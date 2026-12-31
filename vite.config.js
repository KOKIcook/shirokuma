import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
// sw.js の版番号を、出来上がったファイルの中身から自動で決める（変え忘れると端末に古い版が残るため）
const swVersion = () => ({
  name: 'sw-version', apply: 'build', enforce: 'post',
  closeBundle() {
    const h = createHash('sha256');
    for (const f of ['index.html', 'icon.png', 'manifest.json']) h.update(readFileSync(root + f));
    writeFileSync(root + 'sw.js', readFileSync(root + 'src/sw.template.js', 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 10)));
  },
});
export default defineConfig({
  root: root + 'src', base: './', publicDir: false,
  build: { outDir: root, emptyOutDir: false, target: 'safari16', minify: process.env.DEV ? false : undefined, chunkSizeWarningLimit: 9000, reportCompressedSize: false },
  plugins: [viteSingleFile(), swVersion()],
});
