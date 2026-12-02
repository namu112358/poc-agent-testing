// モデルベーステスト（操作列 M、docs/test-design/viewpoints.md 4 章）の参照モデルとコマンド。
//
// 参照モデルは、仕様から計算できる最小限の状態だけを持つ（実行済みコマ数、設定、2 つの記録）。
// 残量・実績・計画は予測せず、応答から読んで不変条件で確かめる。
// 不変条件はケースごとに違うので、テスト側が verify として渡す。
import fc from 'fast-check';
import type { DayInfo, DayView, Mode, SlotView, Status } from '../../src/domain/types';
import { newClient, type Client, type Res } from './api';
import { at, SPEC_DAYS } from './spec';

export const TOTAL_SLOTS = 336;
export const MODES: Mode[] = ['OPTIMIZED', 'SELF_CONSUMPTION', 'STANDBY'];

export interface SettingsAt {
  mode: Mode;
  reservePercent: number;
}

export interface Model {
  /** 実行済みコマ数（0〜336。336 が終了） */
  p: number;
  mode: Mode;
  reservePercent: number;
  /** 記録 1: 各コマ（通し番号）を実行した時点の設定 */
  executed: SettingsAt[];
  /** 記録 2: 設定の値が実際に変わった時点の日（0 始まり）とコマ */
  changes: { day: number; slot: number }[];
}

export function newModel(): Model {
  return { p: 0, mode: 'OPTIMIZED', reservePercent: 20, executed: [], changes: [] };
}

function cloneModel(m: Model): Model {
  return { ...m, executed: [...m.executed], changes: [...m.changes] };
}

export interface Verdict {
  status: number;
  code: string | null;
}

const OK: Verdict = { status: 200, code: null };
const reject = (status: number, code: string): Verdict => ({ status, code });

/** EXE-02 → EXE-03 の順に判定する */
export function judgeAdvance(m: Readonly<Model>, slots: number): Verdict {
  if (!Number.isInteger(slots) || slots < 1 || slots > TOTAL_SLOTS) return reject(400, 'INVALID_REQUEST');
  if (m.p + slots > TOTAL_SLOTS) return reject(409, 'END_OF_DATA');
  return OK;
}

export interface SettingsBody {
  mode?: unknown;
  reservePercent?: unknown;
}

const given = (value: unknown) => value !== undefined && value !== null;

/** SET-06（モード → 残量の順）、SET-02、SET-05 */
export function judgeSettings(body: SettingsBody): Verdict {
  if (given(body.mode) && !MODES.includes(body.mode as Mode)) return reject(400, 'INVALID_MODE');
  if (given(body.reservePercent)) {
    const r = body.reservePercent;
    if (typeof r !== 'number' || !Number.isInteger(r) || r < 0 || r > 50) return reject(400, 'INVALID_RESERVE');
  }
  if (!given(body.mode) && !given(body.reservePercent)) return reject(400, 'INVALID_REQUEST');
  return OK;
}

/** API-09。337 以上は質問票 Q8 が未回答なので生成しない */
export function judgeReset(advanceSlots: number | undefined): Verdict {
  if (advanceSlots === undefined) return OK;
  if (!Number.isInteger(advanceSlots) || advanceSlots < 0) return reject(400, 'INVALID_REQUEST');
  return OK;
}

function applyAdvance(m: Model, slots: number): void {
  for (let i = 0; i < slots; i++) m.executed.push({ mode: m.mode, reservePercent: m.reservePercent });
  m.p += slots;
}

/** 値が 1 つでも変わったら true を返す（PLN-03） */
function applySettings(m: Model, body: SettingsBody): boolean {
  const mode = given(body.mode) ? (body.mode as Mode) : m.mode;
  const reservePercent = given(body.reservePercent) ? (body.reservePercent as number) : m.reservePercent;
  const changed = mode !== m.mode || reservePercent !== m.reservePercent;
  m.mode = mode;
  m.reservePercent = reservePercent;
  if (changed) m.changes.push({ day: Math.floor(m.p / 48), slot: m.p % 48 });
  return changed;
}

function applyReset(m: Model, advanceSlots: number | undefined): void {
  Object.assign(m, newModel());
  if (advanceSlots) applyAdvance(m, advanceSlots);
}

// ---- 実機側 ----

export interface Snapshot {
  status: Res<Status>;
  days: Res<DayInfo[]>;
  /** 7 日分の明細（6/1 から順） */
  views: Res<DayView>[];
}

export async function takeSnapshot(client: Client): Promise<Snapshot> {
  const status = await client.status();
  const days = await client.days();
  const views: Res<DayView>[] = [];
  for (const day of SPEC_DAYS) views.push(await client.day(day.date));
  return { status, days, views };
}

/** 応答の本文だけを取り出す（前後の比較用） */
export function bodiesOf(snap: Snapshot) {
  return { status: snap.status.body, days: snap.days.body, views: snap.views.map((v) => v.body) };
}

export interface ExecutedSlot {
  /** 通し番号（6/1 のコマ 0 が 0） */
  index: number;
  day: number;
  view: SlotView;
}

/** 7 日分の全コマを通し番号つきで並べる */
export function allSlots(snap: Snapshot): ExecutedSlot[] {
  return snap.views.flatMap((v, day) => v.body.slots.map((view, slot) => ({ index: day * 48 + slot, day, view })));
}

/** 区分が ACTUAL のコマを 6/1 のコマ 0 から順に並べる */
export function actualSlots(snap: Snapshot): ExecutedSlot[] {
  return allSlots(snap).filter((s) => s.view.status === 'ACTUAL');
}

export type StepKind = 'advance' | 'settings' | 'reset';

export interface StepContext {
  kind: StepKind;
  /** 操作の表記（失敗時の報告用） */
  label: string;
  response: Res<unknown>;
  /** 参照モデルの判定 */
  verdict: Verdict;
  /** 成功した settings で、値が実際に変わったか */
  settingsChanged: boolean;
  before: Snapshot;
  after: Snapshot;
  modelBefore: Model;
  model: Model;
}

export interface Real {
  client: Client;
  /** 直前の操作の後の状態・一覧・明細 */
  snap: Snapshot;
  /** 1 操作ごとに確かめる不変条件 */
  verify: (ctx: StepContext) => void;
}

/** 初期化してから始める */
export async function newReal(verify: Real['verify']): Promise<Real> {
  const client = newClient();
  const reset = await client.reset();
  if (reset.status !== 200) throw new Error(`初期化に失敗: ${reset.status}`);
  return { client, snap: await takeSnapshot(client), verify };
}

async function step(
  m: Model,
  r: Real,
  kind: StepKind,
  label: string,
  verdict: Verdict,
  call: () => Promise<Res<unknown>>,
  apply: () => boolean,
): Promise<void> {
  const before = r.snap;
  const modelBefore = cloneModel(m);
  const response = await call();
  const settingsChanged = verdict.status === 200 ? apply() : false;
  const after = await takeSnapshot(r.client);
  r.snap = after;
  r.verify({ kind, label, response, verdict, settingsChanged, before, after, modelBefore, model: m });
}

// ---- コマンド ----

export type AdvanceSpec = { kind: 'fixed'; slots: number } | { kind: 'remaining' } | { kind: 'over' };

export class AdvanceCommand implements fc.AsyncCommand<Model, Real> {
  constructor(readonly spec: AdvanceSpec) {}

  check(m: Readonly<Model>): boolean {
    // 「残りコマ数ちょうど」は残りが 1 以上、「残りコマ数 + 1」は 336 以下のときだけ
    if (this.spec.kind === 'remaining') return m.p < TOTAL_SLOTS;
    if (this.spec.kind === 'over') return m.p > 0;
    return true;
  }

  async run(m: Model, r: Real): Promise<void> {
    const remaining = TOTAL_SLOTS - m.p;
    const slots =
      this.spec.kind === 'fixed' ? this.spec.slots : this.spec.kind === 'remaining' ? remaining : remaining + 1;
    await step(
      m,
      r,
      'advance',
      `advance(${slots})`,
      judgeAdvance(m, slots),
      () => r.client.advance<unknown>({ slots }),
      () => {
        applyAdvance(m, slots);
        return false;
      },
    );
  }

  toString(): string {
    return this.spec.kind === 'fixed' ? `advance(${this.spec.slots})` : `advance(${this.spec.kind})`;
  }
}

export type SettingsSpec = { kind: 'body'; body: SettingsBody } | { kind: 'same' };

export class SettingsCommand implements fc.AsyncCommand<Model, Real> {
  constructor(readonly spec: SettingsSpec) {}

  /** 終了状態では設定を変えない（質問票 Q6） */
  check(m: Readonly<Model>): boolean {
    return m.p < TOTAL_SLOTS;
  }

  async run(m: Model, r: Real): Promise<void> {
    // same: 現在と同じ値を送る（値が変わらない変更）
    const body: SettingsBody =
      this.spec.kind === 'same' ? { mode: m.mode, reservePercent: m.reservePercent } : this.spec.body;
    await step(
      m,
      r,
      'settings',
      `settings(${JSON.stringify(body)})`,
      judgeSettings(body),
      () => r.client.putSettings<unknown>(body),
      () => applySettings(m, body),
    );
  }

  toString(): string {
    return this.spec.kind === 'same' ? 'settings(same)' : `settings(${JSON.stringify(this.spec.body)})`;
  }
}

export class ResetCommand implements fc.AsyncCommand<Model, Real> {
  /** advanceSlots。undefined は本文なし */
  constructor(readonly advanceSlots: number | undefined) {}

  check(): boolean {
    return true;
  }

  async run(m: Model, r: Real): Promise<void> {
    const k = this.advanceSlots;
    await step(
      m,
      r,
      'reset',
      this.toString(),
      judgeReset(k),
      () => r.client.reset<unknown>(k === undefined ? undefined : { advanceSlots: k }),
      () => {
        applyReset(m, k);
        return false;
      },
    );
  }

  toString(): string {
    return this.advanceSlots === undefined ? 'reset()' : `reset(${this.advanceSlots})`;
  }
}

// ---- 生成 ----

const advanceSpecArb: fc.Arbitrary<AdvanceSpec> = fc.oneof(
  { weight: 6, arbitrary: fc.constantFrom(1, 2, 6, 47, 48, 49).map((slots): AdvanceSpec => ({ kind: 'fixed', slots })) },
  { weight: 3, arbitrary: fc.integer({ min: 1, max: TOTAL_SLOTS }).map((slots): AdvanceSpec => ({ kind: 'fixed', slots })) },
  { weight: 1, arbitrary: fc.constant<AdvanceSpec>({ kind: 'remaining' }) },
  { weight: 2, arbitrary: fc.constantFrom(0, -1, 1.5, 337).map((slots): AdvanceSpec => ({ kind: 'fixed', slots })) },
  { weight: 1, arbitrary: fc.constant<AdvanceSpec>({ kind: 'over' }) },
);

const modeValueArb: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 6, arbitrary: fc.constantFrom<unknown>(...MODES) },
  { weight: 3, arbitrary: fc.constantFrom<unknown>(undefined, null) },
  { weight: 1, arbitrary: fc.constant<unknown>('ECO') },
);

const reserveValueArb: fc.Arbitrary<unknown> = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom<unknown>(0, 20, 50) },
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 50 }) },
  { weight: 3, arbitrary: fc.constantFrom<unknown>(undefined, null) },
  { weight: 1, arbitrary: fc.constantFrom<unknown>(-1, 51, 20.5) },
);

const settingsSpecArb: fc.Arbitrary<SettingsSpec> = fc.oneof(
  {
    weight: 9,
    arbitrary: fc.tuple(modeValueArb, reserveValueArb).map(([mode, reservePercent]): SettingsSpec => {
      const body: SettingsBody = {};
      if (mode !== undefined) body.mode = mode;
      if (reservePercent !== undefined) body.reservePercent = reservePercent;
      return { kind: 'body', body };
    }),
  },
  { weight: 1, arbitrary: fc.constant<SettingsSpec>({ kind: 'same' }) },
);

const resetArgArb: fc.Arbitrary<number | undefined> = fc.oneof(
  { weight: 2, arbitrary: fc.constant<number | undefined>(undefined) },
  { weight: 1, arbitrary: fc.constant<number | undefined>(0) },
  { weight: 2, arbitrary: fc.integer({ min: 1, max: TOTAL_SLOTS }) },
  { weight: 1, arbitrary: fc.constantFrom<number | undefined>(-1, 1.5) },
);

/** 操作列 M。長さは 30 まで */
export const commandsArb = fc.commands(
  [
    fc.oneof(
      { weight: 5, arbitrary: advanceSpecArb.map((spec): fc.AsyncCommand<Model, Real> => new AdvanceCommand(spec)) },
      { weight: 5, arbitrary: settingsSpecArb.map((spec): fc.AsyncCommand<Model, Real> => new SettingsCommand(spec)) },
      { weight: 1, arbitrary: resetArgArb.map((k): fc.AsyncCommand<Model, Real> => new ResetCommand(k)) },
    ),
  ],
  { maxCommands: 30, size: 'max' },
);

/** 参照モデルの日付（6/1 から day 日後）。データは 6/1〜6/7 */
export function dateOf(day: number): string {
  return at(SPEC_DAYS, day).date;
}

/** コマ番号から HH:MM（API-04） */
export function timeOf(slot: number): string {
  return `${String(Math.floor(slot / 2)).padStart(2, '0')}:${slot % 2 === 0 ? '00' : '30'}`;
}
