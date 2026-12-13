var P = require('../../utils/page');
var C = require('../../utils/core');
var A = require('../../utils/actions');
var F = require('../../utils/form');
var store = require('../../utils/store');

P(Object.assign({
  guard: true, keepOnShow: true,
  onLoad: function (q) {
    C.use(store.db(), store.lang());
    var x = q.id ? C.toyById(q.id) : null;
    this.setData({ f: x ? { type: x.type, custom: x.custom || '', date: x.date, place: x.place || '', note: x.note || '' } : { type: '', custom: '', date: C.today(), place: '', note: '' }, isEdit: !!x });
  },
  vm: function (q) {
    var f = this.data.f;
    return Object.assign({ title: q.id ? C.t('editToy') : C.t('newToy'), dateText: C.stripIso(C.fdate(f.date)) }, F.common(f, C.rtl()));
  },
  date: function (e) { this._set('date', e.detail.value); this.setData({ dateText: C.stripIso(C.fdate(e.detail.value)) }); },
  submit: function () {
    var f = this.data.f, T = this.data.T;
    if (!f.type) return this.toast(T.needType);
    var id = A.saveToy(f, this.q.id);
    if (!id) return;
    wx.showToast({ title: T.saved, icon: 'success' });
    if (this.q.id) wx.navigateBack(); else wx.redirectTo({ url: '/pages/toy/toy?id=' + id });
  },
  del: function () {
    var self = this, id = this.q.id;
    C.use(store.real(), store.lang());
    this.confirm(C.t('confirmDelToy', C.giftsOf(id).length), this.data.T.del, true).then(function (ok) {
      if (!ok) return;
      A.del('toy', id);
      wx.navigateBack({ delta: 2 });
    });
  },
  onLang: function () { this.refresh(); }
}, F.methods));
