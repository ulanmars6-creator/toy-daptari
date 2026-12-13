const fs=require('fs'),path=require('path');const {Parser}=require('htmlparser2');
const ROOT=require('path').resolve(__dirname,'../miniprogram');const LANGS=require(ROOT+'/utils/lang');
global.wx={getStorageSync:()=>'',setStorageSync(){},removeStorageSync(){}};
let defs;global.Page=o=>defs=o;global.Component=o=>defs=o;
const FM=Object.keys(require(ROOT+'/utils/form').methods);
const BASE=['go','onLang','doUndo','noop','refresh'];
let bad=0;const err=m=>{bad++;console.log('✗',m)};
const tmpl=fs.readFileSync(ROOT+'/templates/rows.wxml','utf8')+fs.readFileSync(ROOT+'/templates/form.wxml','utf8');
function check(file,methods){
 const src=fs.readFileSync(file,'utf8');const stack=[];
 const VOID=new Set(['image','input','import','template','include']);
 const p=new Parser({onopentag(n,a){stack.push(n);
   for(const[k,v]of Object.entries(a)){if(/^(bind|catch)(:)?\w+/.test(k)&&!/\{\{/.test(v)){if(methods&&!methods.includes(v))err(`${path.basename(file)}: handler ${v} missing`)}}},
  onclosetag(n){const top=stack.pop();if(top!==n)err(`${path.basename(file)}: close ${n} but open ${top}`)}},{xmlMode:true,recognizeSelfClosing:true});
 p.write(src);p.end();if(stack.length)err(`${path.basename(file)}: unclosed ${stack}`);
 for(const m of src.matchAll(/T\.(\w+)/g))for(const L in LANGS)if(typeof LANGS[L][m[1]]!=='string')err(`${path.basename(file)}: T.${m[1]} not a string in ${L}`);
 for(const m of src.matchAll(/is="(\w+)"/g))if(!tmpl.includes(`name="${m[1]}"`))err(`template ${m[1]} missing`);
 for(const m of src.matchAll(/src="(\/images\/[^"{]+)"/g))if(!fs.existsSync(ROOT+m[1]))err(`missing ${m[1]}`);
}
const pages=JSON.parse(fs.readFileSync(ROOT+'/app.json')).pages;
for(const pg of pages){require(ROOT+'/'+pg+'.js');const ms=Object.keys(defs).concat(BASE,FM);
 const wx=ROOT+'/'+pg+'.wxml';check(wx,ms);
 // template handlers used by this page
 const s=fs.readFileSync(wx,'utf8');if(s.includes('rows.wxml'))for(const h of ['go','doUndo'])if(!ms.includes(h))err(pg+' lacks '+h);
 if(s.includes('form.wxml'))for(const h of ['inp','pick','useAlt','pickName','date','qa'])if(!ms.includes(h))err(pg+' lacks '+h);
}
check(ROOT+'/templates/rows.wxml');check(ROOT+'/templates/form.wxml');
require(ROOT+'/components/lang-bar/lang-bar.js');check(ROOT+'/components/lang-bar/lang-bar.wxml',Object.keys(defs.methods));
for(const m of fs.readFileSync(ROOT+'/app.wxss','utf8').matchAll(/url\(/g))err('wxss url() local image');
// JSON 文件可解析
for(const f of require('child_process').execSync(`find ${ROOT} -name '*.json'`).toString().trim().split('\n'))try{JSON.parse(fs.readFileSync(f))}catch(e){err('json '+f)}
// 包大小
const size=+require('child_process').execSync(`du -sb ${ROOT} | cut -f1`).toString().trim();console.log('package bytes',size);
// 不用可选链（旧基础库兼容）
for(const f of require('child_process').execSync(`find ${ROOT} -name '*.js'`).toString().trim().split('\n')){const s=fs.readFileSync(f,'utf8');if(/\?\.[a-zA-Z(\[]|\?\?/.test(s.replace(/'[^'\n]*'/g,'')))err('optional chaining in '+f)}
console.log(bad?bad+' problems':'static OK');
