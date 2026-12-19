import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";

const root=new URL("../",import.meta.url);
const scope="https://example.github.io/GymTime/";
async function worker(){
  const listeners={},stored=new Map(),deleted=[],fetched=[];
  let online=true,installed=[];
  const cache={
    async addAll(requests){installed=requests;for(const req of requests)stored.set(req.url,new Response(req.url));},
    async put(key,value){stored.set(key,value);},
    async match(key){return stored.get(key)?.clone();}
  };
  runInNewContext(await readFile(new URL("sw.js",root),"utf8"),{
    self:{registration:{scope},addEventListener:(name,fn)=>listeners[name]=fn,skipWaiting:()=>{},clients:{claim:()=>{}}},
    caches:{open:async()=>cache,keys:async()=>["gymtime-sprint3-v4","unrelated"],delete:async key=>deleted.push(key)},
    URL,Request,Response,fetch:async req=>{fetched.push(req.url);if(!online)throw Error("offline");return new Response("network");}
  });
  return {stored,deleted,fetched,get installed(){return installed;},offline(){online=false;},
    async lifecycle(name){let promise;listeners[name]({waitUntil:value=>promise=value});await promise;},
    async request(path,mode="cors",method="GET"){let result;listeners.fetch({request:{url:new URL(path,scope).href,method,mode},respondWith:value=>result=value});return result;}};
}
test("Manifest and shell use relative paths and existing icons",async()=>{
  const manifest=JSON.parse(await readFile(new URL("manifest.webmanifest",root),"utf8"));
  assert.equal(manifest.start_url,"./");assert.equal(manifest.scope,"./");assert.equal(manifest.id,"./");assert.equal(manifest.display,"standalone");
  const w=await worker();await w.lifecycle("install");
  const paths=w.installed.map(req=>req.url.slice(scope.length));
  for(const path of paths){assert.ok(path===""||(await readFile(new URL(path,root))).length>0);}
  for(const icon of manifest.icons){assert.ok(paths.includes(icon.src.slice(2)));const png=await readFile(new URL(icon.src,root));const [width,height]=icon.sizes.split("x").map(Number);assert.equal(png.readUInt32BE(16),width);assert.equal(png.readUInt32BE(20),height);}
  assert.ok(w.installed.every(req=>req.cache==="reload"));
  await w.lifecycle("activate");assert.deepEqual(w.deleted,["gymtime-sprint3-v4"]);
});
test("Hosted subpath works offline and auth URLs are not cached",async()=>{
  const w=await worker();await w.lifecycle("install");
  assert.equal(await (await w.request("./","navigate")).text(),"network");
  assert.equal(await (await w.request("./?code=private","navigate")).text(),"network");
  assert.ok(!w.stored.has(scope+"?code=private"));
  assert.equal(await w.request("https://example.supabase.co/rest/v1/rpc/gym_schedule","cors","POST"),undefined);
  assert.equal(await w.request("https://example.supabase.co/auth/v1/user"),undefined);
  assert.equal(await w.request("/another-app/","navigate"),undefined);
  assert.equal(await w.request("./tests/cloud.test.js"),undefined);
  w.offline();assert.equal(await (await w.request("./","navigate")).text(),"network");
  assert.equal(await (await w.request("./app.js")).text(),scope+"app.js");
});
test("Windows start.cmd server serves every asset required by the PWA shell",async()=>{
  const w=await worker();await w.lifecycle("install");
  const server=await readFile(new URL("server-windows.ps1",root),"utf8");
  const routes=new Set([...server.matchAll(/^\s*'(\/[^']*)'\s*=\s*'[^']+'/gm)].map(m=>m[1]));
  for(const req of w.installed)assert.ok(routes.has("/"+req.url.slice(scope.length)),`Missing Windows server route: ${req.url}`);
  assert.ok(routes.has("/sw.js"));
});
