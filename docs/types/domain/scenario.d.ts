import type { Scenario } from './types';
/**
 * デモ用の実績データを生成する（シミュレータ）。
 * 実績は予測の式に実際の天気とコマごとのゆらぎを掛けたもので、毎回同じ値になる。
 */
export declare function defaultScenario(): Scenario;
