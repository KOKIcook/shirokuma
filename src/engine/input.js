// 操作：どこでもドラッグ（nipplejs）と、パソコン用のキー
import nipplejs from 'nipplejs';
import { W } from '../core/state.js';
import { initAudio } from './audio.js';

export const input = { x: 0, y: 0 };
const zoneEl = document.getElementById('stick'), hintEl = document.getElementById('hint');
const stick = nipplejs.create({ zone: zoneEl, mode: 'dynamic', size: 116, fadeTime: 120, threshold: 0.05, color: { front: 'rgba(255,255,255,.95)', back: 'rgba(50,60,90,.35)' } });
stick.on('move', (e) => {
  const d = e.data, f = Math.min(1, d.force);
  input.x = d.vector.x * f / (Math.hypot(d.vector.x, d.vector.y) || 1); input.y = -d.vector.y * f / (Math.hypot(d.vector.x, d.vector.y) || 1);
  if (f > 0.2) hideHint();
});
stick.on('end', () => { input.x = input.y = 0; });
export function hideHint() { if (!W.hinted) { W.hinted = true; hintEl.style.display = 'none'; } }
export function pauseGame(on) {
  W.paused = on;
  zoneEl.style.pointerEvents = on ? 'none' : 'auto';
  if (on) input.x = input.y = 0;
}
window.addEventListener('pointerdown', initAudio, true);
window.addEventListener('pointerup', initAudio, true);
document.addEventListener('touchmove', (e) => { if (!(e.target.closest && e.target.closest('.sheet'))) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());

export const keys = {};
window.addEventListener('keydown', (e) => { keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = true; initAudio(); });
window.addEventListener('keyup', (e) => { keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
export function moveInput() {
  let x = input.x, y = input.y;
  if (keys.ArrowLeft || keys.a) x -= 1; if (keys.ArrowRight || keys.d) x += 1;
  if (keys.ArrowUp || keys.w) y -= 1; if (keys.ArrowDown || keys.s) y += 1;
  return [x, y];
}
