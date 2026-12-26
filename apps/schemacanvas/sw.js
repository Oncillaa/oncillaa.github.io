// Optional, explicit offline mode. Only precache this app's known static files.
const base = self.registration.scope;
const prefix='schemacanvas-static:'+base+':', cacheName=prefix+'1.0.0-2-night-lab';
const paths=['','index.html','src/app.mjs','src/strings.mjs','src/model.mjs','src/demo.mjs','src/style.css','assets/rainline-hero.jpg','assets/rainline-loop.webp','docs/mark.svg'];
const urls=paths.map(p=>new URL(p,base).href), allow=new Set(urls);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);await cache.addAll(urls.map(url=>new Request(url,{cache:'reload',credentials:'omit',redirect:'error'})));await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET'||!allow.has(req.url))return;
 event.respondWith((async()=>{const cache=await caches.open(cacheName);return (await cache.match(req.url))??fetch(req);})());
});
