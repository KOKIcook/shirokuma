# 白熊ストーブ村

iPhone 縦画面向けの 3D ブラウザゲーム。白熊を狩って肉を売り、お金で村を広げ、夜の襲撃からストーブを守る。⚙︎ からジャングルステージに切り替えられる。

遊ぶ: https://kokicook.github.io/shirokuma/

## 直し方

`index.html` と `sw.js` は組み立てて作られるので、直接は書き換えない。直すのは `src/`。

```
npm install
npm run dev      # 手元で動かす
npm run build    # index.html と sw.js を作り直す（版番号は中身から自動で決まる）
npm test         # 起動・保存と読み込み・重なり・仕組みのテスト（Playwright が必要）
```

| 場所 | 中身 |
|---|---|
| `src/core` | 設定と、全体で共有する値 |
| `src/engine` | 描画、まとめ描き、物理、音、操作、地面 |
| `src/art` | 人・動物・荷物・建物の形 |
| `src/game` | 遊びの決まり（敵、夜、売り場、強化、保存など） |
| `tests/fixtures` | 昔の形式も含むセーブ10種。読み込めなくなったらテストが落ちる |

`?debug` でお金と fps 表示、`?q=low` などで画質の固定（high / mid / low）。

使っているライブラリの許諾は [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt)。
