/* 虚拟支付消息推送（云开发 → 设置 → 其他设置 → 消息推送，推送模式选“云函数”，事件选下面几种）
 *   xpay_goods_deliver_notify  支付成功 → 解锁
 *   xpay_refund_notify         退款完成 → 取消解锁
 * 推送内容不直接信任：一律再用 query_order 向微信核实一次，所以伪造的调用无效。
 * 必须返回 { ErrCode: 0, ErrMsg: 'success' }，否则微信会重试（最多 15 次）。 */
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const X = require('./xpay');

const OK = { ErrCode: 0, ErrMsg: 'success' };

exports.main = async (event) => {
  const { APPID } = cloud.getWXContext();
  const appid = X.CFG.appid || APPID;
  const { Event, OpenId, OutTradeNo } = event || {};
  try {
    if (Event === 'xpay_goods_deliver_notify') {
      if (!OpenId || !OutTradeNo) return OK;
      const g = event.GoodsInfo || {};
      if (g.ProductId && g.ProductId !== X.CFG.productId) { console.error('unknown product', g.ProductId); return OK; }
      if (Number(event.Env || 0) !== X.CFG.env) { console.error('env mismatch', event.Env); return OK; }
      const u = await db.collection('users').doc(OpenId).get().then((r) => r.data).catch(() => null);
      if (u && u.paid && u.outTradeNo === OutTradeNo) return OK; // 幂等：已处理过
      const o = await X.queryOrder(appid, OpenId, OutTradeNo);
      if (!X.orderIsPaid(o)) { console.error('not paid per query_order', OutTradeNo, o.status); return { ErrCode: 1, ErrMsg: 'not paid yet' }; }
      await X.markPaid(db, OpenId, OutTradeNo, 'notify');
      return OK;
    }
    if (Event === 'xpay_refund_notify') {
      if (!OpenId || !OutTradeNo) return OK;
      const o = await X.queryOrder(appid, OpenId, OutTradeNo).catch(() => null);
      if (o && (X.orderIsRefunded(o) || Number(o.left_fee) === 0)) await X.revoke(db, OpenId, OutTradeNo);
      return OK;
    }
    if (Event === 'xpay_complaint_notify' || Event === 'xpay_wxpay_callback_notify') {
      console.warn('needs manual follow-up', Event, JSON.stringify(event).slice(0, 2000));
      return OK;
    }
    return OK;
  } catch (e) {
    console.error(Event, OutTradeNo, e.message);
    return { ErrCode: -1, ErrMsg: e.message }; // 让微信稍后重试
  }
};
