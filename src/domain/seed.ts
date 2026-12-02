import type { SymbolDef } from './types';

export const SYMBOLS: SymbolDef[] = [
  { code: '9001', name: '銘柄A', basePrice: 1000, tickSize: 1, lotSize: 100, priceLimit: 300 },
  { code: '9002', name: '銘柄B', basePrice: 5000, tickSize: 5, lotSize: 100, priceLimit: 1000 },
  { code: '9003', name: '銘柄C', basePrice: 250, tickSize: 1, lotSize: 100, priceLimit: 80 },
];

export interface AccountSeed {
  id: string;
  name: string;
  cash: number;
  positions: Record<string, number>;
}

export const ACCOUNTS: AccountSeed[] = [
  { id: 'A001', name: '利用者A', cash: 10_000_000, positions: { '9001': 1000, '9002': 500, '9003': 2000 } },
  { id: 'B002', name: '利用者B', cash: 10_000_000, positions: { '9001': 1000, '9002': 500, '9003': 2000 } },
  { id: 'C003', name: '利用者C', cash: 1_000_000, positions: {} },
  {
    id: 'MM01',
    name: 'マーケットメイカー',
    cash: 1_000_000_000,
    positions: { '9001': 1_000_000, '9002': 1_000_000, '9003': 1_000_000 },
  },
];

export const MARKET_MAKER_ID = 'MM01';

/** デモ用の板: 基準価格から呼値 n 本離れた位置に置く数量 */
export const SEED_LADDER = [300, 500, 800, 1200, 2000];
