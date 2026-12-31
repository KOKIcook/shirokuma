// 地面：雪（草）、踏み固めた村の土、ストーブのまわりの雪どけを1枚で描く
import * as THREE from 'three';
import { TH, JUNGLE } from '../core/config.js';
import { zone, W } from '../core/state.js';
import { scene, camTarget } from './view.js';

// つなぎ目のないむら模様
function noiseTex(n = 128) {
  const d = new Uint8Array(n * n * 4), lat = {};
  const r = (x, y, s, k) => { const key = `${x % s},${y % s},${s},${k}`; return lat[key] ?? (lat[key] = Math.random()); };
  const val = (x, y, s, k) => { const u = x / n * s, v = y / n * s, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    return (r(i, j, s, k) * (1 - a) + r(i + 1, j, s, k) * a) * (1 - b) + (r(i, j + 1, s, k) * (1 - a) + r(i + 1, j + 1, s, k) * a) * b; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 2; k++)
    d[(y * n + x) * 4 + k] = 255 * (val(x, y, 4, k) * 0.5 + val(x, y, 8, k) * 0.28 + val(x, y, 16, k) * 0.15 + val(x, y, 32, k) * 0.07);
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
export const ground = { base: 0, baseTo: 0, warm: 7.5, warmTo: 7.5 };
const C = (h) => ({ value: new THREE.Color(h) });
const U = {
  uNoise: { value: noiseTex() }, uZone: { value: new THREE.Vector4(-6, -6, 6, 6) }, uBase: { value: 0 }, uWarm: { value: 7.5 }, uNight: { value: 0 }, uTime: { value: 0 },
  uSnow: C(TH.ground), uShade: C(TH.groundShade), uDirt: C(TH.dirt), uDirt2: C(TH.dirtDark), uBank: C(TH.bank), uGlint: { value: JUNGLE ? 0 : 1 },
};
const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
mat.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, U);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.)).xz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vP; uniform sampler2D uNoise; uniform vec4 uZone; uniform float uBase, uWarm, uNight, uTime, uGlint; uniform vec3 uSnow, uShade, uDirt, uDirt2, uBank;
float hash2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
    .replace('#include <color_fragment>', `
  vec2 n1 = texture2D(uNoise, vP * .021).rg, n2 = texture2D(uNoise, vP * .11 + .37).rg;
  float drift = smoothstep(.34, .66, n1.r * .72 + n2.r * .28);
  vec3 col = mix(uShade, uSnow, drift);
  vec2 ctr = (uZone.xy + uZone.zw) * .5, hs = (uZone.zw - uZone.xy) * .5 + .7;
  vec2 q = abs(vP - ctr) - hs + 1.6;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - 1.6 + (n2.g - .5) * .9;
  float inside = (1. - smoothstep(-.12, .1, d)) * uBase;
  vec3 dirt = mix(uDirt2, uDirt, smoothstep(.3, .62, n2.r * .6 + n1.g * .4));
  dirt *= .94 + .12 * step(.62, texture2D(uNoise, vP * .43).g);
  dirt = mix(dirt, uDirt2 * .82, (1. - smoothstep(0., .5, -d)) * .55);
  float bank = (1. - smoothstep(0., .8, abs(d - .5))) * uBase;
  col = mix(col, uBank, bank * .55);
  col = mix(col, dirt, inside);
  float r = length(vP), melt = 1. - smoothstep(uWarm * .42, uWarm * .62, r + (n2.r - .5) * 3.);
  col = mix(col, mix(uDirt2, uShade, .55), melt * (1. - inside) * .6);
  diffuseColor.rgb = col;`)
    .replace('#include <emissivemap_fragment>', `
  float hot = max(0., 1. - r / uWarm); 
  totalEmissiveRadiance += vec3(1., .4, .12) * hot * hot * (.16 + .34 * uNight) * (1. + .05 * sin(uTime * 7.));
  vec2 cell = floor(vP * 9.); float h = hash2(cell);
  float tw = step(.988, h) * smoothstep(.5, .1, length(fract(vP * 9.) - .5)) * pow(.5 + .5 * sin(uTime * 1.7 + h * 900.), 6.);
  totalEmissiveRadiance += vec3(.8, .9, 1.) * tw * uGlint * (1. - inside) * (1. - melt) * .9;`);
};
const plane = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), mat);
plane.receiveShadow = true; scene.add(plane);
export function showBase(instant) { ground.baseTo = 1; if (instant) ground.base = 1; }
export function updateGroundLook(dt, snap = false) {
  const k = snap ? 1 : Math.min(1, dt * 3.5), z = U.uZone.value; // 敷地がじわっと広がる
  z.x += (zone.minX - z.x) * k; z.y += (zone.minZ - z.y) * k; z.z += (zone.maxX - z.z) * k; z.w += (zone.maxZ - z.w) * k;
  ground.base += (ground.baseTo - ground.base) * k; ground.warm += (ground.warmTo - ground.warm) * k;
  U.uBase.value = ground.base; U.uWarm.value = ground.warm; U.uNight.value = W.nightK; U.uTime.value = W.clock;
}

// ---- 降る雪（動きはすべてGPUで計算） ----
const N = 420, geo = new THREE.BufferGeometry(), p = new Float32Array(N * 3), sd = new Float32Array(N);
for (let i = 0; i < N; i++) { p[i * 3] = Math.random() * 44; p[i * 3 + 1] = Math.random() * 24; p[i * 3 + 2] = Math.random() * 44; sd[i] = Math.random(); }
geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('seed', new THREE.BufferAttribute(sd, 1));
const snowU = { uTime: { value: 0 }, uC: { value: new THREE.Vector2() }, uCol: C(TH.snow), uSize: { value: TH.snowSize }, uH: { value: 800 } };
const snow = new THREE.Points(geo, new THREE.ShaderMaterial({
  uniforms: snowU, transparent: true, depthWrite: false,
  vertexShader: `attribute float seed; uniform float uTime, uSize, uH; uniform vec2 uC; varying float vA;
  void main(){ vec3 q = position; q.y = mod(q.y - uTime * (1.5 + seed * 1.6), 24.); q.x += sin(uTime * .6 + seed * 40.) * .8; q.z += cos(uTime * .5 + seed * 30.) * .5;
    q.xz = mod(q.xz - uC, 44.) - 22. + uC; vec4 mv = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * mv; vA = .55 + .4 * seed;
    gl_PointSize = uSize * uH * (.12 + .16 * seed) * 3.17 / -mv.z / 2.; }`,
  fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(uCol, vA * smoothstep(.5, .15, d)); }',
}));
snow.frustumCulled = false; snow.renderOrder = 5; scene.add(snow);
let st = 0;
export function updateSnow(dt, h) { st += dt * TH.snowSpeed; snowU.uTime.value = st; snowU.uC.value.set(camTarget.x, camTarget.z); snowU.uH.value = h; }
