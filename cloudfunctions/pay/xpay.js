/* 小程序虚拟支付（道具直购）公用代码 —— pay 与 xpayNotify 两个云函数各放一份，内容完全相同
 * 依据：微信开放文档《虚拟支付》《wx.requestVirtualPayment》《query_order》（2026 版）
 * 所有密钥只从云函数环境变量读取（云开发控制台 → 云函数 → 版本与配置 → 环境变量），不写在代码里。 */
const crypto = require('crypto');
const https = require('https');

const CFG = {
  appid: process.env.WX_APPID || '',
  secret: process.env.WX_APPSECRET || '',       // 小程序 AppSecret：换 session_key、取 access_token
  offerId: process.env.XPAY_OFFER_ID || '',     // 虚拟支付 → 基本配置 → OfferID
  appKey: process.env.XPAY_APP_KEY || '',       // 虚拟支付 → 基本配置 → 现网 AppKey（env=1 时填沙箱 AppKey）
  productId: process.env.XPAY_PRODUCT_ID || '', // 虚拟支付 → 道具管理 里发布的道具 ID
  priceFen: Number(process.env.XPAY_PRICE_FEN || 790), // 道具价格（分），必须与后台道具价格一致
  env: Number(process.env.XPAY_ENV || 0)        // 0 现网；1 沙箱（只能在开发者工具里调试）
};

const hmac = (key, msg) => crypto.createHmac('sha256', key).update(msg, 'utf8').digest('hex');
/** 支付签名：hmac_sha256(appKey, uri + '&' + body)；前端下单时 uri 固定为 requestVirtualPayment */
const paySig = (uri, body, appKey) => hmac(appKey || CFG.appKey, uri + '&' + body);
/** 用户态签名：hmac_sha256(session_key, body) */
const userSig = (sessionKey, body) => hmac(sessionKey, body);

function request(method, url, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method, headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}, timeout: 2500 }, (res) => {
      let s = ''; res.setEncoding('utf8');
      res.on('data', (c) => { s += c; });
      res.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch (e) { reject(new Error('bad json: ' + s.slice(0, 200))); } });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}
module.exports.request = request; // 测试时可替换

async function code2Session(appid, code) {
  const u = 'https://api.weixin.qq.com/sns/jscode2session?appid=' + encodeURIComponent(appid) + '&secret=' + encodeURIComponent(CFG.secret) +
    '&js_code=' + encodeURIComponent(code) + '&grant_type=authorization_code';
  const r = await module.exports.request('GET', u);
  if (!r.session_key) throw new Error('code2Session ' + (r.errcode || '') + ' ' + (r.errmsg || ''));
  return r;
}

let tokenCache = { v: '', exp: 0 };
async function accessToken(appid) {
  if (tokenCache.v && tokenCache.exp > Date.now()) return tokenCache.v;
  /* stable_token：重复获取不会让旧 token 失效，适合多个云函数实例同时使用 */
  const r = await module.exports.request('POST', 'https://api.weixin.qq.com/cgi-bin/stable_token',
    JSON.stringify({ grant_type: 'client_credential', appid, secret: CFG.secret }));
  if (!r.access_token) throw new Error('stable_token ' + (r.errcode || '') + ' ' + (r.errmsg || ''));
  tokenCache = { v: r.access_token, exp: Date.now() + Math.max(60, (r.expires_in || 7200) - 300) * 1000 };
  return tokenCache.v;
}

/** 查单：status 2 已支付待发货 / 3 发货中 / 4 已发货；5、8 已退款 */
async function queryOrder(appid, openid, outTradeNo) {
  const body = JSON.stringify({ openid, env: CFG.env, order_id: outTradeNo });
  const tk = await accessToken(appid);
  const u = 'https://api.weixin.qq.com/xpay/query_order?access_token=' + encodeURIComponent(tk) + '&pay_sig=' + paySig('/xpay/query_order', body);
  const r = await module.exports.request('POST', u, body);
  if (r.errcode) throw new Error('query_order ' + r.errcode + ' ' + (r.errmsg || ''));
  return r.order || {};
}
/** 推送丢失、靠查单补发货后，告诉平台“已发货”（正常收到推送并返回成功时不需要） */
async function notifyProvided(appid, outTradeNo) {
  const tk = await accessToken(appid);
  const body = JSON.stringify({ order_id: outTradeNo, env: CFG.env });
  return module.exports.request('POST', 'https://api.weixin.qq.com/xpay/notify_provide_goods?access_token=' + encodeURIComponent(tk), body).catch(() => null);
}
const PAID = [2, 3, 4], REFUNDED = [5, 8];
/** 订单是否真的支付了本商品（核对道具价格，防止拿别的单冒充） */
function orderIsPaid(o) { return PAID.indexOf(Number(o.status)) >= 0 && Number(o.order_type) !== 1 && Number(o.order_type) !== 8 && Number(o.paid_fee || o.order_fee) >= CFG.priceFen; }
function orderIsRefunded(o) { return REFUNDED.indexOf(Number(o.status)) >= 0; }

async function markPaid(db, openid, outTradeNo, via) {
  const users = db.collection('users'), orders = db.collection('orders');
  await users.doc(openid).set({ data: { paid: true, paidAt: db.serverDate(), outTradeNo, via: via || 'xpay' } });
  await orders.doc(outTradeNo).update({ data: { status: 'paid', paidAt: db.serverDate() } }).catch(() => {});
}
async function revoke(db, openid, outTradeNo) {
  const u = await db.collection('users').doc(openid).get().then((r) => r.data).catch(() => null);
  if (u && u.outTradeNo === outTradeNo) await db.collection('users').doc(openid).update({ data: { paid: false, refundedAt: db.serverDate() } });
  await db.collection('orders').doc(outTradeNo).update({ data: { status: 'refunded', refundedAt: db.serverDate() } }).catch(() => {});
}

Object.assign(module.exports, { CFG, hmac, paySig, userSig, code2Session, accessToken, queryOrder, notifyProvided, orderIsPaid, orderIsRefunded, markPaid, revoke });
