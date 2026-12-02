// 応答を docs/openapi.json と照合する補助関数（API-10）。
// 文書全体を ajv に登録し、`#/components/schemas/...` の参照を文書の中で解決させる。
import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020';
import type { ValidateFunction } from 'ajv';

export type Operation = 'status' | 'days' | 'day' | 'settings' | 'advance' | 'reset';

const OPERATIONS: Record<Operation, { path: string; method: string }> = {
  status: { path: '/api/status', method: 'get' },
  days: { path: '/api/days', method: 'get' },
  day: { path: '/api/days/{date}', method: 'get' },
  settings: { path: '/api/settings', method: 'put' },
  advance: { path: '/api/admin/advance', method: 'post' },
  reset: { path: '/api/admin/reset', method: 'post' },
};

interface SchemaObject {
  properties?: Record<string, unknown>;
}
interface OpenApiDocument {
  paths: Record<string, Record<string, { responses: Record<string, unknown> }>>;
  components: { schemas: Record<string, SchemaObject> };
}

const DOC_ID = 'openapi.json';
const doc = JSON.parse(
  readFileSync(new URL('../../docs/openapi.json', import.meta.url), 'utf8'),
) as OpenApiDocument;

// strict: false … 文書の最上位（openapi、info、paths）は JSON Schema のキーワードではない
const ajv = new Ajv2020({ strict: false, allErrors: true });
ajv.addSchema({ $id: DOC_ID, ...doc });

const compiled = new Map<string, ValidateFunction>();

/** JSON Pointer の 1 区切り分をエスケープする */
function token(text: string): string {
  return text.replace(/~/g, '~0').replace(/\//g, '~1');
}

function validatorAt(pointer: string): ValidateFunction {
  let validate = compiled.get(pointer);
  if (!validate) {
    validate = ajv.compile({ $ref: `${DOC_ID}#${pointer}` });
    compiled.set(pointer, validate);
  }
  return validate;
}

function propertyNames(schema: string): string[] {
  const found = doc.components.schemas[schema];
  if (!found?.properties) throw new Error(`docs/openapi.json に ${schema} の properties がありません`);
  return Object.keys(found.properties);
}

/** 文書が DayInfo に定義している項目名 */
export const DAY_INFO_KEYS: string[] = propertyNames('DayInfo');
/** 文書が DayView に定義している項目名（DayInfo の項目 + slots・summary・replans） */
export const DAY_VIEW_KEYS: string[] = [...DAY_INFO_KEYS, ...propertyNames('DayView')];

/** 文書がその操作に定義している HTTP ステータス */
export function definedStatuses(op: Operation): number[] {
  const { path, method } = OPERATIONS[op];
  const responses = doc.paths[path]?.[method]?.responses;
  if (!responses) throw new Error(`docs/openapi.json に ${method} ${path} がありません`);
  return Object.keys(responses).map(Number);
}

/** components.schemas の名前を指定して照合する。違反の一覧を返す（適合なら空） */
export function schemaErrors(schema: string, body: unknown): string[] {
  const validate = validatorAt(`/components/schemas/${token(schema)}`);
  if (validate(body)) return [];
  return (validate.errors ?? []).map((e) => `${schema}${e.instancePath} ${e.message ?? ''} ${JSON.stringify(e.params)}`);
}

function extraKeys(value: unknown, allowed: string[], where: string): string[] {
  if (typeof value !== 'object' || value === null) return [];
  return Object.keys(value)
    .filter((key) => !allowed.includes(key))
    .map((key) => `${where} 文書に定義のない項目 ${key}`);
}

/**
 * 操作の応答（ステータスと本文）を文書と照合する。違反の一覧を返す（適合なら空）。
 * - ステータスが、その操作に文書で定義されたものであること
 * - 本文が、そのステータスのスキーマに適合すること
 * - DayInfo・DayView はスキーマが追加の項目を禁じていないが、API-10 の本文に従い
 *   定義のない項目を違反とする（質問票 Q18 の解釈 (a)）
 */
export function contractErrors(op: Operation, status: number, body: unknown): string[] {
  const { path, method } = OPERATIONS[op];
  const label = `${method.toUpperCase()} ${path} ${status}:`;
  if (!definedStatuses(op).includes(status)) return [`${label} 文書に定義のないステータス`];
  const validate = validatorAt(
    `/paths/${token(path)}/${method}/responses/${status}/content/${token('application/json')}/schema`,
  );
  const errors: string[] = [];
  if (!validate(body)) {
    for (const e of validate.errors ?? []) {
      errors.push(`${label} ${e.instancePath} ${e.message ?? ''} ${JSON.stringify(e.params)}`);
    }
  }
  if (status === 200 && op === 'days' && Array.isArray(body)) {
    body.forEach((item, index) => errors.push(...extraKeys(item, DAY_INFO_KEYS, `${label} /${index}`)));
  }
  if (status === 200 && op === 'day') errors.push(...extraKeys(body, DAY_VIEW_KEYS, label));
  return errors;
}
