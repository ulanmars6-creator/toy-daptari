/* 要参加的托依：建议回礼 = 对方上次送我的金额 */
var P = require('../../utils/page');
var C = require('../../utils/core');
var A = require('../../utils/actions');
var F = require('../../utils/form');
var V = require('../../utils/views');
var store = require('../../utils/store');

P(Object.assign({
  guard: true, keepOnShow: true,
  onLoad: function (q) {
    C.use(store.db(), store.lang());
    var ex = null; store.real().ups.forEach(function (u) { if (u.id === q.id) ex = u; });
    var f = ex ? Object.assign({}, ex, { amount: ex.amount ? String(ex.amount) : '' }) : { person: q.name || '', type: '', custom: '', date: C.today(), place: '', amount: '', cur: C.defCur(), note: '' };
    this.ex = ex; this._touched = !!(ex && ex.amount);
    this._onPerson = F.sugger(this);
    var init = this._onPerson(f.person, f);
    if (init['f.amount']) { f.amount = init['f.amount']; f.cur = init['f.cur']; }
    this.setData({ f: f, isEdit: !!ex });
  },
  vm: function (q) {
    var f = this.data.f;
    return Object.assign({ title: this.ex ? C.t('upEdit') : C.t('upTitle'), dateText: C.stripIso(C.fdate(f.date)), sug: V.sug(f.person), matches: [] }, F.common(f, C.rtl()));
  },
  date: function (e) { this._set('date', e.detail.value); this.setData({ dateText: C.stripIso(C.fdate(e.detail.value)) }); },
  submit: function () {
    var f = this.data.f, T = this.data.T;
    if (!String(f.person || '').trim()) return this.toast(T.needName);
    if (!f.type) return this.toast(T.needType);
    if (!A.saveUp(f, this.ex ? this.ex.id : '')) return;
    wx.showToast({ title: T.saved, icon: 'success' });
    wx.navigateBack();
  },
  attend: function () { wx.redirectTo({ url: '/pages/gift-form/gift-form?dir=out&up=' + this.ex.id }); },
  del: function () {
    var self = this;
    this.confirm(this.data.T.confirmDel, this.data.T.del, true).then(function (ok) {
      if (!ok) return;
      A.del('up', self.ex.id);
      wx.navigateBack();
    });
  },
  onLang: function () { this.refresh(); }
}, F.methods));
