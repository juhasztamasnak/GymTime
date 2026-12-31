const CACHE="gymtime-v1.0.0-dashboard-reminders10";
const ASSETS=["./","./index.html","./styles.css","./gym.jpg","./app.js","./model.js","./cloud.js","./cloud-ui.js","./cloud-config.js","./schedule.js","./history.js","./push.js","./push-ui.js","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png"];
const scope=new URL(self.registration.scope);
const assetUrls=new Set(ASSETS.map(path=>new URL(path,scope).href));
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([...assetUrls].map(url=>new Request(url,{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("gymtime-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  const navigation=event.request.mode==="navigate"&&url.origin===scope.origin&&(url.pathname===scope.pathname||url.pathname===new URL("index.html",scope).pathname);
  // Only serve the application shell. Never store external Supabase requests,
  // auth callback URLs or arbitrary same-origin resources in the offline cache.
  if(!assetUrls.has(url.href)&&!navigation)return;
  const key=navigation?new URL("index.html",scope).href:url.href;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    try{
      const response=await fetch(event.request,{cache:"no-cache"});
      if(response.ok&&!url.search)await cache.put(key,response.clone()).catch(()=>{});
      return response;
    }catch{return await cache.match(key)||Response.error();}
  })());
});



self.addEventListener("push",event=>{
  let data={};try{data=event.data?.json()||{};}catch{}
  const title=typeof data.title==="string"?data.title.slice(0,100):"GymTime";
  const body=typeof data.body==="string"?data.body.slice(0,300):"Új értesítés érkezett.";
  const tag=typeof data.tag==="string"?data.tag.slice(0,100):"gymtime";
  event.waitUntil(self.registration.showNotification(title,{body,tag,icon:new URL("icons/icon-192.png",scope).href,renotify:false}));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const existing=windows.find(client=>{const url=new URL(client.url);return url.origin===scope.origin&&(url.pathname===scope.pathname||url.pathname===new URL("index.html",scope).pathname);});
    if(existing)return existing.focus();
    return self.clients.openWindow(scope.href);
  })());
});
