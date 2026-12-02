// 静的サイト版（GitHub Pages など）の入口。
// サーバの代わりに、ブラウザの中で HomeEnergySystem と API のルーティングを動かす。
// 画面（public/app.js）は、この関数があれば fetch の代わりに使う。
// 状態はページを開いている間だけ保持され、再読み込みすると最初の状態に戻る。
import { HomeEnergySystem } from '../domain/home';
import { createApp } from '../server/app';

/** 開いたときの時刻。先頭から 122 コマ進めた 2026-06-03 13:00 */
const START_SLOTS = 2 * 48 + 26;

const home = new HomeEnergySystem();
home.advance(START_SLOTS);
const app = createApp(home);

type LocalApi = (path: string, init?: RequestInit) => Promise<Response>;
(globalThis as { __localApi?: LocalApi }).__localApi = async (path, init) => app.request(path, init);
