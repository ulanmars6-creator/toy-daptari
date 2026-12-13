/* 云端同步测试：两部手机（各自的本地存储）共用一个云端，跑真实的 book 云函数 */
const H = require('./harness'); const assert = require('assert');
const { tick } = H;
const devs = {};
/** 切换到某部手机：换本地存储，重新加载小程序代码（相当于打开小程序） */
async function open(name) {
  devs[name] = devs[name] || {};
  H.useStorage(devs[name]); H.clearCache();
  const store = require(H.ROOT + '/utils/store'), sync = require(H.ROOT + '/utils/sync'), A = require(H.ROOT + '/utils/actions');
  require(H.ROOT + '/app.js'); H.defs.app.onLaunch();
  await tick(30); await sync.run();
  return { store, sync, A };
}
const names = (db) => db.gifts.map((g) => g.person + ':' + g.amount).sort().join(',');
(async () => {
  global.OPENID = 'oU1'; H.cloudPaid = true;
  // ---- 1. 手机 A 记账并上传 ----
  let a = await open('A');
  assert.ok(a.store.paid());
  const toy = a.A.saveToy({ type: 'wedding', date: '2026-10-01', place: '伊宁' });
  const C = require(H.ROOT + '/utils/core'); C.use(a.store.real(), 'zh');
  ['阿依古丽', 'Асқар', 'نۇرلان'].forEach((p, i) => a.A.saveGift(a.A.giftRec({ person: p, amount: String(1000 * (i + 1)), cur: 'CNY' }, 'in', toy), ''));
  a.A.saveUp({ person: '别克', type: 'sundet', date: '2026-12-20', amount: '500', cur: 'CNY' });
  assert.equal(a.sync.status().pending, 5);
  await a.sync.run();
  assert.equal(a.sync.status().pending, 0);
  assert.equal(Object.keys(H.CLOUD.DBS.records).length, 5);
  assert.ok(a.store.real().gifts.every((g) => g.mt > 0), 'mt stamped');
  console.log('A upload OK');

  // ---- 2. 换手机 B：同一个微信号打开，自动拉回 ----
  let b = await open('B');
  assert.equal(b.store.real().toys.length, 1); assert.equal(b.store.real().gifts.length, 3); assert.equal(b.store.real().ups.length, 1);
  assert.equal(names(b.store.real()), names(a.store.real()));
  assert.equal(b.sync.status().pending, 0, 'pulled records are not re-uploaded');
  console.log('new phone restore OK:', names(b.store.real()));

  // ---- 3. B 修改、删除 → A 同步后一致 ----
  const g0 = b.store.real().gifts.find((g) => g.person === 'Асқар');
  const g1 = b.store.real().gifts.find((g) => g.person === 'نۇرلان');
  C.use(b.store.real(), 'zh');
  b.A.saveGift(Object.assign({}, g0, { amount: 2500 }), g0.id);
  b.A.del('gift', g1.id);
  await b.sync.run();
  a = await open('A');
  assert.equal(names(a.store.real()), 'Асқар:2500,阿依古丽:1000');
  console.log('edit + delete propagate OK');

  // ---- 4. 两边同时改同一条：后改的为准 ----
  const id = g0.id;
  C.use(a.store.real(), 'zh'); a.A.saveGift(Object.assign({}, a.store.real().gifts.find((g) => g.id === id), { note: 'A改' }), id);
  await tick(5);
  b = await open('B'); // B 打开时先拉取（A 还没上传）
  C.use(b.store.real(), 'zh'); b.A.saveGift(Object.assign({}, b.store.real().gifts.find((g) => g.id === id), { note: 'B改' }), id);
  await b.sync.run();
  a = await open('A'); // A 上传旧改动会被云端拒绝，再拉回 B 的
  assert.equal(a.store.real().gifts.find((g) => g.id === id).note, 'B改');
  b = await open('B'); assert.equal(b.store.real().gifts.find((g) => g.id === id).note, 'B改');
  console.log('conflict: last edit wins OK');

  // ---- 5. 断网：照常保存，联网后补传 ----
  global.BOOK_DOWN = true;
  C.use(b.store.real(), 'zh'); b.A.saveUp({ person: '玛丽娅', type: 'wedding', date: '2027-01-05' });
  assert.equal(await b.sync.run(), false);
  assert.equal(b.sync.status().pending, 1); assert.ok(b.sync.status().err);
  global.BOOK_DOWN = false;
  b = await open('B'); // 重新打开 B：待上传列表还在
  assert.equal(b.sync.status().pending, 0);
  a = await open('A'); assert.equal(a.store.real().ups.length, 2);
  console.log('offline queue OK');

  // ---- 6. 删除后撤销：不会被同步删掉 ----
  const up = a.store.real().ups.find((u) => u.person === '玛丽娅');
  C.use(a.store.real(), 'zh'); a.A.del('up', up.id); a.store.applyUndo();
  await a.sync.run();
  b = await open('B'); assert.ok(b.store.real().ups.some((u) => u.id === up.id), 'undo survives sync');
  console.log('undo OK');

  // ---- 7. 用备份文件“覆盖”恢复：多出来的记录在别的手机上也删掉 ----
  const backup = { toys: [], gifts: [], ups: [{ id: 'bk1', ts: 1, person: '旧记录', type: 'other', date: '2025-01-01', done: false }] };
  C.use(b.store.real(), 'zh'); b.A.importBackup(backup, 'replace');
  await b.sync.run();
  a = await open('A');
  assert.equal(a.store.real().toys.length, 0); assert.equal(a.store.real().gifts.length, 0);
  assert.deepEqual(a.store.real().ups.map((u) => u.person), ['旧记录']);
  console.log('replace import propagates OK');

  // ---- 8. 大账本：分批上传、分页拉取 ----
  C.use(a.store.real(), 'zh');
  const t2 = a.A.saveToy({ type: 'wedding', date: '2026-08-08' });
  const real = a.store.real();
  for (let i = 0; i < 620; i++) real.gifts.push({ id: 'g' + i, ts: i, dir: 'in', toyId: t2, person: '客人' + i, kind: 'cash', amount: 100 + i, cur: 'CNY', date: '2026-08-08' });
  a.store.save();
  const realNow = Date.now; const fixed = realNow(); Date.now = () => fixed; // 所有批次落在同一毫秒：sv 大量重复
  await a.sync.run();
  Date.now = realNow;
  assert.equal(a.sync.status().pending, 0);
  delete devs.C; const c = await open('C');
  assert.equal(c.store.real().gifts.length, 620); assert.equal(c.store.real().toys.length, 1);
  console.log('620 gifts synced to a third phone OK');

  // ---- 9. 退款后：停止同步，本机数据保留 ----
  H.cloudPaid = false;
  C.use(c.store.real(), 'zh');
  assert.equal(await c.sync.run(), false);
  assert.equal(c.sync.status().err, 'unpaid');
  H.cloudPaid = true;

  // ---- 10. 删除全部数据（本机 + 云端），别的微信号不受影响 ----
  global.OPENID = 'oU2'; delete devs.X; const x = await open('X');
  C.use(x.store.real(), 'zh'); x.A.saveToy({ type: 'tusau' }); await x.sync.run();
  global.OPENID = 'oU1'; a = await open('A');
  await a.sync.wipe();
  assert.equal(a.store.real().gifts.length + a.store.real().toys.length + a.store.real().ups.length, 0);
  const left = Object.values(H.CLOUD.DBS.records);
  assert.ok(left.length === 1 && left[0].openid === 'oU2', 'only other user remains');
  console.log('wipe OK');

  // ---- 11. 备份页显示同步状态 ----
  const bk = H.load('backup');
  assert.ok(bk.data.sy && bk.data.sy.cls === 'ok', JSON.stringify(bk.data.sy));
  for (const L of ['zh', 'kkA', 'kkC']) { a.store.setLang(L); const p = H.load('backup'); assert.ok(p.data.T.syncNow && p.data.T.wipeAll && p.data.sy.text); console.log(' ', L, p.data.sy.text.replace(/[⁦-⁩]/g, ''), '|', p.data.T.syncNow); }
  console.log('SYNC ALL OK');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
