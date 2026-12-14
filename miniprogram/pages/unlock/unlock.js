/* 解锁页：¥7.9 一次买断，小程序虚拟支付（道具直购）
 * 安卓/鸿蒙/Windows 走微信支付，iOS 走 Apple 支付（需微信 8.0.68+、iOS 15+）。
 * 前端 success 回调可能丢失，所以一律以云端状态为准：付款后轮询 pay/status。 */
var P = require('../../utils/page');
var store = require('../../utils/store');
var cfg = require('../../config');

function sys() { try { return wx.getSystemInfoSync(); } catch (e) { return {}; } }
function verGte(v, base) {
  var a = String(v || '0').split('.').map(Number), b = base.split('.').map(Number);
  for (var i = 0; i < 3; i++) { if ((a[i] || 0) > b[i]) return true; if ((a[i] || 0) < b[i]) return false; }
  return true;
}
function login() { return new Promise(function (res, rej) { wx.login({ success: function (r) { r.code ? res(r.code) : rej(r); }, fail: rej }); }); }

P({
  data: { busy: false, showRedeem: false, redeem: '' },
  vm: function () {
    var T = require('../../utils/lang')[store.lang()], C = require('../../utils/core');
    C.use(store.db(), store.lang());
    var price = C.money(Number(cfg.PRICE_TEXT), 'CNY');
    return { title: T.unlockTitle, priceLine: T.price.replace('{0}', price), payLabel: T.payNow.replace('{0}', price), feats: [T.feat1, T.feat2, T.feat3, T.feat4] };
  },
  call: function (data) { return wx.cloud.callFunction({ name: 'pay', data: data }).then(function (r) { return r.result || {}; }); },
  toast: function (t) { wx.showToast({ title: t, icon: 'none', duration: 2500 }); },
  done: function () {
    store.setPaid(true);
    wx.showToast({ title: this.data.T.paidOk, icon: 'success' });
    setTimeout(function () { wx.reLaunch({ url: '/pages/index/index' }); }, 900);
  },
  /** 付款前检查：接口可用、iOS 微信版本 */
  canPay: function () {
    var T = this.data.T, s = sys();
    if (!wx.requestVirtualPayment || (wx.canIUse && !wx.canIUse('requestVirtualPayment'))) { this.toast(T.payUnsupported); return false; }
    if (s.platform === 'ios' && !verGte(s.version, '8.0.68')) {
      wx.showModal({ content: T.iosUpdate, showCancel: false });
      return false;
    }
    return true;
  },
  pay: function () {
    var self = this, T = this.data.T;
    if (this.data.busy || !this.canPay()) return;
    if (!wx.cloud) return this.toast(T.netErr);
    this.setData({ busy: true });
    wx.showLoading({ title: T.paying, mask: true });
    var finish = function (msg) { wx.hideLoading(); self.setData({ busy: false }); if (msg) self.toast(msg); };
    login().then(function (code) { return self.call({ action: 'create', code: code }); }).then(function (r) {
      if (r.paid) { finish(); return self.done(); }
      if (!r.signData) throw { errMsg: r.error || 'create failed' };
      wx.hideLoading();
      return new Promise(function (resolve, reject) {
        /* signData 原样传入，不能 parse 再 stringify，否则签名失效 */
        wx.requestVirtualPayment({ signData: r.signData, paySig: r.paySig, signature: r.signature, mode: r.mode, success: resolve, fail: reject });
      }).then(function () { return self.poll(); }, function (e) {
        /* 失败回调里也查一次：极少数情况下实际已付款 */
        if (e && e.errCode === -2) { finish(); return; } // 用户自己取消：不提示
        return self.poll(2).then(function (ok) { if (!ok) throw e; });
      });
    }).catch(function (e) {
      console.error('pay', e);
      var m = (e && e.errMsg) || '';
      finish(/network|timeout|fail -1/i.test(m) ? T.netErr : T.payFail);
    });
  },
  /** 轮询云端付费状态（推送可能晚几秒到） */
  poll: function (max) {
    var self = this, T = this.data.T, tries = 0;
    max = max || 8;
    wx.showLoading({ title: T.paying, mask: true });
    var once = function () {
      return self.call({ action: 'status' }).then(function (s) {
        if (s.paid) return true;
        if (++tries >= max) return false;
        return new Promise(function (r) { setTimeout(r, 1500); }).then(once);
      });
    };
    return once().then(function (ok) {
      wx.hideLoading(); self.setData({ busy: false });
      if (ok) self.done(); else if (max > 2) self.toast(T.notPaidYet);
      return ok;
    });
  },
  restore: function () {
    var self = this, T = this.data.T;
    wx.showLoading({ title: '…', mask: true });
    store.refreshPaid().then(function (paid) {
      wx.hideLoading();
      if (paid) self.done(); else self.toast(T.notPaidYet);
    });
  },
  openRedeem: function () { this.setData({ showRedeem: !this.data.showRedeem }); },
  redeemIn: function (e) { this.setData({ redeem: e.detail.value }); },
  doRedeem: function () {
    var self = this, T = this.data.T, code = String(this.data.redeem || '').trim();
    if (!code || !wx.cloud) return;
    wx.showLoading({ title: '…', mask: true });
    this.call({ action: 'redeem', code: code }).then(function (r) {
      wx.hideLoading();
      if (r.paid) self.done(); else self.toast(T.redeemBad);
    }).catch(function () { wx.hideLoading(); self.toast(T.netErr); });
  },
  back: function () { if (getCurrentPages().length > 1) wx.navigateBack(); else wx.reLaunch({ url: '/pages/index/index' }); }
});
