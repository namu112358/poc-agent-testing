// Stryker の結果を要約する。
//   reports/latest/mutation-summary.json  スコアとファイル別の内訳
//   reports/latest/survivors.md           生き残ったミュータントの一覧（テスト強化の入力）
const fs = require('node:fs');

const report = JSON.parse(fs.readFileSync('reports/mutation/mutation.json', 'utf8'));
const DETECTED = ['Killed', 'Timeout'];
const UNDETECTED = ['Survived', 'NoCoverage'];

const files = [];
const survivors = [];
for (const [path, file] of Object.entries(report.files)) {
  const lines = file.source.split('\n');
  const counts = { killed: 0, survived: 0, noCoverage: 0, other: 0 };
  for (const m of file.mutants) {
    if (DETECTED.includes(m.status)) counts.killed += 1;
    else if (m.status === 'Survived') counts.survived += 1;
    else if (m.status === 'NoCoverage') counts.noCoverage += 1;
    else counts.other += 1;
    if (UNDETECTED.includes(m.status)) {
      survivors.push({
        file: path,
        line: m.location.start.line,
        status: m.status,
        mutator: m.mutatorName,
        original: (lines[m.location.start.line - 1] ?? '').trim(),
        replacement: m.replacement ?? '',
      });
    }
  }
  const valid = counts.killed + counts.survived + counts.noCoverage;
  files.push({ file: path, ...counts, score: valid ? Math.round((counts.killed / valid) * 1000) / 10 : null });
}

const total = files.reduce(
  (acc, f) => ({ killed: acc.killed + f.killed, survived: acc.survived + f.survived, noCoverage: acc.noCoverage + f.noCoverage }),
  { killed: 0, survived: 0, noCoverage: 0 },
);
const valid = total.killed + total.survived + total.noCoverage;
const summary = { score: valid ? Math.round((total.killed / valid) * 1000) / 10 : null, mutants: valid, ...total, files };
fs.writeFileSync('reports/latest/mutation-summary.json', `${JSON.stringify(summary, null, 2)}\n`);

survivors.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
const rows = survivors.map(
  (s) =>
    `| ${s.file}:${s.line} | ${s.status === 'NoCoverage' ? '未実行' : '生存'} | ${s.mutator} | \`${s.original.replaceAll('|', '\\|')}\` | \`${s.replacement.replaceAll('\n', ' ').replaceAll('|', '\\|').slice(0, 80)}\` |`,
);
fs.writeFileSync(
  'reports/latest/survivors.md',
  [
    '# 生き残ったミュータント',
    '',
    `ミューテーションスコア ${summary.score}%（検出 ${total.killed} / 対象 ${valid}）。`,
    '以下の変更を実装に加えても、失敗するテストがなかった。',
    '',
    '| 場所 | 状態 | 変異の種類 | 元の行 | 置換後 |',
    '|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n'),
);
console.log(`ミューテーションスコア ${summary.score}%（検出 ${total.killed} / 対象 ${valid}、生存 ${total.survived}、未実行 ${total.noCoverage}）`);
