# 生き残ったミュータント

ミューテーションスコア 35.3%（検出 212 / 対象 601）。
以下の変更を実装に加えても、失敗するテストがなかった。

| 場所 | 状態 | 変異の種類 | 元の行 | 置換後 |
|---|---|---|---|---|
| src/domain/config.ts:17 | 生存 | ArithmeticOperator | `export const PV_SLOT_RATED_WH = PV_CAPACITY_W / 2;` | `PV_CAPACITY_W * 2` |
| src/domain/config.ts:22 | 生存 | ObjectLiteral | `export const DEFAULT_SETTINGS: Settings = { mode: 'OPTIMIZED', reservePercent: 20 };` | `{}` |
| src/domain/config.ts:22 | 生存 | StringLiteral | `export const DEFAULT_SETTINGS: Settings = { mode: 'OPTIMIZED', reservePercent: 20 };` | `""` |
| src/domain/config.ts:30 | 生存 | ArrayDeclaration | `export const CLEAR_SKY_PERCENT: readonly number[] = [` | `[]` |
| src/domain/config.ts:35 | 生存 | ObjectLiteral | `export const WEATHER_PERCENT: Record<Weather, number> = { SUNNY: 100, CLOUDY: 45, RAINY: 15 };` | `{}` |
| src/domain/control.ts:6 | 生存 | ArithmeticOperator | `const gainPerStep = (ACTION_STEP_WH * battery.chargeEfficiencyPercent) / 100;` | `ACTION_STEP_WH * battery.chargeEfficiencyPercent * 100` |
| src/domain/control.ts:6 | 生存 | ArithmeticOperator | `const gainPerStep = (ACTION_STEP_WH * battery.chargeEfficiencyPercent) / 100;` | `ACTION_STEP_WH / battery.chargeEfficiencyPercent` |
| src/domain/control.ts:7 | 生存 | ArithmeticOperator | `return Math.max(0, Math.floor((battery.capacityWh - socWh) / gainPerStep)) * ACTION_STEP_WH;` | `Math.max(0, Math.floor((battery.capacityWh - socWh) / gainPerStep)) / ACTION_STE` |
| src/domain/control.ts:7 | 生存 | ArithmeticOperator | `return Math.max(0, Math.floor((battery.capacityWh - socWh) / gainPerStep)) * ACTION_STEP_WH;` | `(battery.capacityWh - socWh) * gainPerStep` |
| src/domain/control.ts:7 | 生存 | MethodExpression | `return Math.max(0, Math.floor((battery.capacityWh - socWh) / gainPerStep)) * ACTION_STEP_WH;` | `Math.min(0, Math.floor((battery.capacityWh - socWh) / gainPerStep))` |
| src/domain/control.ts:7 | 生存 | ArithmeticOperator | `return Math.max(0, Math.floor((battery.capacityWh - socWh) / gainPerStep)) * ACTION_STEP_WH;` | `battery.capacityWh + socWh` |
| src/domain/control.ts:12 | 生存 | ArithmeticOperator | `return (chargeWh * battery.chargeEfficiencyPercent) / 100;` | `chargeWh / battery.chargeEfficiencyPercent` |
| src/domain/control.ts:23 | 生存 | ArithmeticOperator | `const surplus = pvWh - loadWh;` | `pvWh + loadWh` |
| src/domain/control.ts:24 | 生存 | ConditionalExpression | `if (surplus > 0) {` | `true` |
| src/domain/control.ts:24 | 生存 | ConditionalExpression | `if (surplus > 0) {` | `false` |
| src/domain/control.ts:24 | 生存 | EqualityOperator | `if (surplus > 0) {` | `surplus <= 0` |
| src/domain/control.ts:24 | 生存 | EqualityOperator | `if (surplus > 0) {` | `surplus >= 0` |
| src/domain/control.ts:24 | 生存 | BlockStatement | `if (surplus > 0) {` | `{}` |
| src/domain/control.ts:25 | 生存 | ArithmeticOperator | `const wanted = Math.floor(surplus / ACTION_STEP_WH) * ACTION_STEP_WH;` | `Math.floor(surplus / ACTION_STEP_WH) / ACTION_STEP_WH` |
| src/domain/control.ts:25 | 生存 | ArithmeticOperator | `const wanted = Math.floor(surplus / ACTION_STEP_WH) * ACTION_STEP_WH;` | `surplus * ACTION_STEP_WH` |
| src/domain/control.ts:26 | 生存 | MethodExpression | `return { chargeWh: Math.min(wanted, battery.maxChargeWh, chargeRoomWh(socWh, battery)), dischargeWh: 0 };` | `Math.max(wanted, battery.maxChargeWh, chargeRoomWh(socWh, battery))` |
| src/domain/control.ts:26 | 生存 | ObjectLiteral | `return { chargeWh: Math.min(wanted, battery.maxChargeWh, chargeRoomWh(socWh, battery)), dischargeWh: 0 };` | `{}` |
| src/domain/control.ts:28 | 生存 | ObjectLiteral | `return {` | `{}` |
| src/domain/control.ts:30 | 生存 | UnaryOperator | `dischargeWh: Math.min(-surplus, battery.maxDischargeWh, Math.max(0, socWh - reserveWh)),` | `+surplus` |
| src/domain/control.ts:30 | 生存 | MethodExpression | `dischargeWh: Math.min(-surplus, battery.maxDischargeWh, Math.max(0, socWh - reserveWh)),` | `Math.max(-surplus, battery.maxDischargeWh, Math.max(0, socWh - reserveWh))` |
| src/domain/control.ts:30 | 生存 | MethodExpression | `dischargeWh: Math.min(-surplus, battery.maxDischargeWh, Math.max(0, socWh - reserveWh)),` | `Math.min(0, socWh - reserveWh)` |
| src/domain/control.ts:30 | 生存 | ArithmeticOperator | `dischargeWh: Math.min(-surplus, battery.maxDischargeWh, Math.max(0, socWh - reserveWh)),` | `socWh + reserveWh` |
| src/domain/control.ts:43 | 生存 | ConditionalExpression | `if (planned.dischargeWh > 0) {` | `false` |
| src/domain/control.ts:43 | 生存 | EqualityOperator | `if (planned.dischargeWh > 0) {` | `planned.dischargeWh <= 0` |
| src/domain/control.ts:43 | 生存 | ConditionalExpression | `if (planned.dischargeWh > 0) {` | `true` |
| src/domain/control.ts:43 | 生存 | EqualityOperator | `if (planned.dischargeWh > 0) {` | `planned.dischargeWh >= 0` |
| src/domain/control.ts:43 | 生存 | BlockStatement | `if (planned.dischargeWh > 0) {` | `{}` |
| src/domain/control.ts:44 | 生存 | ArithmeticOperator | `const deficit = Math.max(0, loadWh - pvWh);` | `loadWh + pvWh` |
| src/domain/control.ts:45 | 生存 | MethodExpression | `return { chargeWh: 0, dischargeWh: Math.min(planned.dischargeWh, deficit, Math.max(0, socWh - reserveWh)) };` | `Math.min(0, socWh - reserveWh)` |
| src/domain/control.ts:45 | 生存 | ArithmeticOperator | `return { chargeWh: 0, dischargeWh: Math.min(planned.dischargeWh, deficit, Math.max(0, socWh - reserveWh)) };` | `socWh + reserveWh` |
| src/domain/control.ts:60 | 未実行 | ObjectLiteral | `if (mode === 'STANDBY') return { chargeWh: 0, dischargeWh: 0 };` | `{}` |
| src/domain/control.ts:60 | 生存 | ConditionalExpression | `if (mode === 'STANDBY') return { chargeWh: 0, dischargeWh: 0 };` | `true` |
| src/domain/control.ts:60 | 生存 | ConditionalExpression | `if (mode === 'STANDBY') return { chargeWh: 0, dischargeWh: 0 };` | `false` |
| src/domain/control.ts:60 | 生存 | EqualityOperator | `if (mode === 'STANDBY') return { chargeWh: 0, dischargeWh: 0 };` | `mode !== 'STANDBY'` |
| src/domain/control.ts:60 | 生存 | StringLiteral | `if (mode === 'STANDBY') return { chargeWh: 0, dischargeWh: 0 };` | `""` |
| src/domain/control.ts:61 | 生存 | ConditionalExpression | `if (mode === 'SELF_CONSUMPTION') return selfConsumptionAction(loadWh, pvWh, socWh, reserveWh, battery);` | `true` |
| src/domain/control.ts:61 | 生存 | ConditionalExpression | `if (mode === 'SELF_CONSUMPTION') return selfConsumptionAction(loadWh, pvWh, socWh, reserveWh, battery);` | `false` |
| src/domain/control.ts:61 | 生存 | EqualityOperator | `if (mode === 'SELF_CONSUMPTION') return selfConsumptionAction(loadWh, pvWh, socWh, reserveWh, battery);` | `mode !== 'SELF_CONSUMPTION'` |
| src/domain/control.ts:61 | 生存 | StringLiteral | `if (mode === 'SELF_CONSUMPTION') return selfConsumptionAction(loadWh, pvWh, socWh, reserveWh, battery);` | `""` |
| src/domain/control.ts:80 | 生存 | BlockStatement | `export function costMilliYen(importWh: number, exportWh: number, price: number, sellPrice: number): number {` | `{}` |
| src/domain/control.ts:81 | 生存 | ArithmeticOperator | `return importWh * price - exportWh * sellPrice;` | `importWh * price + exportWh * sellPrice` |
| src/domain/control.ts:81 | 生存 | ArithmeticOperator | `return importWh * price - exportWh * sellPrice;` | `importWh / price` |
| src/domain/control.ts:81 | 生存 | ArithmeticOperator | `return importWh * price - exportWh * sellPrice;` | `exportWh / sellPrice` |
| src/domain/errors.ts:24 | 生存 | StringLiteral | `this.name = 'EnergyError';` | `""` |
| src/domain/forecast.ts:4 | 生存 | ArrayDeclaration | `const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];` | `[]` |
| src/domain/forecast.ts:4 | 生存 | StringLiteral | `const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];` | `""` |
| src/domain/forecast.ts:4 | 生存 | StringLiteral | `const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];` | `""` |
| src/domain/forecast.ts:4 | 生存 | StringLiteral | `const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];` | `""` |
| src/domain/forecast.ts:4 | 生存 | StringLiteral | `const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];` | `""` |
| src/domain/forecast.ts:4 | 生存 | StringLiteral | `const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];` | `""` |
| src/domain/forecast.ts:4 | 生存 | StringLiteral | `const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];` | `""` |
| src/domain/forecast.ts:4 | 生存 | StringLiteral | `const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];` | `""` |
| src/domain/forecast.ts:6 | 生存 | BlockStatement | `export function floor10(value: number): number {` | `{}` |
| src/domain/forecast.ts:7 | 生存 | ArithmeticOperator | `return Math.floor(value / 10) * 10;` | `value * 10` |
| src/domain/forecast.ts:11 | 生存 | StringLiteral | `const hour = String(Math.floor(slot / 2)).padStart(2, '0');` | `""` |
| src/domain/forecast.ts:12 | 生存 | ConditionalExpression | `return `${hour}:${slot % 2 === 0 ? '00' : '30'}`;` | `true` |
| src/domain/forecast.ts:12 | 生存 | StringLiteral | `return `${hour}:${slot % 2 === 0 ? '00' : '30'}`;` | `""` |
| src/domain/forecast.ts:16 | 未実行 | BooleanLiteral | `if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;` | `true` |
| src/domain/forecast.ts:16 | 生存 | ConditionalExpression | `if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;` | `false` |
| src/domain/forecast.ts:16 | 生存 | Regex | `if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;` | `/\d{4}-\d{2}-\d{2}$/` |
| src/domain/forecast.ts:16 | 生存 | Regex | `if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;` | `/^\d{4}-\d{2}-\d{2}/` |
| src/domain/forecast.ts:18 | 生存 | ConditionalExpression | `return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;` | `true` |
| src/domain/forecast.ts:18 | 生存 | LogicalOperator | `return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;` | `!Number.isNaN(parsed.getTime()) \|\| parsed.toISOString().slice(0, 10) === date` |
| src/domain/forecast.ts:18 | 生存 | ConditionalExpression | `return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;` | `true` |
| src/domain/forecast.ts:21 | 生存 | BlockStatement | `export function weekdayOf(date: string): string {` | `{}` |
| src/domain/forecast.ts:26 | 生存 | BlockStatement | `export function isHoliday(date: string): boolean {` | `{}` |
| src/domain/forecast.ts:27 | 生存 | StringLiteral | `const day = new Date(`${date}T00:00:00Z`).getUTCDay();` | ```` |
| src/domain/forecast.ts:28 | 生存 | ConditionalExpression | `return day === 0 \|\| day === 6;` | `true` |
| src/domain/forecast.ts:28 | 生存 | ConditionalExpression | `return day === 0 \|\| day === 6;` | `false` |
| src/domain/forecast.ts:28 | 生存 | ConditionalExpression | `return day === 0 \|\| day === 6;` | `false` |
| src/domain/forecast.ts:28 | 生存 | LogicalOperator | `return day === 0 \|\| day === 6;` | `day === 0 && day === 6` |
| src/domain/forecast.ts:28 | 生存 | EqualityOperator | `return day === 0 \|\| day === 6;` | `day !== 0` |
| src/domain/forecast.ts:28 | 生存 | ConditionalExpression | `return day === 0 \|\| day === 6;` | `false` |
| src/domain/forecast.ts:28 | 生存 | EqualityOperator | `return day === 0 \|\| day === 6;` | `day !== 6` |
| src/domain/forecast.ts:31 | 生存 | BlockStatement | `export function priceAt(slot: number): number {` | `{}` |
| src/domain/forecast.ts:36 | 生存 | ObjectLiteral | `return Array.from({ length: SLOTS_PER_DAY }, (_, slot) => priceAt(slot));` | `{}` |
| src/domain/forecast.ts:36 | 生存 | ArrowFunction | `return Array.from({ length: SLOTS_PER_DAY }, (_, slot) => priceAt(slot));` | `() => undefined` |
| src/domain/forecast.ts:40 | 生存 | BlockStatement | `export function clearSkyWh(slot: number): number {` | `{}` |
| src/domain/forecast.ts:41 | 生存 | ArithmeticOperator | `return floor10((PV_SLOT_RATED_WH * (CLEAR_SKY_PERCENT[slot] as number)) / 100);` | `PV_SLOT_RATED_WH * (CLEAR_SKY_PERCENT[slot] as number) * 100` |
| src/domain/forecast.ts:41 | 生存 | ArithmeticOperator | `return floor10((PV_SLOT_RATED_WH * (CLEAR_SKY_PERCENT[slot] as number)) / 100);` | `PV_SLOT_RATED_WH / (CLEAR_SKY_PERCENT[slot] as number)` |
| src/domain/forecast.ts:46 | 生存 | ObjectLiteral | `return Array.from({ length: SLOTS_PER_DAY }, (_, slot) => {` | `{}` |
| src/domain/forecast.ts:46 | 生存 | BlockStatement | `return Array.from({ length: SLOTS_PER_DAY }, (_, slot) => {` | `{}` |
| src/domain/forecast.ts:47 | 生存 | ConditionalExpression | `const factor = WEATHER_PERCENT[slot < SLOTS_PER_DAY / 2 ? weather.am : weather.pm];` | `true` |
| src/domain/forecast.ts:47 | 生存 | ConditionalExpression | `const factor = WEATHER_PERCENT[slot < SLOTS_PER_DAY / 2 ? weather.am : weather.pm];` | `false` |
| src/domain/forecast.ts:47 | 生存 | EqualityOperator | `const factor = WEATHER_PERCENT[slot < SLOTS_PER_DAY / 2 ? weather.am : weather.pm];` | `slot <= SLOTS_PER_DAY / 2` |
| src/domain/forecast.ts:47 | 生存 | EqualityOperator | `const factor = WEATHER_PERCENT[slot < SLOTS_PER_DAY / 2 ? weather.am : weather.pm];` | `slot >= SLOTS_PER_DAY / 2` |
| src/domain/forecast.ts:47 | 生存 | ArithmeticOperator | `const factor = WEATHER_PERCENT[slot < SLOTS_PER_DAY / 2 ? weather.am : weather.pm];` | `SLOTS_PER_DAY * 2` |
| src/domain/forecast.ts:48 | 生存 | ArithmeticOperator | `return floor10((PV_SLOT_RATED_WH * (CLEAR_SKY_PERCENT[slot] as number) * factor) / 10_000);` | `PV_SLOT_RATED_WH * (CLEAR_SKY_PERCENT[slot] as number) * factor * 10_000` |
| src/domain/forecast.ts:57 | 生存 | ArrowFunction | `(_, slot) => (pattern.find((band) => slot >= band.from && slot < band.to) as { wh: number }).wh,` | `() => undefined` |
| src/domain/forecast.ts:71 | 生存 | ArrowFunction | `return original.map((wh, slot) =>` | `() => undefined` |
| src/domain/forecast.ts:72 | 生存 | ConditionalExpression | `slot < fromSlot ? wh : Math.min(floor10((wh * cumulativeActualWh) / cumulativeForecastWh), clearSkyWh(slot)),` | `true` |
| src/domain/forecast.ts:72 | 生存 | ConditionalExpression | `slot < fromSlot ? wh : Math.min(floor10((wh * cumulativeActualWh) / cumulativeForecastWh), clearSkyWh(slot)),` | `false` |
| src/domain/forecast.ts:72 | 生存 | EqualityOperator | `slot < fromSlot ? wh : Math.min(floor10((wh * cumulativeActualWh) / cumulativeForecastWh), clearSkyWh(slot)),` | `slot >= fromSlot` |
| src/domain/forecast.ts:72 | 生存 | EqualityOperator | `slot < fromSlot ? wh : Math.min(floor10((wh * cumulativeActualWh) / cumulativeForecastWh), clearSkyWh(slot)),` | `slot <= fromSlot` |
| src/domain/forecast.ts:72 | 生存 | MethodExpression | `slot < fromSlot ? wh : Math.min(floor10((wh * cumulativeActualWh) / cumulativeForecastWh), clearSkyWh(slot)),` | `Math.max(floor10(wh * cumulativeActualWh / cumulativeForecastWh), clearSkyWh(slo` |
| src/domain/forecast.ts:72 | 生存 | ArithmeticOperator | `slot < fromSlot ? wh : Math.min(floor10((wh * cumulativeActualWh) / cumulativeForecastWh), clearSkyWh(slot)),` | `wh * cumulativeActualWh * cumulativeForecastWh` |
| src/domain/forecast.ts:72 | 生存 | ArithmeticOperator | `slot < fromSlot ? wh : Math.min(floor10((wh * cumulativeActualWh) / cumulativeForecastWh), clearSkyWh(slot)),` | `wh / cumulativeActualWh` |
| src/domain/home.ts:31 | 生存 | StringLiteral | `const MODES: readonly Mode[] = ['OPTIMIZED', 'SELF_CONSUMPTION', 'STANDBY'];` | `""` |
| src/domain/home.ts:31 | 生存 | StringLiteral | `const MODES: readonly Mode[] = ['OPTIMIZED', 'SELF_CONSUMPTION', 'STANDBY'];` | `""` |
| src/domain/home.ts:46 | 生存 | ArrayDeclaration | `private days: DayRecord[] = [];` | `["Stryker was here"]` |
| src/domain/home.ts:50 | 生存 | ObjectLiteral | `private settings: Settings = { ...DEFAULT_SETTINGS };` | `{}` |
| src/domain/home.ts:64 | 生存 | ArrayDeclaration | `pvForecast: [...pvOriginal],` | `[]` |
| src/domain/home.ts:65 | 生存 | ArrayDeclaration | `plan: Array<Flow \| null>(SLOTS_PER_DAY).fill(null),` | `Array()` |
| src/domain/home.ts:66 | 生存 | ArrayDeclaration | `actual: Array<Flow \| null>(SLOTS_PER_DAY).fill(null),` | `Array()` |
| src/domain/home.ts:73 | 生存 | ObjectLiteral | `this.settings = { ...DEFAULT_SETTINGS };` | `{}` |
| src/domain/home.ts:74 | 生存 | StringLiteral | `this.replan(0, 0, 'DAILY');` | `""` |
| src/domain/home.ts:75 | 未実行 | CallExpression | `if (advanceSlots > 0) this.advance(advanceSlots);` | `;` |
| src/domain/home.ts:75 | 生存 | ConditionalExpression | `if (advanceSlots > 0) this.advance(advanceSlots);` | `false` |
| src/domain/home.ts:87 | 生存 | ArithmeticOperator | `socPercent: Math.round((this.socWh / BATTERY.capacityWh) * 1000) / 10,` | `this.socWh / BATTERY.capacityWh / 1000` |
| src/domain/home.ts:87 | 生存 | ArithmeticOperator | `socPercent: Math.round((this.socWh / BATTERY.capacityWh) * 1000) / 10,` | `Math.round(this.socWh / BATTERY.capacityWh * 1000) * 10` |
| src/domain/home.ts:87 | 生存 | ArithmeticOperator | `socPercent: Math.round((this.socWh / BATTERY.capacityWh) * 1000) / 10,` | `this.socWh * BATTERY.capacityWh` |
| src/domain/home.ts:89 | 生存 | ObjectLiteral | `settings: { ...this.settings },` | `{}` |
| src/domain/home.ts:90 | 生存 | ObjectLiteral | `battery: { ...BATTERY },` | `{}` |
| src/domain/home.ts:101 | 未実行 | StringLiteral | `if (!isValidDate(date)) throw new EnergyError('INVALID_DATE', '日付は YYYY-MM-DD 形式で指定してください');` | `""` |
| src/domain/home.ts:101 | 未実行 | StringLiteral | `if (!isValidDate(date)) throw new EnergyError('INVALID_DATE', '日付は YYYY-MM-DD 形式で指定してください');` | `""` |
| src/domain/home.ts:101 | 生存 | ConditionalExpression | `if (!isValidDate(date)) throw new EnergyError('INVALID_DATE', '日付は YYYY-MM-DD 形式で指定してください');` | `false` |
| src/domain/home.ts:103 | 未実行 | StringLiteral | `if (index < 0) throw new EnergyError('UNKNOWN_DATE', `${date} のデータはありません`);` | `""` |
| src/domain/home.ts:103 | 未実行 | StringLiteral | `if (index < 0) throw new EnergyError('UNKNOWN_DATE', `${date} のデータはありません`);` | ```` |
| src/domain/home.ts:103 | 生存 | ConditionalExpression | `if (index < 0) throw new EnergyError('UNKNOWN_DATE', `${date} のデータはありません`);` | `false` |
| src/domain/home.ts:109 | 生存 | LogicalOperator | `const plan = day.plan[slot] ?? null;` | `day.plan[slot] && null` |
| src/domain/home.ts:114 | 未実行 | StringLiteral | `status: actual ? 'ACTUAL' : plan ? 'PLANNED' : 'FORECAST',` | `""` |
| src/domain/home.ts:114 | 生存 | StringLiteral | `status: actual ? 'ACTUAL' : plan ? 'PLANNED' : 'FORECAST',` | `""` |
| src/domain/home.ts:114 | 生存 | StringLiteral | `status: actual ? 'ACTUAL' : plan ? 'PLANNED' : 'FORECAST',` | `""` |
| src/domain/home.ts:115 | 生存 | ObjectLiteral | `forecast: {` | `{}` |
| src/domain/home.ts:130 | 生存 | ConditionalExpression | `projectable: info.state !== 'FUTURE',` | `true` |
| src/domain/home.ts:130 | 生存 | EqualityOperator | `projectable: info.state !== 'FUTURE',` | `info.state === 'FUTURE'` |
| src/domain/home.ts:130 | 生存 | ConditionalExpression | `projectable: info.state !== 'FUTURE',` | `false` |
| src/domain/home.ts:130 | 生存 | StringLiteral | `projectable: info.state !== 'FUTURE',` | `""` |
| src/domain/home.ts:139 | 未実行 | BlockStatement | `if ((input?.mode ?? null) === null && (input?.reservePercent ?? null) === null) {` | `{}` |
| src/domain/home.ts:139 | 生存 | ConditionalExpression | `if ((input?.mode ?? null) === null && (input?.reservePercent ?? null) === null) {` | `false` |
| src/domain/home.ts:139 | 生存 | ConditionalExpression | `if ((input?.mode ?? null) === null && (input?.reservePercent ?? null) === null) {` | `true` |
| src/domain/home.ts:139 | 生存 | EqualityOperator | `if ((input?.mode ?? null) === null && (input?.reservePercent ?? null) === null) {` | `(input?.mode ?? null) !== null` |
| src/domain/home.ts:139 | 生存 | LogicalOperator | `if ((input?.mode ?? null) === null && (input?.reservePercent ?? null) === null) {` | `input?.mode && null` |
| src/domain/home.ts:139 | 生存 | OptionalChaining | `if ((input?.mode ?? null) === null && (input?.reservePercent ?? null) === null) {` | `input.mode` |
| src/domain/home.ts:139 | 生存 | OptionalChaining | `if ((input?.mode ?? null) === null && (input?.reservePercent ?? null) === null) {` | `input.reservePercent` |
| src/domain/home.ts:140 | 未実行 | StringLiteral | `throw new EnergyError('INVALID_REQUEST', '運転モードまたは停電時用の残量を指定してください');` | `""` |
| src/domain/home.ts:140 | 未実行 | StringLiteral | `throw new EnergyError('INVALID_REQUEST', '運転モードまたは停電時用の残量を指定してください');` | `""` |
| src/domain/home.ts:144 | 未実行 | BlockStatement | `if (!MODES.includes(mode)) {` | `{}` |
| src/domain/home.ts:144 | 生存 | ConditionalExpression | `if (!MODES.includes(mode)) {` | `false` |
| src/domain/home.ts:145 | 未実行 | StringLiteral | `throw new EnergyError('INVALID_MODE', '運転モードは OPTIMIZED / SELF_CONSUMPTION / STANDBY のいずれかです');` | `""` |
| src/domain/home.ts:145 | 未実行 | StringLiteral | `throw new EnergyError('INVALID_MODE', '運転モードは OPTIMIZED / SELF_CONSUMPTION / STANDBY のいずれかです');` | `""` |
| src/domain/home.ts:147 | 生存 | ConditionalExpression | `if (!Number.isInteger(reservePercent) \|\| reservePercent < 0 \|\| reservePercent > MAX_RESERVE_PERCENT) {` | `false` |
| src/domain/home.ts:147 | 生存 | LogicalOperator | `if (!Number.isInteger(reservePercent) \|\| reservePercent < 0 \|\| reservePercent > MAX_RESERVE_PERCENT) {` | `!Number.isInteger(reservePercent) && reservePercent < 0` |
| src/domain/home.ts:147 | 生存 | ConditionalExpression | `if (!Number.isInteger(reservePercent) \|\| reservePercent < 0 \|\| reservePercent > MAX_RESERVE_PERCENT) {` | `false` |
| src/domain/home.ts:147 | 生存 | EqualityOperator | `if (!Number.isInteger(reservePercent) \|\| reservePercent < 0 \|\| reservePercent > MAX_RESERVE_PERCENT) {` | `reservePercent <= 0` |
| src/domain/home.ts:147 | 生存 | EqualityOperator | `if (!Number.isInteger(reservePercent) \|\| reservePercent < 0 \|\| reservePercent > MAX_RESERVE_PERCENT) {` | `reservePercent >= MAX_RESERVE_PERCENT` |
| src/domain/home.ts:148 | 生存 | StringLiteral | `throw new EnergyError('INVALID_RESERVE', `停電時用の残量は 0〜${MAX_RESERVE_PERCENT} の整数（%）で指定してください`);` | ```` |
| src/domain/home.ts:150 | 未実行 | ConditionalExpression | `const changed = mode !== this.settings.mode \|\| reservePercent !== this.settings.reservePercent;` | `false` |
| src/domain/home.ts:150 | 未実行 | EqualityOperator | `const changed = mode !== this.settings.mode \|\| reservePercent !== this.settings.reservePercent;` | `reservePercent === this.settings.reservePercent` |
| src/domain/home.ts:150 | 生存 | ConditionalExpression | `const changed = mode !== this.settings.mode \|\| reservePercent !== this.settings.reservePercent;` | `true` |
| src/domain/home.ts:150 | 生存 | ConditionalExpression | `const changed = mode !== this.settings.mode \|\| reservePercent !== this.settings.reservePercent;` | `false` |
| src/domain/home.ts:150 | 生存 | LogicalOperator | `const changed = mode !== this.settings.mode \|\| reservePercent !== this.settings.reservePercent;` | `mode !== this.settings.mode && reservePercent !== this.settings.reservePercent` |
| src/domain/home.ts:150 | 生存 | ConditionalExpression | `const changed = mode !== this.settings.mode \|\| reservePercent !== this.settings.reservePercent;` | `false` |
| src/domain/home.ts:150 | 生存 | EqualityOperator | `const changed = mode !== this.settings.mode \|\| reservePercent !== this.settings.reservePercent;` | `mode === this.settings.mode` |
| src/domain/home.ts:152 | 生存 | ConditionalExpression | `if (changed && this.cursor < this.totalSlots) {` | `true` |
| src/domain/home.ts:152 | 生存 | ConditionalExpression | `if (changed && this.cursor < this.totalSlots) {` | `false` |
| src/domain/home.ts:152 | 生存 | LogicalOperator | `if (changed && this.cursor < this.totalSlots) {` | `changed \|\| this.cursor < this.totalSlots` |
| src/domain/home.ts:152 | 生存 | ConditionalExpression | `if (changed && this.cursor < this.totalSlots) {` | `true` |
| src/domain/home.ts:152 | 生存 | EqualityOperator | `if (changed && this.cursor < this.totalSlots) {` | `this.cursor >= this.totalSlots` |
| src/domain/home.ts:152 | 生存 | EqualityOperator | `if (changed && this.cursor < this.totalSlots) {` | `this.cursor <= this.totalSlots` |
| src/domain/home.ts:152 | 生存 | BlockStatement | `if (changed && this.cursor < this.totalSlots) {` | `{}` |
| src/domain/home.ts:153 | 生存 | ArithmeticOperator | `this.replan(Math.floor(this.cursor / SLOTS_PER_DAY), this.cursor % SLOTS_PER_DAY, 'SETTINGS');` | `this.cursor * SLOTS_PER_DAY` |
| src/domain/home.ts:153 | 生存 | ArithmeticOperator | `this.replan(Math.floor(this.cursor / SLOTS_PER_DAY), this.cursor % SLOTS_PER_DAY, 'SETTINGS');` | `this.cursor * SLOTS_PER_DAY` |
| src/domain/home.ts:153 | 生存 | StringLiteral | `this.replan(Math.floor(this.cursor / SLOTS_PER_DAY), this.cursor % SLOTS_PER_DAY, 'SETTINGS');` | `""` |
| src/domain/home.ts:160 | 未実行 | BlockStatement | `if (!Number.isInteger(slots) \|\| slots < 1 \|\| slots > this.totalSlots) {` | `{}` |
| src/domain/home.ts:160 | 生存 | ConditionalExpression | `if (!Number.isInteger(slots) \|\| slots < 1 \|\| slots > this.totalSlots) {` | `false` |
| src/domain/home.ts:160 | 生存 | ConditionalExpression | `if (!Number.isInteger(slots) \|\| slots < 1 \|\| slots > this.totalSlots) {` | `false` |
| src/domain/home.ts:160 | 生存 | LogicalOperator | `if (!Number.isInteger(slots) \|\| slots < 1 \|\| slots > this.totalSlots) {` | `!Number.isInteger(slots) && slots < 1` |
| src/domain/home.ts:160 | 生存 | LogicalOperator | `if (!Number.isInteger(slots) \|\| slots < 1 \|\| slots > this.totalSlots) {` | `(!Number.isInteger(slots) \|\| slots < 1) && slots > this.totalSlots` |
| src/domain/home.ts:160 | 生存 | ConditionalExpression | `if (!Number.isInteger(slots) \|\| slots < 1 \|\| slots > this.totalSlots) {` | `false` |
| src/domain/home.ts:160 | 生存 | ConditionalExpression | `if (!Number.isInteger(slots) \|\| slots < 1 \|\| slots > this.totalSlots) {` | `false` |
| src/domain/home.ts:160 | 生存 | EqualityOperator | `if (!Number.isInteger(slots) \|\| slots < 1 \|\| slots > this.totalSlots) {` | `slots <= 1` |
| src/domain/home.ts:161 | 未実行 | StringLiteral | `throw new EnergyError('INVALID_REQUEST', `進めるコマ数は 1〜${this.totalSlots} の整数で指定してください`);` | `""` |
| src/domain/home.ts:161 | 未実行 | StringLiteral | `throw new EnergyError('INVALID_REQUEST', `進めるコマ数は 1〜${this.totalSlots} の整数で指定してください`);` | ```` |
| src/domain/home.ts:163 | 未実行 | BlockStatement | `if (this.cursor + slots > this.totalSlots) {` | `{}` |
| src/domain/home.ts:163 | 生存 | ConditionalExpression | `if (this.cursor + slots > this.totalSlots) {` | `false` |
| src/domain/home.ts:163 | 生存 | ArithmeticOperator | `if (this.cursor + slots > this.totalSlots) {` | `this.cursor - slots` |
| src/domain/home.ts:164 | 未実行 | StringLiteral | `throw new EnergyError('END_OF_DATA', 'データの終わりを超えて時刻を進めることはできません');` | `""` |
| src/domain/home.ts:164 | 未実行 | StringLiteral | `throw new EnergyError('END_OF_DATA', 'データの終わりを超えて時刻を進めることはできません');` | `""` |
| src/domain/home.ts:177 | 生存 | ArithmeticOperator | `return (BATTERY.capacityWh * this.settings.reservePercent) / 100;` | `BATTERY.capacityWh * this.settings.reservePercent * 100` |
| src/domain/home.ts:177 | 生存 | ArithmeticOperator | `return (BATTERY.capacityWh * this.settings.reservePercent) / 100;` | `BATTERY.capacityWh / this.settings.reservePercent` |
| src/domain/home.ts:186 | 生存 | ArithmeticOperator | `const today = Math.floor(this.cursor / SLOTS_PER_DAY);` | `this.cursor * SLOTS_PER_DAY` |
| src/domain/home.ts:187 | 未実行 | StringLiteral | `const state: DayState = index < today ? 'PAST' : index === today ? 'TODAY' : 'FUTURE';` | `""` |
| src/domain/home.ts:187 | 生存 | ConditionalExpression | `const state: DayState = index < today ? 'PAST' : index === today ? 'TODAY' : 'FUTURE';` | `true` |
| src/domain/home.ts:187 | 生存 | ConditionalExpression | `const state: DayState = index < today ? 'PAST' : index === today ? 'TODAY' : 'FUTURE';` | `false` |
| src/domain/home.ts:187 | 生存 | EqualityOperator | `const state: DayState = index < today ? 'PAST' : index === today ? 'TODAY' : 'FUTURE';` | `index <= today` |
| src/domain/home.ts:187 | 生存 | ConditionalExpression | `const state: DayState = index < today ? 'PAST' : index === today ? 'TODAY' : 'FUTURE';` | `true` |
| src/domain/home.ts:187 | 生存 | ConditionalExpression | `const state: DayState = index < today ? 'PAST' : index === today ? 'TODAY' : 'FUTURE';` | `false` |
| src/domain/home.ts:187 | 生存 | StringLiteral | `const state: DayState = index < today ? 'PAST' : index === today ? 'TODAY' : 'FUTURE';` | `""` |
| src/domain/home.ts:187 | 生存 | EqualityOperator | `const state: DayState = index < today ? 'PAST' : index === today ? 'TODAY' : 'FUTURE';` | `index !== today` |
| src/domain/home.ts:187 | 生存 | EqualityOperator | `const state: DayState = index < today ? 'PAST' : index === today ? 'TODAY' : 'FUTURE';` | `index >= today` |
| src/domain/home.ts:187 | 生存 | StringLiteral | `const state: DayState = index < today ? 'PAST' : index === today ? 'TODAY' : 'FUTURE';` | `""` |
| src/domain/home.ts:188 | 生存 | ObjectLiteral | `return { date, weekday: weekdayOf(date), holiday: isHoliday(date), state, forecastWeather: { ...forecastWeather } };` | `{}` |
| src/domain/home.ts:218 | 生存 | EqualityOperator | `for (let i = 0; i <= slot; i++) {` | `i < slot` |
| src/domain/home.ts:219 | 生存 | AssignmentOperator | `actual += (day.actual[i] as Flow).pvWh;` | `actual -= (day.actual[i] as Flow).pvWh` |
| src/domain/home.ts:222 | 生存 | ConditionalExpression | `if (forecast < DEVIATION_MIN_FORECAST_WH) return;` | `false` |
| src/domain/home.ts:222 | 生存 | EqualityOperator | `if (forecast < DEVIATION_MIN_FORECAST_WH) return;` | `forecast <= DEVIATION_MIN_FORECAST_WH` |
| src/domain/home.ts:222 | 生存 | EqualityOperator | `if (forecast < DEVIATION_MIN_FORECAST_WH) return;` | `forecast >= DEVIATION_MIN_FORECAST_WH` |
| src/domain/home.ts:223 | 生存 | EqualityOperator | `if (Math.abs(actual - forecast) * 100 <= DEVIATION_THRESHOLD_PERCENT * forecast) return;` | `Math.abs(actual - forecast) * 100 < DEVIATION_THRESHOLD_PERCENT * forecast` |
| src/domain/home.ts:223 | 生存 | ConditionalExpression | `if (Math.abs(actual - forecast) * 100 <= DEVIATION_THRESHOLD_PERCENT * forecast) return;` | `false` |
| src/domain/home.ts:223 | 生存 | ArithmeticOperator | `if (Math.abs(actual - forecast) * 100 <= DEVIATION_THRESHOLD_PERCENT * forecast) return;` | `DEVIATION_THRESHOLD_PERCENT / forecast` |
| src/domain/home.ts:223 | 生存 | ArithmeticOperator | `if (Math.abs(actual - forecast) * 100 <= DEVIATION_THRESHOLD_PERCENT * forecast) return;` | `actual + forecast` |
| src/domain/home.ts:224 | 生存 | ArithmeticOperator | `day.pvForecast = correctPvForecast(day.pvOriginal, slot + 1, actual, forecast);` | `slot - 1` |
| src/domain/home.ts:226 | 生存 | ArithmeticOperator | `this.replan(dayIndex, slot + 1, 'DEVIATION');` | `slot - 1` |
| src/domain/home.ts:232 | 生存 | MethodExpression | `loadWh: day.loadForecast.slice(fromSlot),` | `day.loadForecast` |
| src/domain/home.ts:233 | 生存 | MethodExpression | `pvWh: day.pvForecast.slice(fromSlot),` | `day.pvForecast` |
| src/domain/home.ts:234 | 生存 | MethodExpression | `prices: this.prices.slice(fromSlot),` | `this.prices` |
| src/domain/optimizer.ts:25 | 生存 | ArithmeticOperator | `const states = battery.capacityWh / SOC_UNIT_WH + 1;` | `battery.capacityWh / SOC_UNIT_WH - 1` |
| src/domain/optimizer.ts:26 | 生存 | ArithmeticOperator | `const gainUnits = (ACTION_STEP_WH * battery.chargeEfficiencyPercent) / 100 / SOC_UNIT_WH;` | `ACTION_STEP_WH * battery.chargeEfficiencyPercent * 100` |
| src/domain/optimizer.ts:26 | 生存 | ArithmeticOperator | `const gainUnits = (ACTION_STEP_WH * battery.chargeEfficiencyPercent) / 100 / SOC_UNIT_WH;` | `ACTION_STEP_WH * battery.chargeEfficiencyPercent / 100 * SOC_UNIT_WH` |
| src/domain/optimizer.ts:26 | 生存 | ArithmeticOperator | `const gainUnits = (ACTION_STEP_WH * battery.chargeEfficiencyPercent) / 100 / SOC_UNIT_WH;` | `ACTION_STEP_WH / battery.chargeEfficiencyPercent` |
| src/domain/optimizer.ts:27 | 生存 | ArithmeticOperator | `const stepUnits = ACTION_STEP_WH / SOC_UNIT_WH;` | `ACTION_STEP_WH * SOC_UNIT_WH` |
| src/domain/optimizer.ts:28 | 生存 | ArithmeticOperator | `const maxChargeSteps = Math.floor(battery.maxChargeWh / ACTION_STEP_WH);` | `battery.maxChargeWh * ACTION_STEP_WH` |
| src/domain/optimizer.ts:29 | 生存 | ArithmeticOperator | `const maxDischargeSteps = Math.floor(battery.maxDischargeWh / ACTION_STEP_WH);` | `battery.maxDischargeWh * ACTION_STEP_WH` |
| src/domain/optimizer.ts:32 | 生存 | ArithmeticOperator | `const cost = new Float64Array((slots + 1) * states);` | `(slots + 1) / states` |
| src/domain/optimizer.ts:32 | 生存 | ArithmeticOperator | `const cost = new Float64Array((slots + 1) * states);` | `slots - 1` |
| src/domain/optimizer.ts:33 | 生存 | ArithmeticOperator | `const throughput = new Float64Array((slots + 1) * states);` | `(slots + 1) / states` |
| src/domain/optimizer.ts:33 | 生存 | ArithmeticOperator | `const throughput = new Float64Array((slots + 1) * states);` | `slots - 1` |
| src/domain/optimizer.ts:35 | 生存 | ArithmeticOperator | `const choice = new Int16Array(slots * states);` | `slots / states` |
| src/domain/optimizer.ts:37 | 生存 | ConditionalExpression | `for (let t = slots - 1; t >= 0; t--) {` | `false` |
| src/domain/optimizer.ts:37 | 生存 | EqualityOperator | `for (let t = slots - 1; t >= 0; t--) {` | `t < 0` |
| src/domain/optimizer.ts:37 | 生存 | BlockStatement | `for (let t = slots - 1; t >= 0; t--) {` | `{}` |
| src/domain/optimizer.ts:37 | 生存 | ArithmeticOperator | `for (let t = slots - 1; t >= 0; t--) {` | `slots + 1` |
| src/domain/optimizer.ts:37 | 生存 | EqualityOperator | `for (let t = slots - 1; t >= 0; t--) {` | `t > 0` |
| src/domain/optimizer.ts:41 | 生存 | MethodExpression | `const deficit = Math.max(0, load - pv);` | `Math.min(0, load - pv)` |
| src/domain/optimizer.ts:41 | 生存 | ArithmeticOperator | `const deficit = Math.max(0, load - pv);` | `load + pv` |
| src/domain/optimizer.ts:42 | 生存 | ArithmeticOperator | `const next = (t + 1) * states;` | `t - 1` |
| src/domain/optimizer.ts:42 | 生存 | ArithmeticOperator | `const next = (t + 1) * states;` | `(t + 1) / states` |
| src/domain/optimizer.ts:44 | 生存 | ConditionalExpression | `for (let s = 0; s < states; s++) {` | `false` |
| src/domain/optimizer.ts:44 | 生存 | EqualityOperator | `for (let s = 0; s < states; s++) {` | `s >= states` |
| src/domain/optimizer.ts:44 | 生存 | BlockStatement | `for (let s = 0; s < states; s++) {` | `{}` |
| src/domain/optimizer.ts:44 | 生存 | EqualityOperator | `for (let s = 0; s < states; s++) {` | `s <= states` |
| src/domain/optimizer.ts:45 | 生存 | ArithmeticOperator | `const socWh = s * SOC_UNIT_WH;` | `s / SOC_UNIT_WH` |
| src/domain/optimizer.ts:46 | 生存 | ArithmeticOperator | `let bestCost = slotCost(load, pv, 0, 0, price, sellPrice) + (cost[next + s] as number);` | `slotCost(load, pv, 0, 0, price, sellPrice) - (cost[next + s] as number)` |
| src/domain/optimizer.ts:50 | 生存 | ConditionalExpression | `for (let k = 1; k <= maxChargeSteps; k++) {` | `false` |
| src/domain/optimizer.ts:50 | 生存 | EqualityOperator | `for (let k = 1; k <= maxChargeSteps; k++) {` | `k > maxChargeSteps` |
| src/domain/optimizer.ts:50 | 生存 | EqualityOperator | `for (let k = 1; k <= maxChargeSteps; k++) {` | `k < maxChargeSteps` |
| src/domain/optimizer.ts:50 | 生存 | BlockStatement | `for (let k = 1; k <= maxChargeSteps; k++) {` | `{}` |
| src/domain/optimizer.ts:51 | 生存 | ArithmeticOperator | `const target = s + k * gainUnits;` | `s - k * gainUnits` |
| src/domain/optimizer.ts:51 | 生存 | ArithmeticOperator | `const target = s + k * gainUnits;` | `k / gainUnits` |
| src/domain/optimizer.ts:52 | 生存 | ConditionalExpression | `if (target > states - 1) break;` | `true` |
| src/domain/optimizer.ts:52 | 生存 | ConditionalExpression | `if (target > states - 1) break;` | `false` |
| src/domain/optimizer.ts:52 | 生存 | EqualityOperator | `if (target > states - 1) break;` | `target >= states - 1` |
| src/domain/optimizer.ts:52 | 生存 | EqualityOperator | `if (target > states - 1) break;` | `target <= states - 1` |
| src/domain/optimizer.ts:52 | 生存 | ArithmeticOperator | `if (target > states - 1) break;` | `states + 1` |
| src/domain/optimizer.ts:53 | 生存 | ArithmeticOperator | `const charge = k * ACTION_STEP_WH;` | `k / ACTION_STEP_WH` |
| src/domain/optimizer.ts:54 | 生存 | ArithmeticOperator | `const c = slotCost(load, pv, charge, 0, price, sellPrice) + (cost[next + target] as number);` | `slotCost(load, pv, charge, 0, price, sellPrice) - (cost[next + target] as number` |
| src/domain/optimizer.ts:55 | 生存 | ArithmeticOperator | `const th = charge + (throughput[next + target] as number);` | `charge - (throughput[next + target] as number)` |
| src/domain/optimizer.ts:56 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `true` |
| src/domain/optimizer.ts:56 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `false` |
| src/domain/optimizer.ts:56 | 生存 | LogicalOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c < bestCost && c === bestCost && th < bestThroughput` |
| src/domain/optimizer.ts:56 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c <= bestCost` |
| src/domain/optimizer.ts:56 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `false` |
| src/domain/optimizer.ts:56 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `false` |
| src/domain/optimizer.ts:56 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c >= bestCost` |
| src/domain/optimizer.ts:56 | 生存 | LogicalOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c === bestCost \|\| th < bestThroughput` |
| src/domain/optimizer.ts:56 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c !== bestCost` |
| src/domain/optimizer.ts:56 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `true` |
| src/domain/optimizer.ts:56 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `true` |
| src/domain/optimizer.ts:56 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `th <= bestThroughput` |
| src/domain/optimizer.ts:56 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `th >= bestThroughput` |
| src/domain/optimizer.ts:56 | 生存 | BlockStatement | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `{}` |
| src/domain/optimizer.ts:63 | 生存 | ConditionalExpression | `for (let k = 1; k <= maxDischargeSteps; k++) {` | `false` |
| src/domain/optimizer.ts:63 | 生存 | EqualityOperator | `for (let k = 1; k <= maxDischargeSteps; k++) {` | `k > maxDischargeSteps` |
| src/domain/optimizer.ts:63 | 生存 | EqualityOperator | `for (let k = 1; k <= maxDischargeSteps; k++) {` | `k < maxDischargeSteps` |
| src/domain/optimizer.ts:63 | 生存 | BlockStatement | `for (let k = 1; k <= maxDischargeSteps; k++) {` | `{}` |
| src/domain/optimizer.ts:64 | 生存 | ArithmeticOperator | `const discharge = k * ACTION_STEP_WH;` | `k / ACTION_STEP_WH` |
| src/domain/optimizer.ts:65 | 生存 | ConditionalExpression | `if (discharge > deficit \|\| socWh - discharge < reserveWh) break;` | `true` |
| src/domain/optimizer.ts:65 | 生存 | ConditionalExpression | `if (discharge > deficit \|\| socWh - discharge < reserveWh) break;` | `false` |
| src/domain/optimizer.ts:65 | 生存 | LogicalOperator | `if (discharge > deficit \|\| socWh - discharge < reserveWh) break;` | `discharge > deficit && socWh - discharge < reserveWh` |
| src/domain/optimizer.ts:65 | 生存 | ConditionalExpression | `if (discharge > deficit \|\| socWh - discharge < reserveWh) break;` | `false` |
| src/domain/optimizer.ts:65 | 生存 | EqualityOperator | `if (discharge > deficit \|\| socWh - discharge < reserveWh) break;` | `discharge >= deficit` |
| src/domain/optimizer.ts:65 | 生存 | EqualityOperator | `if (discharge > deficit \|\| socWh - discharge < reserveWh) break;` | `discharge <= deficit` |
| src/domain/optimizer.ts:65 | 生存 | ConditionalExpression | `if (discharge > deficit \|\| socWh - discharge < reserveWh) break;` | `false` |
| src/domain/optimizer.ts:65 | 生存 | EqualityOperator | `if (discharge > deficit \|\| socWh - discharge < reserveWh) break;` | `socWh - discharge <= reserveWh` |
| src/domain/optimizer.ts:65 | 生存 | EqualityOperator | `if (discharge > deficit \|\| socWh - discharge < reserveWh) break;` | `socWh - discharge >= reserveWh` |
| src/domain/optimizer.ts:65 | 生存 | ArithmeticOperator | `if (discharge > deficit \|\| socWh - discharge < reserveWh) break;` | `socWh + discharge` |
| src/domain/optimizer.ts:66 | 生存 | ArithmeticOperator | `const target = s - k * stepUnits;` | `s + k * stepUnits` |
| src/domain/optimizer.ts:66 | 生存 | ArithmeticOperator | `const target = s - k * stepUnits;` | `k / stepUnits` |
| src/domain/optimizer.ts:67 | 生存 | ArithmeticOperator | `const c = slotCost(load, pv, 0, discharge, price, sellPrice) + (cost[next + target] as number);` | `slotCost(load, pv, 0, discharge, price, sellPrice) - (cost[next + target] as num` |
| src/domain/optimizer.ts:68 | 生存 | ArithmeticOperator | `const th = discharge + (throughput[next + target] as number);` | `discharge - (throughput[next + target] as number)` |
| src/domain/optimizer.ts:69 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `true` |
| src/domain/optimizer.ts:69 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `false` |
| src/domain/optimizer.ts:69 | 生存 | LogicalOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c < bestCost && c === bestCost && th < bestThroughput` |
| src/domain/optimizer.ts:69 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `false` |
| src/domain/optimizer.ts:69 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c <= bestCost` |
| src/domain/optimizer.ts:69 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c >= bestCost` |
| src/domain/optimizer.ts:69 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `false` |
| src/domain/optimizer.ts:69 | 生存 | LogicalOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c === bestCost \|\| th < bestThroughput` |
| src/domain/optimizer.ts:69 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `true` |
| src/domain/optimizer.ts:69 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c !== bestCost` |
| src/domain/optimizer.ts:69 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `true` |
| src/domain/optimizer.ts:69 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `th <= bestThroughput` |
| src/domain/optimizer.ts:69 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `th >= bestThroughput` |
| src/domain/optimizer.ts:69 | 生存 | BlockStatement | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `{}` |
| src/domain/optimizer.ts:72 | 生存 | UnaryOperator | `best = -k;` | `+k` |
| src/domain/optimizer.ts:76 | 生存 | ArithmeticOperator | `cost[t * states + s] = bestCost;` | `t * states - s` |
| src/domain/optimizer.ts:76 | 生存 | ArithmeticOperator | `cost[t * states + s] = bestCost;` | `t / states` |
| src/domain/optimizer.ts:77 | 生存 | ArithmeticOperator | `throughput[t * states + s] = bestThroughput;` | `t * states - s` |
| src/domain/optimizer.ts:77 | 生存 | ArithmeticOperator | `throughput[t * states + s] = bestThroughput;` | `t / states` |
| src/domain/optimizer.ts:78 | 生存 | ArithmeticOperator | `choice[t * states + s] = best;` | `t * states - s` |
| src/domain/optimizer.ts:78 | 生存 | ArithmeticOperator | `choice[t * states + s] = best;` | `t / states` |
| src/domain/optimizer.ts:84 | 生存 | EqualityOperator | `for (let t = 0; t < slots; t++) {` | `t <= slots` |
| src/domain/optimizer.ts:87 | 生存 | ConditionalExpression | `chargeWh: k > 0 ? k * ACTION_STEP_WH : 0,` | `true` |
| src/domain/optimizer.ts:87 | 生存 | ConditionalExpression | `chargeWh: k > 0 ? k * ACTION_STEP_WH : 0,` | `false` |
| src/domain/optimizer.ts:87 | 生存 | EqualityOperator | `chargeWh: k > 0 ? k * ACTION_STEP_WH : 0,` | `k >= 0` |
| src/domain/optimizer.ts:87 | 生存 | EqualityOperator | `chargeWh: k > 0 ? k * ACTION_STEP_WH : 0,` | `k <= 0` |
| src/domain/optimizer.ts:87 | 生存 | ArithmeticOperator | `chargeWh: k > 0 ? k * ACTION_STEP_WH : 0,` | `k / ACTION_STEP_WH` |
| src/domain/optimizer.ts:88 | 生存 | ConditionalExpression | `dischargeWh: k < 0 ? -k * ACTION_STEP_WH : 0,` | `true` |
| src/domain/optimizer.ts:88 | 生存 | ConditionalExpression | `dischargeWh: k < 0 ? -k * ACTION_STEP_WH : 0,` | `false` |
| src/domain/optimizer.ts:88 | 生存 | EqualityOperator | `dischargeWh: k < 0 ? -k * ACTION_STEP_WH : 0,` | `k <= 0` |
| src/domain/optimizer.ts:88 | 生存 | EqualityOperator | `dischargeWh: k < 0 ? -k * ACTION_STEP_WH : 0,` | `k >= 0` |
| src/domain/optimizer.ts:88 | 生存 | ArithmeticOperator | `dischargeWh: k < 0 ? -k * ACTION_STEP_WH : 0,` | `-k / ACTION_STEP_WH` |
| src/domain/optimizer.ts:88 | 生存 | UnaryOperator | `dischargeWh: k < 0 ? -k * ACTION_STEP_WH : 0,` | `+k` |
| src/domain/optimizer.ts:99 | 生存 | ConditionalExpression | `if (mode === 'OPTIMIZED') return optimize(input);` | `false` |
| src/domain/optimizer.ts:99 | 生存 | EqualityOperator | `if (mode === 'OPTIMIZED') return optimize(input);` | `mode !== 'OPTIMIZED'` |
| src/domain/optimizer.ts:99 | 生存 | StringLiteral | `if (mode === 'OPTIMIZED') return optimize(input);` | `""` |
| src/domain/optimizer.ts:99 | 生存 | ConditionalExpression | `if (mode === 'OPTIMIZED') return optimize(input);` | `true` |
| src/domain/optimizer.ts:100 | 生存 | ArrayDeclaration | `const plan: Flow[] = [];` | `["Stryker was here"]` |
| src/domain/optimizer.ts:102 | 生存 | ConditionalExpression | `for (let t = 0; t < input.loadWh.length; t++) {` | `false` |
| src/domain/optimizer.ts:102 | 生存 | EqualityOperator | `for (let t = 0; t < input.loadWh.length; t++) {` | `t <= input.loadWh.length` |
| src/domain/optimizer.ts:102 | 生存 | EqualityOperator | `for (let t = 0; t < input.loadWh.length; t++) {` | `t >= input.loadWh.length` |
| src/domain/optimizer.ts:102 | 生存 | BlockStatement | `for (let t = 0; t < input.loadWh.length; t++) {` | `{}` |
| src/domain/optimizer.ts:105 | 生存 | ObjectLiteral | `const idle = { chargeWh: 0, dischargeWh: 0 };` | `{}` |
| src/domain/optimizer.ts:108 | 生存 | CallExpression | `plan.push(flow);` | `;` |
| src/domain/optimizer.ts:115 | 未実行 | BlockStatement | `export function totalCostMilliYen(flows: Flow[], prices: number[], sellPrice: number): number {` | `{}` |
| src/domain/optimizer.ts:116 | 未実行 | ArrowFunction | `return flows.reduce((sum, f, i) => sum + costMilliYen(f.importWh, f.exportWh, prices[i] as number, sellPrice), 0);` | `() => undefined` |
| src/domain/optimizer.ts:116 | 未実行 | ArithmeticOperator | `return flows.reduce((sum, f, i) => sum + costMilliYen(f.importWh, f.exportWh, prices[i] as number, sellPrice), 0);` | `sum - costMilliYen(f.importWh, f.exportWh, prices[i] as number, sellPrice)` |
| src/domain/optimizer.ts:119 | 生存 | BlockStatement | `function slotCost(load: number, pv: number, charge: number, discharge: number, price: number, sellPrice: number) {` | `{}` |
| src/domain/optimizer.ts:120 | 生存 | ArithmeticOperator | `const net = load - pv + charge - discharge;` | `load - pv + charge + discharge` |
| src/domain/optimizer.ts:120 | 生存 | ArithmeticOperator | `const net = load - pv + charge - discharge;` | `load - pv - charge` |
| src/domain/optimizer.ts:120 | 生存 | ArithmeticOperator | `const net = load - pv + charge - discharge;` | `load + pv` |
| src/domain/optimizer.ts:121 | 生存 | ConditionalExpression | `return net > 0 ? net * price : net * sellPrice;` | `false` |
| src/domain/optimizer.ts:121 | 生存 | ConditionalExpression | `return net > 0 ? net * price : net * sellPrice;` | `true` |
| src/domain/optimizer.ts:121 | 生存 | EqualityOperator | `return net > 0 ? net * price : net * sellPrice;` | `net >= 0` |
| src/domain/optimizer.ts:121 | 生存 | ArithmeticOperator | `return net > 0 ? net * price : net * sellPrice;` | `net / price` |
| src/domain/optimizer.ts:121 | 生存 | EqualityOperator | `return net > 0 ? net * price : net * sellPrice;` | `net <= 0` |
| src/domain/optimizer.ts:121 | 生存 | ArithmeticOperator | `return net > 0 ? net * price : net * sellPrice;` | `net / sellPrice` |
| src/domain/summary.ts:4 | 生存 | BlockStatement | `export function round1(value: number): number {` | `{}` |
| src/domain/summary.ts:5 | 生存 | ArithmeticOperator | `return Math.round(value * 10) / 10;` | `Math.round(value * 10) * 10` |
| src/domain/summary.ts:5 | 生存 | ArithmeticOperator | `return Math.round(value * 10) / 10;` | `value / 10` |
| src/domain/summary.ts:8 | 生存 | BlockStatement | `export function milliToYen(milliYen: number): number {` | `{}` |
| src/domain/summary.ts:9 | 生存 | ArithmeticOperator | `return Math.round(milliYen / 1000);` | `milliYen * 1000` |
| src/domain/summary.ts:24 | 生存 | ObjectLiteral | `const totals: Totals = { loadWh: 0, pvWh: 0, importWh: 0, exportWh: 0, chargeWh: 0, dischargeWh: 0 };` | `{}` |
| src/domain/summary.ts:35 | 生存 | ConditionalExpression | `if (planned) projected += costMilliYen(planned.importWh, planned.exportWh, price, sellPrice);` | `false` |
| src/domain/summary.ts:35 | 生存 | ConditionalExpression | `if (planned) projected += costMilliYen(planned.importWh, planned.exportWh, price, sellPrice);` | `true` |
| src/domain/summary.ts:35 | 生存 | AssignmentOperator | `if (planned) projected += costMilliYen(planned.importWh, planned.exportWh, price, sellPrice);` | `projected -= costMilliYen(planned.importWh, planned.exportWh, price, sellPrice)` |
| src/domain/summary.ts:39 | 生存 | AssignmentOperator | `totals.loadWh += flow.loadWh;` | `totals.loadWh -= flow.loadWh` |
| src/domain/summary.ts:40 | 生存 | AssignmentOperator | `totals.pvWh += flow.pvWh;` | `totals.pvWh -= flow.pvWh` |
| src/domain/summary.ts:41 | 生存 | AssignmentOperator | `totals.importWh += flow.importWh;` | `totals.importWh -= flow.importWh` |
| src/domain/summary.ts:42 | 生存 | AssignmentOperator | `totals.exportWh += flow.exportWh;` | `totals.exportWh -= flow.exportWh` |
| src/domain/summary.ts:43 | 生存 | AssignmentOperator | `totals.chargeWh += flow.chargeWh;` | `totals.chargeWh -= flow.chargeWh` |
| src/domain/summary.ts:44 | 生存 | AssignmentOperator | `totals.dischargeWh += flow.dischargeWh;` | `totals.dischargeWh -= flow.dischargeWh` |
| src/domain/summary.ts:45 | 生存 | AssignmentOperator | `cost += costMilliYen(flow.importWh, flow.exportWh, price, sellPrice);` | `cost -= costMilliYen(flow.importWh, flow.exportWh, price, sellPrice)` |
| src/domain/summary.ts:47 | 生存 | ArithmeticOperator | `const net = flow.loadWh - flow.pvWh;` | `flow.loadWh + flow.pvWh` |
| src/domain/summary.ts:48 | 生存 | MethodExpression | `baseline += costMilliYen(Math.max(0, net), Math.max(0, -net), price, sellPrice);` | `Math.min(0, net)` |
| src/domain/summary.ts:48 | 生存 | MethodExpression | `baseline += costMilliYen(Math.max(0, net), Math.max(0, -net), price, sellPrice);` | `Math.min(0, -net)` |
| src/domain/summary.ts:48 | 生存 | AssignmentOperator | `baseline += costMilliYen(Math.max(0, net), Math.max(0, -net), price, sellPrice);` | `baseline -= costMilliYen(Math.max(0, net), Math.max(0, -net), price, sellPrice)` |
| src/domain/summary.ts:48 | 生存 | UnaryOperator | `baseline += costMilliYen(Math.max(0, net), Math.max(0, -net), price, sellPrice);` | `+net` |
| src/domain/summary.ts:49 | 生存 | ArithmeticOperator | `forecastError += Math.abs((pvOriginalWh[slot] as number) - flow.pvWh);` | `(pvOriginalWh[slot] as number) + flow.pvWh` |
| src/domain/summary.ts:49 | 生存 | AssignmentOperator | `forecastError += Math.abs((pvOriginalWh[slot] as number) - flow.pvWh);` | `forecastError -= Math.abs((pvOriginalWh[slot] as number) - flow.pvWh)` |
| src/domain/summary.ts:57 | 生存 | ArithmeticOperator | `savingYen: milliToYen(baseline - cost),` | `baseline + cost` |
| src/domain/summary.ts:59 | 生存 | ConditionalExpression | `totals.loadWh > 0 ? Math.max(0, round1(((totals.loadWh - totals.importWh) / totals.loadWh) * 100)) : null,` | `true` |
| src/domain/summary.ts:59 | 生存 | EqualityOperator | `totals.loadWh > 0 ? Math.max(0, round1(((totals.loadWh - totals.importWh) / totals.loadWh) * 100)) : null,` | `totals.loadWh <= 0` |
| src/domain/summary.ts:59 | 生存 | ConditionalExpression | `totals.loadWh > 0 ? Math.max(0, round1(((totals.loadWh - totals.importWh) / totals.loadWh) * 100)) : null,` | `false` |
| src/domain/summary.ts:59 | 生存 | EqualityOperator | `totals.loadWh > 0 ? Math.max(0, round1(((totals.loadWh - totals.importWh) / totals.loadWh) * 100)) : null,` | `totals.loadWh >= 0` |
| src/domain/summary.ts:59 | 生存 | MethodExpression | `totals.loadWh > 0 ? Math.max(0, round1(((totals.loadWh - totals.importWh) / totals.loadWh) * 100)) : null,` | `Math.min(0, round1((totals.loadWh - totals.importWh) / totals.loadWh * 100))` |
| src/domain/summary.ts:59 | 生存 | ArithmeticOperator | `totals.loadWh > 0 ? Math.max(0, round1(((totals.loadWh - totals.importWh) / totals.loadWh) * 100)) : null,` | `(totals.loadWh - totals.importWh) / totals.loadWh / 100` |
| src/domain/summary.ts:59 | 生存 | ArithmeticOperator | `totals.loadWh > 0 ? Math.max(0, round1(((totals.loadWh - totals.importWh) / totals.loadWh) * 100)) : null,` | `(totals.loadWh - totals.importWh) * totals.loadWh` |
| src/domain/summary.ts:59 | 生存 | ArithmeticOperator | `totals.loadWh > 0 ? Math.max(0, round1(((totals.loadWh - totals.importWh) / totals.loadWh) * 100)) : null,` | `totals.loadWh + totals.importWh` |
| src/domain/summary.ts:60 | 生存 | ConditionalExpression | `selfConsumptionPercent: totals.pvWh > 0 ? round1(((totals.pvWh - totals.exportWh) / totals.pvWh) * 100) : null,` | `true` |
| src/domain/summary.ts:60 | 生存 | ConditionalExpression | `selfConsumptionPercent: totals.pvWh > 0 ? round1(((totals.pvWh - totals.exportWh) / totals.pvWh) * 100) : null,` | `false` |
| src/domain/summary.ts:60 | 生存 | EqualityOperator | `selfConsumptionPercent: totals.pvWh > 0 ? round1(((totals.pvWh - totals.exportWh) / totals.pvWh) * 100) : null,` | `totals.pvWh >= 0` |
| src/domain/summary.ts:60 | 生存 | EqualityOperator | `selfConsumptionPercent: totals.pvWh > 0 ? round1(((totals.pvWh - totals.exportWh) / totals.pvWh) * 100) : null,` | `totals.pvWh <= 0` |
| src/domain/summary.ts:60 | 生存 | ArithmeticOperator | `selfConsumptionPercent: totals.pvWh > 0 ? round1(((totals.pvWh - totals.exportWh) / totals.pvWh) * 100) : null,` | `(totals.pvWh - totals.exportWh) / totals.pvWh / 100` |
| src/domain/summary.ts:60 | 生存 | ArithmeticOperator | `selfConsumptionPercent: totals.pvWh > 0 ? round1(((totals.pvWh - totals.exportWh) / totals.pvWh) * 100) : null,` | `(totals.pvWh - totals.exportWh) * totals.pvWh` |
| src/domain/summary.ts:60 | 生存 | ArithmeticOperator | `selfConsumptionPercent: totals.pvWh > 0 ? round1(((totals.pvWh - totals.exportWh) / totals.pvWh) * 100) : null,` | `totals.pvWh + totals.exportWh` |
| src/domain/summary.ts:61 | 生存 | ConditionalExpression | `forecastErrorPercent: totals.pvWh > 0 ? round1((forecastError / totals.pvWh) * 100) : null,` | `true` |
| src/domain/summary.ts:61 | 生存 | ConditionalExpression | `forecastErrorPercent: totals.pvWh > 0 ? round1((forecastError / totals.pvWh) * 100) : null,` | `false` |
| src/domain/summary.ts:61 | 生存 | EqualityOperator | `forecastErrorPercent: totals.pvWh > 0 ? round1((forecastError / totals.pvWh) * 100) : null,` | `totals.pvWh <= 0` |
| src/domain/summary.ts:61 | 生存 | EqualityOperator | `forecastErrorPercent: totals.pvWh > 0 ? round1((forecastError / totals.pvWh) * 100) : null,` | `totals.pvWh >= 0` |
| src/domain/summary.ts:61 | 生存 | ArithmeticOperator | `forecastErrorPercent: totals.pvWh > 0 ? round1((forecastError / totals.pvWh) * 100) : null,` | `forecastError / totals.pvWh / 100` |
| src/domain/summary.ts:61 | 生存 | ArithmeticOperator | `forecastErrorPercent: totals.pvWh > 0 ? round1((forecastError / totals.pvWh) * 100) : null,` | `forecastError * totals.pvWh` |
| src/domain/summary.ts:62 | 生存 | ArithmeticOperator | `projectedCostYen: input.projectable ? milliToYen(cost + projected) : null,` | `cost - projected` |
