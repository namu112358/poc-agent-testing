const $ = (selector) => document.querySelector(selector);
const byTestId = (id) => document.querySelector(`[data-testid="${id}"]`);
const num = (n) => (n == null ? '-' : n.toLocaleString('ja-JP'));

const WEATHER = { SUNNY: '晴', CLOUDY: '曇', RAINY: '雨' };
const STATE = { PAST: '済', TODAY: '今日', FUTURE: '予報' };
const STATUS = { ACTUAL: '実績', PLANNED: '計画', FORECAST: '予測' };
const REASON = { DAILY: '1 日の計画を作成', SETTINGS: '設定の変更', DEVIATION: '発電量が予測から外れたため補正' };
const SVG_NS = 'http://www.w3.org/2000/svg';

const state = { status: null, days: [], selected: null, day: null };

async function api(path, method = 'GET', body) {
  // 静的サイト版ではサーバがなく、ブラウザ内の API（local-api.js）を呼ぶ
  const request = globalThis.__localApi ?? fetch;
  const response = await request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error.message), { code: data.error.code });
  return data;
}

function notify(message, kind = 'info') {
  const el = $('#notice');
  el.textContent = message;
  el.dataset.kind = kind;
}

function notifyError(error) {
  notify(error.code ? `[${error.code}] ${error.message}` : `通信に失敗しました: ${error.message}`, 'error');
}

function el(tag, text, attrs = {}) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function svg(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text != null) node.textContent = text;
  return node;
}

// ---------------------------------------------------------------- タイル・一覧

function renderHeader() {
  const { now, finished } = state.status;
  byTestId('now').textContent = finished ? 'データの終わり' : `${now.date} ${now.time}`;
  for (const button of document.querySelectorAll('[data-advance]')) button.disabled = finished;
}

function renderTiles(today) {
  const { socWh, socPercent, reserveWh, settings, battery } = state.status;
  byTestId('soc-percent').textContent = socPercent.toFixed(1);
  byTestId('soc-detail').textContent =
    `${num(socWh)} / ${num(battery.capacityWh)} Wh（停電時用 ${num(reserveWh)} Wh を確保）`;
  $('#soc-bar').style.width = `${socPercent}%`;
  $('#reserve-mark').style.left = `${settings.reservePercent}%`;

  const s = today?.summary;
  byTestId('projected-cost').textContent = num(s?.projectedCostYen);
  byTestId('cost-detail').textContent = s ? `ここまでの実績 ${num(s.costYen)} 円` : '-';
  byTestId('saving').textContent = num(s?.savingYen);
  byTestId('self-sufficiency').textContent = s?.selfSufficiencyPercent?.toFixed(1) ?? '-';
  byTestId('self-detail').textContent =
    s?.selfConsumptionPercent == null ? '発電の実績はまだありません' : `発電の自家消費率 ${s.selfConsumptionPercent.toFixed(1)}%`;
}

function renderDays() {
  $('#days').replaceChildren(
    ...state.days.map((d) => {
      const button = el('button', null, {
        type: 'button',
        'data-testid': `day-${d.date}`,
        'aria-pressed': String(d.date === state.selected),
      });
      button.append(
        el('strong', `${d.date.slice(5).replace('-', '/')}（${d.weekday}）`),
        el('span', `${WEATHER[d.forecastWeather.am]}→${WEATHER[d.forecastWeather.pm]}`),
        el('em', STATE[d.state]),
      );
      button.addEventListener('click', () => select(d.date));
      return button;
    }),
  );
}

function renderSummary(day) {
  const s = day.summary;
  const rows = [
    ['消費量', `${num(s.loadWh)} Wh`, 'sum-load'],
    ['発電量', `${num(s.pvWh)} Wh`, 'sum-pv'],
    ['買電量', `${num(s.importWh)} Wh`, 'sum-import'],
    ['売電量', `${num(s.exportWh)} Wh`, 'sum-export'],
    ['充電 / 放電', `${num(s.chargeWh)} / ${num(s.dischargeWh)} Wh`, 'sum-battery'],
    ['電気代（実績）', `${num(s.costYen)} 円`, 'sum-cost'],
    ['蓄電池なしの場合', `${num(s.baselineCostYen)} 円`, 'sum-baseline'],
    ['発電予測の誤差', s.forecastErrorPercent == null ? '-' : `${s.forecastErrorPercent.toFixed(1)}%`, 'sum-error'],
  ];
  $('#summary').replaceChildren(
    ...rows.map(([label, value, id]) => {
      const div = el('div');
      div.append(el('dt', label), el('dd', value, { 'data-testid': id }));
      return div;
    }),
  );
  const items = day.replans.map((r) => el('li', `${r.time}　${REASON[r.reason]}`, { 'data-testid': `replan-${r.slot}` }));
  $('#replans').replaceChildren(...(items.length ? items : [el('li', 'この日の計画はまだありません', { class: 'empty' })]));
}

function renderTable(day) {
  $('#slots').replaceChildren(
    ...day.slots.map((s) => {
      const flow = s.actual ?? s.plan;
      const tr = el('tr', null, { 'data-testid': `slot-${s.slot}`, 'data-status': s.status });
      const cells = [
        [s.time],
        [STATUS[s.status]],
        [s.price, 'num'],
        [num(flow?.loadWh ?? s.forecast.loadWh), 'num'],
        [num(flow?.pvWh ?? s.forecast.pvWh), 'num'],
        [num(s.forecast.pvOriginalWh), 'num'],
        [num(flow?.chargeWh), 'num'],
        [num(flow?.dischargeWh), 'num'],
        [num(flow?.importWh), 'num'],
        [num(flow?.exportWh), 'num'],
        [num(flow?.socEndWh), 'num'],
      ];
      tr.append(...cells.map(([text, cls]) => el('td', String(text), cls ? { class: cls } : {})));
      return tr;
    }),
  );
}

// ---------------------------------------------------------------- グラフ

const PLOT = { left: 44, right: 712, slots: 48 };
const xAt = (slot) => PLOT.left + ((PLOT.right - PLOT.left) * slot) / PLOT.slots;
const xMid = (slot) => xAt(slot + 0.5);

function niceMax(value, step) {
  return Math.max(step, Math.ceil(value / step) * step);
}

/** 軸・目盛り・現在位置を描き、y 座標への変換関数を返す */
function frame(node, { top, bottom, min, max, ticks, nowSlot }) {
  node.replaceChildren();
  const y = (v) => bottom - ((bottom - top) * (v - min)) / (max - min);
  for (const tick of ticks) {
    node.append(
      svg('line', { x1: PLOT.left, x2: PLOT.right, y1: y(tick), y2: y(tick), class: tick === 0 ? 'axis' : 'grid' }),
      svg('text', { x: PLOT.left - 6, y: y(tick) + 4, class: 'tick', 'text-anchor': 'end' }, num(tick)),
    );
  }
  for (let hour = 0; hour <= 24; hour += 3) {
    node.append(svg('text', { x: xAt(hour * 2), y: bottom + 16, class: 'tick', 'text-anchor': hour === 24 ? 'end' : 'middle' }, `${hour}時`));
  }
  if (nowSlot != null) {
    node.append(
      svg('line', { x1: xAt(nowSlot), x2: xAt(nowSlot), y1: top - 4, y2: bottom, class: 'now' }),
      svg('text', { x: xAt(nowSlot) + 4, y: top + 4, class: 'tick' }, '現在'),
    );
  }
  node.append(svg('line', { x1: 0, x2: 0, y1: top, y2: bottom, class: 'cursor', visibility: 'hidden' }));
  return y;
}

function path(points) {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
}

/** 実績部分を実線、それ以降を破線で描く。境目の点は両方に含めて線をつなぐ */
function splitLine(node, values, y, actualCount, cls) {
  const points = values.map((v, slot) => [xMid(slot), y(v)]);
  if (actualCount > 0) node.append(svg('path', { d: path(points.slice(0, actualCount)), class: `line ${cls}` }));
  if (actualCount < points.length) {
    node.append(svg('path', { d: path(points.slice(Math.max(0, actualCount - 1))), class: `line dashed ${cls}` }));
  }
}

function renderCharts(day) {
  const slots = day.slots;
  const actualCount = slots.filter((s) => s.actual).length;
  const nowSlot = day.state === 'TODAY' ? actualCount : null;
  const flows = slots.map((s) => s.actual ?? s.plan);

  // 消費と発電
  const load = slots.map((s, i) => flows[i]?.loadWh ?? s.forecast.loadWh);
  const pv = slots.map((s, i) => flows[i]?.pvWh ?? s.forecast.pvWh);
  const original = slots.map((s) => s.forecast.pvOriginalWh);
  const supplyMax = niceMax(Math.max(...load, ...pv, ...original), 500);
  const supply = $('#chart-supply');
  const ys = frame(supply, { top: 14, bottom: 170, min: 0, max: supplyMax, ticks: [0, supplyMax / 2, supplyMax], nowSlot });
  if (actualCount > 0) {
    supply.append(svg('path', { d: path(original.slice(0, actualCount).map((v, i) => [xMid(i), ys(v)])), class: 'line dashed thin s2' }));
  }
  splitLine(supply, pv, ys, actualCount, 's2');
  splitLine(supply, load, ys, actualCount, 's1');

  // 買電と売電
  const gridMax = niceMax(Math.max(0, ...flows.map((f) => Math.max(f?.importWh ?? 0, f?.exportWh ?? 0))), 500);
  const grid = $('#chart-grid');
  const yg = frame(grid, { top: 10, bottom: 140, min: -gridMax, max: gridMax, ticks: [-gridMax, 0, gridMax], nowSlot });
  const width = (PLOT.right - PLOT.left) / PLOT.slots - 2;
  flows.forEach((f, slot) => {
    if (!f) return;
    const planned = slots[slot].actual ? '' : ' planned';
    if (f.importWh > 0) {
      grid.append(svg('rect', { x: xAt(slot) + 1, y: yg(f.importWh), width, height: yg(0) - yg(f.importWh), rx: 2, class: `bar s3${planned}` }));
    }
    if (f.exportWh > 0) {
      grid.append(svg('rect', { x: xAt(slot) + 1, y: yg(0), width, height: yg(-f.exportWh) - yg(0), rx: 2, class: `bar s4${planned}` }));
    }
  });

  // 蓄電池の残量
  const capacity = state.status.battery.capacityWh;
  const soc = $('#chart-soc');
  const yc = frame(soc, { top: 10, bottom: 120, min: 0, max: 100, ticks: [0, 50, 100], nowSlot });
  const reserve = state.status.settings.reservePercent;
  soc.append(
    svg('line', { x1: PLOT.left, x2: PLOT.right, y1: yc(reserve), y2: yc(reserve), class: 'reference' }),
    svg('text', { x: PLOT.right, y: yc(reserve) + 13, class: 'tick', 'text-anchor': 'end' }, `停電時用 ${reserve}%`),
  );
  const known = flows.filter(Boolean).map((f) => (f.socEndWh / capacity) * 100);
  if (known.length) splitLine(soc, known, yc, actualCount, 's5');
}

function tooltipRows(s) {
  const flow = s.actual ?? s.plan;
  const rows = [
    ['var(--series-1)', '消費', flow?.loadWh ?? s.forecast.loadWh],
    ['var(--series-2)', '発電', flow?.pvWh ?? s.forecast.pvWh],
    [null, '当初予測', s.forecast.pvOriginalWh],
  ];
  if (flow) {
    rows.push(
      ['var(--series-3)', '買電', flow.importWh],
      ['var(--series-4)', '売電', flow.exportWh],
      [null, '充電 / 放電', `${num(flow.chargeWh)} / ${num(flow.dischargeWh)}`],
      ['var(--series-5)', '残量', flow.socEndWh],
    );
  }
  return rows;
}

function setupHover() {
  const container = $('#charts');
  const tooltip = $('#tooltip');
  const hide = () => {
    tooltip.hidden = true;
    for (const line of container.querySelectorAll('.cursor')) line.setAttribute('visibility', 'hidden');
  };
  container.addEventListener('pointerleave', hide);
  container.addEventListener('pointermove', (event) => {
    const chart = event.target.closest('svg');
    if (!chart || !state.day) return hide();
    const box = chart.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 720;
    const slot = Math.floor(((x - PLOT.left) / (PLOT.right - PLOT.left)) * PLOT.slots);
    if (slot < 0 || slot >= PLOT.slots) return hide();
    for (const line of container.querySelectorAll('.cursor')) {
      line.setAttribute('x1', xMid(slot));
      line.setAttribute('x2', xMid(slot));
      line.setAttribute('visibility', 'visible');
    }
    const s = state.day.slots[slot];
    tooltip.replaceChildren(
      el('strong', `${s.time}　${STATUS[s.status]}　${s.price} 円/kWh`),
      ...tooltipRows(s).map(([color, label, value]) => {
        const row = el('div');
        const key = el('i');
        if (color) key.style.background = color;
        row.append(key, el('span', label), el('b', typeof value === 'number' ? `${num(value)} Wh` : `${value} Wh`));
        return row;
      }),
    );
    tooltip.hidden = false;
    const outer = container.getBoundingClientRect();
    const left = event.clientX - outer.left + 14;
    tooltip.style.left = `${Math.min(left, outer.width - tooltip.offsetWidth - 4)}px`;
    tooltip.style.top = `${event.clientY - outer.top + 14}px`;
  });
}

// ---------------------------------------------------------------- 操作

async function load() {
  const [status, days] = await Promise.all([api('/api/status'), api('/api/days')]);
  state.status = status;
  state.days = days;
  const today = days.find((d) => d.state === 'TODAY');
  if (!state.selected || !days.some((d) => d.date === state.selected)) {
    state.selected = (today ?? days[days.length - 1]).date;
  }
  const [todayView, day] = await Promise.all([
    today ? api(`/api/days/${today.date}`) : null,
    api(`/api/days/${state.selected}`),
  ]);
  state.day = day;

  renderHeader();
  renderTiles(todayView);
  renderDays();
  byTestId('selected-date').textContent = `${day.date}（${day.weekday}）`;
  renderCharts(day);
  renderSummary(day);
  renderTable(day);

  const form = $('#settings');
  form.mode.value = status.settings.mode;
  form.reservePercent.value = status.settings.reservePercent;
}

async function run(action, message) {
  try {
    await action();
    if (message) notify(message);
  } catch (error) {
    notifyError(error);
  }
  await load().catch(notifyError);
}

function select(date) {
  state.selected = date;
  load().catch(notifyError);
}

function init() {
  for (const button of document.querySelectorAll('[data-advance]')) {
    const slots = Number(button.dataset.advance);
    button.addEventListener('click', () =>
      run(async () => {
        const before = state.status.now.date;
        const status = await api('/api/admin/advance', 'POST', { slots });
        if (state.selected === before && status.now) state.selected = status.now.date;
      }, `時刻を ${slots * 30} 分進めました`),
    );
  }
  byTestId('reset').addEventListener('click', () =>
    run(async () => {
      state.selected = null;
      await api('/api/admin/reset', 'POST', {});
    }, '最初の状態に戻しました'),
  );
  $('#settings').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    run(
      () =>
        api('/api/settings', 'PUT', {
          mode: form.mode.value,
          reservePercent: form.reservePercent.value === '' ? null : Number(form.reservePercent.value),
        }),
      '設定を保存し、計画を更新しました',
    );
  });
  setupHover();
  load().catch(notifyError);
}

init();
