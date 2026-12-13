/* 本地存储 + 付费状态 + 云端同步
 * - 数据：wx 本地存储（单个 key 上限 1MB，所以把 JSON 分块保存），已付费用户自动同步到云端（见 sync.js）
 * - 付费：以云端 users 集合为准；本地只缓存一份，方便断网时也能用 */
var LANGS = require('./lang');
var demo = require('./demo');
var sync = require('./sync');

var K_DB = 'td-db', K_PAID = 'td-paid', K_LANG = 'td-lang', K_FS = 'td-fs', CHUNK = 200000;
var blank = function () { return { v: 2, toys: [], gifts: [], ups: [], settings: { lang: '', lastBackup: '' } }; };
var FS = ['s', 'm', 'l', 'xl'];
var state = { db: null, paid: false, lang: 'zh', fs: 'm', undo: null, demo: null };

function norm(d) {
  var b = blank(); d = d || {};
  return { v: 2, toys: d.toys || [], gifts: d.gifts || [], ups: d.ups || [], settings: Object.assign(b.settings, d.settings || {}), savedAt: d.savedAt || 0 };
}
function readDB() {
  try {
    var n = wx.getStorageSync(K_DB + '-n');
    if (!n) return null;
    var s = '';
    for (var i = 0; i < n; i++) s += wx.getStorageSync(K_DB + '-' + i) || '';
    return JSON.parse(s);
  } catch (e) { return null; }
}
function writeDB(db) {
  db.savedAt = Date.now();
  var s = JSON.stringify(db), n = Math.max(1, Math.ceil(s.length / CHUNK));
  var old = wx.getStorageSync(K_DB + '-n') || 0;
  for (var i = 0; i < n; i++) wx.setStorageSync(K_DB + '-' + i, s.slice(i * CHUNK, (i + 1) * CHUNK));
  wx.setStorageSync(K_DB + '-n', n);
  for (var j = n; j < old; j++) wx.removeStorageSync(K_DB + '-' + j);
}
function sysLang() {
  try {
    var info = wx.getAppBaseInfo ? wx.getAppBaseInfo() : wx.getSystemInfoSync();
    var l = String(info.language || '').toLowerCase();
    return l.indexOf('kk') === 0 ? 'kkC' : 'zh';
  } catch (e) { return 'zh'; }
}

var store = {
  init: function () {
    state.db = norm(readDB());
    state.paid = !!wx.getStorageSync(K_PAID);
    var l = wx.getStorageSync(K_LANG) || state.db.settings.lang;
    state.lang = LANGS[l] ? l : sysLang();
    state.fs = FS.indexOf(wx.getStorageSync(K_FS)) >= 0 ? wx.getStorageSync(K_FS) : 'm';
    sync.init(store, state.db);
  },
  /** 当前要显示的数据：已付费 → 真实数据；未付费 → 示例数据 */
  db: function () {
    if (state.paid) return state.db;
    if (!state.demo || state.demo.settings.lang !== state.lang) state.demo = demo(state.lang);
    return state.demo;
  },
  real: function () { return state.db; },
  paid: function () { return state.paid; },
  lang: function () { return state.lang; },
  /** 字体大小：s 小 / m 标准 / l 大 / xl 特大。只存在本机（每台手机各自设置） */
  fs: function () { return state.fs; },
  setFs: function (v) { if (FS.indexOf(v) < 0) return; state.fs = v; wx.setStorageSync(K_FS, v); },
  setLang: function (l) {
    if (!LANGS[l]) return;
    state.lang = l; wx.setStorageSync(K_LANG, l);
    if (state.paid) { state.db.settings.lang = l; store.save(); }
  },
  setPaid: function (v) {
    state.paid = !!v;
    if (v) wx.setStorageSync(K_PAID, Date.now()); else wx.removeStorageSync(K_PAID);
    if (v) { sync.resume(); sync.schedule(0); } // 付费后（含换手机恢复）立刻同步
  },
  /** 写操作前调用：未付费返回 false 并跳到解锁页 */
  guard: function () {
    if (state.paid) return true;
    wx.navigateTo({ url: '/pages/unlock/unlock' });
    return false;
  },
  save: function () {
    if (!state.paid) return false;
    sync.track(state.db);
    try { writeDB(state.db); return true; } catch (e) {
      wx.showToast({ title: (LANGS[state.lang] || LANGS.zh).saveFail, icon: 'none' });
      return false;
    }
  },
  /** 同步拉取后写入本机（不再算作本机改动） */
  writeRaw: function () { try { writeDB(state.db); } catch (e) { console.error('writeRaw', e); } },
  /** 删除全部数据后：本机恢复为空账本，保留语言设置 */
  resetLocal: function () { var keep = state.db.settings; state.db = blank(); state.db.settings = Object.assign(state.db.settings, keep, { lastBackup: '' }); state.undo = null; store.writeRaw(); },
  replaceDB: function (d) { state.db = norm(d); store.save(); },
  snapshot: function () { return JSON.parse(JSON.stringify(state.db)); },
  /* 删除后 6 秒内可撤销 */
  setUndo: function (msg, snap) { state.undo = { msg: msg, snap: snap, until: Date.now() + 6000 }; },
  undo: function () { return state.undo && state.undo.until > Date.now() ? { msg: state.undo.msg } : null; },
  applyUndo: function () { if (state.undo) { state.db = state.undo.snap; state.undo = null; store.save(); } },
  clearUndo: function () { state.undo = null; },
  /** 向云端查询付费状态（以云端为准） */
  refreshPaid: function () {
    return new Promise(function (resolve) {
      if (!wx.cloud) return resolve(state.paid);
      wx.cloud.callFunction({ name: 'pay', data: { action: 'status' } }).then(function (r) {
        var res = r && r.result;
        if (res && typeof res.paid === 'boolean') store.setPaid(res.paid);
        resolve(state.paid);
      }).catch(function () { if (state.paid) sync.schedule(0); resolve(state.paid); }); // 断网时沿用本地缓存（同步会在联网后自动重试）
    });
  }
};
module.exports = store;
