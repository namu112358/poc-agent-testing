import { ExchangeError } from './errors';
import { ACCOUNTS, MARKET_MAKER_ID, SEED_LADDER, SYMBOLS } from './seed';
import type {
  AccountView,
  AmendOrderInput,
  BookLevel,
  BookView,
  CloseReason,
  Order,
  OrderResult,
  OrderStatus,
  OrderType,
  PlaceOrderInput,
  Side,
  SymbolDef,
  SymbolView,
  TimeInForce,
  Trade,
} from './types';

export const MAX_ORDER_QUANTITY = 100_000;

const SIDES: readonly Side[] = ['BUY', 'SELL'];
const TYPES: readonly OrderType[] = ['LIMIT', 'MARKET'];
const TIFS: readonly TimeInForce[] = ['DAY', 'IOC', 'FOK'];

interface Position {
  quantity: number;
  reserved: number;
}

interface Account {
  id: string;
  name: string;
  cash: number;
  reservedCash: number;
  positions: Map<string, Position>;
}

interface InternalOrder {
  id: string;
  accountId: string;
  symbol: string;
  side: Side;
  type: OrderType;
  timeInForce: TimeInForce;
  price: number | null;
  quantity: number;
  filledQuantity: number;
  status: OrderStatus;
  closeReason: CloseReason | null;
  createdAt: string;
  updatedAt: string;
  /** 買い注文 1 株あたりの拘束単価（売り注文は 0） */
  reservePrice: number;
  /** 時間優先の順位。小さいほど優先 */
  priority: number;
}

type Book = Record<Side, InternalOrder[]>;

export interface ExchangeOptions {
  now?: () => Date;
}

export class Exchange {
  private readonly now: () => Date;
  private symbols = new Map<string, SymbolDef>();
  private accounts = new Map<string, Account>();
  private orders = new Map<string, InternalOrder>();
  private books = new Map<string, Book>();
  private trades: Trade[] = [];
  private lastPrices = new Map<string, number>();
  private orderSeq = 0;
  private tradeSeq = 0;
  private prioritySeq = 0;

  constructor(options: ExchangeOptions = {}) {
    this.now = options.now ?? (() => new Date());
    this.reset();
  }

  /** 全状態を初期化する。seed が真ならマーケットメイカーの注文でデモ用の板を作る */
  reset(seed = false): void {
    this.symbols = new Map(SYMBOLS.map((s) => [s.code, s]));
    this.accounts = new Map(
      ACCOUNTS.map((a) => [
        a.id,
        {
          id: a.id,
          name: a.name,
          cash: a.cash,
          reservedCash: 0,
          positions: new Map(SYMBOLS.map((s) => [s.code, { quantity: a.positions[s.code] ?? 0, reserved: 0 }])),
        },
      ]),
    );
    this.orders = new Map();
    this.books = new Map(SYMBOLS.map((s) => [s.code, { BUY: [], SELL: [] }]));
    this.trades = [];
    this.lastPrices = new Map();
    this.orderSeq = 0;
    this.tradeSeq = 0;
    this.prioritySeq = 0;
    if (seed) this.seedMarket();
  }

  // ---------------------------------------------------------------- 参照系

  listSymbols(): SymbolView[] {
    return [...this.symbols.values()].map((s) => ({
      ...s,
      lowerLimit: s.basePrice - s.priceLimit,
      upperLimit: s.basePrice + s.priceLimit,
    }));
  }

  listAccounts(): { id: string; name: string }[] {
    return [...this.accounts.values()].map((a) => ({ id: a.id, name: a.name }));
  }

  getAccount(accountId: string): AccountView {
    const account = this.requireAccount(accountId);
    return {
      id: account.id,
      name: account.name,
      cash: account.cash,
      reservedCash: account.reservedCash,
      availableCash: account.cash - account.reservedCash,
      positions: [...account.positions.entries()].map(([symbol, p]) => ({
        symbol,
        quantity: p.quantity,
        reserved: p.reserved,
        available: p.quantity - p.reserved,
      })),
    };
  }

  getBook(symbolCode: string, depth = 10): BookView {
    const symbol = this.requireSymbol(symbolCode);
    if (!Number.isInteger(depth) || depth < 1 || depth > 50) {
      throw new ExchangeError('INVALID_REQUEST', 'depth は 1〜50 の整数で指定してください');
    }
    const book = this.bookOf(symbol.code);
    const asks = aggregate(book.SELL).slice(0, depth);
    const bids = aggregate(book.BUY).slice(0, depth);
    return {
      symbol: symbol.code,
      asks,
      bids,
      bestAsk: asks[0]?.price ?? null,
      bestBid: bids[0]?.price ?? null,
      lastPrice: this.lastPrices.get(symbol.code) ?? null,
    };
  }

  getTrades(symbolCode: string, limit = 20): Trade[] {
    const symbol = this.requireSymbol(symbolCode);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new ExchangeError('INVALID_REQUEST', 'limit は 1〜100 の整数で指定してください');
    }
    return this.trades
      .filter((t) => t.symbol === symbol.code)
      .slice(-limit)
      .reverse();
  }

  getOrders(accountId: string, options: { activeOnly?: boolean } = {}): Order[] {
    this.requireAccount(accountId);
    return [...this.orders.values()]
      .filter((o) => o.accountId === accountId && (!options.activeOnly || isActive(o)))
      .reverse()
      .map(toView);
  }

  // ---------------------------------------------------------------- 注文

  placeOrder(accountId: string, input: PlaceOrderInput): OrderResult {
    const account = this.requireAccount(accountId);
    const symbol = this.requireSymbol(input?.symbol);
    if (!SIDES.includes(input.side)) {
      throw new ExchangeError('INVALID_REQUEST', '売買区分は BUY または SELL で指定してください');
    }
    if (!TYPES.includes(input.type)) {
      throw new ExchangeError('INVALID_REQUEST', '種別は LIMIT または MARKET で指定してください');
    }
    const timeInForce = input.timeInForce ?? (input.type === 'LIMIT' ? 'DAY' : 'IOC');
    if (!TIFS.includes(timeInForce)) {
      throw new ExchangeError('INVALID_TIME_IN_FORCE', '執行条件は DAY / IOC / FOK のいずれかで指定してください');
    }
    if (input.type === 'MARKET' && timeInForce === 'DAY') {
      throw new ExchangeError('INVALID_TIME_IN_FORCE', '成行注文に DAY は指定できません');
    }
    validateQuantity(symbol, input.quantity);

    let price: number | null = null;
    if (input.type === 'LIMIT') {
      validatePrice(symbol, input.price);
      price = input.price as number;
    } else if (input.price !== undefined && input.price !== null) {
      throw new ExchangeError('INVALID_PRICE', '成行注文に価格は指定できません');
    }

    const reservePrice = input.side === 'BUY' ? (price ?? symbol.basePrice + symbol.priceLimit) : 0;
    this.reserve(account, symbol.code, input.side, reservePrice * input.quantity, input.quantity);

    const timestamp = this.now().toISOString();
    const order: InternalOrder = {
      id: `O-${String(++this.orderSeq).padStart(6, '0')}`,
      accountId,
      symbol: symbol.code,
      side: input.side,
      type: input.type,
      timeInForce,
      price,
      quantity: input.quantity,
      filledQuantity: 0,
      status: 'NEW',
      closeReason: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      reservePrice,
      priority: ++this.prioritySeq,
    };
    this.orders.set(order.id, order);
    const trades = this.execute(order);
    return { order: toView(order), trades };
  }

  cancelOrder(accountId: string, orderId: string): Order {
    const order = this.requireOwnActiveOrder(accountId, orderId);
    this.removeFromBook(order);
    this.close(order, 'CANCELED', 'USER');
    return toView(order);
  }

  amendOrder(accountId: string, orderId: string, input: AmendOrderInput): OrderResult {
    const order = this.requireOwnActiveOrder(accountId, orderId);
    const account = this.requireAccount(accountId);
    const symbol = this.requireSymbol(order.symbol);
    if (input?.price === undefined && input?.quantity === undefined) {
      throw new ExchangeError('INVALID_REQUEST', '価格または数量を指定してください');
    }

    const newQuantity = input.quantity ?? order.quantity;
    const newPrice = input.price ?? (order.price as number);
    validateQuantity(symbol, newQuantity);
    if (newQuantity <= order.filledQuantity) {
      throw new ExchangeError('INVALID_QUANTITY', '数量は約定済数量より大きくしてください');
    }
    validatePrice(symbol, newPrice);

    const oldRemaining = remaining(order);
    const newRemaining = newQuantity - order.filledQuantity;
    const cashDelta = order.side === 'BUY' ? newPrice * newRemaining - order.reservePrice * oldRemaining : 0;
    const shareDelta = order.side === 'SELL' ? newRemaining - oldRemaining : 0;
    // 不足時はここで例外となり、元の注文は一切変化しない
    this.reserve(account, symbol.code, order.side, cashDelta, shareDelta);

    const losesPriority = newPrice !== order.price || newQuantity > order.quantity;
    order.price = newPrice;
    order.quantity = newQuantity;
    order.updatedAt = this.now().toISOString();
    if (order.side === 'BUY') order.reservePrice = newPrice;

    if (!losesPriority) return { order: toView(order), trades: [] };

    order.priority = ++this.prioritySeq;
    this.removeFromBook(order);
    const trades = this.execute(order);
    return { order: toView(order), trades };
  }

  // ---------------------------------------------------------------- 対当

  private execute(order: InternalOrder): Trade[] {
    const opposite = [...this.bookOf(order.symbol)[order.side === 'BUY' ? 'SELL' : 'BUY']];

    if (order.timeInForce === 'FOK' && fillableQuantity(order, opposite) < remaining(order)) {
      this.close(order, 'EXPIRED', 'FOK');
      return [];
    }

    const trades: Trade[] = [];
    for (const resting of opposite) {
      if (remaining(order) === 0 || !crosses(order, resting)) break;
      if (resting.accountId === order.accountId) {
        this.close(order, 'CANCELED', 'SELF_TRADE');
        return trades;
      }
      trades.push(this.fill(order, resting));
    }

    if (remaining(order) === 0) {
      order.status = 'FILLED';
    } else if (order.type === 'MARKET') {
      this.close(order, 'EXPIRED', 'NO_LIQUIDITY');
    } else if (order.timeInForce === 'DAY') {
      order.status = order.filledQuantity > 0 ? 'PARTIALLY_FILLED' : 'NEW';
      this.addToBook(order);
    } else {
      this.close(order, 'EXPIRED', order.timeInForce);
    }
    return trades;
  }

  private fill(incoming: InternalOrder, resting: InternalOrder): Trade {
    const quantity = Math.min(remaining(incoming), remaining(resting));
    const price = resting.price as number;
    const buy = incoming.side === 'BUY' ? incoming : resting;
    const sell = incoming.side === 'BUY' ? resting : incoming;
    const buyer = this.requireAccount(buy.accountId);
    const seller = this.requireAccount(sell.accountId);
    const timestamp = this.now().toISOString();

    buyer.cash -= price * quantity;
    buyer.reservedCash -= buy.reservePrice * quantity;
    positionOf(buyer, buy.symbol).quantity += quantity;

    const sellerPosition = positionOf(seller, sell.symbol);
    sellerPosition.quantity -= quantity;
    sellerPosition.reserved -= quantity;
    seller.cash += price * quantity;

    for (const o of [incoming, resting]) {
      o.filledQuantity += quantity;
      o.updatedAt = timestamp;
    }
    if (remaining(resting) === 0) {
      resting.status = 'FILLED';
      this.removeFromBook(resting);
    } else {
      resting.status = 'PARTIALLY_FILLED';
    }

    const trade: Trade = {
      id: `T-${String(++this.tradeSeq).padStart(6, '0')}`,
      symbol: incoming.symbol,
      price,
      quantity,
      buyOrderId: buy.id,
      sellOrderId: sell.id,
      takerSide: incoming.side,
      executedAt: timestamp,
    };
    this.trades.push(trade);
    this.lastPrices.set(incoming.symbol, price);
    return trade;
  }

  // ---------------------------------------------------------------- 内部処理

  /** 現金・株式を拘束する。負の値は拘束の解除。不足時は何も変更せず例外 */
  private reserve(account: Account, symbol: string, side: Side, cash: number, shares: number): void {
    if (side === 'BUY') {
      if (cash > account.cash - account.reservedCash) {
        throw new ExchangeError('INSUFFICIENT_FUNDS', '買付余力が不足しています');
      }
      account.reservedCash += cash;
    } else {
      const position = positionOf(account, symbol);
      if (shares > position.quantity - position.reserved) {
        throw new ExchangeError('INSUFFICIENT_SHARES', '売却可能な保有数量が不足しています');
      }
      position.reserved += shares;
    }
  }

  private close(order: InternalOrder, status: 'CANCELED' | 'EXPIRED', reason: CloseReason): void {
    const account = this.requireAccount(order.accountId);
    const rest = remaining(order);
    if (order.side === 'BUY') account.reservedCash -= order.reservePrice * rest;
    else positionOf(account, order.symbol).reserved -= rest;
    order.status = status;
    order.closeReason = reason;
    order.updatedAt = this.now().toISOString();
  }

  private addToBook(order: InternalOrder): void {
    const list = this.bookOf(order.symbol)[order.side];
    list.push(order);
    const direction = order.side === 'BUY' ? -1 : 1;
    list.sort((a, b) => direction * ((a.price as number) - (b.price as number)) || a.priority - b.priority);
  }

  private removeFromBook(order: InternalOrder): void {
    const list = this.bookOf(order.symbol)[order.side];
    const index = list.indexOf(order);
    if (index >= 0) list.splice(index, 1);
  }

  private bookOf(symbol: string): Book {
    return this.books.get(symbol) as Book;
  }

  private requireAccount(accountId: string): Account {
    const account = this.accounts.get(accountId);
    if (!account) throw new ExchangeError('UNKNOWN_ACCOUNT', `口座 ${accountId} は存在しません`);
    return account;
  }

  private requireSymbol(code: string): SymbolDef {
    const symbol = this.symbols.get(code);
    if (!symbol) throw new ExchangeError('UNKNOWN_SYMBOL', `銘柄 ${code} は存在しません`);
    return symbol;
  }

  private requireOwnActiveOrder(accountId: string, orderId: string): InternalOrder {
    this.requireAccount(accountId);
    const order = this.orders.get(orderId);
    if (!order) throw new ExchangeError('ORDER_NOT_FOUND', `注文 ${orderId} は存在しません`);
    if (order.accountId !== accountId) throw new ExchangeError('FORBIDDEN', '他の口座の注文は操作できません');
    if (!isActive(order)) throw new ExchangeError('ORDER_NOT_ACTIVE', '終了した注文は操作できません');
    return order;
  }

  private seedMarket(): void {
    for (const symbol of this.symbols.values()) {
      SEED_LADDER.forEach((quantity, i) => {
        const offset = (i + 1) * symbol.tickSize;
        for (const side of SIDES) {
          this.placeOrder(MARKET_MAKER_ID, {
            symbol: symbol.code,
            side,
            type: 'LIMIT',
            quantity,
            price: symbol.basePrice + (side === 'SELL' ? offset : -offset),
          });
        }
      });
    }
  }
}

// -------------------------------------------------------------------- 補助関数

function remaining(order: InternalOrder): number {
  return order.quantity - order.filledQuantity;
}

function isActive(order: InternalOrder): boolean {
  return order.status === 'NEW' || order.status === 'PARTIALLY_FILLED';
}

function positionOf(account: Account, symbol: string): Position {
  return account.positions.get(symbol) as Position;
}

function crosses(incoming: InternalOrder, resting: InternalOrder): boolean {
  if (incoming.price === null) return true;
  const restingPrice = resting.price as number;
  return incoming.side === 'BUY' ? restingPrice <= incoming.price : restingPrice >= incoming.price;
}

/** 自己対当に達する手前までで即時約定できる数量 */
function fillableQuantity(incoming: InternalOrder, opposite: InternalOrder[]): number {
  let total = 0;
  for (const resting of opposite) {
    if (!crosses(incoming, resting) || resting.accountId === incoming.accountId) break;
    total += remaining(resting);
  }
  return total;
}

function aggregate(orders: InternalOrder[]): BookLevel[] {
  const levels: BookLevel[] = [];
  for (const order of orders) {
    const last = levels[levels.length - 1];
    if (last && last.price === order.price) {
      last.quantity += remaining(order);
      last.orders += 1;
    } else {
      levels.push({ price: order.price as number, quantity: remaining(order), orders: 1 });
    }
  }
  return levels;
}

function validateQuantity(symbol: SymbolDef, quantity: unknown): asserts quantity is number {
  if (
    typeof quantity !== 'number' ||
    !Number.isInteger(quantity) ||
    quantity <= 0 ||
    quantity % symbol.lotSize !== 0 ||
    quantity > MAX_ORDER_QUANTITY
  ) {
    throw new ExchangeError(
      'INVALID_QUANTITY',
      `数量は ${symbol.lotSize} 株単位、${MAX_ORDER_QUANTITY.toLocaleString()} 株以下で指定してください`,
    );
  }
}

function validatePrice(symbol: SymbolDef, price: unknown): asserts price is number {
  if (typeof price !== 'number' || !Number.isInteger(price) || price <= 0) {
    throw new ExchangeError('INVALID_PRICE', '指値注文には正の整数の価格が必要です');
  }
  if (price % symbol.tickSize !== 0) {
    throw new ExchangeError('INVALID_TICK', `価格は ${symbol.tickSize} 円単位で指定してください`);
  }
  const lower = symbol.basePrice - symbol.priceLimit;
  const upper = symbol.basePrice + symbol.priceLimit;
  if (price < lower || price > upper) {
    throw new ExchangeError('PRICE_OUT_OF_RANGE', `価格は値幅 ${lower}〜${upper} 円の範囲で指定してください`);
  }
}

function toView(order: InternalOrder): Order {
  const { reservePrice: _reservePrice, priority: _priority, ...rest } = order;
  return { ...rest, remainingQuantity: remaining(order) };
}
