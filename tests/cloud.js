/* 云函数测试：模拟 wx-server-sdk 数据库与微信接口，核对签名（用官方文档的示例值） */
const assert = require('assert'), path = require('path'), Module = require('module'), crypto = require('crypto');
const CF = path.resolve(__dirname, '../cloudfunctions');
// ---- 假数据库 ----
const DBS = {};
function col(n) { DBS[n] = DBS[n] || {}; const c = DBS[n];
  return {
    doc: id => ({
      get: async () => { if (!c[id]) throw new Error('not found'); return { data: Object.assign({ _id: id }, c[id]) }; },
      set: async ({ data }) => { c[id] = Object.assign({}, data); },
      update: async ({ data }) => { if (!c[id]) throw new Error('not found'); Object.assign(c[id], data); }
    }),
    add: async ({ data }) => { c[data._id] = Object.assign({}, data); },
    where: q => ({ orderBy: () => ({ limit: () => ({ get: async () => ({ data: Object.entries(c).filter(([, v]) => Object.keys(q).every(k => v[k] === q[k])).map(([k, v]) => Object.assign({ _id: k }, v)) }) }) }) })
  };
}
let CTX = { OPENID: 'oUSER', APPID: 'wxAPP' };
const sdk = { DYNAMIC_CURRENT_ENV: 'x', init() {}, getWXContext: () => CTX, database: () => ({ collection: col, serverDate: () => new Date() }) };
const origLoad = Module._load;
Module._load = function (req, parent, isMain) { if (req === 'wx-server-sdk') return sdk; return origLoad.apply(this, arguments); };
Object.assign(process.env, { WX_APPSECRET: 'SECRET', XPAY_OFFER_ID: '1450000001', XPAY_APP_KEY: 'APPKEY', XPAY_PRODUCT_ID: 'unlock_forever', XPAY_PRICE_FEN: '790', XPAY_ENV: '0', REDEEM_CODES: 'GIFT2026, REVIEW-01' });

(async () => {
  // ---- 1. 签名与官方示例一致 ----
  const X = require(CF + '/pay/xpay.js');
  const body = '{"openid": "xxx", "user_ip": "127.0.0.1", "env": 0}';
  assert.equal(X.paySig('/xpay/query_user_balance', body, '12345'), 'c37809f27c6d7fd1837ad2500a04512b66b34fd793a39a385fade56dca89a4b5');
  assert.equal(X.userSig('9hAb/NEYUlkaMBEsmFgzig==', body), '089d9e8dc5d308977360c4b79ec600a93d736802802a807d634192328032f6c7');
  const fs = require('fs');
  assert.equal(fs.readFileSync(CF + '/pay/xpay.js', 'utf8'), fs.readFileSync(CF + '/xpayNotify/xpay.js', 'utf8'), 'two copies of xpay.js identical');
  console.log('signatures match official examples');

  // ---- 假微信接口 ----
  const calls = []; let ORDER = { status: 1, order_type: 0, paid_fee: 0, order_fee: 790 };
  const fake = async (method, url, b) => {
    calls.push([method, url.split('?')[0], b]);
    if (url.includes('jscode2session')) return { openid: url.includes('js_code=BAD') ? 'oOTHER' : 'oUSER', session_key: '9hAb/NEYUlkaMBEsmFgzig==' };
    if (url.includes('stable_token')) return { access_token: 'TOKEN', expires_in: 7200 };
    if (url.includes('/xpay/query_order')) {
      const q = new URL(url); const sig = X.paySig('/xpay/query_order', b);
      assert.equal(q.searchParams.get('pay_sig'), sig, 'query_order pay_sig'); assert.equal(q.searchParams.get('access_token'), 'TOKEN');
      return { errcode: 0, order: ORDER };
    }
    if (url.includes('notify_provide_goods')) return { errcode: 0 };
    throw new Error('unexpected ' + url);
  };
  X.request = fake;
  require.cache[require.resolve(CF + '/xpayNotify/xpay.js')] = undefined;
  const XN = require(CF + '/xpayNotify/xpay.js'); XN.request = fake;
  const pay = require(CF + '/pay/index.js').main, notify = require(CF + '/xpayNotify/index.js').main;

  // ---- 2. 下单 ----
  assert.deepEqual(await pay({ action: 'status' }), { paid: false });
  assert.equal((await pay({ action: 'create', code: 'BAD' })).error, 'openid mismatch');
  const r = await pay({ action: 'create', code: 'GOOD' });
  const sd = JSON.parse(r.signData);
  assert.deepEqual(Object.keys(sd), ['offerId', 'buyQuantity', 'env', 'currencyType', 'productId', 'goodsPrice', 'outTradeNo', 'attach']);
  assert.equal(sd.goodsPrice, 790); assert.equal(sd.productId, 'unlock_forever'); assert.equal(sd.currencyType, 'CNY'); assert.equal(sd.env, 0);
  assert.ok(/^[A-Za-z0-9][A-Za-z0-9_\-|*@]{7,31}$/.test(sd.outTradeNo), 'outTradeNo format ' + sd.outTradeNo);
  assert.equal(r.paySig, crypto.createHmac('sha256', 'APPKEY').update('requestVirtualPayment&' + r.signData).digest('hex'));
  assert.equal(r.signature, crypto.createHmac('sha256', '9hAb/NEYUlkaMBEsmFgzig==').update(r.signData).digest('hex'));
  assert.equal(r.mode, 'short_series_goods');
  console.log('create OK:', r.signData);

  // ---- 3. 伪造 / 未支付的推送不解锁 ----
  const ev = { Event: 'xpay_goods_deliver_notify', OpenId: 'oUSER', OutTradeNo: sd.outTradeNo, Env: 0, GoodsInfo: { ProductId: 'unlock_forever', Quantity: 1, OrigPrice: 790, ActualPrice: 790 } };
  assert.equal((await notify(ev)).ErrCode, 1, 'unpaid order -> retry');
  assert.ok(!(DBS.users && DBS.users.oUSER && DBS.users.oUSER.paid));
  assert.equal((await notify(Object.assign({}, ev, { GoodsInfo: { ProductId: 'other' } }))).ErrCode, 0);
  assert.ok(!(DBS.users.oUSER && DBS.users.oUSER.paid), 'wrong product ignored');
  ORDER = { status: 2, order_type: 0, paid_fee: 1, order_fee: 1 };
  await notify(ev); assert.ok(!(DBS.users.oUSER && DBS.users.oUSER.paid), 'underpaid ignored');

  // ---- 4. 正常推送 → 解锁；重复推送幂等 ----
  ORDER = { status: 2, order_type: 0, paid_fee: 790, order_fee: 790 };
  assert.deepEqual(await notify(ev), { ErrCode: 0, ErrMsg: 'success' });
  assert.equal(DBS.users.oUSER.paid, true); assert.equal(DBS.orders[sd.outTradeNo].status, 'paid');
  const n = calls.length; assert.deepEqual(await notify(ev), { ErrCode: 0, ErrMsg: 'success' }); assert.equal(calls.length, n, 'idempotent: no extra query');
  assert.deepEqual(await pay({ action: 'status' }), { paid: true });
  assert.deepEqual(await pay({ action: 'create', code: 'GOOD' }), { paid: true });
  console.log('notify OK');

  // ---- 5. 推送丢失：status 查单补记并通知已发货 ----
  CTX = { OPENID: 'oB', APPID: 'wxAPP' };
  const fakeB = async (m, u, b) => u.includes('jscode2session') ? { openid: 'oB', session_key: 'k' } : fake(m, u, b);
  X.request = fakeB;
  ORDER = { status: 1, order_type: 0, paid_fee: 0, order_fee: 790 };
  const r2 = await pay({ action: 'create', code: 'C' });
  assert.deepEqual(await pay({ action: 'status' }), { paid: false });
  ORDER = { status: 2, order_type: 7, paid_fee: 790, order_fee: 790 }; // iOS 订单
  calls.length = 0;
  assert.deepEqual(await pay({ action: 'status' }), { paid: true });
  assert.ok(calls.some(c => c[1].endsWith('notify_provide_goods')), 'notify_provide_goods called');
  console.log('query fallback OK (iOS order)');

  // ---- 6. 退款 → 取消解锁 ----
  ORDER = { status: 8, order_type: 0, paid_fee: 790, order_fee: 790, left_fee: 0 };
  await notify({ Event: 'xpay_refund_notify', OpenId: 'oB', OutTradeNo: JSON.parse(r2.signData).outTradeNo });
  assert.equal(DBS.users.oB.paid, false);
  console.log('refund OK');

  // ---- 7. 兑换码（审核体验 / 送亲友），错误次数限制 ----
  // 退过款的用户输错兑换码：只记错误次数，不清掉原有字段
  CTX = { OPENID: 'oB', APPID: 'wxAPP' };
  const before = Object.keys(DBS.users.oB);
  assert.deepEqual(await pay({ action: 'redeem', code: 'wrong' }), { paid: false });
  for (const k of before) assert.ok(k in DBS.users.oB, 'redeem wiped field ' + k);
  assert.equal(DBS.users.oB.redeemFails, 1);
  CTX = { OPENID: 'oC', APPID: 'wxAPP' };
  assert.deepEqual(await pay({ action: 'redeem', code: 'nope' }), { paid: false });
  assert.deepEqual(await pay({ action: 'redeem', code: 'review-01' }), { paid: true });
  CTX = { OPENID: 'oD', APPID: 'wxAPP' };
  for (let i = 0; i < 10; i++) await pay({ action: 'redeem', code: 'x' + i });
  assert.equal((await pay({ action: 'redeem', code: 'GIFT2026' })).error, 'locked');
  console.log('redeem OK');
  console.log('CLOUD ALL OK');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
