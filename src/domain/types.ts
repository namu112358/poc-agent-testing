export type Side = 'BUY' | 'SELL';
export type OrderType = 'LIMIT' | 'MARKET';
export type TimeInForce = 'DAY' | 'IOC' | 'FOK';
export type OrderStatus = 'NEW' | 'PARTIALLY_FILLED' | 'FILLED' | 'CANCELED' | 'EXPIRED';
export type CloseReason = 'USER' | 'SELF_TRADE' | 'IOC' | 'FOK' | 'NO_LIQUIDITY';

export interface SymbolDef {
  code: string;
  name: string;
  basePrice: number;
  tickSize: number;
  lotSize: number;
  priceLimit: number;
}

export interface SymbolView extends SymbolDef {
  lowerLimit: number;
  upperLimit: number;
}

export interface Order {
  id: string;
  accountId: string;
  symbol: string;
  side: Side;
  type: OrderType;
  timeInForce: TimeInForce;
  price: number | null;
  quantity: number;
  filledQuantity: number;
  remainingQuantity: number;
  status: OrderStatus;
  closeReason: CloseReason | null;
  createdAt: string;
  updatedAt: string;
}

export interface Trade {
  id: string;
  symbol: string;
  price: number;
  quantity: number;
  buyOrderId: string;
  sellOrderId: string;
  takerSide: Side;
  executedAt: string;
}

export interface BookLevel {
  price: number;
  quantity: number;
  orders: number;
}

export interface BookView {
  symbol: string;
  asks: BookLevel[];
  bids: BookLevel[];
  bestAsk: number | null;
  bestBid: number | null;
  lastPrice: number | null;
}

export interface PositionView {
  symbol: string;
  quantity: number;
  reserved: number;
  available: number;
}

export interface AccountView {
  id: string;
  name: string;
  cash: number;
  reservedCash: number;
  availableCash: number;
  positions: PositionView[];
}

export interface PlaceOrderInput {
  symbol: string;
  side: Side;
  type: OrderType;
  quantity: number;
  price?: number | null;
  timeInForce?: TimeInForce;
}

export interface AmendOrderInput {
  price?: number;
  quantity?: number;
}

export interface OrderResult {
  order: Order;
  trades: Trade[];
}
