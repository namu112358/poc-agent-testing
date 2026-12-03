// API-06: 日付の形式（YYYY-MM-DD の前後に余分な文字がないこと）
// ミューテーションゲートで追加したケース（reports/findings/added-cases.md）
import { describe, expect, it } from 'vitest';
import { isValidDate } from '../../src/domain/forecast';

describe('追加: API-06 日付は YYYY-MM-DD 形式の実在する日付', () => {
  it.each([
    ['前に文字がある', 'x2026-06-01'],
    ['年が 5 桁', '12026-06-01'],
    ['符号付きの拡張年', '+002026-06-01'],
    ['前に空白がある', ' 2026-06-01'],
    ['後ろに文字がある', '2026-06-01x'],
    ['日が 3 桁', '2026-06-011'],
    ['時刻付き', '2026-06-01T00:00:00Z'],
    ['後ろに空白がある', '2026-06-01 '],
    ['区切りがスラッシュ', '2026/06/01'],
    ['空文字', ''],
  ])('TC-API-903 [API-06] %s（"%s"）は日付として認めない', (_title, date) => {
    expect(isValidDate(date)).toBe(false);
  });

  it.each([
    ['2026-06-01', true],
    ['2024-02-29', true],
    ['2026-02-29', false],
    ['2026-00-10', false],
    ['2026-06-00', false],
  ])('TC-API-904 [API-06] "%s" が実在する日付かどうかは %s', (date, expected) => {
    expect(isValidDate(date)).toBe(expected);
  });
});
