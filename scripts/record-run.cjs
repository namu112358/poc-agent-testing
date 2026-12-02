// claude -p の実行結果から、計測に使う項目だけを reports/runs/<実行名>.json に書き出す。
const fs = require('node:fs');

const [name, settings] = process.argv.slice(2);
const raw = JSON.parse(fs.readFileSync(`reports/runs/raw/${name}.json`, 'utf8'));
const out = {
  name,
  settings,
  finishedAt: new Date().toISOString(),
  durationMs: raw.duration_ms,
  turns: raw.num_turns,
  costUsd: raw.total_cost_usd,
  outputTokens: raw.usage?.output_tokens,
  terminalReason: raw.terminal_reason,
  isError: raw.is_error,
  permissionDenials: (raw.permission_denials ?? []).map((d) => ({ tool: d.tool_name, input: d.tool_input })),
  result: raw.result,
};
fs.writeFileSync(`reports/runs/${name}.json`, `${JSON.stringify(out, null, 2)}\n`);
console.log(
  `${name}: ${Math.round(out.durationMs / 1000)} 秒, ${out.turns} ターン, $${out.costUsd?.toFixed(2)}, ${out.terminalReason}`,
);
