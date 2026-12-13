/* 顶部语言切换 + 字体大小 + 未付费时的“预览模式”横幅 */
var store = require('../../utils/store');
var FS = ['s', 'm', 'l', 'xl'];
Component({
  options: { addGlobalClass: true },
  properties: { L: String, paid: Boolean, T: Object, rtl: Boolean, hideOrn: Boolean, noBanner: Boolean },
  data: { langs: [{ k: 'zh', n: '中文' }, { k: 'kkA', n: 'قازاق' }, { k: 'kkC', n: 'Қаз' }] },
  methods: {
    pick: function (e) { var l = e.currentTarget.dataset.l; if (l !== this.data.L) this.triggerEvent('lang', { l: l }); },
    /* 字体大小：弹出 小 / 标准 / 大 / 特大，当前项前面打勾，选完立刻刷新当前页（其他页返回时自动跟上） */
    fontSize: function () {
      var T = this.data.T || {}, cur = store.fs();
      var names = [T.fsS, T.fsM, T.fsL, T.fsXL].map(function (n, i) { return (FS[i] === cur ? '✓ ' : '') + n; });
      wx.showActionSheet({
        alertText: T.fsT, itemList: names,
        success: function (r) {
          var v = FS[r.tapIndex]; if (!v || v === cur) return;
          store.setFs(v);
          var ps = getCurrentPages(), p = ps[ps.length - 1];
          if (p && p.refresh) p.refresh();
        }
      });
    },
    unlock: function () { wx.navigateTo({ url: '/pages/unlock/unlock' }); }
  }
});
