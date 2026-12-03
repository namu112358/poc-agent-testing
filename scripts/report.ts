// 計測結果を 1 枚の HTML（reports/index.html）にまとめる。
//   npx tsx scripts/report.ts
// 入力は reports/ 以下のファイルと demo/baseline.yaml。存在しないものは「未実行」と表示する。
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Json = Record<string, any>;

const read = (path: string): Json | null => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null);
const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const num = (n: number | null | undefined, digits = 0) =>
  n == null ? '—' : n.toLocaleString('ja-JP', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const minutes = (ms: number) => ms / 60000;

// ---------------------------------------------------------------- 入力

/** 工程の表示順と名前。reports/runs/<キー>.json に対応する */
const PHASES: [string, string, string][] = [
  ['test-design', 'テスト設計', 'design'],
  ['test-implement', 'テスト実装', 'implement'],
  ['e2e-plan', 'E2E の計画', 'e2e'],
  ['e2e-generate', 'E2E の実装', 'e2e'],
  ['test-strengthen-1', '検証の強化', 'implement'],
  ['bdd-design', '受け入れシナリオの作成', 'design'],
  ['bdd-implement', 'ステップ定義の実装', 'e2e'],
  ['test-design-update', 'テスト設計の更新（契約・モデルベース）', 'design'],
  ['test-implement-update', 'テスト実装の追加（契約・モデルベース）', 'implement'],
  ['ears-review', '仕様書の書き直し（EARS 化）のレビュー', 'design'],
  ['test-design-v12', 'テスト設計の更新（仕様 1.2）', 'design'],
  ['test-implement-v12', 'テスト実装の追従（仕様 1.2）', 'implement'],
  ['e2e-v12', 'E2E の追従（仕様 1.2）', 'e2e'],
  ['exploratory', '探索的テスト', 'explore'],
  ['triage-a-bug', '保守 A: 製品バグ', 'triage'],
  ['triage-b-ui', '保守 B: 画面変更', 'triage'],
  ['triage-c-spec', '保守 C: 仕様変更', 'triage'],
  ['control', '対照実験: 実装だけを見てテストを書く', 'control'],
];

const runs = PHASES.map(([key, label, group]) => ({ key, label, group, run: read(`reports/runs/${key}.json`) })).filter(
  (r) => r.run,
);

const snapshotDir = 'reports/snapshots';
const snapshots = (existsSync(snapshotDir) ? readdirSync(snapshotDir).sort() : [])
  .map((label) => {
  const dir = join(snapshotDir, label);
  const tests = read(join(dir, 'tests.json'));
  const coverage = read(join(dir, 'coverage.json'))?.total;
  const mutation = read(join(dir, 'mutation.json'));
  const bugs = read(join(dir, 'bugs.json'));
  return { label, tests, coverage, mutation, bugs };
})
  // 計測の途中のもの（結果がそろっていないもの）は載せない
  .filter((s) => s.tests && s.coverage && s.mutation && s.bugs);

const trace = read('reports/latest/trace.json');
const control = read('reports/latest/control-experiment.json');
const first = snapshots[0];
const last = snapshots[snapshots.length - 1];

/** 人手の基準工数（時間）。demo/baseline.yaml の「キー: 数値」の行だけを読む */
const baseline: Record<string, number> = {};
if (existsSync('demo/baseline.yaml')) {
  for (const line of readFileSync('demo/baseline.yaml', 'utf8').split('\n')) {
    const match = /^([a-z_]+):\s*([0-9.]+)\s*(#.*)?$/.exec(line.trim());
    if (match) baseline[match[1] as string] = Number(match[2]);
  }
}

const SNAPSHOT_LABEL: Record<string, string> = {
  '0-smoke': '開始時（smoke のみ）',
  '1-implement': 'テスト実装後',
  '2-e2e': 'E2E 追加後',
  '3-strengthen': '検証の強化後',
  '4-extended': '検証手段の拡充後',
};
const snapName = (label: string) => SNAPSHOT_LABEL[label] ?? label;

// ---------------------------------------------------------------- 部品

function tile(label: string, value: string, sub: string): string {
  return `<div class="tile"><h3>${esc(label)}</h3><p class="value">${value}</p><p class="sub">${sub}</p></div>`;
}

function beforeAfter(before: string, after: string): string {
  return `<span class="before">${before}</span><span class="arrow">→</span>${after}`;
}

/** 値のラベル付きの横棒。max に対する割合で幅を決める */
function bar(value: number, max: number, text: string, cls = 's1'): string {
  const width = max > 0 ? Math.max(0.5, (value / max) * 100) : 0;
  return `<div class="bar" title="${esc(text)}"><i class="${cls}" style="width:${width.toFixed(1)}%"></i><span>${esc(text)}</span></div>`;
}

function table(head: string[], rows: string[][], numeric: number[] = []): string {
  const cell = (tag: string, value: string, i: number) => `<${tag}${numeric.includes(i) ? ' class="num"' : ''}>${value}</${tag}>`;
  return `<div class="scroll"><table><thead><tr>${head.map((h, i) => cell('th', esc(h), i)).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((v, i) => cell('td', v, i)).join('')}</tr>`)
    .join('')}</tbody></table></div>`;
}

const pending = (what: string) => `<p class="pending">${esc(what)}はまだ実行されていません。</p>`;

// ---------------------------------------------------------------- 各節

function summaryTiles(): string {
  const tiles: string[] = [];
  if (trace) {
    tiles.push(
      tile('テストケース', `${num(trace.cases)}<small>件</small>`, `要件 ${trace.coveredRequirements}/${trace.requirements} 件に対応`),
    );
  }
  if (first && last && last.tests) {
    tiles.push(
      tile(
        '自動テスト',
        beforeAfter(num(first.tests?.numTotalTests), `${num(last.tests.numTotalTests)}<small>件</small>`),
        `行カバレッジ ${num(first.coverage?.lines.pct, 1)}% → ${num(last.coverage?.lines.pct, 1)}%`,
      ),
    );
    tiles.push(
      tile(
        'ミューテーションスコア',
        beforeAfter(`${num(first.mutation?.score, 1)}%`, `${num(last.mutation?.score, 1)}<small>%</small>`),
        `実装への小さな改変 ${num(last.mutation?.mutants)} 件のうち検出できた割合`,
      ),
    );
    tiles.push(
      tile(
        '仕込みバグの検出',
        beforeAfter(`${first.bugs?.detected}`, `${last.bugs?.detected}<small>/ ${last.bugs?.total} 件</small>`),
        '正解を知らせずに仕込んだバグを 1 件ずつ適用して判定',
      ),
    );
  }
  const main = runs.filter((r) => r.group !== 'control');
  if (main.length) {
    const ms = main.reduce((sum, r) => sum + r.run!.durationMs, 0);
    const cost = main.reduce((sum, r) => sum + (r.run!.costUsd ?? 0), 0);
    tiles.push(tile('エージェントの実行時間', `${num(minutes(ms), 0)}<small>分</small>`, `${main.length} 工程の合計、費用 $${num(cost, 2)}`));
  }
  return `<section class="tiles">${tiles.join('')}</section>`;
}

function phaseSection(): string {
  if (!runs.length) return pending('エージェントの各工程');
  const max = Math.max(...runs.map((r) => r.run!.durationMs));
  const rows = runs.map((r) => [
    esc(r.label),
    bar(r.run!.durationMs, max, `${num(minutes(r.run!.durationMs), 1)} 分`, r.group === 'control' ? 's0' : 's1'),
    num(r.run!.turns),
    `$${num(r.run!.costUsd, 2)}`,
    num(r.run!.permissionDenials?.length ?? 0),
    esc(r.run!.terminalReason === 'completed' ? '完了' : r.run!.terminalReason),
  ]);
  return (
    table(['工程', '所要時間', 'ターン数', '費用', '拒否された操作', '終了'], rows, [2, 3, 4]) +
    '<p class="note">「拒否された操作」は、権限設定によって止められた読み書きの回数（実装の閲覧など）。灰色の棒は対照実験。</p>'
  );
}

function qualitySection(): string {
  if (!snapshots.length) return pending('品質指標の計測');
  const rows = snapshots.map((s) => [
    esc(snapName(s.label)),
    num(s.tests?.numTotalTests),
    `${num(s.coverage?.lines.pct, 1)}%`,
    `${num(s.coverage?.branches.pct, 1)}%`,
    bar(s.mutation?.score ?? 0, 100, s.mutation ? `${num(s.mutation.score, 1)}%` : '未計測', 's1'),
    s.bugs ? bar(s.bugs.detected, s.bugs.total, `${s.bugs.detected} / ${s.bugs.total}`, 's3') : '—',
  ]);
  return table(['時点', '自動テスト', '行カバレッジ', '分岐カバレッジ', 'ミューテーションスコア', '仕込みバグ検出'], rows, [1, 2, 3]);
}

function bugSection(): string {
  const withBugs = snapshots.filter((s) => s.bugs);
  if (!withBugs.length) return pending('仕込みバグの検出');
  const ids: string[] = withBugs[0]!.bugs!.bugs.map((b: Json) => b.id);
  const mark = (detected: boolean | undefined) =>
    detected == null ? '—' : detected ? '<span class="ok">● 検出</span>' : '<span class="miss">○ 見逃し</span>';
  const rows = ids.map((id) => [
    esc(id),
    ...withBugs.map((s) => mark(s.bugs!.bugs.find((b: Json) => b.id === id)?.detected)),
    control ? mark(control.bugs?.find((b: Json) => b.id === id)?.detected) : '',
  ]);
  const head = ['バグ', ...withBugs.map((s) => snapName(s.label)), control ? '対照実験' : ''];
  return (
    table(head.filter(Boolean), rows.map((r) => r.filter((v) => v !== ''))) +
    '<p class="note">バグの内容は <code>demo/seeded-bugs/answer-key.md</code> にある。テストを作るエージェントはこのディレクトリを読めない。</p>'
  );
}

function controlSection(): string {
  if (!control) return pending('対照実験');
  const rows = [
    ['与えたもの', 'バグ入りの実装と「テストを書いて」という指示', '仕様書（実装は読めない）'],
    ['作られたテスト', `${num(control.tests)} 件`, last?.tests ? `${num(last.tests.numTotalTests)} 件` : '—'],
    ['バグ入りの実装での結果', `${num(control.passedOnBuggy)} 件成功 / ${num(control.failedOnBuggy)} 件失敗`, '—'],
    ['検出できた仕込みバグ', `${control.detected} / ${control.total} 件`, last?.bugs ? `${last.bugs.detected} / ${last.bugs.total} 件` : '—'],
    ['バグの挙動を「正しい」として固定したテスト', `${num(control.lockedIn)} 件`, '—'],
  ];
  return (
    table(['', '対照: 実装だけを見る', '本方式: 仕様書から設計する'], rows) +
    (control.note ? `<p class="note">${esc(control.note)}</p>` : '')
  );
}

function traceSection(): string {
  if (!trace) return pending('テスト設計');
  const max = Math.max(...trace.areas.map((a: Json) => a.cases));
  const rows = trace.areas.map((a: Json) => [esc(a.area), `${a.covered} / ${a.requirements}`, bar(a.cases, max, `${a.cases} 件`, 's1')]);
  const levels = Object.entries(trace.byLevel as Record<string, number>)
    .map(([k, v]) => `${k} ${v} 件`)
    .join('、');
  const impl = trace.tests ? `テストコードに対応があるケースは ${trace.tests.implemented} / ${trace.tests.checked} 件。` : '';
  return table(['要件領域', '対応した要件', 'テストケース'], rows, [1]) + `<p class="note">レベル別: ${esc(levels)}。${esc(impl)}</p>`;
}

function baselineSection(): string {
  const groups: [string, string, string][] = [
    ['design', 'テスト設計（受け入れシナリオを含む）', 'test_design_hours'],
    ['implement', '単体・API テストの実装と強化', 'test_implement_hours'],
    ['e2e', 'E2E テストとステップ定義の実装', 'e2e_hours'],
    ['explore', '探索的テスト', 'exploratory_hours'],
    ['triage', '失敗の調査と保守（3 件）', 'triage_hours'],
  ];
  const rows = groups.map(([group, label, key]) => {
    const ms = runs.filter((r) => r.group === group).reduce((sum, r) => sum + r.run!.durationMs, 0);
    const human = baseline[key];
    const agent = ms ? `${num(minutes(ms), 0)} 分` : '未実行';
    const ratio = ms && human ? `${num((human * 60) / minutes(ms), 1)} 倍` : '—';
    return [esc(label), agent, human ? `${num(human, 1)} 時間` : '未記入', ratio];
  });
  return (
    table(['工程', 'エージェント（実測）', '人手（基準工数）', '比'], rows, [1, 2, 3]) +
    '<p class="note">人手の基準工数は <code>demo/baseline.yaml</code> に記入した値。未記入の工程は比を表示しない。エージェントの時間には、成果物を人が確認する時間を含まない。</p>'
  );
}

/** ファイルの中で正規表現に一致する行の数 */
function countLines(path: string, pattern: RegExp): number {
  return existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter((line) => pattern.test(line)).length : 0;
}

function filesIn(dir: string, pattern: RegExp): string[] {
  return existsSync(dir) ? readdirSync(dir).filter((name) => pattern.test(name)).map((name) => join(dir, name)) : [];
}

function methodsSection(): string {
  const testsIn = (part: string) =>
    (last?.tests?.testResults ?? [])
      .filter((file: Json) => String(file.name).includes(part))
      .reduce((sum: number, file: Json) => sum + file.assertionResults.length, 0);
  const steps = filesIn('tests/acceptance/steps', /\.steps\.ts$/).reduce((sum, f) => sum + countLines(f, /^(Given|When|Then)\(/), 0);
  const exploratory = filesIn('reports/findings/exploratory', /\.md$/).reduce((sum, f) => sum + countLines(f, /^\| \d+ \|/), 0);
  const a11y = countLines('reports/findings/a11y-findings.md', /^\| A\d+ \|/);
  const baselines = filesIn('tests/visual/charts.spec.ts-snapshots', /\.png$/).length;
  const rows: string[][] = [
    ['受け入れシナリオ（BDD）', '利用者の言葉で書いた振る舞いを画面経由で実行', trace?.acceptance ? `${trace.acceptance.scenarios} シナリオ、要件 ${trace.acceptance.requirements.length} 件に対応、ステップ定義 ${steps} 個` : '未実行'],
    ['応答の形の照合', 'すべての応答を OpenAPI 文書と照合', testsIn('contract') ? `${testsIn('contract')} 件` : '未実行'],
    ['モデルベーステスト', '時刻の進行・設定変更・初期化を任意の順に実行し、不変条件を確認', testsIn('model') ? `${testsIn('model')} 件` : '未実行'],
    ['アクセシビリティ検査', 'WCAG 2.1 A・AA の自動検査を 3 つの画面状態で実行', a11y ? `指摘 ${a11y} 件（修正済み）` : '指摘なし'],
    ['グラフの見た目の回帰検査', '基準画像との比較', baselines ? `基準画像 ${baselines} 枚` : '基準なし'],
    ['探索的テスト', '目的だけを与えて画面を自由に操作', exploratory ? `指摘 ${exploratory} 件` : '未実行'],
  ];
  return table(['手段', '内容', '結果'], rows.map((r) => r.map(esc)));
}

function triageSection(): string {
  const names: [string, string][] = [
    ['a-bug', 'A. 製品バグ（仕込みバグ 1 件を適用）'],
    ['b-ui', 'B. 画面変更（文言と data-testid の変更）'],
    ['c-spec', 'C. 仕様変更（夜間の買電単価の改定）'],
  ];
  const rows = names
    .filter(([name]) => existsSync(`reports/findings/triage/${name}.md`))
    .map(([name, label]) => {
      const lines = readFileSync(`reports/findings/triage/${name}.md`, 'utf8').split('\n');
      const summary = lines[lines.findIndex((l) => l.startsWith('## 概要')) + 1] ?? '';
      const diff = existsSync(`reports/findings/triage/${name}.diff`) ? countLines(`reports/findings/triage/${name}.diff`, /^diff --git/) : 0;
      return [esc(label), esc(summary), `${diff} ファイル`];
    });
  if (!rows.length) return pending('保守のシナリオ');
  return (
    table(['シナリオ', 'エージェントの分類', 'テスト側の変更'], rows) +
    '<p class="note">どのシナリオでも、実装・仕様書・受け入れシナリオの本文は変更できない設定にしている。</p>'
  );
}

function reviewSection(): string {
  const items: [string, string, string][] = [
    ['docs/test-design/questions.md', '仕様への質問票', '承認点 ①: 観点と質問票のレビュー'],
    ['reports/findings/discrepancies.md', '仕様と実装の不一致', '承認点 ②: 不一致の判定'],
    ['reports/findings/equivalent-mutants.md', '同値・仕様の範囲外と判断したミュータント', '承認点 ②'],
    ['reports/findings/triage', 'トリアージ結果とバグ票の下書き', '承認点 ③: バグ票の起票可否'],
    ['reports/findings/exploratory', '探索的テストの指摘', '承認点 ③'],
    ['tests/acceptance', '受け入れシナリオと語彙表', '承認点 ①'],
  ];
  const rows = items.map(([path, label, point]) => [esc(label), `<code>${esc(path)}</code>`, esc(point), existsSync(path) ? 'あり' : '未作成']);
  return table(['人が確認するもの', '場所', '承認点', '状態'], rows);
}

// ---------------------------------------------------------------- 出力

const css = `
:root{color-scheme:light;--bg:#f4f5f7;--surface:#fff;--text:#191919;--muted:#666;--line:#dcdfe3;--grid:#ececec;--s0:#9c9c9c;--s1:#257de0;--s3:#00b894;--good:#006c10;--miss:#b3261e}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#101010;--surface:#191919;--text:#efefef;--muted:#9c9c9c;--line:#333;--grid:#262626;--s0:#666;--s1:#338ced;--s3:#00a888;--good:#0aac23;--miss:#ffb4ab}}
*{box-sizing:border-box}body{margin:0;padding:0 16px 48px;background:var(--bg);color:var(--text);font:14px/1.6 system-ui,'Hiragino Sans','Noto Sans JP',sans-serif}
main{max-width:1080px;margin:0 auto}h1{font-size:22px;margin:24px 0 4px}h2{font-size:16px;margin:32px 0 8px}h3{margin:0;font-size:12px;font-weight:normal;color:var(--muted)}
.lead{color:var(--muted);margin:0 0 16px}.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}
.tile,.card{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:12px}
.value{margin:2px 0;font-size:26px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.3}.value small{font-size:13px;font-weight:normal;color:var(--muted);margin-left:4px}
.before{color:var(--muted);font-weight:normal;font-size:18px}.arrow{color:var(--muted);font-size:16px;margin:0 6px}.sub,.note{margin:4px 0 0;font-size:12px;color:var(--muted)}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:6px 10px;border-bottom:1px solid var(--grid);text-align:left;vertical-align:middle}
th{font-size:12px;font-weight:normal;color:var(--muted);white-space:nowrap}.num{text-align:right;white-space:nowrap}
.bar{display:flex;align-items:center;gap:8px;min-width:180px}.bar i{display:block;height:12px;border-radius:0 4px 4px 0;flex:none;max-width:calc(100% - 70px)}.bar span{white-space:nowrap}
.s0{background:var(--s0)}.s1{background:var(--s1)}.s3{background:var(--s3)}.ok{color:var(--good);white-space:nowrap}.miss{color:var(--miss);white-space:nowrap}
.pending{color:var(--muted);margin:0}code{font-size:12px}
`;

const section = (title: string, body: string) => `<h2>${esc(title)}</h2><div class="card">${body}</div>`;

const html = `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>テスト工程の計測結果</title><style>${css}</style></head><body><main>
<h1>AI Agent によるテスト工程の計測結果</h1>
<p class="lead">題材: 家庭向けエネルギーダッシュボード（要件 ${trace?.requirements ?? '—'} 件）。数値はすべてこのリポジトリでの実行結果。</p>
${summaryTiles()}
${section('工程ごとのエージェントの実行', phaseSection())}
${section('テストの質の推移', qualitySection())}
${section('仕込みバグの検出', bugSection())}
${section('対照実験: 実装だけを見てテストを書いた場合', controlSection())}
${section('追加した検証手段', methodsSection())}
${section('失敗への対応（保守）', triageSection())}
${section('要件とテストケースの対応', traceSection())}
${section('人手の工数との比較', baselineSection())}
${section('人が判断する点', reviewSection())}
</main></body></html>
`;

writeFileSync('reports/index.html', html);
console.log(`reports/index.html を書き出しました（工程 ${runs.length} 件、計測 ${snapshots.length} 時点）`);
