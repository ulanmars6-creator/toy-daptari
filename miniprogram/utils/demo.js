/* 预览模式的示例数据（按界面语言用对应文字的名字；日期相对今天，永远“新鲜”） */
var C = require('./core');

var NAMES = {
  zh: ['阿斯哈尔', '古丽娜尔', '叶尔兰', '努尔兰', '阿依古丽', '别克波拉提'],
  kkA: ['اسقار', 'گۇلنار', 'ەرلان', 'نۇرلان', 'ايگۇل', 'بەكبولات'],
  kkC: ['Асқар', 'Гүлнар', 'Ерлан', 'Нұрлан', 'Айгүл', 'Бекболат']
};
var PLACE = { zh: '伊宁市', kkA: 'قۇلجا', kkC: 'Алматы' };

module.exports = function demo(lang) {
  var N = NAMES[lang] || NAMES.zh, cur = lang === 'kkC' ? 'KZT' : 'CNY';
  var big = cur === 'KZT' ? 50 : 1; // 坚戈金额放大，看起来更真实
  var d = C.addDays, ts = Date.now() - 1e8;
  var toy = { id: 'demo-toy', ts: ts, type: 'wedding', custom: '', date: d(-60), place: PLACE[lang] || PLACE.zh, note: '' };
  var toy2 = { id: 'demo-toy2', ts: ts + 1, type: 'shilde', custom: '', date: d(-400), place: PLACE[lang] || PLACE.zh, note: '' };
  var g = function (o, i) { return Object.assign({ id: 'demo-g' + i, ts: ts + 10 + i, rel: 'kin', kind: 'cash', amount: '', cur: cur, animal: '', count: '', desc: '', note: '' }, o); };
  var gifts = [
    g({ dir: 'in', toyId: toy.id, date: toy.date, person: N[0], rel: 'kin', amount: 500 * big }, 1),
    g({ dir: 'in', toyId: toy.id, date: toy.date, person: N[1], rel: 'friend', amount: 300 * big }, 2),
    g({ dir: 'in', toyId: toy.id, date: toy.date, person: N[2], rel: 'kin', kind: 'livestock', animal: 'sheep', count: 2 }, 3),
    g({ dir: 'in', toyId: toy.id, date: toy.date, person: N[3], rel: 'colleague', amount: 200 * big }, 4),
    g({ dir: 'in', toyId: toy.id, date: toy.date, person: N[4], rel: 'neighbor', kind: 'cloth', desc: lang === 'zh' ? '恰袢 1 件' : lang === 'kkA' ? 'شاپان 1' : 'Шапан 1' }, 5),
    g({ dir: 'in', toyId: toy2.id, date: toy2.date, person: N[5], rel: 'friend', amount: 400 * big }, 6),
    g({ dir: 'out', person: N[0], rel: 'kin', amount: 300 * big, type: 'sundet', custom: '', date: d(-20) }, 7),
    g({ dir: 'out', person: N[1], rel: 'friend', amount: 300 * big, type: 'wedding', custom: '', date: d(-10) }, 8),
    g({ dir: 'out', person: N[5], rel: 'friend', amount: 500 * big, type: 'tusau', custom: '', date: d(-30) }, 9)
  ];
  var ups = [
    { id: 'demo-u1', ts: ts + 50, done: false, person: N[3], type: 'uzatu', custom: '', date: d(5), place: PLACE[lang] || PLACE.zh, amount: '', cur: cur, note: '' },
    { id: 'demo-u2', ts: ts + 51, done: false, person: N[2], type: 'merey', custom: '', date: d(18), place: '', amount: '', cur: cur, note: '' }
  ];
  return { v: 2, demo: true, toys: [toy, toy2], gifts: gifts, ups: ups, settings: { lang: lang, lastBackup: C.today() } };
};
