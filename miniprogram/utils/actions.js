/* 写操作：全部要求已付费（store.guard），并把结果保存到本地 */
var C = require('./core');
var store = require('./store');

function ok() { if (!store.paid()) { store.guard(); return false; } C.use(store.real(), store.lang()); return true; }
function find(arr, id) { for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i]; return null; }

var A = {
  saveToy: function (f, id) {
    if (!ok()) return null;
    var DB = store.real();
    var rec = { type: f.type, custom: f.type === 'other' ? (f.custom || '').trim() : '', date: f.date || C.today(), place: (f.place || '').trim(), note: (f.note || '').trim() };
    if (id) Object.assign(find(DB.toys, id), rec); else { id = C.uid(); DB.toys.push(Object.assign({ id: id, ts: Date.now() }, rec)); }
    store.save(); return id;
  },
  /** 构造礼单记录（不保存），便于先做重复检查 */
  giftRec: function (f, dir, toyId) {
    var kind = f.kind || 'cash';
    var rec = {
      dir: dir, person: (f.person || '').trim(), rel: f.rel || '', kind: kind, amount: C.num(f.amount) || '', cur: f.cur || C.defCur(),
      animal: kind === 'livestock' ? f.animal || 'sheep' : '', count: kind === 'livestock' ? Math.max(1, parseInt(C.num(f.count), 10) || 1) : '',
      desc: ['cloth', 'gold', 'other'].indexOf(kind) >= 0 ? (f.desc || '').trim() : '', note: (f.note || '').trim()
    };
    if (dir === 'out') { rec.type = f.type; rec.custom = f.type === 'other' ? (f.custom || '').trim() : ''; rec.date = f.date || C.today(); }
    else { rec.toyId = toyId; var x = C.toyById(toyId); rec.date = (x && x.date) || C.today(); rec.done = !!f.done; }
    return rec;
  },
  dupOf: function (rec) {
    if (rec.dir !== 'in') return null;
    var k = C.pk(rec.person), gs = C.giftsOf(rec.toyId);
    for (var i = 0; i < gs.length; i++) if (C.pk(gs[i].person) === k) return gs[i];
    return null;
  },
  saveGift: function (rec, id, upId) {
    if (!ok()) return false;
    var DB = store.real();
    if (id) Object.assign(find(DB.gifts, id), rec); else DB.gifts.push(Object.assign({ id: C.uid(), ts: Date.now() }, rec));
    if (upId) { var u = find(DB.ups, upId); if (u) u.done = true; }
    return store.save();
  },
  saveUp: function (f, id) {
    if (!ok()) return false;
    var DB = store.real();
    var rec = { person: (f.person || '').trim(), type: f.type, custom: f.type === 'other' ? (f.custom || '').trim() : '', date: f.date || C.today(), place: (f.place || '').trim(), amount: C.num(f.amount) || '', cur: f.cur || C.defCur(), note: (f.note || '').trim() };
    if (id) Object.assign(find(DB.ups, id), rec); else DB.ups.push(Object.assign({ id: C.uid(), ts: Date.now(), done: false }, rec));
    return store.save();
  },
  del: function (what, id) {
    if (!ok()) return false;
    var DB = store.real(), snap = store.snapshot();
    if (what === 'toy') { DB.toys = DB.toys.filter(function (x) { return x.id !== id; }); DB.gifts = DB.gifts.filter(function (g) { return g.toyId !== id; }); }
    else if (what === 'gift') DB.gifts = DB.gifts.filter(function (g) { return g.id !== id; });
    else if (what === 'up') DB.ups = DB.ups.filter(function (u) { return u.id !== id; });
    store.save(); store.setUndo(C.t('deleted'), snap); return true;
  },
  /** 解析备份文本；返回 null 表示无效 */
  parseBackup: function (txt) {
    var d; try { d = JSON.parse(txt); } catch (e) { return null; }
    if (!d || !Array.isArray(d.toys) || !Array.isArray(d.gifts)) return null;
    return d;
  },
  importBackup: function (d, mode) {
    if (!ok()) return false;
    var DB = store.real(), keep = Object.assign({}, DB.settings);
    if (mode === 'replace') { store.replaceDB(d); store.real().settings = keep; }
    else ['toys', 'gifts', 'ups'].forEach(function (k) {
      var ids = {}; DB[k].forEach(function (x) { ids[x.id] = 1; });
      (d[k] || []).forEach(function (x) { if (x && x.id && !ids[x.id]) DB[k].push(x); });
    });
    return store.save();
  },
  markBackup: function () { if (!ok()) return; store.real().settings.lastBackup = C.today(); store.save(); },
  backupJson: function (pretty) { return JSON.stringify(store.real(), null, pretty ? 1 : 0); },
  toyText: function (x) {
    var gs = C.giftsOf(x.id), tt = C.totals(gs), t = C.t;
    return C.stripIso([C.toyName(x) + ' · ' + C.fdate(x.date) + (x.place ? ' · ' + x.place : ''), '']
      .concat(gs.map(function (g, i) { return (i + 1) + '. ' + g.person + (g.rel ? ' (' + C.lab('rel', g.rel) + ')' : '') + ' — ' + C.giftText(g) + (g.note ? ' · ' + g.note : ''); }))
      .concat(['', t('total') + ': ' + t('people_n', gs.length) + ' · ' + C.mh(tt), '— ' + t('app')]).join('\n'));
  }
};
module.exports = A;
