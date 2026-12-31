// 入口：物理の準備が済んでから、ゲーム本体を読み込む
import { initPhysics } from './engine/physics.js';
initPhysics().then(() => import('./game/loop.js')).then(m => m.start()).catch((e) => {
  console.error(e);
  document.getElementById('loading').innerHTML = '<p>読み込めませんでした。<br>ページを開き直してください。</p>';
});
