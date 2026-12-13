var cfg = require('./config');
var store = require('./utils/store');
var font = require('./utils/font');

App({
  onLaunch: function () {
    if (wx.cloud) wx.cloud.init({ env: cfg.CLOUD_ENV, traceUser: true });
    store.init();
    font.load();
    /* 以云端付费记录为准（换手机、重装后自动恢复） */
    var before = store.paid();
    store.refreshPaid().then(function (paid) {
      if (paid !== before) {
        var pages = getCurrentPages();
        pages.forEach(function (p) { if (p.refresh) p.refresh(); });
      }
    });
  }
});
