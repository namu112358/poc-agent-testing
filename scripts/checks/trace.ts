// 要件とテストケースの対応（トレーサビリティ）を検査する。
//   npx tsx scripts/checks/trace.ts            要件 → ケースの対応を検査
//   npx tsx scripts/checks/trace.ts --tests    加えて、ケース → テストコードの対応を検査
// 結果は reports/latest/trace.json に保存する。未カバーや形式エラーがあれば終了コード 1。
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SPEC = 'docs/spec.md';
const CASES = 'docs/test-design/cases.csv';
const COLUMNS = ['case_id', 'requirement_ids', 'technique', 'level', 'priority', 'title', 'preconditions', 'steps', 'expected'];
const LEVELS = ['unit', 'scenario', 'property', 'api', 'e2e'];
const TECHNIQUES = ['境界値', '同値分割', 'デシジョンテーブル', '状態遷移', 'シナリオ', 'プロパティ', '特異値', '総当たり比較', '関係比較'];
/** ケースのレベルごとの、テストコードの置き場所 */
const TEST_DIRS: Record<string, string> = { unit: 'vitest', scenario: 'vitest', property: 'vitest', api: 'vitest', e2e: 'e2e' };
/** Vitest のテスト（単体・シナリオ・プロパティ・API）を置くディレクトリ */
const VITEST_DIRS = ['tests/unit', 'tests/scenario', 'tests/property', 'tests/http'];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const endRow = () => {
    row.push(field);
    field = '';
    if (row.some((v) => v !== '')) rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else field += ch;
  }
  endRow();
  return rows;
}

function sourcesUnder(dir: string): string {
  if (!existsSync(dir)) return '';
  return readdirSync(dir)
    .map((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return sourcesUnder(path);
      return /\.(ts|js|md)$/.test(name) ? readFileSync(path, 'utf8') : '';
    })
    .join('\n');
}

const requirements = [...readFileSync(SPEC, 'utf8').matchAll(/^\| ([A-Z]+-\d+) \|/gm)].map((m) => m[1] as string);
const errors: string[] = [];
if (!existsSync(CASES)) {
  console.error(`${CASES} がありません`);
  process.exit(1);
}

const [header, ...rows] = parseCsv(readFileSync(CASES, 'utf8').replace(/^﻿/, ''));
if (!header || header.join(',') !== COLUMNS.join(',')) {
  errors.push(`ヘッダが違います。期待: ${COLUMNS.join(',')}`);
}

const cases = rows.map((row, index) => {
  const line = index + 2;
  if (row.length !== COLUMNS.length) errors.push(`${line} 行目: 列数が ${row.length}（期待 ${COLUMNS.length}）`);
  const [id = '', reqs = '', technique = '', level = '', , title = '', , , expected = ''] = row;
  const requirementIds = reqs
    .split(';')
    .map((r) => r.trim())
    .filter(Boolean);
  if (!/^TC-[A-Z]+-\d{3}$/.test(id)) errors.push(`${line} 行目: case_id の形式が不正（${id}）`);
  if (requirementIds.length === 0) errors.push(`${id}: 要件 ID がありません`);
  for (const r of requirementIds) if (!requirements.includes(r)) errors.push(`${id}: 存在しない要件 ID ${r}`);
  if (!LEVELS.includes(level)) errors.push(`${id}: level が不正（${level}）`);
  if (!TECHNIQUES.includes(technique)) errors.push(`${id}: technique が不正（${technique}）`);
  if (!title.trim() || !expected.trim()) errors.push(`${id}: title または expected が空です`);
  return { id, requirementIds, technique, level };
});

const duplicated = cases.map((c) => c.id).filter((id, i, all) => all.indexOf(id) !== i);
for (const id of new Set(duplicated)) errors.push(`case_id が重複しています: ${id}`);

const covered = new Map<string, number>(requirements.map((r) => [r, 0]));
for (const c of cases) for (const r of c.requirementIds) covered.set(r, (covered.get(r) ?? 0) + 1);
const uncovered = requirements.filter((r) => covered.get(r) === 0);

function countBy(key: 'level' | 'technique'): Record<string, number> {
  const result: Record<string, number> = {};
  for (const c of cases) result[c[key]] = (result[c[key]] ?? 0) + 1;
  return result;
}

const areas = [...new Set(requirements.map((r) => r.split('-')[0] as string))].map((area) => {
  const ids = requirements.filter((r) => r.startsWith(`${area}-`));
  return {
    area,
    requirements: ids.length,
    covered: ids.filter((r) => (covered.get(r) ?? 0) > 0).length,
    cases: cases.filter((c) => c.requirementIds.some((r) => r.startsWith(`${area}-`))).length,
  };
});

let tests: { checked: number; implemented: number; missing: string[] } | null = null;
if (process.argv.includes('--tests')) {
  const sources: Record<string, string> = {
    vitest: VITEST_DIRS.map(sourcesUnder).join('\n'),
    e2e: sourcesUnder('tests/e2e'),
  };
  const missing = cases.filter((c) => !(sources[TEST_DIRS[c.level] ?? ''] ?? '').includes(c.id)).map((c) => c.id);
  tests = { checked: cases.length, implemented: cases.length - missing.length, missing };
}

// 受け入れシナリオ（tests/acceptance/*.feature）のタグから、要件との対応を集める
function featureFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? featureFiles(path) : name.endsWith('.feature') ? [path] : [];
  });
}

const acceptanceRequirements = new Set<string>();
let scenarios = 0;
for (const file of featureFiles('tests/acceptance')) {
  let featureTags: string[] = [];
  let pending: string[] = [];
  for (const raw of readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('@')) {
      pending.push(...line.split(/\s+/).map((t) => t.slice(1)));
    } else if (/^(機能|Feature):/.test(line)) {
      featureTags = pending;
      pending = [];
    } else if (/^(シナリオ|シナリオアウトライン|Scenario|Scenario Outline):/.test(line)) {
      scenarios += 1;
      const tags = [...featureTags, ...pending];
      pending = [];
      if (tags.length === 0) errors.push(`${file}: 要件 ID のタグがないシナリオがあります（${line}）`);
      for (const tag of tags) {
        if (requirements.includes(tag)) acceptanceRequirements.add(tag);
        else if (/^[A-Z]+-\d+$/.test(tag)) errors.push(`${file}: 存在しない要件 ID のタグ @${tag}`);
      }
    }
  }
}
const acceptance = { scenarios, requirements: [...acceptanceRequirements].sort() };

const result = {
  requirements: requirements.length,
  coveredRequirements: requirements.length - uncovered.length,
  uncovered,
  cases: cases.length,
  byLevel: countBy('level'),
  byTechnique: countBy('technique'),
  areas,
  tests,
  acceptance,
  errors,
};
mkdirSync('reports/latest', { recursive: true });
writeFileSync('reports/latest/trace.json', `${JSON.stringify(result, null, 2)}\n`);

console.log(`要件 ${result.coveredRequirements}/${result.requirements} 件をカバー、テストケース ${result.cases} 件`);
console.log(`レベル別: ${JSON.stringify(result.byLevel)}`);
for (const a of areas) console.log(`  ${a.area.padEnd(4)} 要件 ${a.covered}/${a.requirements}  ケース ${a.cases}`);
console.log(`受け入れシナリオ ${acceptance.scenarios} 件、対応する要件 ${acceptance.requirements.length} 件`);
if (uncovered.length) console.log(`未カバーの要件: ${uncovered.join(', ')}`);
if (tests) {
  console.log(`テストコードに対応があるケース: ${tests.implemented}/${tests.checked}`);
  if (tests.missing.length) console.log(`未実装: ${tests.missing.join(', ')}`);
}
for (const e of errors.slice(0, 50)) console.log(`エラー: ${e}`);
process.exit(uncovered.length || errors.length ? 1 : 0);
