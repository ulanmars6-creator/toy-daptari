/* 测试用的假云数据库 + 假 wx-server-sdk（只实现本项目用到的接口） */
const Module = require('module');

function matches(v, q) {
  return Object.keys(q).every((k) => {
    const c = q[k], x = k === '_id' ? v._id : v[k];
    if (c && c.$in) return c.$in.indexOf(x) >= 0;
    if (c && c.$gt !== undefined) return x > c.$gt;
    if (c && c.$gte !== undefined) return x >= c.$gte;
    return x === c;
  });
}
function makeDB() {
  const DBS = {};
  const rows = (n) => Object.entries(DBS[n] || {}).map(([k, v]) => Object.assign({ _id: k }, v));
  function query(n, q, opt) {
    const self = {
      orderBy: (f, dir) => query(n, q, Object.assign({}, opt, { order: [f, dir] })),
      limit: (m) => query(n, q, Object.assign({}, opt, { limit: m })),
      field: () => self,
      get: async () => {
        let r = rows(n).filter((v) => matches(v, q));
        if (opt.order) { const [f, d] = opt.order; r.sort((a, b) => (a[f] > b[f] ? 1 : a[f] < b[f] ? -1 : 0) * (d === 'desc' ? -1 : 1)); }
        return { data: r.slice(0, Math.min(opt.limit || 100, 1000)) };
      },
      remove: async () => {
        const r = rows(n).filter((v) => matches(v, q)).slice(0, 1000);
        r.forEach((v) => { delete DBS[n][v._id]; });
        return { stats: { removed: r.length } };
      }
    };
    return self;
  }
  function col(n) {
    DBS[n] = DBS[n] || {};
    const c = DBS[n];
    return {
      doc: (id) => ({
        get: async () => { if (!c[id]) throw new Error('not found'); return { data: Object.assign({ _id: id }, JSON.parse(JSON.stringify(c[id]))) }; },
        set: async ({ data }) => { c[id] = JSON.parse(JSON.stringify(data)); },
        update: async ({ data }) => { if (!c[id]) throw new Error('not found'); Object.assign(c[id], data); }
      }),
      add: async ({ data }) => { c[data._id] = Object.assign({}, data); },
      where: (q) => query(n, q, {})
    };
  }
  const command = { in: (a) => ({ $in: a }), gt: (x) => ({ $gt: x }), gte: (x) => ({ $gte: x }) };
  const createCollection = async (n) => { if (DBS[n]) throw new Error('collection already exists'); DBS[n] = {}; };
  return { DBS, database: () => ({ collection: col, serverDate: () => new Date(), command, createCollection }) };
}

/** 让 require('wx-server-sdk') 返回假 SDK；ctx() 返回当前调用者 */
function installSdk(fake, ctx) {
  const sdk = { DYNAMIC_CURRENT_ENV: 'x', init() {}, getWXContext: ctx, database: fake.database };
  const orig = Module._load;
  Module._load = function (req) { if (req === 'wx-server-sdk') return sdk; return orig.apply(this, arguments); };
  return sdk;
}
module.exports = { makeDB, installSdk };
