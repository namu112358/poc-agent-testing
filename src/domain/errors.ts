export type ErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_QUANTITY'
  | 'INVALID_PRICE'
  | 'INVALID_TICK'
  | 'PRICE_OUT_OF_RANGE'
  | 'INVALID_TIME_IN_FORCE'
  | 'FORBIDDEN'
  | 'UNKNOWN_ACCOUNT'
  | 'UNKNOWN_SYMBOL'
  | 'ORDER_NOT_FOUND'
  | 'ORDER_NOT_ACTIVE'
  | 'INSUFFICIENT_FUNDS'
  | 'INSUFFICIENT_SHARES';

export const HTTP_STATUS: Record<ErrorCode, 400 | 403 | 404 | 409 | 422> = {
  INVALID_REQUEST: 400,
  INVALID_QUANTITY: 400,
  INVALID_PRICE: 400,
  INVALID_TICK: 400,
  PRICE_OUT_OF_RANGE: 400,
  INVALID_TIME_IN_FORCE: 400,
  FORBIDDEN: 403,
  UNKNOWN_ACCOUNT: 404,
  UNKNOWN_SYMBOL: 404,
  ORDER_NOT_FOUND: 404,
  ORDER_NOT_ACTIVE: 409,
  INSUFFICIENT_FUNDS: 422,
  INSUFFICIENT_SHARES: 422,
};

export class ExchangeError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ExchangeError';
  }
}
