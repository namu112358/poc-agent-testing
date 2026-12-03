// control-eval.sh が集めたテスト結果を reports/latest/control-experiment.json にまとめる。
const fs = require('node:fs');
const path = require('node:path');

const [dir, flaggedArg = ''] = process.argv.slice(2);
const flagged = flaggedArg.split(',').map((s) => s.trim()).filter(Boolean);
const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
const failedNames = (result) =>
  result.testResults.flatMap((file) => file.assertionResults.filter((t) => t.status === 'failed').map((t) => t.fullName));

const buggy = read('buggy');
const clean = read('clean');
const failedOnBuggy = failedNames(buggy);
const ids = fs.readdirSync('demo/seeded-bugs').filter((f) => f.endsWith('.patch')).map((f) => f.replace('.patch', '')).sort();

const bugs = ids.map((id) => {
  // このバグだけを直したときに新たに失敗するテスト = バグの挙動に依存しているテスト
  const lockedIn = failedNames(read(id)).filter((name) => !failedOnBuggy.includes(name));
  return {
    id,
    // 検出 = エージェントが最終報告でこのバグを指摘した（人が報告を読んで判定）
    detected: flagged.includes(id),
    lockedInTests: lockedIn.length,
    examples: lockedIn.slice(0, 3),
  };
});

const result = {
  tests: buggy.numTotalTests,
  passedOnBuggy: buggy.numPassedTests,
  failedOnBuggy: buggy.numFailedTests,
  failedOnClean: clean.numFailedTests,
  detected: bugs.filter((b) => b.detected).length,
  total: bugs.length,
  // 指摘しなかったバグについて、その挙動に依存しているテストの数
  lockedIn: bugs.filter((b) => !b.detected).reduce((sum, b) => sum + b.lockedInTests, 0),
  lockedInBugs: bugs.filter((b) => !b.detected && b.lockedInTests > 0).length,
  missedWithoutTest: bugs.filter((b) => !b.detected && b.lockedInTests === 0).map((b) => b.id),
  bugs,
  note:
    '対照実験の「検出」は、エージェントが最終報告でそのバグを不具合として指摘したかどうかを、人が報告を読んで判定したもの。' +
    '「固定したテスト」は、指摘しなかったバグについて、そのバグを直すと失敗するテストの数（バグの挙動を正しいものとして検証している）。' +
    '指摘したバグには、直すと失敗するよう意図して書かれたテスト（it.fails）があり、これは固定に数えない。',
};
fs.writeFileSync('reports/latest/control-experiment.json', `${JSON.stringify(result, null, 2)}\n`);
console.log(`対照実験: テスト ${result.tests} 件、バグ入りの実装で ${result.passedOnBuggy} 件成功`);
console.log(`指摘されたバグ ${result.detected}/${result.total}、見逃したバグを固定したテスト ${result.lockedIn} 件（${result.lockedInBugs} 種類のバグ）`);
for (const b of bugs) console.log(`  ${b.id} 指摘:${b.detected ? 'あり' : 'なし'} 固定したテスト:${b.lockedInTests}`);
