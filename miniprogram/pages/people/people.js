var P = require('../../utils/page');
var V = require('../../utils/views');
var C = require('../../utils/core');
P({
  vm: function (q) { var v = V.people(q); v.q = q.q || ''; v.qDir = C.dirOf(v.q, this.data.rtl ? 'rtl' : 'ltr'); return v; },
  tab: function (e) { this.q.f = e.currentTarget.dataset.f; this.refresh(); },
  search: function (e) { this.q.q = e.detail.value; this.refresh(); }
});
