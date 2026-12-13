const path=require('path');
const ROOT=require('path').resolve(__dirname,'../miniprogram');
const F=require('./fakedb');const CLOUD=F.makeDB();F.installSdk(CLOUD,()=>({OPENID:global.OPENID||'oDEV',APPID:'wxAPP'}));
let bookMain=null;const bookCalls=[];
function book(data){bookCalls.push(data.action);if(global.BOOK_DOWN)return Promise.reject(new Error('network'));
 bookMain=bookMain||require(path.resolve(__dirname,'../cloudfunctions/book/index.js')).main;
 CLOUD.DBS.users=CLOUD.DBS.users||{};CLOUD.DBS.users[global.OPENID||'oDEV']={paid:cloudPaid};
 return bookMain(JSON.parse(JSON.stringify(data))).then(r=>({result:r}))}
const log=[];let storage={};let platform='android';let cloudPaid=false;let payCalls=[];
function mkWx(){return{
 env:{USER_DATA_PATH:require('os').tmpdir()+'/td-ud'},
 getStorageSync:k=>storage[k]!==undefined?JSON.parse(storage[k]):'',
 setStorageSync:(k,v)=>{const s=JSON.stringify(v);if(s.length>1e6)throw new Error('too big '+k);storage[k]=s},
 removeStorageSync:k=>{delete storage[k]},
 getAppBaseInfo:()=>({language:'zh_CN'}),getSystemInfoSync:()=>({language:'zh_CN',platform,version:global.WXVER||'8.0.70',SDKVersion:'3.4.0'}),getDeviceInfo:()=>({platform}),canIUse:()=>true,login:o=>o.success({code:'CODE1'}),
 navigateTo:o=>log.push(['navigateTo',o.url]),redirectTo:o=>log.push(['redirectTo',o.url]),navigateBack:o=>log.push(['navigateBack',o&&o.delta||1]),reLaunch:o=>log.push(['reLaunch',o.url]),
 setNavigationBarTitle:o=>log.push(['title',o.title]),showToast:o=>log.push(['toast',o.title]),showLoading(){},hideLoading(){},
 showModal:o=>{log.push(['modal',o.content,o.confirmText,o.cancelText]);setTimeout(()=>o.success&&o.success({confirm:true}))},
 showActionSheet:o=>{log.push(['sheet',o.itemList,o.alertText]);setTimeout(()=>o.success({tapIndex:global.SHEET_IDX||0}))},
 setClipboardData:o=>{global.CLIP=o.data;o.success&&o.success()},
 loadFontFace:o=>{o.success&&o.success()},
 getFileSystemManager:()=>require('fs')&&{writeFileSync:(p,d)=>{require('fs').mkdirSync(path.dirname(p),{recursive:true});require('fs').writeFileSync(p,d)},readFileSync:(p,e)=>require('fs').readFileSync(p,e)},
 shareFileMessage:o=>{log.push(['shareFile',o.fileName]);global.SHARED=o.filePath;o.success&&o.success()},
 chooseMessageFile:o=>o.success({tempFiles:[{path:global.SHARED}]}),
 requestVirtualPayment:o=>{log.push(['requestVirtualPayment',o.mode,o.signData]);if(global.PAY_CANCEL){setTimeout(()=>o.fail({errCode:-2,errMsg:'requestVirtualPayment:fail cancel'}));return}cloudPaid=true;setTimeout(()=>o.success({}))},
 cloud:{init(){},callFunction:({name,data})=>{if(name==='book')return book(data);payCalls.push(data.action);
   if(data.action==='status')return Promise.resolve({result:{paid:cloudPaid}});
   if(data.action==='create'){log.push(['create',data.code]);return Promise.resolve({result:{mode:'short_series_goods',signData:'{"offerId":"1"}',paySig:'p',signature:'s',outTradeNo:'TD1'}})}
   if(data.action==='redeem'){const ok=data.code==='GIFT2026';if(ok)cloudPaid=true;return Promise.resolve({result:{paid:ok}})}}},
 createSelectorQuery:()=>({in(){return this},select(){return this},fields(){return this},exec(cb){cb([null])}}),
}}
global.wx=mkWx();
let defs={};global.Page=o=>{defs.last=o};global.Component=()=>{};global.App=o=>{defs.app=o};global.getCurrentPages=()=>[];
function clearCache(){for(const k of Object.keys(require.cache))if(k.startsWith(ROOT))delete require.cache[k]}
function setPath(obj,p,v){const ks=p.split('.');let o=obj;for(let i=0;i<ks.length-1;i++){o[ks[i]]=o[ks[i]]&&typeof o[ks[i]]==='object'?Object.assign(Array.isArray(o[ks[i]])?[]:{},o[ks[i]]):{};o=o[ks[i]]}o[ks[ks.length-1]]=v}
function load(page,q={}){
 delete require.cache[path.join(ROOT,'pages',page,page+'.js')];
 require(path.join(ROOT,'pages',page,page+'.js'));const d=defs.last;
 const inst=Object.assign({},d,{data:JSON.parse(JSON.stringify(d.data||{})),setData(o){for(const k in o)setPath(this.data,k,o[k])}});
 inst.onLoad&&inst.onLoad(q);inst.onShow&&inst.onShow();return inst}
const ev=(ds={},detail={})=>({currentTarget:{dataset:ds},detail});
const tick=(ms=0)=>new Promise(r=>setTimeout(r,ms));
module.exports={ROOT,log,load,ev,tick,clearCache,get storage(){return storage},reset(){storage={};log.length=0;cloudPaid=false;payCalls.length=0},setPlatform(p){platform=p},get cloudPaid(){return cloudPaid},set cloudPaid(v){cloudPaid=v},payCalls,defs,CLOUD,bookCalls,useStorage(o){const old=storage;storage=o;return old}};
