/* 收礼 / 送礼表单
 * 参数：id=编辑；dir=in&toy=托依ID（收礼）；dir=out（送礼）；up=要参加的托依ID（“已参加”转来） */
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
    var ex = null;
    if (q.id) store.real().gifts.forEach(function (g) { if (g.id === q.id) ex = g; });
    var dir = ex ? ex.dir : q.dir || 'out';
    var f = { person: '', rel: '', kind: 'cash', amount: '', cur: C.defCur(), animal: 'sheep', count: '1', desc: '', note: '', date: C.today(), type: '', custom: '', done: false };
    if (ex) { Object.assign(f, ex); f.amount = ex.amount ? String(ex.amount) : ''; f.count = String(ex.count || 1); f.animal = ex.animal || 'sheep'; }
    if (q.up) {
      store.real().ups.forEach(function (u) {
        if (u.id !== q.up) return;
        var s = C.suggestFor(u.person);
        Object.assign(f, { person: u.person, type: u.type, custom: u.custom || '', date: u.date, amount: u.amount ? String(u.amount) : '', cur: u.cur || f.cur, note: u.note || '', rel: s && s.last ? s.last.rel || '' : '' });
      });
    }
    this.ex = ex; this.dir = dir;
    this.toyId = dir === 'in' ? (ex ? ex.toyId : q.toy) : '';
    this._touched = !!ex || !!(q.up && f.amount);
    this._onPerson = dir === 'out' ? F.sugger(this) : function (v) { var k = C.pk(v); return { matches: k ? V.names().filter(function (n) { return n !== String(v).trim() && C.pk(n).indexOf(k) === 0; }).slice(0, 5) : [] }; };
    this.setData({ f: f, dir: dir, isEdit: !!ex });
  },
  vm: function (q) {
    var f = this.data.f, dir = this.dir, toy = this.toyId ? C.toyById(this.toyId) : null;
    var vm = Object.assign({
      title: this.ex ? C.t('edit') : dir === 'in' ? C.t('addIn') : C.t('addOut'),
      toyLine: toy ? C.toyName(toy) + ' · ' + C.fdate(toy.date) : '',
      dateText: C.stripIso(C.fdate(f.date)),
      recent: this.ex ? [] : V.recent(),
      sug: dir === 'out' ? V.sug(f.person) : null
    }, F.common(f, C.rtl()));
    return vm;
  },
  date: function (e) { this._set('date', e.detail.value); this.setData({ dateText: C.stripIso(C.fdate(e.detail.value)) }); },
  submit: function (e) {
    var self = this, f = this.data.f, T = this.data.T, next = e.currentTarget.dataset.next === '1';
    if (!String(f.person || '').trim()) return this.toast(T.needName);
    if (this.dir === 'out' && !f.type) return this.toast(T.needType);
    C.use(store.real(), store.lang());
    var rec = A.giftRec(f, this.dir, this.toyId);
    var dup = !this.ex ? A.dupOf(rec) : null;
    var go = dup ? this.confirm(C.t('dupAsk', C.iso(dup.person)), T.dupYes) : Promise.resolve(true);
    go.then(function (ok) {
      if (!ok) return;
      if (!A.saveGift(rec, self.ex ? self.ex.id : '', self.q.up)) return;
      if (next) {
        /* 保存，记下一位：清空表单，保留币种 */
        var n = C.giftsOf(self.toyId).length;
        wx.showToast({ title: C.t('savedN', n), icon: 'none' });
        self.setData({ f: Object.assign({}, self.data.f, { person: '', rel: '', amount: '', desc: '', note: '', count: '1', done: false }), alt: '', matches: [], recent: V.recent() });
        return;
      }
      wx.showToast({ title: T.saved, icon: 'success' });
      if (self.q.up) wx.redirectTo({ url: '/pages/given/given' }); else wx.navigateBack();
    });
  },
  del: function () {
    var self = this;
    this.confirm(this.data.T.confirmDel, this.data.T.del, true).then(function (ok) {
      if (!ok) return;
      A.del('gift', self.ex.id);
      wx.navigateBack();
    });
  },
  onLang: function () { this.refresh(); }
}, F.methods));
