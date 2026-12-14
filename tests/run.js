const H=require('./harness');const assert=require('assert');
const {load,ev,tick,log}=H;
const strip=s=>String(s).replace(/[⁦-⁩]/g,'');
(async()=>{
 const store=require(H.ROOT+'/utils/store');
 require(H.ROOT+'/app.js');H.defs.app.onLaunch();await tick();
 // ---------- 预览模式 ----------
 assert.equal(store.paid(),false);
 for(const L of ['zh','kkA','kkC']){
  store.setLang(L);const p=load('index');
  assert.ok(p.data.tiles.length===3,'tiles');assert.ok(p.data.ups.length===2);assert.ok(p.data.owe&&p.data.owe.big);
  console.log(L,'home:',strip(p.data.owe.big),'|',strip(p.data.owe.amt),'| dir',p.data.dir,'| cls',p.data.pageCls);
  const t=load('toy',{id:'demo-toy'});
  console.log('  toy rows:',t.data.rows.map(r=>strip((r.t1||'')+' '+r.amt+' ['+(r.st&&r.st.text)+']')).join(' ; '));
  const pp=load('people');console.log('  people:',pp.data.list.map(x=>strip(x.name+':'+x.badge.text+(x.detail?' '+x.detail:''))).join(' ; '));
  const st=load('stats');assert.ok(st.data.years.length>=1);
 }
 store.setLang('zh');
 // 预览模式：守卫
 log.length=0;const idx=load('index');idx.go(ev({url:'/pages/up-form/up-form',guard:'1'}));
 assert.deepEqual(log.find(x=>x[0]==='navigateTo'),['navigateTo','/pages/unlock/unlock']);
 log.length=0;load('gift-form',{dir:'out'});assert.ok(log.some(x=>x[0]==='redirectTo'&&x[1]==='/pages/unlock/unlock'),'form guarded');
 log.length=0;const tp=load('toy',{id:'demo-toy'});tp.addIn();assert.ok(log.some(x=>x[1]==='/pages/unlock/unlock'));
 const A=require(H.ROOT+'/utils/actions');log.length=0;assert.equal(A.saveToy({type:'wedding'}),null);assert.equal(store.real().toys.length,0,'no write in preview');
 const bk=load('backup');log.length=0;bk.expFile();assert.ok(log.some(x=>x[1]==='/pages/unlock/unlock'));
 console.log('preview guards OK');
 // ---------- 解锁：虚拟支付 ----------
 // iOS 旧版微信：提示更新，不发起
 H.setPlatform('ios');global.WXVER='8.0.50';let u=load('unlock');log.length=0;u.pay();await tick(20);
 assert.ok(log.some(x=>x[0]==='modal'),'ios update prompt');assert.ok(!log.some(x=>x[0]==='requestVirtualPayment'));
 // 取消付款：不解锁、不弹提示、按钮恢复可点
 global.WXVER='8.0.70';global.PAY_CANCEL=true;u=load('unlock');log.length=0;u.pay();await tick(50);
 assert.ok(log.some(x=>x[0]==='requestVirtualPayment'));assert.ok(!store.paid());assert.ok(!log.some(x=>x[0]==='toast'),'cancel shows no toast');assert.ok(!u.data.busy,'button usable again');
 // 兑换码错误
 u.doRedeem();u.redeemIn(H.ev({},{value:'WRONG'}));u.doRedeem();await tick(10);assert.ok(!store.paid());
 // iOS 新版微信正常付款
 global.PAY_CANCEL=false;u=load('unlock');console.log('unlock label:',u.data.payLabel,'|',u.data.priceLine);
 log.length=0;u.pay();await tick(1000);
 const rv=log.find(x=>x[0]==='requestVirtualPayment');assert.equal(rv[1],'short_series_goods');assert.equal(rv[2],'{"offerId":"1"}','signData passed verbatim');
 assert.ok(log.some(x=>x[0]==='create'&&x[1]==='CODE1'),'login code sent');
 assert.ok(store.paid(),'paid after pay');assert.ok(log.some(x=>x[0]==='reLaunch'));
 H.setPlatform('android');
 console.log('virtual pay flow OK; cloud calls:',H.payCalls.join(','));
 // ---------- 已付费：真实记账 ----------
 log.length=0;let tf=load('toy-form');assert.ok(!log.some(x=>x[0]==='redirectTo'));
 tf.pick(ev({k:'type',v:'wedding'}));tf.inp(ev({k:'place'},{value:'伊宁'}));tf.submit();
 const toyId=store.real().toys[0].id;assert.ok(log.some(x=>x[0]==='redirectTo'&&x[1].includes(toyId)));
 let gf=load('gift-form',{dir:'in',toy:toyId});
 gf.inp(ev({k:'person'},{value:'Асқар'}));assert.equal(gf.data.alt,'اسقار');
 gf.qa(ev({n:500}));gf.pick(ev({k:'cur',v:'CNY'}));gf.submit(ev({next:'1'}));await tick(5);
 assert.equal(gf.data.f.person,'');assert.equal(store.real().gifts.length,1);
 gf.inp(ev({k:'person'},{value:'اسقار'}));gf.inp(ev({k:'amount'},{value:'100'}));log.length=0;gf.submit(ev({next:'0'}));await tick(5);
 assert.ok(log.some(x=>x[0]==='modal'&&strip(x[1]).includes('Асқар')),'dup ask cross-script');
 console.log('dup modal buttons:',log.find(x=>x[0]==='modal').slice(2));
 gf=load('gift-form',{dir:'in',toy:toyId});gf.inp(ev({k:'person'},{value:'Гүлнар'}));gf.pick(ev({k:'kind',v:'livestock'}));gf.pick(ev({k:'animal',v:'horse'}));gf.step(ev({d:'1'}));gf.submit(ev({next:'0'}));await tick(5);
 // 送礼：建议回礼自动填金额
 let og=load('gift-form',{dir:'out'});og.inp(ev({k:'person'},{value:'асқар'}));
 console.log('sug:',strip(og.data.sug.head+og.data.sug.val),'| amount auto =',og.data.f.amount,og.data.f.cur);
 assert.equal(og.data.f.amount,'100');// 最近一笔
 og.inp(ev({k:'amount'},{value:'600'}));og.pick(ev({k:'type',v:'sundet'}));og.submit(ev({next:'0'}));await tick(5);
 let pe=load('people');console.log('people now:',pe.data.list.map(x=>strip(x.name+':'+x.badge.text+' '+x.detail)).join(' ; '));
 const ask=pe.data.list.find(x=>x.k===require(H.ROOT+'/utils/core').nameKey('Асқар'));assert.equal(ask.badge.cls,'ok');
 pe.search(ev({},{value:'gulnar'}));assert.equal(pe.data.list.length,1);pe.search(ev({},{value:'گۇل'}));assert.equal(pe.data.list.length,1);
 let tv=load('toy',{id:toyId});console.log('toy prog:',tv.data.prog.text,tv.data.rows.map(r=>r.done).join(','));
 // 删除 + 撤销
 const gid=store.real().gifts.find(g=>g.kind==='livestock').id;gf=load('gift-form',{id:gid});gf.del();await tick(5);
 assert.equal(store.real().gifts.length,3);tv=load('toy',{id:toyId});assert.ok(tv.data.undo);tv.doUndo();assert.equal(store.real().gifts.length,4);
 console.log('delete+undo OK');
 // 要参加的托依 → 已参加
 let uf=load('up-form',{name:'Гүлнар'});uf.pick(ev({k:'type',v:'tusau'}));uf.submit();
 const upId=store.real().ups[0].id;uf=load('up-form',{id:upId});uf.attend();
 let ag=load('gift-form',{dir:'out',up:upId});console.log('attend prefill:',ag.data.f.person,ag.data.f.type,ag.data.f.rel);
 ag.inp(ev({k:'amount'},{value:'300'}));ag.submit(ev({next:'0'}));await tick(5);assert.ok(store.real().ups[0].done);
 // 备份导出 / 导入合并
 const b2=load('backup');log.length=0;b2.expFile();assert.ok(log.some(x=>x[0]==='shareFile'));assert.equal(store.real().settings.lastBackup.length,10);
 const before=JSON.stringify(store.real().gifts);b2.impFile();await tick(5);assert.equal(JSON.stringify(store.real().gifts),before,'merge no dup');
 // 持久化：重新读取
 H.clearCache();const s2=require(H.ROOT+'/utils/store');s2.init();assert.equal(s2.real().gifts.length,store.real().gifts.length);assert.ok(s2.paid());
 console.log('persist OK, chunks:',H.storage['td-db-n']);
 // 三语全部页面加载无异常
 for(const L of ['zh','kkA','kkC']){s2.setLang(L);for(const pg of ['index','toys','given','people','stats','backup','unlock'])load(pg);load('toy',{id:toyId});load('person',{k:require(H.ROOT+'/utils/core').nameKey('Асқар')});load('gift-form',{dir:'out'});load('toy-form',{id:toyId});load('up-form',{id:upId});}
 // 弹窗按钮文字长度
 console.log('ALL OK');
})().catch(e=>{console.error('FAIL',e);process.exit(1)});
