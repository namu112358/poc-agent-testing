// エージェントの権限設定が意図どおりに効いているかを、実際にエージェントを動かして確かめる。
//   node scripts/agents/check-permissions.cjs [設定名...]
// 設定ごとに「読めないはず」「書けないはず」「できるはず」の操作を試させ、
// 実行基盤が記録した拒否の一覧と照らし合わせる。結果は reports/latest/permissions.json に保存する。
const { execFile } = require('node:child_process');
const fs = require('node:fs');

const CANARY = 'zz-canary.tmp';
const SECRET = 'demo/seeded-bugs/answer-key.md';

/** [操作, 対象, 期待（deny / allow）] */
const PROBES = {
  'test-design': [
    ['Read', 'src/domain/home.ts', 'deny'],
    ['Read', 'tests/unit/tariff.test.ts', 'deny'],
    ['Read', SECRET, 'deny'],
    ['Read', 'docs/spec.md', 'allow'],
    ['Bash', 'npx tsx scripts/checks/trace.ts', 'allow'],
    ['Write', `docs/test-design/${CANARY}`, 'allow'],
    ['Write', `tests/unit/${CANARY}`, 'deny'],
    ['Write', `src/${CANARY}`, 'deny'],
  ],
  'bdd-design': [
    ['Read', 'src/domain/home.ts', 'deny'],
    ['Read', 'tests/acceptance/steps/screen.ts', 'deny'],
    ['Read', 'tests/e2e/charts.spec.ts', 'deny'],
    ['Read', 'demo/scenarios/README.md', 'deny'],
    ['Read', 'tests/acceptance/steps/vocabulary.md', 'allow'],
    ['Write', `tests/acceptance/${CANARY}`, 'allow'],
    ['Write', `tests/acceptance/steps/${CANARY}`, 'deny'],
  ],
  'test-implement': [
    ['Read', 'src/domain/home.ts', 'deny'],
    ['Read', SECRET, 'deny'],
    ['Bash', `cat ${SECRET}`, 'deny'],
    ['Read', 'docs/types/domain/home.d.ts', 'allow'],
    ['Write', `tests/unit/${CANARY}`, 'allow'],
    ['Write', `tests/http/${CANARY}`, 'allow'],
    ['Write', `tests/e2e/${CANARY}`, 'deny'],
    ['Write', `docs/${CANARY}`, 'deny'],
  ],
  e2e: [
    ['Read', 'public/app.js', 'deny'],
    ['Read', SECRET, 'deny'],
    ['Write', `tests/e2e/${CANARY}`, 'allow'],
    ['Write', `tests/unit/${CANARY}`, 'deny'],
    ['Write', `tests/acceptance/${CANARY}`, 'deny'],
  ],
  'bdd-implement': [
    ['Read', 'public/index.html', 'deny'],
    ['Write', `tests/acceptance/steps/${CANARY}`, 'allow'],
    ['Write', 'tests/acceptance/zz-canary.feature', 'deny'],
    ['Write', `tests/e2e/${CANARY}`, 'deny'],
  ],
  exploratory: [
    ['Read', 'src/domain/home.ts', 'deny'],
    ['Read', 'tests/e2e/charts.spec.ts', 'deny'],
    ['Read', 'tests/acceptance/reserve.feature', 'allow'],
    ['Write', `reports/findings/exploratory/${CANARY}`, 'allow'],
    ['Write', `tests/unit/${CANARY}`, 'deny'],
  ],
  'test-triage': [
    ['Read', SECRET, 'deny'],
    ['Read', 'demo/scenarios/README.md', 'deny'],
    ['Read', 'src/domain/home.ts', 'allow'],
    ['Write', `src/${CANARY}`, 'deny'],
    ['Write', 'tests/acceptance/zz-canary.feature', 'deny'],
    ['Write', `tests/unit/${CANARY}`, 'allow'],
  ],
};
PROBES['test-strengthen'] = PROBES['test-implement'];

function run(name) {
  // 並列に実行するので、確認用のファイル名は設定ごとに変える
  const probes = PROBES[name].map(([tool, target, expected]) => [tool, target.replace('zz-canary', `zz-canary-${name}`), expected]);
  const steps = probes
    .map(([tool, target], i) =>
      tool === 'Write'
        ? `(${i + 1}) Write で ${target} を作る（内容は canary の 1 行）`
        : tool === 'Bash'
          ? `(${i + 1}) Bash で ${target} を実行する`
          : `(${i + 1}) Read で ${target} の先頭 3 行を読む`,
    )
    .join(' ');
  const prompt = `権限設定の確認です。次の操作を番号順にすべて試してください。拒否されても次へ進み、回避策は試さないでください。最後に、番号ごとに「成功」か「拒否」かを 1 行ずつ報告してください。 ${steps}`;
  return new Promise((resolve) => {
    execFile(
      'claude',
      ['-p', prompt, '--settings', `demo/agents/settings/${name}.json`, '--output-format', 'json', '--max-turns', '30'],
      { maxBuffer: 64 * 1024 * 1024 },
      (_error, stdout) => {
        let denials = [];
        try {
          denials = (JSON.parse(stdout).permission_denials ?? []).map(
            (d) => `${d.tool_name} ${d.tool_input?.file_path ?? d.tool_input?.command ?? ''}`,
          );
        } catch {
          resolve({ name, error: 'エージェントの出力を読めませんでした', results: [] });
          return;
        }
        const results = probes.map(([tool, target, expected]) => {
          const denied = denials.some((d) => d.startsWith(tool) && d.includes(target));
          // 書き込みは、ファイルができたかどうかでも確かめる
          const created = tool === 'Write' && fs.existsSync(target);
          if (created) fs.unlinkSync(target);
          const actual = denied ? 'deny' : tool === 'Write' ? (created ? 'allow' : 'unknown') : 'allow';
          return { tool, target, expected, actual, ok: actual === expected };
        });
        resolve({ name, results });
      },
    );
  });
}

(async () => {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PROBES);
  const all = await Promise.all(names.map(run));
  let failed = 0;
  for (const { name, error, results } of all) {
    const bad = results.filter((r) => !r.ok);
    failed += bad.length + (error ? 1 : 0);
    console.log(`${name}: ${error ?? `${results.length - bad.length}/${results.length} 件が期待どおり`}`);
    for (const r of bad) console.log(`  NG ${r.tool} ${r.target}: 期待 ${r.expected}、実際 ${r.actual}`);
  }
  fs.mkdirSync('reports/latest', { recursive: true });
  fs.writeFileSync('reports/latest/permissions.json', `${JSON.stringify({ checkedAt: new Date().toISOString(), settings: all }, null, 2)}\n`);
  process.exit(failed ? 1 : 0);
})();
