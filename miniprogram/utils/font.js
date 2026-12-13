/* 加载阿拉伯字母字体（Noto Naskh Arabic），界面和画布都可用 */
var cfg = require('../config');
var loaded = false, waiting = [];

function done(ok) { loaded = ok; var w = waiting; waiting = []; w.forEach(function (f) { f(ok); }); }

module.exports = {
  FAMILY: 'Noto Naskh Arabic',
  load: function () {
    if (!wx.loadFontFace) return done(false);
    var src = cfg.FONT_URL ? 'url("' + cfg.FONT_URL + '")' : 'url("' + require('./font-data') + '")';
    var opt = {
      family: 'Noto Naskh Arabic', source: src, global: true, scopes: ['webview', 'native'],
      desc: { style: 'normal', weight: 'normal' },
      success: function () { done(true); },
      fail: function () { done(false); } // 失败时退回系统自带阿拉伯字体，不影响使用
    };
    try { wx.loadFontFace(opt); } catch (e) { done(false); }
  },
  /** 画图前等待字体（最多 1.5 秒） */
  ready: function () {
    return new Promise(function (resolve) {
      if (loaded) return resolve(true);
      waiting.push(resolve);
      setTimeout(function () { resolve(loaded); }, 1500);
    });
  }
};
