/* 顶部语言切换 + 未付费时的“预览模式”横幅 */
Component({
  options: { addGlobalClass: true },
  properties: { L: String, paid: Boolean, T: Object, rtl: Boolean, hideOrn: Boolean, noBanner: Boolean },
  data: { langs: [{ k: 'zh', n: '中文' }, { k: 'kkA', n: 'قازاق' }, { k: 'kkC', n: 'Қаз' }] },
  methods: {
    pick: function (e) { var l = e.currentTarget.dataset.l; if (l !== this.data.L) this.triggerEvent('lang', { l: l }); },
    unlock: function () { wx.navigateTo({ url: '/pages/unlock/unlock' }); }
  }
});
