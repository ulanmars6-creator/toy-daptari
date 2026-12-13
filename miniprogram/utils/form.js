/* 表单公共方法：输入、点选、日期、快捷金额、步进、姓名另一种写法、建议回礼 */
var C = require('./core');
var V = require('./views');

function dirs(f, rtl) {
  var fb = rtl ? 'rtl' : 'ltr', o = {};
  ['person', 'custom', 'place', 'note', 'desc'].forEach(function (k) { o[k] = C.dirOf(f[k], fb); });
  return o;
}

module.exports = {
  /** 生成表单页需要的公共数据 */
  common: function (f, rtl) {
    return { o: V.opts(), dirs: dirs(f, rtl), alt: C.altScript(String(f.person || '').trim()) };
  },
  methods: {
    _set: function (k, v) {
      var d = {}; d['f.' + k] = v;
      var f = Object.assign({}, this.data.f); f[k] = v;
      d.dirs = dirs(f, this.data.rtl);
      if (k === 'person') { d.alt = C.altScript(String(v || '').trim()); if (this._onPerson) Object.assign(d, this._onPerson(v, f)); }
      if (k === 'amount') this._touched = true;
      this.setData(d);
    },
    inp: function (e) { this._set(e.currentTarget.dataset.k, e.detail.value); },
    pick: function (e) {
      var ds = e.currentTarget.dataset;
      this._set(ds.k, ds.v);
    },
    toggle: function (e) { var k = e.currentTarget.dataset.k; this._set(k, !this.data.f[k]); },
    date: function (e) { this._set('date', e.detail.value); },
    qa: function (e) { this._set('amount', String(e.currentTarget.dataset.n)); },
    step: function (e) {
      var n = Math.max(1, (parseInt(C.num(this.data.f.count), 10) || 1) + Number(e.currentTarget.dataset.d));
      this._set('count', String(n));
    },
    useAlt: function () { this._set('person', this.data.alt); },
    pickName: function (e) {
      var ds = e.currentTarget.dataset;
      this._set('person', ds.name);
      if (ds.rel) this._set('rel', ds.rel);
    },
    toast: function (msg) { wx.showToast({ title: msg, icon: 'none' }); },
    confirm: function (msg, okL, danger) {
      var T = this.data.T;
      return new Promise(function (res) {
        /* showModal 的按钮文字最多 4 个字符，超长时用微信默认的“确定/取消” */
        var ok = okL || T.del, o = { content: C.stripIso(msg), confirmColor: danger ? '#9e2f22' : '#8c6a1c', success: function (r) { res(!!r.confirm); }, fail: function () { res(false); } };
        if (ok.length <= 4) o.confirmText = ok;
        if (T.cancel.length <= 4) o.cancelText = T.cancel;
        wx.showModal(o);
      });
    }
  },
  /** 姓名改变时：建议回礼；没手动改过金额时自动填入 */
  sugger: function (page) {
    return function (name, f, noFill) {
      var s = V.sug(name), d = { sug: s }, k = C.pk(name);
      d.matches = k ? V.names().filter(function (n) { return n !== String(name).trim() && C.pk(n).indexOf(k) === 0; }).slice(0, 5) : [];
      if (!noFill && s && !s.none && !page._touched && s.amount && (!f.kind || f.kind === 'cash')) {
        d['f.amount'] = String(s.amount); d['f.cur'] = s.cur;
      }
      return d;
    };
  }
};
