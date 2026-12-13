/* 页面公共外壳：语言、从右到左、付费状态、跳转守卫、撤销条 */
var store = require('./store');
var C = require('./core');
var LANGS = require('./lang');
var cfg = require('../config');

function base() {
  var L = store.lang(), p = LANGS[L], r = p._dir === 'rtl';
  return { T: p, L: L, rtl: r, dir: r ? 'rtl' : 'ltr', paid: store.paid(), price: cfg.PRICE_TEXT, pageCls: 'page lang-' + L + (r ? ' rtl' : '') + (store.fs() === 'm' ? '' : ' fs-' + store.fs()) };
}

module.exports = function (def) {
  var o = Object.assign({}, def);
  o.data = Object.assign({ T: {}, L: '', undo: null }, def.data || {});

  o.onLoad = function (q) {
    var self = this;
    this.q = {};
    Object.keys(q || {}).forEach(function (k) { self.q[k] = decodeURIComponent(q[k]); });
    /* 表单页：未付费直接转到解锁页 */
    if (def.guard && !store.paid()) { this._blocked = true; wx.redirectTo({ url: '/pages/unlock/unlock' }); return; }
    if (def.onLoad) def.onLoad.call(this, this.q);
  };
  o.onShow = function () {
    if (this._blocked) return;
    if (def.guard && !store.paid()) { wx.redirectTo({ url: '/pages/unlock/unlock' }); return; }
    if (def.keepOnShow && this._shown) { var pc = base().pageCls; if (pc !== this.data.pageCls) this.setData({ pageCls: pc }); if (def.onShow) def.onShow.call(this); return; }
    this._shown = true;
    this.refresh();
    if (def.onShow) def.onShow.call(this);
  };
  o.refresh = function () {
    C.use(store.db(), store.lang());
    var b = base();
    var vm = def.vm ? def.vm.call(this, this.q) || {} : {};
    var un = store.undo();
    this.setData(Object.assign(b, vm, { undo: un }));
    wx.setNavigationBarTitle({ title: C.stripIso(vm.title || b.T.app) });
    if (un) {
      var self = this; clearTimeout(this._ut);
      this._ut = setTimeout(function () { self.setData({ undo: null }); }, 6000);
    }
  };
  /* 通用跳转：data-url；带 data-guard 的在未付费时转到解锁页 */
  o.go = function (e) {
    var d = e.currentTarget.dataset;
    if (d.guard && !store.paid()) { wx.showToast({ title: LANGS[store.lang()].needUnlock, icon: 'none' }); wx.navigateTo({ url: '/pages/unlock/unlock' }); return; }
    if (d.url) wx.navigateTo({ url: d.url });
  };
  o.onLang = function (e) {
    store.setLang(e.detail.l);
    if (def.onLang) def.onLang.call(this); else this.refresh();
  };
  o.doUndo = function () { store.applyUndo(); this.setData({ undo: null }); this.refresh(); };
  o.noop = function () {};
  return Page(o);
};
module.exports.base = base;
