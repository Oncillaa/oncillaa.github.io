'use strict';
// Explicit offline opt-in. The cache holds only this app's static shell, never imported images or PNG exports.
const root=new URL(self.registration.scope);
const prefix='frameproof / '+root.href+' / ';
const name=prefix+'v2-night-lab';
const index=new URL('index.html',root).href;
const urls=new Set(['index.html','style.css','assets/rainline-hero.jpg','assets/rainline-loop.webp','app.mjs','core.mjs','preflight.mjs','renderer.mjs','demo.mjs','i18n.mjs',
  'manifest.webmanifest','assets/icon.svg','assets/install-192.png','assets/install-512.png'].map(p=>new URL(p,root).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(name);
  try{await cache.addAll([...urls].map(url=>new Request(url,{cache:'reload',credentials:'omit',redirect:'error'})));}
  catch(error){await caches.delete(name);throw error;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==name)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request,u=new URL(request.url);
  if(request.method!=='GET'||u.origin!==root.origin)return;
  const entry=request.mode==='navigate'&&(u.pathname===root.pathname||u.pathname===new URL(index).pathname);
  const key=entry?index:request.url;
  if(!urls.has(key))return;
  event.respondWith((async()=>{
    try{const cache=await caches.open(name);const hit=await cache.match(key);if(hit)return hit;}catch{}
    return fetch(request);
  })());
});
