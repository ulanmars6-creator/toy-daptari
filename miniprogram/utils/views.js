/* 每个页面的显示数据（纯数据，不碰 wx，方便在 Node 里测试） */
var C = require('./core');
var LANGS = require('./lang');
var t = C.t, lab = C.lab;

var U = {
  toy: function (id) { return '/pages/toy/toy?id=' + id; },
  gift: function (id) { return '/pages/gift-form/gift-form?id=' + id; },
  up: function (id) { return '/pages/up-form/up-form?id=' + id; },
  person: function (k) { return '/pages/person/person?k=' + encodeURIComponent(k); }
};

function dayBadge(d) {
  var n = C.daysTo(d);
  var s = n === 0 ? t('today') : n === 1 ? t('tomorrow') : n > 1 ? t('days', n) : t('passed', -n);
  return { cls: n <= 3 && n >= 0 ? 'owe' : n < 0 ? '' : 'gold', text: s };
}
function stBadge(r) {
  if (!r) return null;
  return r.st === 'done' ? { cls: 'ok', text: t('stDone') } : r.st === 'part' ? { cls: 'gold', text: t('stPart', C.remStr(r)) } : { cls: 'owe', text: t('stOpen') };
}
function giftRow(g, n, r, sub) {
  return {
    id: g.id, num: n || 0, url: U.gift(g.id), done: !!(r && r.st === 'done'),
    tag: sub ? sub.tag : null,
    t1: sub ? '' : g.person,
    t2: sub ? sub.t2 : lab('rel', g.rel) + (g.note ? ' · ' + C.iso(g.note) : ''),
    amt: C.giftText(g), st: stBadge(r)
  };
}
function upCard(u) {
  var s = C.suggestFor(u.person);
  var sg = u.amount ? C.money(u.amount, u.cur) : (s && s.last && s.last.amount ? C.money(s.last.amount, s.last.cur) : '');
  return {
    id: u.id, url: U.up(u.id), t1: u.person,
    t2: C.iso(C.toyName(u)) + ' · ' + C.fdate(u.date) + (u.place ? ' · ' + C.iso(u.place) : ''),
    badge: dayBadge(u.date), amtLabel: sg ? (u.amount ? t('plan') : t('sug')) : '', amt: sg
  };
}
function tabs(f, items) { return items.map(function (x) { return { k: x[0], l: x[1], n: x[2], on: x[0] === f }; }); }

/* ---------- 选项 ---------- */
function opts() {
  var zh = C.L() === 'zh';
  return {
    toy: C.TOY_IDS.map(function (id) { return { id: id, l: lab('toy', id), sub: zh ? LANGS.kkC.toy[id] : '' }; }),
    rel: C.REL_IDS.map(function (id) { return { id: id, l: lab('rel', id) }; }),
    kind: C.KIND_IDS.map(function (id) { return { id: id, l: lab('kind', id) }; }),
    animal: C.ANIMAL_IDS.map(function (id) { return { id: id, l: lab('animal', id) }; }),
    cur: ['CNY', 'KZT'].map(function (id) { return { id: id, l: lab('cur', id) }; }),
    qa: { CNY: C.QA.CNY.map(function (n) { return { n: n, l: C.money(n, 'CNY') }; }), KZT: C.QA.KZT.map(function (n) { return { n: n, l: C.money(n, 'KZT') }; }) }
  };
}

function oweSummary() {
  var ps = C.peopleArr().filter(function (x) { return x.ins.length; }).map(C.balance);
  if (!ps.length) return null;
  var o = ps.filter(function (b) { return b.open; }), M = {}, H = {};
  o.forEach(function (b) {
    var c, k; for (c in b.owe) M[c] = C.r2((M[c] || 0) + b.owe[c]);
    for (k in b.hOwe) H[k] = (H[k] || 0) + b.hOwe[k];
  });
  var sum = [Object.keys(M).length ? C.mStr(M) : '', C.hStr(H)].filter(Boolean).join(' + ');
  return {
    url: '/pages/people/people?f=' + (o.length ? 'open' : 'done'),
    label: t('homeOwe'), big: o.length ? t('homeOweN', o.length) : t('allDone'),
    sub: t('homeDoneN', ps.length - o.length), amt: o.length && sum ? sum : ''
  };
}

var V = {
  home: function () {
    var DB = C.getDB();
    var ups = DB.ups.filter(function (u) { return !u.done; }).sort(function (a, b) { return (a.date || '').localeCompare(b.date || ''); });
    var outs = DB.gifts.filter(function (g) { return g.dir === 'out'; }).length;
    var lb = DB.settings.lastBackup, hasData = DB.gifts.length + DB.toys.length > 0;
    return {
      title: t('app'),
      tiles: [
        { url: '/pages/toys/toys', ic: 'yurt', a: t('myToys'), b: t('myToysS') + ' · ' + DB.toys.length },
        { url: '/pages/given/given', ic: 'gift', a: t('given'), b: t('givenS') + ' · ' + outs },
        { url: '/pages/people/people', ic: 'ppl', a: t('people'), b: t('peopleS') + ' · ' + t('people_n', C.peopleMap().size) }
      ],
      owe: oweSummary(),
      stale: hasData && (!lb || C.daysTo(lb) < -30),
      ups: ups.slice(0, 8).map(upCard)
    };
  },

  toys: function () {
    var list = C.getDB().toys.slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    return {
      title: t('myToys'),
      list: list.map(function (x) {
        var gs = C.giftsOf(x.id), tt = C.totals(gs);
        return { id: x.id, url: U.toy(x.id), t1: C.toyName(x), t2: C.fdate(x.date) + (x.place ? ' · ' + C.iso(x.place) : '') + ' · ' + t('people_n', gs.length), amts: C.mStr(tt.m).split(' + ') };
      })
    };
  },

  toy: function (q) {
    var x = C.toyById(q.id); if (!x) return { title: t('myToys'), missing: true };
    var gs = C.giftsOf(x.id), tt = C.totals(gs), S = C.allStatus(), f = q.f || 'all';
    var isDone = function (g) { var r = S.get(g.id); return !!(r && r.st === 'done'); };
    var nDone = gs.filter(isDone).length;
    var rows = [];
    gs.forEach(function (g, i) { if (f === 'all' || (f === 'done') === isDone(g)) rows.push(giftRow(g, i + 1, S.get(g.id))); });
    return {
      title: C.toyName(x), id: x.id,
      head: { t1: C.toyName(x), t2: C.fdate(x.date) + (x.place ? ' · ' + C.iso(x.place) : ''), note: x.note || '' },
      sum: [
        { l: t('givers'), v: t('people_n', gs.length) },
        { l: t('heads'), v: C.hStr(tt.h) || '—' },
        { l: t('cash') + ' ¥', v: C.money(tt.m.CNY || 0, 'CNY') },
        { l: t('cash') + ' ₸', v: C.money(tt.m.KZT || 0, 'KZT') }
      ],
      prog: gs.length ? { text: t('progress', nDone, gs.length), pct: Math.round(nDone / gs.length * 100) } : null,
      tabs: gs.length ? tabs(f, [['all', t('tabAll'), gs.length], ['open', t('tabOpen'), gs.length - nDone], ['done', t('stDone'), nDone]]) : [],
      rows: rows, has: gs.length > 0,
      empty: !gs.length ? t('noGifts') : f === 'open' ? t('allDone') : '—'
    };
  },

  given: function () {
    var list = C.getDB().gifts.filter(function (g) { return g.dir === 'out'; })
      .sort(function (a, b) { return (b.date || '').localeCompare(a.date || '') || b.ts - a.ts; });
    return {
      title: t('given'),
      rows: list.map(function (g) { return { id: g.id, url: U.gift(g.id), t1: g.person, t2: C.iso(C.toyName(g)) + ' · ' + C.fdate(g.date), amt: C.giftText(g) }; })
    };
  },

  people: function (q) {
    var f = q.f || 'all', query = q.q || '';
    var all = C.peopleArr().map(function (p) { return { p: p, b: C.balance(p) }; });
    var nO = all.filter(function (x) { return x.b.open; }).length;
    var k = C.pk(query), ql = query.trim().toLowerCase();
    var list = all.filter(function (x) {
      return !k || x.p.k.indexOf(k) >= 0 || x.p.names.some(function (n) { return C.pk(n).indexOf(k) >= 0 || n.toLowerCase().indexOf(ql) >= 0; });
    }).filter(function (x) { return f === 'all' || (f === 'open') === !!x.b.open; })
      .sort(function (x, y) { return (!!y.b.open - !!x.b.open) || (y.p.last || '').localeCompare(x.p.last || ''); });
    return {
      title: t('people'),
      tabs: all.length ? tabs(f, [['all', t('tabAll'), all.length], ['open', t('tabOpen'), nO], ['done', t('tabDone'), all.length - nO]]) : [],
      list: list.map(function (x) {
        var p = x.p, st = x.b.st, others = p.names.filter(function (n) { return n !== p.name; });
        return {
          k: p.k, url: U.person(p.k), name: p.name, alt: others[0] || C.altScript(p.name), done: !x.b.open,
          sub: lab('rel', p.rel) + (p.rel ? ' · ' : '') + t('heGave') + ' ' + p.ins.length + ' · ' + t('iGave') + ' ' + p.outs.length,
          badge: { cls: st.cls, text: st.text }, detail: st.detail
        };
      }),
      empty: !all.length ? t('noPeople') : k ? t('noMatch') : f === 'open' ? t('allDone') : '—'
    };
  },

  person: function (q) {
    var per = C.peopleMap().get(q.k); if (!per) return { title: t('people'), missing: true };
    var bl = C.balance(per), DB = C.getDB();
    var all = per.ins.concat(per.outs).sort(function (x, y) { return (C.gDate(y) || '').localeCompare(C.gDate(x) || '') || y.ts - x.ts; });
    var ups = DB.ups.filter(function (u) { return !u.done && C.pk(u.person) === per.k; });
    var others = per.names.filter(function (n) { return n !== per.name; }), alt = C.altScript(per.name);
    var spell = others.concat(alt && others.indexOf(alt) < 0 ? [alt] : []);
    return {
      title: per.name, name: per.name,
      spell: spell.length ? t('alsoWritten') + ' ' + spell.map(C.iso).join(' · ') : '',
      st: bl.st,
      cols: [{ l: t('heGave') + ' (' + per.ins.length + ')', v: C.mhx(bl.a, per.ins) }, { l: t('iGave') + ' (' + per.outs.length + ')', v: C.mhx(bl.b, per.outs) }],
      ups: ups.map(upCard),
      addUpUrl: '/pages/up-form/up-form?name=' + encodeURIComponent(per.name),
      rows: all.map(function (g) {
        var ty = g.dir === 'in' ? C.toyById(g.toyId) : g;
        return giftRow(g, 0, g.dir === 'in' ? bl.res.get(g.id) : null, {
          tag: { cls: g.dir === 'in' ? 'tin' : 'tout', text: g.dir === 'in' ? t('heGave') : t('iGave') },
          t2: (ty ? C.iso(C.toyName(ty)) : '') + ' · ' + C.fdate(C.gDate(g)) + (g.person !== per.name ? ' · ' + C.iso(g.person) : '')
        });
      })
    };
  },

  stats: function () {
    var DB = C.getDB(), ys = {};
    var Y = function (y) { return ys[y] = ys[y] || { in: [], out: [], toys: 0 }; };
    DB.gifts.forEach(function (g) { Y((C.gDate(g) || '').slice(0, 4) || '—')[g.dir].push(g); });
    DB.toys.forEach(function (x) { Y((x.date || '').slice(0, 4) || '—').toys++; });
    var keys = Object.keys(ys).sort().reverse(), max = { KZT: 1, CNY: 1 }, tt = {}, S = C.allStatus();
    keys.forEach(function (y) {
      tt[y] = { i: C.totals(ys[y].in), o: C.totals(ys[y].out) };
      C.CURS.forEach(function (c) { max[c] = Math.max(max[c], tt[y].i.m[c] || 0, tt[y].o.m[c] || 0); });
    });
    var bar = function (l, v, c, cls) { return { l: l, w: Math.max(v ? 3 : 0, Math.round(v / max[c] * 100)), v: C.money(v, c), cls: cls }; };
    return {
      title: t('statsT'),
      years: keys.map(function (y) {
        var i = tt[y].i, o = tt[y].o, bars = [];
        C.CURS.filter(function (c) { return i.m[c] || o.m[c]; }).forEach(function (c) { bars.push(bar(t('recv'), i.m[c] || 0, c, 'bin'), bar(t('gave'), o.m[c] || 0, c, 'bout')); });
        var prog = null, n = ys[y].in.length;
        if (n) {
          var M = {}, H = {}, d = 0;
          ys[y].in.forEach(function (g) {
            var r = S.get(g.id); if (!r || r.st === 'done') { d++; return; }
            var c, k; for (c in r.remM || {}) M[c] = C.r2((M[c] || 0) + r.remM[c]);
            for (k in r.remH || {}) H[k] = (H[k] || 0) + r.remH[k];
          });
          var open = [Object.keys(M).length ? C.mStr(M) : '', C.hStr(H)].filter(Boolean).join(' + ');
          prog = { text: t('progress', d, n) + ' · ' + (d === n ? t('allDone') : t('statsOpen', open || '—')), pct: Math.round(d / n * 100) };
        }
        var hi = C.hStr(i.h), ho = C.hStr(o.h);
        return {
          y: y, hint: t('toysN', ys[y].toys) + ' · ' + t('recv') + ' ' + t('giftsN', ys[y].in.length) + ' · ' + t('gave') + ' ' + t('giftsN', ys[y].out.length),
          bars: bars, prog: prog, heads: hi || ho ? t('heads') + ': ' + t('recv') + ' ' + (hi || '—') + ' / ' + t('gave') + ' ' + (ho || '—') : ''
        };
      })
    };
  },

  backup: function () {
    var lb = C.getDB().settings.lastBackup, s = require('./sync').status(), sy;
    if (s.busy) sy = { cls: '', text: t('syncBusy') };
    else if (s.err) sy = { cls: 'owe', text: t('syncErr') };
    else if (s.pending) sy = { cls: 'owe', text: t('syncPending', s.pending) };
    else if (s.at) { var d = new Date(s.at), p2 = function (n) { return (n < 10 ? '0' : '') + n; }; sy = { cls: 'ok', text: t('syncOk', C.fdate(d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate())) + ' ' + C.ltr(p2(d.getHours()) + ':' + p2(d.getMinutes()))) }; }
    else sy = { cls: 'owe', text: t('syncNever') };
    return { title: t('bkT'), lb: { cls: lb ? 'ok' : 'owe', text: lb ? t('lastBk', C.fdate(lb)) : t('neverBk') }, sy: sy };
  }
};

/* ---------- 表单辅助 ---------- */
V.opts = opts;
V.upCard = upCard;
/** 姓名下方的建议回礼 */
V.sug = function (name) {
  var s = C.suggestFor(name);
  if (!String(name || '').trim() || !s) return null;
  if (s.none) return { none: t('sugNone', C.iso(String(name).trim())) };
  var g = s.last, ty = C.toyById(g.toyId);
  return {
    head: t('sug') + ': ', val: g.amount ? C.money(g.amount, g.cur) : C.giftText(g),
    from: t('sugFrom', C.iso(g.person), C.giftText(g), (ty ? C.iso(C.toyName(ty)) + ' · ' : '') + C.fdate(C.gDate(g))),
    total: t('sugTotal', C.mh(s.all)), amount: g.amount || '', cur: g.cur
  };
};
V.recent = function () {
  var seen = {}, r = [];
  C.getDB().gifts.slice().sort(function (a, b) { return b.ts - a.ts; }).some(function (g) {
    var k = C.pk(g.person); if (k && !seen[k]) { seen[k] = 1; r.push({ name: g.person, rel: g.rel || '' }); }
    return r.length >= 6;
  });
  return r;
};
V.names = function () { var a = []; C.peopleArr().forEach(function (p) { a = a.concat(p.names); }); return a; };

module.exports = V;
