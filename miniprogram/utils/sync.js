/* 账本云端同步（已付费用户自动开启）
 * - 每次保存时对比上次的内容，找出新增、修改、删除的记录，给它们盖上修改时间 mt，记进“待上传”列表
 * - 约 1.5 秒后批量上传（云函数 book），再增量拉取云端的改动合并到本机
 * - 同一条记录两边都改过：以 mt 大的（后改的）为准；删除也会同步到别的手机
 * - 换手机：同一个微信号付费状态恢复后，自动把云端记录全部拉回来
 * 断网时照常记账，待上传列表保存在本机，联网后自动补传。 */
var K_SYNC = 'td-sync';
var KINDS = ['toys', 'gifts', 'ups'];
var PUSH_N = 20, OVERLAP = 60000 * 1000; // 每次上传 20 条（云函数免费套餐最长只能跑 3 秒）；拉取时往回多拉 1 分钟，防止并发写入时漏掉

var S = { cursor: 0, dirty: {}, at: 0, started: false };
var shadow = {};      // 记录键 → 上次保存时的内容（不含 mt），用来找出改动
var host = null;      // store：paid() / real() / writeRaw() / resetLocal()
var timer = null, running = null, again = false, failN = 0, stopped = false;
var listeners = [];
var state = { busy: false, err: '' };

var keyOf = function (k, id) { return k + ':' + id; };
function body(r) {
  var o = {};
  Object.keys(r).sort().forEach(function (k) { if (k !== 'mt') o[k] = r[k]; });
  return JSON.stringify(o);
}
function each(db, fn) { KINDS.forEach(function (k) { (db[k] || []).forEach(function (r) { if (r && r.id) fn(k, r); }); }); }
function persist() { try { wx.setStorageSync(K_SYNC, { cursor: S.cursor, dirty: S.dirty, at: S.at, started: S.started }); } catch (e) { /* 存储满时下次再存 */ } }
function load() {
  var m = null; try { m = wx.getStorageSync(K_SYNC); } catch (e) { m = null; }
  S = m && typeof m === 'object' ? { cursor: m.cursor || 0, dirty: m.dirty || {}, at: m.at || 0, started: !!m.started } : { cursor: 0, dirty: {}, at: 0, started: false };
}
function emit(changed) { listeners.forEach(function (fn) { try { fn(changed); } catch (e) { console.error('sync listener', e); } }); }
function call(action, data) {
  return wx.cloud.callFunction({ name: 'book', data: Object.assign({ action: action }, data || {}) }).then(function (r) {
    var x = (r && r.result) || {};
    if (x.error) { var e = new Error(x.error); e.code = x.error; throw e; }
    return x;
  });
}

var sync = {
  /** 启动时调用：读入同步进度，记下当前内容 */
  init: function (store, db) {
    host = store; load(); shadow = {}; stopped = false;
    each(db, function (k, r) {
      shadow[keyOf(k, r.id)] = body(r);
      /* 第一次同步前，本机已有的记录全部算作待上传 */
      if (!S.started && !S.dirty[keyOf(k, r.id)]) S.dirty[keyOf(k, r.id)] = { mt: r.mt || r.ts || Date.now() };
    });
  },
  /** 每次保存前调用：找出改动，盖上修改时间 */
  track: function (db) {
    var now = Date.now(), seen = {}, n = 0;
    each(db, function (k, r) {
      var key = keyOf(k, r.id), b = body(r); seen[key] = 1;
      if (shadow[key] !== b) { r.mt = now; shadow[key] = b; S.dirty[key] = { mt: now }; n++; }
    });
    Object.keys(shadow).forEach(function (key) {
      if (!seen[key]) { delete shadow[key]; S.dirty[key] = { mt: now, del: true }; n++; }
    });
    if (n) { persist(); sync.schedule(1500); }
    return n;
  },
  schedule: function (ms) {
    clearTimeout(timer);
    timer = setTimeout(function () { sync.run(); }, ms || 0);
  },
  /** 上传本机改动，再拉取云端改动 */
  run: function () {
    clearTimeout(timer);
    if (running) { again = true; return running; }
    if (!host || !host.paid() || !wx.cloud || stopped) return Promise.resolve(false);
    state.busy = true; state.err = '';
    var changed = false;
    var done = function () {
      state.busy = false; running = null;
      if (again) { again = false; sync.schedule(0); }
    };
    running = sync.push().then(function () { return sync.pull(); }).then(function (c) {
      changed = c; failN = 0; S.at = Date.now(); S.started = true; persist();
      done(); emit(changed); return true;
    }, function (e) {
      console.error('sync', e);
      state.err = (e && e.code) || 'net';
      done(); emit(false);
      if (e && e.code === 'unpaid') stopped = true; // 未付费（例如已退款）：停止同步，数据仍保留在本机和云端
      else { failN++; sync.schedule(Math.min(300000, 15000 * Math.pow(2, failN - 1))); }
      return false;
    });
    return running;
  },
  push: function () {
    var keys = Object.keys(S.dirty);
    if (!keys.length) return Promise.resolve();
    var db = host.real(), batch = keys.slice(0, PUSH_N);
    var recs = batch.map(function (key) {
      var p = key.indexOf(':'), k = key.slice(0, p), id = key.slice(p + 1), d = S.dirty[key], rec = null;
      if (!d.del) (db[k] || []).some(function (r) { if (r.id === id) { rec = r; return true; } return false; });
      return rec ? { k: k, id: id, mt: d.mt, d: rec } : { k: k, id: id, mt: d.mt, del: true };
    });
    return call('push', { recs: recs }).then(function () {
      recs.forEach(function (r) {
        var key = keyOf(r.k, r.id);
        if (S.dirty[key] && S.dirty[key].mt === r.mt) delete S.dirty[key]; // 上传期间又改过的，留到下一轮
      });
      persist();
      return sync.push();
    });
  },
  pull: function () {
    var since = S.cursor ? Math.max(0, S.cursor - OVERLAP) : 0, skip = [], changed = false;
    var page = function () {
      return call('pull', { since: since, skip: skip }).then(function (r) {
        if (sync.apply(r.recs || [])) changed = true;
        since = r.next || since; skip = r.skip || [];
        if (since > S.cursor) S.cursor = since;
        return r.more ? page() : changed;
      });
    };
    return page().then(function (c) { if (c) host.writeRaw(); persist(); return c; });
  },
  /** 把云端记录合并进本机；返回是否有改动 */
  apply: function (list) {
    var db = host.real(), changed = false;
    list.forEach(function (r) {
      if (KINDS.indexOf(r.k) < 0 || !r.id) return;
      var key = keyOf(r.k, r.id), d = S.dirty[key];
      if (d && d.mt > r.mt) return;           // 本机后改的，等上传
      if (d) delete S.dirty[key];             // 云端更新，放弃本机这次改动
      var arr = db[r.k], at = -1;
      for (var i = 0; i < arr.length; i++) if (arr[i].id === r.id) { at = i; break; }
      if (r.del) {
        if (at >= 0) { arr.splice(at, 1); changed = true; }
        delete shadow[key];
        return;
      }
      var rec = Object.assign({}, r.d, { id: r.id, mt: r.mt });
      var b = body(rec);
      if (at >= 0 && body(arr[at]) === b) { arr[at].mt = r.mt; shadow[key] = b; return; }
      if (at >= 0) arr[at] = rec; else arr.push(rec);
      shadow[key] = b; changed = true;
    });
    return changed;
  },
  /** 删除云端和本机的全部记录 */
  wipe: function () {
    var go = function () {
      return call('wipe').then(function () {
        clearTimeout(timer);
        host.resetLocal();
        shadow = {}; S = { cursor: 0, dirty: {}, at: Date.now(), started: true }; persist();
        emit(true);
        return true;
      });
    };
    return (running || Promise.resolve()).then(go, go);
  },
  onChange: function (fn) { listeners.push(fn); },
  /** 给备份页显示：上次同步时间、待上传条数、是否正在同步、出错原因 */
  status: function () { return { at: S.at, pending: Object.keys(S.dirty).length, busy: state.busy, err: state.err }; },
  resume: function () { stopped = false; failN = 0; }
};
module.exports = sync;
