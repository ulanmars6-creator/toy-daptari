/* 付费云函数（小程序虚拟支付 · 道具直购，¥7.9 永久解锁）
 *   action 'status' → { paid }   是否已解锁（以数据库为准；有未确认的订单时主动查单补记）
 *   action 'create' → { signData, paySig, signature, mode }   前端拿去调 wx.requestVirtualPayment
 *   action 'redeem' → { paid }   兑换码解锁（供审核人员体验完整功能、或送给亲友）
 * 价格、道具 ID、密钥都在服务端环境变量里，前端改不了。 */
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const X = require('./xpay');

const users = db.collection('users');
const orders = db.collection('orders');
const DAY = 864e5;

async function getUser(openid) {
  try { return (await users.doc(openid).get()).data; } catch (e) { return null; }
}

/** 查最近 3 天内未确认的订单；查到已支付就补记（推送丢失时的兜底） */
async function settlePending(appid, openid) {
  const t0 = Date.now();
  const pend = await orders.where({ openid, status: 'pending' }).orderBy('createdAt', 'desc').limit(3).get().catch(() => ({ data: [] }));
  for (const o of pend.data) {
    if (Date.now() - t0 > 1200) break; // 云函数最长只能跑 3 秒：剩下的订单留到下次查
    const age = Date.now() - new Date(o.createdAt).getTime();
    try {
      const r = await X.queryOrder(appid, openid, o._id);
      if (X.orderIsPaid(r)) {
        await X.markPaid(db, openid, o._id, 'query');
        if (Number(r.status) === 2) await X.notifyProvided(appid, o._id);
        return true;
      }
      if (Number(r.status) === 6 || age > 3 * DAY) await orders.doc(o._id).update({ data: { status: 'closed' } });
    } catch (e) {
      console.error('settlePending', o._id, e.message);
      if (age > 3 * DAY) await orders.doc(o._id).update({ data: { status: 'closed' } }).catch(() => {});
    }
  }
  return false;
}

function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && require('crypto').timingSafeEqual(x, y);
}

exports.main = async (event) => {
  const { OPENID, APPID } = cloud.getWXContext();
  const appid = X.CFG.appid || APPID;
  if (!OPENID) return { error: 'no openid' };

  if (event.action === 'status') {
    const u = await getUser(OPENID);
    if (u && u.paid) return { paid: true };
    return { paid: await settlePending(appid, OPENID) };
  }

  if (event.action === 'create') {
    const u = await getUser(OPENID);
    if (u && u.paid) return { paid: true };
    if (!X.CFG.offerId || !X.CFG.appKey || !X.CFG.productId || !X.CFG.secret) return { error: 'config' };
    if (!event.code) return { error: 'no code' };
    /* 用户态签名需要当前有效的 session_key：前端先 wx.login，把 code 传过来换 */
    const s = await X.code2Session(appid, event.code);
    if (s.openid !== OPENID) return { error: 'openid mismatch' };
    const outTradeNo = 'TD' + Date.now() + crypto6();
    /* 字段顺序固定；签名用的字符串必须与传给前端的 signData 完全相同 */
    const signData = JSON.stringify({
      offerId: X.CFG.offerId, buyQuantity: 1, env: X.CFG.env, currencyType: 'CNY',
      productId: X.CFG.productId, goodsPrice: X.CFG.priceFen, outTradeNo, attach: 'unlock'
    });
    await orders.add({ data: { _id: outTradeNo, openid: OPENID, priceFen: X.CFG.priceFen, productId: X.CFG.productId, status: 'pending', createdAt: db.serverDate() } });
    return {
      outTradeNo, mode: 'short_series_goods', signData,
      paySig: X.paySig('requestVirtualPayment', signData),
      signature: X.userSig(s.session_key, signData)
    };
  }

  if (event.action === 'redeem') {
    /* 已有记录只改这几个字段（保留退款记录等其他字段）；没有记录才新建 */
    const saveUser = (u, data) => u ? users.doc(OPENID).update({ data }) : users.doc(OPENID).set({ data });
    const u = await getUser(OPENID);
    if (u && u.paid) return { paid: true };
    if ((u && u.redeemFails || 0) >= 10) return { paid: false, error: 'locked' };
    const codes = String(process.env.REDEEM_CODES || '').split(',').map((c) => c.trim()).filter(Boolean);
    const input = String(event.code || '').trim().toUpperCase();
    if (input && codes.some((c) => safeEq(c.toUpperCase(), input))) {
      await saveUser(u, { paid: true, paidAt: db.serverDate(), via: 'redeem', redeemCode: input });
      return { paid: true };
    }
    await saveUser(u, { paid: false, redeemFails: ((u && u.redeemFails) || 0) + 1 });
    return { paid: false };
  }

  return { error: 'unknown action' };
};

function crypto6() { return require('crypto').randomBytes(4).toString('hex').toUpperCase(); }
