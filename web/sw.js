// 托依礼金簿 · Той дәптері · توي داپتەرى — 离线缓存
// 所有文件（含字体）都在本站，不依赖任何外部服务器
const C='toy-daptari-v5';
const FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png',
  './fonts/NotoNaskhArabic.woff2','./fonts/PlayfairDisplay.woff2'];

self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return;
  // 先用缓存（秒开、离线可用），同时后台更新
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(hit=>{
    const net=fetch(e.request).then(r=>{if(r&&r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp))}return r}).catch(()=>hit||caches.match('./index.html'));
    return hit||net;
  }));
});
