import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // ミューテーションテストでは計測用のコードが入り、最適化が数倍遅くなる
    testTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/domain/**/*.ts', 'src/server/app.ts'],
      // types.ts は型のみ、scenario.ts はデモ用データの生成（要件の対象外）
      exclude: ['src/domain/types.ts', 'src/domain/scenario.ts'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage',
    },
  },
});
