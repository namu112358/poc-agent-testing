export type ErrorCode = 'INVALID_REQUEST' | 'INVALID_MODE' | 'INVALID_RESERVE' | 'INVALID_DATE' | 'UNKNOWN_DATE' | 'END_OF_DATA';
export declare const HTTP_STATUS: Record<ErrorCode, 400 | 404 | 409>;
export declare class EnergyError extends Error {
    readonly code: ErrorCode;
    constructor(code: ErrorCode, message: string);
}
