// 文字や絵文字の札：吹き出し、体力バー、地面の印
import * as THREE from 'three';

export const FONT = 'ui-rounded, "Hiragino Maru Gothic ProN", -apple-system, "Hiragino Sans", sans-serif';
export function roundRect(x, l, t, w, h, r) { x.beginPath(); x.roundRect(l, t, w, h, r); }
export function canvasTex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
export function makeCanvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

const texCache = new Map();
export function bubbleTex(text, bg = '#ffffff', fg = '#3a2c22') {
  const key = text + bg + fg;
  if (texCache.has(key)) return texCache.get(key);
  const [c, x] = makeCanvas(256, 128);
  x.shadowColor = 'rgba(40,30,30,.35)'; x.shadowBlur = 8; x.shadowOffsetY = 3;
  x.fillStyle = bg;
  roundRect(x, 12, 8, 232, 94, 44); x.fill();
  x.shadowColor = 'transparent';
  x.beginPath(); x.moveTo(110, 100); x.lineTo(128, 122); x.lineTo(146, 100); x.fill();
  x.fillStyle = fg; x.font = `800 58px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 128, 58, 210);
  const t = canvasTex(c); texCache.set(key, t);
  return t;
}
export function makeSprite(tex, w, h) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false }));
  s.scale.set(w, h, 1); s.renderOrder = 10;
  return s;
}
// 体力バー
const barMats = new Map();
const barMat = (c) => { if (!barMats.has(c)) barMats.set(c, new THREE.SpriteMaterial({ color: c, depthTest: false, fog: false })); return barMats.get(c); };
export function makeBar(w) {
  const g = new THREE.Group();
  const bg = new THREE.Sprite(barMat(0x2a2430)); bg.center.set(0, 0.5); bg.scale.set(w + 0.08, 0.2, 1); bg.position.x = -w / 2 - 0.04; bg.renderOrder = 11;
  const fg = new THREE.Sprite(barMat(0xff4d4d)); fg.center.set(0, 0.5); fg.scale.set(w, 0.12, 1); fg.position.x = -w / 2; fg.renderOrder = 12;
  g.add(bg, fg); g.userData = { fg, w }; g.visible = false;
  return g;
}
export function setBar(bar, ratio, color) {
  bar.userData.fg.scale.x = Math.max(0.001, bar.userData.w * ratio);
  if (color) bar.userData.fg.material = barMat(color);
  bar.visible = ratio < 0.999;
}
// 荷物を置く場所・お金の場所の印
const markGeo = new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), markMats = new Map();
export function zoneMarker(icon) {
  if (!markMats.has(icon)) {
    const [c, x] = makeCanvas(128);
    x.fillStyle = 'rgba(255,255,255,.2)'; roundRect(x, 8, 8, 112, 112, 26); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 6; x.setLineDash([17, 11]); x.lineCap = 'round'; x.stroke();
    x.font = '54px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.globalAlpha = 0.85; x.fillText(icon, 64, 68);
    markMats.set(icon, new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true, depthWrite: false }));
  }
  const m = new THREE.Mesh(markGeo, markMats.get(icon)); m.position.y = 0.05; m.renderOrder = 3;
  return m;
}
