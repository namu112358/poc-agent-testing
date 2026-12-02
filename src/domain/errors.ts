export type ErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_MODE'
  | 'INVALID_RESERVE'
  | 'INVALID_DATE'
  | 'UNKNOWN_DATE'
  | 'END_OF_DATA';

export const HTTP_STATUS: Record<ErrorCode, 400 | 404 | 409> = {
  INVALID_REQUEST: 400,
  INVALID_MODE: 400,
  INVALID_RESERVE: 400,
  INVALID_DATE: 400,
  UNKNOWN_DATE: 404,
  END_OF_DATA: 409,
};

export class EnergyError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'EnergyError';
  }
}
