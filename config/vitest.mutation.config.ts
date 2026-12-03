import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vitest/config';
import base from '../vitest.config';

// ミューテーションテスト用の設定。
// tests/property/ は実寸の蓄電池（10 kWh）で 336 コマを何十回も実行するため、
// 計測用のコードが入ると 1 回の実行に数分かかる。ミューテーションの判定からは外す。
// そのぶん、スコアは実際の検出力より低めに出る。
export default mergeConfig(
  base,
  defineConfig({
    // 設定ファイルの場所ではなく、リポジトリのルートを基準にする
    root: fileURLToPath(new URL('..', import.meta.url)),
    test: { exclude: ['tests/property/**', 'node_modules/**'] },
  }),
);
