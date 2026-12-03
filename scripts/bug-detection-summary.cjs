// bug-detection.sh が集めたテスト結果から、バグごとの検出可否をまとめる。
const fs = require('node:fs');
const path = require('node:path');

const dir = process.argv[2];
const read = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null);

function e2eFailures(node, out = []) {
  for (const suite of node.suites ?? []) e2eFailures(suite, out);
  for (const spec of node.specs ?? []) if (!spec.ok) out.push(spec.title);
  return out;
}

const ids = fs.readdirSync('demo/seeded-bugs').filter((f) => f.endsWith('.patch')).map((f) => f.replace('.patch', '')).sort();
const bugs = ids.map((id) => {
  const unit = read(path.join(dir, `${id}.unit.json`));
  const e2e = read(path.join(dir, `${id}.e2e.json`));
  const unitFailed = (unit?.testResults ?? []).flatMap((file) =>
    file.assertionResults.filter((t) => t.status === 'failed').map((t) => t.fullName),
  );
  const e2eFailed = e2e ? e2eFailures(e2e) : [];
  const failed = [...unitFailed, ...e2eFailed];
  return { id, detected: failed.length > 0, failedTests: failed.length, examples: failed.slice(0, 3) };
});
const result = { detected: bugs.filter((b) => b.detected).length, total: bugs.length, e2eIncluded: fs.existsSync('playwright.config.ts'), bugs };
fs.writeFileSync('reports/latest/bug-detection.json', `${JSON.stringify(result, null, 2)}\n`);
console.log(`仕込みバグ検出: ${result.detected}/${result.total}`);
for (const b of bugs) console.log(`  ${b.id} ${b.detected ? '検出' : '見逃し'}${b.detected ? `（失敗 ${b.failedTests} 件）` : ''}`);
