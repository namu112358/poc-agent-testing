const $ = (selector) => document.querySelector(selector);
const yen = (n) => (n == null ? '-' : n.toLocaleString('ja-JP'));

const STATUS_LABEL = {
  NEW: '待機中',
  PARTIALLY_FILLED: '一部約定',
  FILLED: '約定済',
  CANCELED: '取消',
  EXPIRED: '失効',
};
const REASON_LABEL = {
  USER: '利用者取消',
  SELF_TRADE: '自己対当防止',
  IOC: 'IOC 残失効',
  FOK: 'FOK 不成立',
  NO_LIQUIDITY: '板なし',
};

const state = { symbols: [], symbol: null, account: null };

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'X-Account-Id': state.account ?? '' },
    body: options.body ? JSON.stringify(options.body) : undefined,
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

function cell(text, className) {
  const td = document.createElement('td');
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

function row(cells, testId) {
  const tr = document.createElement('tr');
  if (testId) tr.dataset.testid = testId;
  tr.append(...cells);
  return tr;
}

function emptyRow(columns, text) {
  const td = cell(text, 'empty');
  td.colSpan = columns;
  return row([td]);
}

function button(label, testId, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.dataset.testid = testId;
  b.addEventListener('click', onClick);
  return b;
}

// ---------------------------------------------------------------- 描画

function renderSymbols() {
  $('#symbols').replaceChildren(
    ...state.symbols.map((s) => {
      const b = button(`${s.code} ${s.name}`, `symbol-${s.code}`, () => {
        state.symbol = s.code;
        $('#order-form').price.value = '';
        renderSymbols();
        refresh();
      });
      b.setAttribute('aria-pressed', String(s.code === state.symbol));
      return b;
    }),
  );
  const s = state.symbols.find((x) => x.code === state.symbol);
  $('#symbol-info').textContent =
    `呼値 ${s.tickSize} 円 / 売買単位 ${s.lotSize} 株 / 値幅 ${yen(s.lowerLimit)}〜${yen(s.upperLimit)} 円`;
  const form = $('#order-form');
  form.quantity.step = s.lotSize;
  form.price.step = s.tickSize;
}

function renderBook(book) {
  const priceCell = (price) => {
    const td = cell('', 'price');
    td.append(
      button(yen(price), `book-price-${price}`, () => {
        const form = $('#order-form');
        form.type.value = 'LIMIT';
        form.price.disabled = false;
        form.price.value = price;
      }),
    );
    return td;
  };
  const asks = [...book.asks]
    .reverse()
    .map((l) => row([cell(yen(l.quantity), 'ask'), priceCell(l.price), cell('')], `ask-${l.price}`));
  const bids = book.bids.map((l) =>
    row([cell(''), priceCell(l.price), cell(yen(l.quantity), 'bid')], `bid-${l.price}`),
  );
  const rows = [...asks, ...bids];
  $('#book').replaceChildren(...(rows.length ? rows : [emptyRow(3, '注文がありません')]));
  document.querySelector('[data-testid="last-price"]').textContent = yen(book.lastPrice);
}

function renderAccount(account) {
  const position = account.positions.find((p) => p.symbol === state.symbol);
  const set = (testId, text) => (document.querySelector(`[data-testid="${testId}"]`).textContent = text);
  set('cash', `${yen(account.cash)} 円`);
  set('available-cash', `${yen(account.availableCash)} 円`);
  set('position', `${yen(position?.quantity ?? 0)} 株`);
  set('available-position', `${yen(position?.available ?? 0)} 株`);
}

function renderOrders(orders) {
  const rows = orders.map((o) => {
    const actions = cell('');
    if (o.status === 'NEW' || o.status === 'PARTIALLY_FILLED') {
      actions.append(
        button('訂正', `amend-${o.id}`, () => openAmend(o)),
        button('取消', `cancel-${o.id}`, () => cancel(o.id)),
      );
    }
    const status = STATUS_LABEL[o.status] + (o.closeReason ? `（${REASON_LABEL[o.closeReason]}）` : '');
    return row(
      [
        cell(o.id),
        cell(o.symbol),
        cell(o.side === 'BUY' ? '買' : '売', o.side === 'BUY' ? 'bid' : 'ask'),
        cell(o.type === 'LIMIT' ? `指値 ${o.timeInForce}` : `成行 ${o.timeInForce}`),
        cell(yen(o.price), 'num'),
        cell(yen(o.quantity), 'num'),
        cell(yen(o.filledQuantity), 'num'),
        cell(status),
        actions,
      ],
      `order-${o.id}`,
    );
  });
  $('#orders').replaceChildren(...(rows.length ? rows : [emptyRow(9, '注文はまだありません')]));
}

function renderTrades(trades) {
  const rows = trades.map((t) =>
    row(
      [
        cell(new Date(t.executedAt).toLocaleTimeString('ja-JP')),
        cell(yen(t.price), 'num'),
        cell(yen(t.quantity), 'num'),
        cell(t.takerSide === 'BUY' ? '買' : '売', t.takerSide === 'BUY' ? 'bid' : 'ask'),
      ],
      `trade-${t.id}`,
    ),
  );
  $('#trades').replaceChildren(...(rows.length ? rows : [emptyRow(4, '約定はまだありません')]));
}

// ---------------------------------------------------------------- 操作

async function refresh() {
  try {
    const [book, account, orders, trades] = await Promise.all([
      api(`/api/symbols/${state.symbol}/book`),
      api('/api/account'),
      api('/api/orders'),
      api(`/api/symbols/${state.symbol}/trades`),
    ]);
    renderBook(book);
    renderAccount(account);
    renderOrders(orders);
    renderTrades(trades);
  } catch (error) {
    notifyError(error);
  }
}

function describeResult(prefix, { order, trades }) {
  const filled = trades.reduce((sum, t) => sum + t.quantity, 0);
  const status = STATUS_LABEL[order.status] + (order.closeReason ? `・${REASON_LABEL[order.closeReason]}` : '');
  const fills = trades.length ? ` / ${trades.length} 件・計 ${yen(filled)} 株が約定` : '';
  return `${prefix} ${order.id}（${status}）${fills}`;
}

async function submitOrder(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = {
    symbol: state.symbol,
    side: form.side.value,
    type: form.type.value,
    quantity: Number(form.quantity.value),
  };
  if (form.timeInForce.value) payload.timeInForce = form.timeInForce.value;
  if (payload.type === 'LIMIT' && form.price.value !== '') payload.price = Number(form.price.value);
  try {
    notify(describeResult('注文を受け付けました', await api('/api/orders', { method: 'POST', body: payload })));
  } catch (error) {
    notifyError(error);
  }
  refresh();
}

async function cancel(orderId) {
  try {
    const { order } = await api(`/api/orders/${orderId}`, { method: 'DELETE' });
    notify(`注文 ${order.id} を取り消しました`);
  } catch (error) {
    notifyError(error);
  }
  refresh();
}

function openAmend(order) {
  const form = $('#amend-form');
  form.dataset.orderId = order.id;
  $('#amend-id').textContent = order.id;
  form.price.value = order.price;
  form.quantity.value = order.quantity;
  $('#amend-dialog').showModal();
}

async function submitAmend() {
  const dialog = $('#amend-dialog');
  if (dialog.returnValue !== 'ok') return;
  const form = $('#amend-form');
  try {
    const result = await api(`/api/orders/${form.dataset.orderId}`, {
      method: 'PATCH',
      body: { price: Number(form.price.value), quantity: Number(form.quantity.value) },
    });
    notify(describeResult('注文を訂正しました', result));
  } catch (error) {
    notifyError(error);
  }
  refresh();
}

// ---------------------------------------------------------------- 初期化

async function init() {
  const [symbols, accounts] = await Promise.all([api('/api/symbols'), api('/api/accounts')]);
  state.symbols = symbols;
  state.symbol = symbols[0].code;
  state.account = accounts[0].id;

  const select = $('#account');
  select.replaceChildren(...accounts.map((a) => new Option(`${a.id} ${a.name}`, a.id)));
  select.addEventListener('change', () => {
    state.account = select.value;
    refresh();
  });

  const form = $('#order-form');
  form.addEventListener('submit', submitOrder);
  form.type.addEventListener('change', () => {
    form.price.disabled = form.type.value === 'MARKET';
    if (form.price.disabled) form.price.value = '';
  });
  $('#amend-dialog').addEventListener('close', submitAmend);

  renderSymbols();
  await refresh();
  setInterval(refresh, 1000);
}

init().catch(notifyError);
