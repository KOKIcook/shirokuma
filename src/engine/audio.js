// 効果音（ZzFX）。最初に波形を作っておき、鳴らすときは高さだけ変える
import { store } from '../core/store.js';
import { ZZFX } from 'zzfx';
import { W } from '../core/state.js';
// 値の並びは ZzFX と同じ：音量, ゆらぎ, 高さ, 立ち上がり, 伸び, 余韻, 波形, 曲がり, 滑り, 滑りの変化, 高さの跳び, 跳ぶ時刻, 反復, 雑音, 変調, 粗さ, 遅れ, 持続, 減衰
const DEF = {
  pop: [0.7, 0, 520, 0, 0.01, 0.06, 0, 1.6, 9],
  coin: [0.5, 0, 1240, 0, 0.02, 0.13, 1, 1.8, 0, 0, 420, 0.04],
  hit: [1.1, 0, 170, 0, 0.02, 0.09, 4, 2.4, -6, 0, 0, 0, 0, 1.1],
  chop: [1.0, 0, 260, 0, 0.01, 0.07, 1, 0.6, -9, 0, 0, 0, 0, 0.9],
  build: [1.1, 0, 392, 0.01, 0.12, 0.34, 1, 1.7, 0, 0, 196, 0.09, 0, 0, 0, 0, 0.06, 0.8, 0.05],
  pay: [0.45, 0, 880, 0, 0.01, 0.05, 0, 1.4, 4],
  hurt: [1.2, 0, 130, 0.01, 0.06, 0.18, 2, 1.7, -3, 0, 0, 0, 0, 0.5],
  shot: [0.65, 0, 380, 0, 0.01, 0.08, 4, 2.8, -13, 0, 0, 0, 0, 0.4],
  sell: [0.7, 0, 660, 0, 0.04, 0.18, 0, 1.6, 0, 0, 330, 0.06],
  growl: [0.7, 0, 95, 0.03, 0.1, 0.16, 2, 1.6, 2, 0, 0, 0, 0, 0.6],
  perfect: [1.1, 0, 880, 0, 0.05, 0.3, 0, 1.4, 0, 0, 440, 0.05, 0, 0, 0, 0, 0.05, 0.7],
  combo: [0.6, 0, 440, 0, 0.02, 0.12, 1, 1.6],
  steam: [0.9, 0, 700, 0.01, 0.05, 0.25, 4, 1, -2, 0, 0, 0, 0, 2],
  boom: [1.8, 0, 68, 0.01, 0.12, 0.45, 4, 2.2, -1, 0, 0, 0, 0, 1.2, 0, 0.1],
  dawn: [1.0, 0, 330, 0.03, 0.22, 0.6, 1, 1.4, 0, 0, 165, 0.12, 0, 0, 0, 0, 0.1, 0.8, 0.06],
};
const GAP = { coin: 0.045, pop: 0.045, pay: 0.05, hit: 0.05 };
const buf = {}, last = {}, run = {};
export const sound = { on: store.getItem('shirokuma-sound') !== '0' };
let wind = null;
export function initAudio() {
  const a = ZZFX.audioContext;
  if (a.state !== 'running') a.resume().catch(() => {});
  if (!buf.pop) for (const k in DEF) buf[k] = [ZZFX.buildSamples(...DEF[k])];
  if (!wind && sound.on) startWind();
}
// 風の音：とても小さく流す
function startWind() {
  const a = ZZFX.audioContext, n = a.sampleRate * 4, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
  let v = 0; for (let i = 0; i < n; i++) { v += (Math.random() * 2 - 1 - v) * 0.02; d[i] = v; }
  for (let i = 0; i < 8000; i++) { const k = i / 8000; d[i] = d[i] * k + d[n - 8000 + i] * (1 - k); }
  const s = a.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = (n - 8000) / a.sampleRate;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
  const g = a.createGain(); g.gain.value = 0.22; s.connect(f).connect(g).connect(a.destination); s.start();
  wind = { g, f };
}
export function updateWind() {
  if (!wind) return;
  wind.f.frequency.value = 380 + Math.sin(W.clock * 0.31) * 130 + 160 * W.nightK;
  wind.g.gain.value = sound.on && !document.hidden ? 0.16 + 0.08 * Math.sin(W.clock * 0.47) + 0.12 * W.nightK : 0;
}
export function sfx(name, step = 0) {
  if (!sound.on || !buf[name] || ZZFX.audioContext.state !== 'running') return;
  const now = ZZFX.audioContext.currentTime, dt = now - (last[name] || -9);
  if (dt < (GAP[name] || 0.05)) return;
  last[name] = now;
  let rate = 0.96 + Math.random() * 0.08;
  if (name === 'coin' || name === 'pop' || name === 'pay') { // 続けて拾うと音が上がっていく
    run[name] = dt < 0.25 ? Math.min(14, (run[name] || 0) + 1) : 0;
    rate = Math.pow(2, run[name] / 24);
  }
  if (step) rate = Math.pow(2, step / 12);
  ZZFX.playSamples(buf[name], 1, rate);
}
export function setSound(on) { sound.on = on; store.setItem('shirokuma-sound', on ? '1' : '0'); if (on) initAudio(); updateWind(); }
document.addEventListener('visibilitychange', updateWind);
