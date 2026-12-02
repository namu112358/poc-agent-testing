// 静的サイト版を dist/ に作る。
//   node scripts/build-static.mjs
// public/ をコピーし、ブラウザ内で動く API（src/browser/main.ts）を local-api.js として束ねる。
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const OUT = 'dist';
mkdirSync(OUT, { recursive: true });
cpSync('public', OUT, { recursive: true });

await build({
  entryPoints: ['src/browser/main.ts'],
  outfile: `${OUT}/local-api.js`,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: true,
});

// 画面のスクリプトより先に読み込ませる
const MARKER = '<script type="module" src="app.js"></script>';
const html = readFileSync(`${OUT}/index.html`, 'utf8');
if (!html.includes(MARKER)) throw new Error('index.html に app.js の読み込みが見つかりません');
writeFileSync(`${OUT}/index.html`, html.replace(MARKER, `<script src="local-api.js"></script>\n    ${MARKER}`));
console.log(`${OUT}/ を作成しました`);
