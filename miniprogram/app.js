var cfg = require('./config');
var store = require('./utils/store');
var sync = require('./utils/sync');
var font = require('./utils/font');

function refreshPages() { getCurrentPages().forEach(function (p) { if (p.refresh) p.refresh(); }); }

App({
  onLaunch: function () {
    if (wx.cloud) wx.cloud.init({ env: cfg.CLOUD_ENV, traceUser: true });
    store.init();
    font.load();
    /* 云端同步拉回了别的手机的改动：撤销条作废（避免撤销时把新数据改回去），刷新当前页面 */
    sync.onChange(function (changed) { if (changed) store.clearUndo(); refreshPages(); });
    /* 以云端付费记录为准（换手机、重装后自动恢复）；已付费时 setPaid 会触发同步 */
    var before = store.paid();
    store.refreshPaid().then(function (paid) {
      if (paid !== before) refreshPages();
    });
  },
  /* 从后台切回来：拉一下别的手机的改动 */
  onShow: function () { if (this._shown && store.paid()) sync.schedule(300); this._shown = true; }
});
