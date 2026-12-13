/* 账本核心：格式化、人情合并、自动对账（与网页版逻辑一致，输出纯文本） */
var LANGS = require('./lang');
var TR = require('./translit');

var TOY_IDS = ['wedding', 'uzatu', 'sundet', 'shilde', 'tusau', 'betashar', 'merey', 'other'];
var REL_IDS = ['kin', 'friend', 'colleague', 'neighbor', 'other'];
var KIND_IDS = ['cash', 'livestock', 'cloth', 'gold', 'other'];
var ANIMAL_IDS = ['sheep', 'horse', 'cow'];
var CURS = ['KZT', 'CNY'];
var QA = { KZT: [5000, 10000, 20000, 50000, 100000], CNY: [100, 200, 500, 1000, 2000] };

var DB = { toys: [], gifts: [], ups: [], settings: {} };
var LANG = 'zh';
function use(db, lang) { DB = db; LANG = LANGS[lang] ? lang : 'zh'; }
function getDB() { return DB; }

var P = function () { return LANGS[LANG]; };
var L = function () { return LANG; };
var rtl = function () { return P()._dir === 'rtl'; };
function t(k) {
  var a = Array.prototype.slice.call(arguments, 1);
  var s = P()[k] !== undefined ? P()[k] : LANGS.zh[k] !== undefined ? LANGS.zh[k] : k;
  return typeof s === 'string' ? s.replace(/\{(\d)\}/g, function (_, i) { return a[i] !== undefined && a[i] !== null ? a[i] : ''; }) : s;
}
function lab(g, id) { return (P()[g] || {})[id] || (LANGS.zh[g] || {})[id] || ''; }
var toyName = function (r) { return r.type === 'other' && r.custom ? r.custom : lab('toy', r.type); };
var defCur = function () { return P()._cur; };

/* 方向隔离符：防止从右到左时金额、名字乱序 */
var LRI = '⁦', FSI = '⁨', PDI = '⁩';
var iso = function (s) { return FSI + String(s == null ? '' : s) + PDI; };
var ltr = function (s) { return LRI + String(s == null ? '' : s) + PDI; };
var stripIso = function (s) { return String(s).replace(/[⁦-⁩]/g, ''); };

var pad = function (n) { return (n < 10 ? '0' : '') + n; };
function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function pd(s) { var p = String(s || '').split('-').map(Number); return p[0] ? new Date(p[0], (p[1] || 1) - 1, p[2] || 1) : null; }
function fdate(s) {
  var d = pd(s); if (!d) return '';
  var Y = d.getFullYear(), M = d.getMonth() + 1, D = d.getDate();
  return LANG === 'zh' ? Y + '年' + M + '月' + D + '日' : LANG === 'kkA' ? ltr(Y + '/' + pad(M) + '/' + pad(D)) : pad(D) + '.' + pad(M) + '.' + Y;
}
function daysTo(s) { var d = pd(s), n = pd(today()); return d ? Math.round((d - n) / 864e5) : 0; }
/* 金额输入：东阿拉伯数字也自动转成 0-9 */
function num(v) {
  var s = String(v == null ? '' : v)
    .replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 0x660; })
    .replace(/[۰-۹]/g, function (c) { return c.charCodeAt(0) - 0x6F0; })
    .replace(/[\s,，٬]/g, '').replace('٫', '.');
  var n = parseFloat(s); return isFinite(n) ? n : 0;
}
function fmtN(n) {
  n = Math.round(n * 100) / 100;
  var neg = n < 0, p = String(Math.abs(n)).split('.');
  return (neg ? '-' : '') + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (p[1] ? '.' + p[1] : '');
}
function money(n, c) { return ltr(c === 'CNY' ? '¥' + fmtN(n) : fmtN(n).replace(/,/g, ' ') + ' ₸'); }
function mStr(o) { var p = CURS.filter(function (c) { return o[c]; }).map(function (c) { return money(o[c], c); }); return p.length ? p.join(' + ') : '—'; }
/* 牲畜：阿拉伯字母版写成“2 قوي”（数字在前，不用 ×） */
function heads(a, n) { return rtl() ? n + ' ' + lab('animal', a) : lab('animal', a) + ' ' + ltr('×' + n); }
function hStr(o) { return ANIMAL_IDS.filter(function (a) { return o[a]; }).map(function (a) { return heads(a, o[a]); }).join(rtl() ? '، ' : ', '); }
var pk = TR.nameKey;
function toyById(id) { for (var i = 0; i < DB.toys.length; i++) if (DB.toys[i].id === id) return DB.toys[i]; return null; }
function gDate(g) { if (g.dir === 'in') { var x = toyById(g.toyId); return (x && x.date) || g.date; } return g.date; }
function giftsOf(id) { return DB.gifts.filter(function (g) { return g.dir === 'in' && g.toyId === id; }).sort(function (a, b) { return a.ts - b.ts; }); }
function giftText(g) {
  var s;
  if (g.kind === 'cash') s = money(g.amount || 0, g.cur);
  else if (g.kind === 'livestock') s = heads(g.animal, g.count || 1);
  else s = lab('kind', g.kind) + (g.desc ? ': ' + iso(g.desc) : '');
  if (g.kind !== 'cash' && g.amount) s += ' (≈' + money(g.amount, g.cur) + ')';
  return s;
}
function totals(list) {
  var m = { KZT: 0, CNY: 0 }, h = {};
  list.forEach(function (g) {
    if (g.amount) m[g.cur] = (m[g.cur] || 0) + num(g.amount);
    if (g.kind === 'livestock') h[g.animal] = (h[g.animal] || 0) + (+g.count || 1);
  });
  return { m: m, h: h };
}
function anyV(o) { for (var k in o) if (o[k]) return true; return false; }
function mh(x) { return [anyV(x.m) ? mStr(x.m) : '', hStr(x.h)].filter(Boolean).join(' + ') || '—'; }
function mhx(x, l) {
  var kinds = [];
  l.forEach(function (g) { if (!g.amount && g.kind !== 'livestock' && g.kind !== 'cash') { var k = lab('kind', g.kind); if (kinds.indexOf(k) < 0) kinds.push(k); } });
  var base = mh(x);
  return [base !== '—' ? base : ''].concat(kinds).filter(Boolean).join(' + ') || '—';
}

/* ============ 人情（按读音键合并不同文字写法的同一个人） ============ */
function peopleMap() {
  var m = new Map();
  function get(name) {
    var k = pk(name); if (!k) return null;
    var p = m.get(k);
    if (!p) { p = { k: k, name: String(name).trim(), names: [], rel: '', ins: [], outs: [], last: '', lastTs: 0 }; m.set(k, p); }
    var n = String(name).trim(); if (p.names.indexOf(n) < 0) p.names.push(n);
    return p;
  }
  DB.gifts.forEach(function (g) {
    var p = get(g.person); if (!p) return;
    (g.dir === 'in' ? p.ins : p.outs).push(g);
    if (g.rel) p.rel = g.rel;
    var d = gDate(g) || '';
    if (d > p.last || (d === p.last && g.ts > p.lastTs)) { p.last = d; p.lastTs = g.ts; p.name = String(g.person).trim(); }
  });
  DB.ups.forEach(function (u) { var p = get(u.person); if (p && !p.last) p.last = u.date || ''; });
  return m;
}
function peopleArr() { var a = []; peopleMap().forEach(function (v) { a.push(v); }); return a; }

/* ============ 自动对账 ============
   对每个人：我送他的礼合成“回礼池”（按币种金额、按畜种头数、按类型实物件数），
   按时间从早到晚抵扣他送我的礼。手动标记“已回礼”的不参与抵扣。 */
var r2 = function (n) { return Math.round(n * 100) / 100; };
function settlePerson(p) {
  var res = new Map(), pool = { m: { KZT: 0, CNY: 0 }, h: {}, k: {} };
  p.outs.forEach(function (g) {
    if (g.kind === 'livestock') pool.h[g.animal] = (pool.h[g.animal] || 0) + (+g.count || 1);
    else if (g.amount) pool.m[g.cur] = (pool.m[g.cur] || 0) + num(g.amount);
    else pool.k[g.kind] = (pool.k[g.kind] || 0) + 1;
  });
  var ins = p.ins.slice().sort(function (a, b) { return (gDate(a) || '').localeCompare(gDate(b) || '') || a.ts - b.ts; });
  ins.forEach(function (g) {
    var r;
    if (g.done) r = { st: 'done', manual: true };
    else if (g.kind === 'livestock') {
      var need = +g.count || 1, have = pool.h[g.animal] || 0, use = Math.min(need, have);
      pool.h[g.animal] = have - use;
      var restVal = g.amount ? r2(num(g.amount) * (need - use) / need) : 0;
      if (use >= need) r = { st: 'done' };
      else if (restVal && (pool.m[g.cur] || 0) >= restVal) { pool.m[g.cur] = r2(pool.m[g.cur] - restVal); r = { st: 'done' }; }
      else { var rh = {}; rh[g.animal] = need - use; r = { st: use ? 'part' : 'open', remH: rh }; }
    } else if (g.amount) {
      var nd = num(g.amount), us = Math.min(nd, pool.m[g.cur] || 0);
      pool.m[g.cur] = r2((pool.m[g.cur] || 0) - us);
      if (us >= nd) r = { st: 'done' };
      else { var rm = {}; rm[g.cur] = r2(nd - us); r = { st: us > 0 ? 'part' : 'open', remM: rm }; }
    } else {
      var hv = pool.k[g.kind] || 0;
      if (hv > 0) { pool.k[g.kind] = hv - 1; r = { st: 'done' }; } else r = { st: 'open', item: lab('kind', g.kind) };
    }
    res.set(g.id, r);
  });
  return { res: res, left: pool };
}
function allStatus() { var m = new Map(); peopleMap().forEach(function (p) { settlePerson(p).res.forEach(function (v, k) { m.set(k, v); }); }); return m; }
function remStr(r) { return [r.remM ? mStr(r.remM) : '', r.remH ? hStr(r.remH) : '', r.item || ''].filter(Boolean).join(' + '); }
function balance(p) {
  var a = totals(p.ins), b = totals(p.outs), s = settlePerson(p), res = s.res, left = s.left;
  var owe = {}, hOwe = {}, items = [], open = 0;
  p.ins.forEach(function (g) {
    var r = res.get(g.id); if (r.st === 'done') return; open++;
    var c, k; for (c in r.remM || {}) owe[c] = r2((owe[c] || 0) + r.remM[c]);
    for (k in r.remH || {}) hOwe[k] = (hOwe[k] || 0) + r.remH[k];
    if (r.item) items.push(r.item);
  });
  var more = {}; CURS.forEach(function (c) { if ((left.m[c] || 0) > 0.004) more[c] = left.m[c]; });
  var st;
  if (open) {
    var parts = [Object.keys(owe).length ? mStr(owe) : '', hStr(hOwe)].concat(items).filter(Boolean);
    st = { cls: 'owe', text: t('owe'), detail: parts.length ? t('oweDetail', parts.join(' + ')) : '' };
  } else if (p.ins.length) st = { cls: 'ok', text: t('settled'), detail: Object.keys(more).length ? t('iMore', mStr(more)) : '' };
  else if (p.outs.length) st = { cls: '', text: t('iGave'), detail: mStr(b.m) };
  else st = { cls: '', text: t('nothing'), detail: '' };
  return { a: a, b: b, st: st, res: res, owe: owe, hOwe: hOwe, open: open };
}
function suggestFor(name) {
  var k = pk(name); if (!k) return null;
  var ins = DB.gifts.filter(function (g) { return g.dir === 'in' && pk(g.person) === k; })
    .sort(function (x, y) { return (gDate(y) || '').localeCompare(gDate(x) || '') || y.ts - x.ts; });
  if (!ins.length) return { none: true };
  var last = null; for (var i = 0; i < ins.length; i++) if (ins[i].amount) { last = ins[i]; break; }
  return { last: last || ins[0], all: totals(ins) };
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

module.exports = {
  TOY_IDS: TOY_IDS, REL_IDS: REL_IDS, KIND_IDS: KIND_IDS, ANIMAL_IDS: ANIMAL_IDS, CURS: CURS, QA: QA,
  use: use, getDB: getDB, L: L, P: P, rtl: rtl, t: t, lab: lab, toyName: toyName, defCur: defCur,
  iso: iso, ltr: ltr, stripIso: stripIso, today: today, addDays: addDays, fdate: fdate, daysTo: daysTo,
  num: num, fmtN: fmtN, money: money, mStr: mStr, heads: heads, hStr: hStr, pk: pk,
  toyById: toyById, gDate: gDate, giftsOf: giftsOf, giftText: giftText, totals: totals, mh: mh, mhx: mhx,
  peopleMap: peopleMap, peopleArr: peopleArr, r2: r2, settlePerson: settlePerson, allStatus: allStatus,
  remStr: remStr, balance: balance, suggestFor: suggestFor, uid: uid,
  nameKey: TR.nameKey, altScript: TR.altScript, dirOf: TR.dirOf
};
