const CACHE="gymtime-sprint3-v3";
const ASSETS=["./","./index.html","./styles.css","./app.js","./model.js","./cloud.js","./cloud-ui.js","./cloud-config.js","./schedule.js","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("gymtime-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
  event.respondWith(fetch(event.request).then(response=>{
    const url=new URL(event.request.url);
    if(response.ok && (event.request.mode==="navigate" || ASSETS.some(path=>new URL(path,self.registration.scope).href===url.href))){
      const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(event.request,copy)).catch(()=>{}));
    }
    return response;
  }).catch(async()=>await caches.match(event.request)||(event.request.mode==="navigate"?await caches.match("./index.html"):Response.error())));
});



