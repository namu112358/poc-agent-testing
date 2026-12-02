# 生き残ったミュータント

ミューテーションスコア 90.3%（検出 543 / 対象 601）。
以下の変更を実装に加えても、失敗するテストがなかった。

| 場所 | 状態 | 変異の種類 | 元の行 | 置換後 |
|---|---|---|---|---|
| src/domain/control.ts:24 | 生存 | EqualityOperator | `if (surplus > 0) {` | `surplus >= 0` |
| src/domain/control.ts:60 | 生存 | StringLiteral | `if (mode === 'STANDBY') return { chargeWh: 0, dischargeWh: 0 };` | `""` |
| src/domain/control.ts:60 | 生存 | ConditionalExpression | `if (mode === 'STANDBY') return { chargeWh: 0, dischargeWh: 0 };` | `false` |
| src/domain/errors.ts:24 | 生存 | StringLiteral | `this.name = 'EnergyError';` | `""` |
| src/domain/forecast.ts:16 | 生存 | Regex | `if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;` | `/\d{4}-\d{2}-\d{2}$/` |
| src/domain/forecast.ts:16 | 生存 | ConditionalExpression | `if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;` | `false` |
| src/domain/forecast.ts:16 | 生存 | Regex | `if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;` | `/^\d{4}-\d{2}-\d{2}/` |
| src/domain/home.ts:46 | 生存 | ArrayDeclaration | `private days: DayRecord[] = [];` | `["Stryker was here"]` |
| src/domain/home.ts:50 | 生存 | ObjectLiteral | `private settings: Settings = { ...DEFAULT_SETTINGS };` | `{}` |
| src/domain/home.ts:65 | 生存 | ArrayDeclaration | `plan: Array<Flow \| null>(SLOTS_PER_DAY).fill(null),` | `Array()` |
| src/domain/home.ts:75 | 未実行 | CallExpression | `if (advanceSlots > 0) this.advance(advanceSlots);` | `;` |
| src/domain/home.ts:75 | 生存 | ConditionalExpression | `if (advanceSlots > 0) this.advance(advanceSlots);` | `false` |
| src/domain/home.ts:101 | 生存 | StringLiteral | `if (!isValidDate(date)) throw new EnergyError('INVALID_DATE', '日付は YYYY-MM-DD 形式で指定してください');` | `""` |
| src/domain/home.ts:103 | 生存 | StringLiteral | `if (index < 0) throw new EnergyError('UNKNOWN_DATE', `${date} のデータはありません`);` | ```` |
| src/domain/home.ts:139 | 生存 | OptionalChaining | `if ((input?.mode ?? null) === null && (input?.reservePercent ?? null) === null) {` | `input.reservePercent` |
| src/domain/home.ts:139 | 生存 | OptionalChaining | `if ((input?.mode ?? null) === null && (input?.reservePercent ?? null) === null) {` | `input.mode` |
| src/domain/home.ts:140 | 生存 | StringLiteral | `throw new EnergyError('INVALID_REQUEST', '運転モードまたは停電時用の残量を指定してください');` | `""` |
| src/domain/home.ts:148 | 生存 | StringLiteral | `throw new EnergyError('INVALID_RESERVE', `停電時用の残量は 0〜${MAX_RESERVE_PERCENT} の整数（%）で指定してください`);` | ```` |
| src/domain/home.ts:152 | 生存 | ConditionalExpression | `if (changed && this.cursor < this.totalSlots) {` | `true` |
| src/domain/home.ts:152 | 生存 | EqualityOperator | `if (changed && this.cursor < this.totalSlots) {` | `this.cursor <= this.totalSlots` |
| src/domain/home.ts:161 | 生存 | StringLiteral | `throw new EnergyError('INVALID_REQUEST', `進めるコマ数は 1〜${this.totalSlots} の整数で指定してください`);` | ```` |
| src/domain/home.ts:164 | 生存 | StringLiteral | `throw new EnergyError('END_OF_DATA', 'データの終わりを超えて時刻を進めることはできません');` | `""` |
| src/domain/home.ts:222 | 生存 | EqualityOperator | `if (forecast < DEVIATION_MIN_FORECAST_WH) return;` | `forecast <= DEVIATION_MIN_FORECAST_WH` |
| src/domain/home.ts:234 | 生存 | MethodExpression | `prices: this.prices.slice(fromSlot),` | `this.prices` |
| src/domain/optimizer.ts:33 | 生存 | ArithmeticOperator | `const throughput = new Float64Array((slots + 1) * states);` | `(slots + 1) / states` |
| src/domain/optimizer.ts:33 | 生存 | ArithmeticOperator | `const throughput = new Float64Array((slots + 1) * states);` | `slots - 1` |
| src/domain/optimizer.ts:41 | 生存 | ArithmeticOperator | `const deficit = Math.max(0, load - pv);` | `load + pv` |
| src/domain/optimizer.ts:44 | 生存 | EqualityOperator | `for (let s = 0; s < states; s++) {` | `s <= states` |
| src/domain/optimizer.ts:50 | 生存 | EqualityOperator | `for (let k = 1; k <= maxChargeSteps; k++) {` | `k < maxChargeSteps` |
| src/domain/optimizer.ts:52 | 生存 | ConditionalExpression | `if (target > states - 1) break;` | `false` |
| src/domain/optimizer.ts:52 | 生存 | ArithmeticOperator | `if (target > states - 1) break;` | `states + 1` |
| src/domain/optimizer.ts:55 | 生存 | ArithmeticOperator | `const th = charge + (throughput[next + target] as number);` | `charge - (throughput[next + target] as number)` |
| src/domain/optimizer.ts:56 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `false` |
| src/domain/optimizer.ts:56 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `true` |
| src/domain/optimizer.ts:56 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c !== bestCost` |
| src/domain/optimizer.ts:56 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `th <= bestThroughput` |
| src/domain/optimizer.ts:68 | 生存 | ArithmeticOperator | `const th = discharge + (throughput[next + target] as number);` | `discharge - (throughput[next + target] as number)` |
| src/domain/optimizer.ts:69 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c <= bestCost` |
| src/domain/optimizer.ts:69 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `false` |
| src/domain/optimizer.ts:69 | 生存 | LogicalOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c === bestCost \|\| th < bestThroughput` |
| src/domain/optimizer.ts:69 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `true` |
| src/domain/optimizer.ts:69 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `c !== bestCost` |
| src/domain/optimizer.ts:69 | 生存 | ConditionalExpression | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `true` |
| src/domain/optimizer.ts:69 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `th <= bestThroughput` |
| src/domain/optimizer.ts:69 | 生存 | EqualityOperator | `if (c < bestCost \|\| (c === bestCost && th < bestThroughput)) {` | `th >= bestThroughput` |
| src/domain/optimizer.ts:77 | 生存 | ArithmeticOperator | `throughput[t * states + s] = bestThroughput;` | `t * states - s` |
| src/domain/optimizer.ts:77 | 生存 | ArithmeticOperator | `throughput[t * states + s] = bestThroughput;` | `t / states` |
| src/domain/optimizer.ts:87 | 生存 | EqualityOperator | `chargeWh: k > 0 ? k * ACTION_STEP_WH : 0,` | `k >= 0` |
| src/domain/optimizer.ts:99 | 生存 | ConditionalExpression | `if (mode === 'OPTIMIZED') return optimize(input);` | `false` |
| src/domain/optimizer.ts:99 | 生存 | StringLiteral | `if (mode === 'OPTIMIZED') return optimize(input);` | `""` |
| src/domain/optimizer.ts:102 | 生存 | EqualityOperator | `for (let t = 0; t < input.loadWh.length; t++) {` | `t <= input.loadWh.length` |
| src/domain/optimizer.ts:105 | 生存 | ObjectLiteral | `const idle = { chargeWh: 0, dischargeWh: 0 };` | `{}` |
| src/domain/optimizer.ts:120 | 生存 | ArithmeticOperator | `const net = load - pv + charge - discharge;` | `load + pv` |
| src/domain/optimizer.ts:121 | 生存 | ConditionalExpression | `return net > 0 ? net * price : net * sellPrice;` | `true` |
| src/domain/optimizer.ts:121 | 生存 | EqualityOperator | `return net > 0 ? net * price : net * sellPrice;` | `net >= 0` |
| src/domain/optimizer.ts:121 | 生存 | ArithmeticOperator | `return net > 0 ? net * price : net * sellPrice;` | `net / sellPrice` |
| src/domain/summary.ts:47 | 生存 | ArithmeticOperator | `const net = flow.loadWh - flow.pvWh;` | `flow.loadWh + flow.pvWh` |
| src/domain/summary.ts:57 | 生存 | ArithmeticOperator | `savingYen: milliToYen(baseline - cost),` | `baseline + cost` |
