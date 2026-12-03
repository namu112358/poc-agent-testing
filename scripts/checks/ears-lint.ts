// 仕様書の要件が EARS の型に沿っているかを検査する。
//   npx tsx scripts/checks/ears-lint.ts
// 検査内容:
//   - 型の列が U / E / S / X / C のいずれか、またはその併記（U+X など）であること
//   - すべての文が「システムは」を含み、「なければならない」「てはならない」で終わること
//   - 型に応じた書き出しの語があること（E:「とき、」 S:「間、」 X:「もし〜ならば」 C:「間、」と「とき、」）
import { readFileSync } from 'node:fs';

const KEYWORDS: Record<string, { label: string; test: (text: string) => boolean }> = {
  U: { label: '「システムは、」で始まる', test: (t) => t.startsWith('システムは') },
  E: { label: '「〜とき、」を含む', test: (t) => t.includes('とき、') },
  S: { label: '「〜間、」を含む', test: (t) => t.includes('間、') || t.includes('間（') },
  X: { label: '「もし〜ならば」を含む', test: (t) => /もし.+ならば/.test(t) },
  C: { label: '「〜間、」と「〜とき、」を含む', test: (t) => t.includes('間、') && t.includes('とき、') },
};

/** 括弧の中の補足を除いて、文に分ける */
function sentences(text: string): string[] {
  return text
    .replace(/（[^（）]*）/g, '')
    .split('。')
    .map((s) => s.trim())
    .filter(Boolean);
}

const errors: string[] = [];
const counts: Record<string, number> = {};
let total = 0;

for (const line of readFileSync('docs/spec.md', 'utf8').split('\n')) {
  const match = /^\| ([A-Z]+-\d+) \| ([^|]*) \| (.+) \|$/.exec(line);
  if (!match) {
    if (/^\| [A-Z]+-\d+ \|/.test(line)) errors.push(`${line.slice(2, 12)}: 行の形式が「| ID | 型 | 要件 |」ではありません`);
    continue;
  }
  const [, id = '', rawType = '', text = ''] = match;
  const type = rawType.trim();
  total += 1;
  counts[type] = (counts[type] ?? 0) + 1;
  // 型の違う文が 1 つの ID にある場合は「U+X」のように並べて書く
  for (const part of type.split('+')) {
    const keyword = KEYWORDS[part];
    if (!keyword) {
      errors.push(`${id}: 型「${part}」は U / E / S / X / C のいずれでもありません`);
      continue;
    }
    // U と併記された型は、どれかの文がその形であればよい
    const target = part === 'U' && type.includes('+') ? sentences(text).find((t) => t.startsWith('システムは')) ?? '' : text;
    if (!keyword.test(target)) errors.push(`${id}: 型 ${part} なのに${keyword.label}形になっていません`);
  }
  for (const sentence of sentences(text)) {
    if (!sentence.includes('システムは')) errors.push(`${id}: 主語「システムは」のない文があります（${sentence.slice(0, 30)}…）`);
    if (!/(なければならない|てはならない|なければならず、.+てはならない)$/.test(sentence)) {
      errors.push(`${id}: 「なければならない」「てはならない」で終わらない文があります（…${sentence.slice(-25)}）`);
    }
  }
}

console.log(`要件 ${total} 件: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join('、')}`);
for (const e of errors) console.log(`エラー: ${e}`);
if (!errors.length) console.log('すべての要件が EARS の型に沿っています');
process.exit(errors.length ? 1 : 0);
