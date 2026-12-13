var P = require('../../utils/page');
var V = require('../../utils/views');
var C = require('../../utils/core');
var A = require('../../utils/actions');
var img = require('../../utils/image');
P({
  vm: function (q) { var v = V.toy(q); if (v.missing) setTimeout(function () { wx.navigateBack(); }, 0); return v; },
  tab: function (e) { this.q.f = e.currentTarget.dataset.f; this.refresh(); },
  addIn: function () {
    if (!this.data.paid) return this.go({ currentTarget: { dataset: { guard: 1 } } });
    wx.navigateTo({ url: '/pages/gift-form/gift-form?dir=in&toy=' + this.q.id });
  },
  edit: function () { this.go({ currentTarget: { dataset: { guard: 1, url: '/pages/toy-form/toy-form?id=' + this.q.id } } }); },
  copyText: function () {
    var x = C.toyById(this.q.id); if (!x) return;
    var T = this.data.T;
    wx.setClipboardData({ data: A.toyText(x), success: function () { wx.showToast({ title: T.copied, icon: 'none' }); } });
  },
  exportImg: function () {
    var self = this, x = C.toyById(this.q.id); if (!x) return;
    wx.showLoading({ title: '…' });
    img.toyImage(this, '#cv', x).then(function (path) {
      wx.hideLoading();
      self.setData({ imgPath: path });
    }).catch(function () { wx.hideLoading(); wx.showToast({ title: self.data.T.fileErr, icon: 'none' }); });
  },
  shareImg: function () {
    var p = this.data.imgPath; if (!p) return;
    if (wx.showShareImageMenu) wx.showShareImageMenu({ path: p, fail: function () { wx.previewImage({ urls: [p] }); } });
    else wx.previewImage({ urls: [p] });
  },
  closeImg: function () { this.setData({ imgPath: '' }); }
});
