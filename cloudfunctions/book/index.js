/* 账本云端同步（只对已付费用户开放）
 * 每条记录（托依 / 礼单 / 要参加的托依）在 records 集合里单独存一条，所以账本再大也不会超出单次请求或单条记录的大小限制。
 *   _id  = openid + '_' + 类别 + '_' + 记录 ID
 *   k    类别：toys / gifts / ups
 *   mt   记录在手机上最后修改的时间（毫秒），同一条记录以 mt 大的为准
 *   del  true 表示已删除（保留一条“删除标记”，别的手机同步时也会删掉）
 *   sv   服务器写入序号，用来增量拉取
 * action 'push'  { recs: [{ k, id, mt, del, d }] }   上传本机改动（每次最多 20 条：免费套餐云函数最长只能跑 3 秒）
 * action 'pull'  { since, skip }                     拉取 sv >= since 的记录，跳过 skip 里已经拿到的（每次最多 200 条，more=true 时继续拉）
 *                 两批上传可能落在同一毫秒、sv 相同，所以分页时用 since + skip 接着拉，不会在页边界漏掉
 * action 'wipe'                                      删除自己在云端的全部记录
 * records 集合要在控制台手动建，权限选“所有用户不可读写”（不要让代码自动建：新集合的默认权限可能是“所有用户可读”）。 */
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
const recs = db.collection('records');

const KINDS = ['toys', 'gifts', 'ups'];
const PUSH_MAX = 20, PULL_MAX = 200, REC_MAX = 20000; // 单条记录最多 2 万字符

async function isPaid(openid) {
  try { return !!(await db.collection('users').doc(openid).get()).data.paid; } catch (e) { return false; }
}
/** 服务器写入序号：毫秒 × 1000 + 批内序号，同一批里各条不重复 */
function svBase() { return Date.now() * 1000; }

function clean(r) {
  if (!r || KINDS.indexOf(r.k) < 0) return null;
  const id = String(r.id || '');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  const mt = Number(r.mt);
  if (!isFinite(mt) || mt <= 0) return null;
  if (r.del) return { k: r.k, id, mt, del: true };
  if (!r.d || typeof r.d !== 'object' || Array.isArray(r.d)) return null;
  const d = Object.assign({}, r.d, { id });
  if (JSON.stringify(d).length > REC_MAX) return null;
  return { k: r.k, id, mt, del: false, d };
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) return { error: 'no openid' };
  if (!(await isPaid(OPENID))) return { error: 'unpaid' };
  const key = (r) => OPENID + '_' + r.k + '_' + r.id;

  if (event.action === 'push') {
    const list = (Array.isArray(event.recs) ? event.recs : []).slice(0, PUSH_MAX).map(clean).filter(Boolean);
    if (!list.length) return { ok: true, n: 0 };
    const ids = list.map(key);
    const old = await recs.where({ _id: _.in(ids) }).field({ mt: true }).limit(PUSH_MAX).get();
    const mtOf = {}; old.data.forEach((o) => { mtOf[o._id] = o.mt; });
    const base = svBase();
    let n = 0;
    await Promise.all(list.map((r, i) => {
      const id = key(r);
      if (mtOf[id] !== undefined && mtOf[id] > r.mt) return null; // 云端那份更新，保留云端
      n++;
      return recs.doc(id).set({ data: { openid: OPENID, k: r.k, id: r.id, mt: r.mt, del: r.del, d: r.del ? null : r.d, sv: base + i } });
    }));
    return { ok: true, n };
  }

  if (event.action === 'pull') {
    const since = Number(event.since) || 0;
    const skip = (Array.isArray(event.skip) ? event.skip : []).slice(0, 800).map(String);
    const lim = Math.min(1000, PULL_MAX + skip.length);
    const r = await recs.where({ openid: OPENID, sv: _.gte(since) }).orderBy('sv', 'asc').limit(lim)
      .field({ k: true, id: true, mt: true, del: true, d: true, sv: true }).get();
    const list = r.data.filter((o) => skip.indexOf(o.k + ':' + o.id) < 0).slice(0, PULL_MAX)
      .map((o) => ({ k: o.k, id: o.id, mt: o.mt, del: !!o.del, d: o.d || null, sv: o.sv }));
    const next = list.length ? list[list.length - 1].sv : since;
    /* 下一页从 next 开始，跳过已经拿到的、sv 等于 next 的记录 */
    const nextSkip = list.filter((o) => o.sv === next).map((o) => o.k + ':' + o.id).concat(next === since ? skip : []);
    return { recs: list, next, skip: nextSkip, more: r.data.length === lim };
  }

  if (event.action === 'wipe') {
    let removed = 0;
    for (let i = 0; i < 100; i++) {
      const r = await recs.where({ openid: OPENID }).remove();
      const n = (r && r.stats && r.stats.removed) || 0;
      removed += n;
      if (!n) break;
    }
    return { ok: true, removed };
  }

  return { error: 'unknown action' };
};
