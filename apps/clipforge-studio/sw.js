/* ClipForge offline shell. Only immutable known static GET resources in this app's own directory.
   Private tracks and user-selected videos have no network requests and are never cached. */
const root=new URL(self.registration.scope);
const prefix='clipforge-static:'+root.pathname+':';
const cacheName=prefix+'1.0.2-night-lab';
const paths=['index.html','style.css','assets/rainline-hero.jpg','assets/rainline-loop.webp','src/app.mjs','src/core.mjs','src/i18n.mjs','assets/favicon.svg','assets/icons.svg','assets/night-shift.svg'];
const urls=paths.map(p=>new URL(p,root).href);
const permitted=new Set(urls);
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  try{
   const req=urls.map(url=>new Request(url,{cache:'reload',credentials:'omit',redirect:'error'}));
   await cache.addAll(req);
  }catch(e){await caches.delete(cacheName);throw e;}
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name);
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==root.origin)return;
 // Only intercept the directory entry/navigation and exact known app resources.
 const isEntry=req.mode==='navigate'&&(u.pathname===root.pathname||u.pathname===new URL('index.html',root).pathname);
 const asset=new URL(u.origin+u.pathname).href;
 if(!isEntry && (!permitted.has(asset)||u.search))return;
 const key=isEntry?new URL('index.html',root).href:asset;
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName);const hit=await cache.match(key);
  return hit || fetch(req);
 })());
});
