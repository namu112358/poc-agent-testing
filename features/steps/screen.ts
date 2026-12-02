// 語彙表の言葉と、画面・API の表現との対応表。
// 画面の文言や data-testid が変わったときは、このファイルだけを直す。
import type { Locator, Page } from '@playwright/test';

/** データの先頭（コマ 0）の時刻。1 コマは 30 分。 */
const DATA_START_UTC = Date.UTC(2026, 5, 1, 0, 0);
const SLOT_MS = 30 * 60 * 1000;
export const SLOTS_PER_DAY = 48;

/** 運転モード: 語彙表の名前 → API・設定欄の値 */
const MODES: Record<string, string> = {
  最適化: 'OPTIMIZED',
  自家消費: 'SELF_CONSUMPTION',
  待機: 'STANDBY',
};

/** ボタン: 語彙表の名前 → data-testid。advances は押すと時刻が進むもの */
const BUTTONS: Record<string, { testId: string; advances: boolean }> = {
  '30 分進める': { testId: 'advance-1', advances: true },
  '3 時間進める': { testId: 'advance-6', advances: true },
  最初に戻す: { testId: 'reset', advances: false },
};

/** 計画の更新履歴の理由: 語彙表の名前 → 画面の文言 */
const REPLAN_REASONS: Record<string, string> = {
  日次: '1 日の計画を作成',
  設定変更: '設定の変更',
  ずれ検知: '発電量が予測から外れたため補正',
};

/** この日のまとめ: 語彙表の項目 → data-testid */
const SUMMARY_ITEMS: Record<string, string> = {
  消費量: 'sum-load',
  発電量: 'sum-pv',
  買電量: 'sum-import',
  売電量: 'sum-export',
  電気代: 'sum-cost',
  蓄電池なしの場合: 'sum-baseline',
  発電予測の誤差: 'sum-error',
};

/** 明細: 語彙表の列 → 行の中でのセルの位置（0 は時刻） */
const SLOT_COLUMNS: Record<string, number> = {
  区分: 1,
  単価: 2,
  消費: 3,
  発電: 4,
  当初予測: 5,
  充電: 6,
  放電: 7,
  買電: 8,
  売電: 9,
  残量: 10,
};

function lookup<T>(table: Record<string, T>, key: string, kind: string): T {
  const value = table[key];
  if (value === undefined) {
    throw new Error(`語彙表にない${kind}です: "${key}"（使えるのは ${Object.keys(table).join('、')}）`);
  }
  return value;
}

export const modeValue = (name: string) => lookup(MODES, name, '運転モード');
export const buttonInfo = (name: string) => lookup(BUTTONS, name, 'ボタン');
export const replanReasonText = (name: string) => lookup(REPLAN_REASONS, name, '更新履歴の理由');
export const summaryTestId = (name: string) => lookup(SUMMARY_ITEMS, name, 'まとめの項目');
export const slotColumn = (name: string) => lookup(SLOT_COLUMNS, name, '明細の列');

/** "2026-06-03 13:00" → データの先頭からのコマ数（122） */
export function slotsFromStart(dateTime: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(dateTime);
  if (!m) throw new Error(`時刻は "YYYY-MM-DD HH:MM" で書きます: "${dateTime}"`);
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const slots = (Date.UTC(y, mo - 1, d, h, mi) - DATA_START_UTC) / SLOT_MS;
  if (!Number.isInteger(slots) || slots < 0) {
    throw new Error(`時刻は 2026-06-01 00:00 以降の 30 分きざみで書きます: "${dateTime}"`);
  }
  return slots;
}

/** "13:00" → その日のコマ番号（26） */
export function slotOfDay(time: string): number {
  const m = /^(\d{2}):(00|30)$/.exec(time);
  if (!m) throw new Error(`コマの開始時刻は "HH:00" か "HH:30" で書きます: "${time}"`);
  const slot = Number(m[1]) * 2 + (m[2] === '30' ? 1 : 0);
  if (slot >= SLOTS_PER_DAY) throw new Error(`コマの開始時刻が 1 日の範囲を超えています: "${time}"`);
  return slot;
}

export function slotTime(slot: number): string {
  return `${String(Math.floor(slot / 2)).padStart(2, '0')}:${slot % 2 === 0 ? '00' : '30'}`;
}

// 画面の要素
export const nowLabel = (page: Page) => page.getByTestId('now');
export const selectedDate = (page: Page) => page.getByTestId('selected-date');
export const socPercent = (page: Page) => page.getByTestId('soc-percent');
export const notice = (page: Page) => page.getByTestId('notice');
export const modeSelect = (page: Page) => page.getByTestId('mode-select');
export const reserveInput = (page: Page) => page.getByTestId('reserve-input');
export const settingsSave = (page: Page) => page.getByTestId('settings-save');
export const dayTab = (page: Page, date: string) => page.getByTestId(`day-${date}`);
export const slotRows = (page: Page) => page.getByTestId(/^slot-\d+$/);
export const replanItems = (page: Page) => page.getByTestId(/^replan-\d+$/);

/** 明細の 1 つのセル */
export function slotCell(page: Page, time: string, column: string): Locator {
  return page.getByTestId(`slot-${slotOfDay(time)}`).getByRole('cell').nth(slotColumn(column));
}

/** 明細の、ある列の from〜to（両端を含む）の表示を、コマの順に読む */
export async function slotColumnTexts(
  page: Page,
  from: string,
  to: string,
  column: string,
): Promise<Array<{ time: string; text: string }>> {
  const first = slotOfDay(from);
  const last = slotOfDay(to);
  if (first > last) throw new Error(`範囲の始まりが終わりより後です: "${from}" から "${to}"`);
  const col = slotColumn(column);
  const result: Array<{ time: string; text: string }> = [];
  for (let slot = first; slot <= last; slot++) {
    const text = await page.getByTestId(`slot-${slot}`).getByRole('cell').nth(col).innerText();
    result.push({ time: slotTime(slot), text: text.trim() });
  }
  return result;
}
