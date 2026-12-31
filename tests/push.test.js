import test from "node:test";
import assert from "node:assert/strict";
import {vapidBytes,subscriptionArgs,preferenceArgs} from "../push.js";
import {notificationPayload,allowedEndpoint,classifyPushError} from "../supabase/functions/gym-push/delivery.mjs";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";

test("VAPID key and subscription are encoded for the narrow RPC",()=>{
  const key=Buffer.alloc(65,4).toString("base64url");
  assert.equal(vapidBytes(key).length,65);
  assert.throws(()=>vapidBytes("not-a-key"));
  const data={endpoint:"https://fcm.googleapis.com/fcm/send/test",keys:{p256dh:"p",auth:"a"}};
  assert.deepEqual(subscriptionArgs({toJSON:()=>data}),{p_endpoint:data.endpoint,p_p256dh:"p",p_auth:"a"});
  assert.deepEqual(preferenceArgs(data.endpoint,{confirmed:true,cancelled:false,reminder:"30",weekly:true}),{p_endpoint:data.endpoint,p_confirmed:true,p_cancelled:false,p_reminder:30,p_weekly:true});
  assert.throws(()=>preferenceArgs(data.endpoint,{reminder:5}));
});
test("Only browser vendor HTTPS push endpoints are allowed",()=>{
  for(const endpoint of ["https://fcm.googleapis.com/fcm/send/x","https://updates.push.services.mozilla.com/wpush/v2/x","https://web.push.apple.com/Qx","https://wns2-example.notify.windows.com/x"])assert.ok(allowedEndpoint(endpoint));
  for(const endpoint of ["http://fcm.googleapis.com/x","https://fcm.googleapis.com.evil.example/x","https://127.0.0.1/x","https://fcm.googleapis.com@evil.example/x","https://fcm.googleapis.com:444/x","https://fcm.googleapis.com/x#bad"])assert.ok(!allowedEndpoint(endpoint));
});
test("Notification types, half-hour labels and stable deduplication tags",()=>{
  const job={id:"abc",day:"2026-12-20",hour:18.5};
  for(const kind of ["confirmed","cancelled","reminder","attendance"])assert.match(notificationPayload({...job,kind}).body,/2026\.12\.20\. 18:30/);
  assert.equal(notificationPayload({...job,kind:"test"}).tag,"gymtime-abc");
  assert.match(notificationPayload({...job,kind:"weekly"}).body,/Jelöld/);
  assert.equal(classifyPushError({statusCode:410}),"gone");
  assert.equal(classifyPushError({statusCode:429}),"retry");
  assert.equal(classifyPushError({statusCode:503}),"retry");
  assert.equal(classifyPushError({statusCode:400}),"failed");
});
test("Service worker shows a notification and click stays inside app scope",async()=>{
  const listeners={},shown=[],opened=[];let focused=false,closed=false;
  const scope="https://example.github.io/GymTime/";
  runInNewContext(await readFile(new URL("../sw.js",import.meta.url),"utf8"),{URL,self:{registration:{scope,showNotification:async(...a)=>shown.push(a)},addEventListener:(name,fn)=>listeners[name]=fn,clients:{matchAll:async()=>[{url:"https://example.github.io/other/",focus:()=>{throw Error("wrong app");}},{url:scope,focus:()=>{focused=true;}}],openWindow:async url=>opened.push(url)}}});
  let pending;
  listeners.push({data:{json:()=>({title:"Test",body:"Hello",tag:"id",url:"https://evil.example/"})},waitUntil:p=>pending=p});await pending;
  assert.equal(shown[0][0],"Test");assert.equal(shown[0][1].icon,scope+"icons/icon-192.png");assert.equal(shown[0][1].tag,"id");
  listeners.notificationclick({notification:{close:()=>{closed=true;}},waitUntil:p=>pending=p});await pending;
  assert.ok(closed&&focused);assert.equal(opened.length,0);
});
import {quietArgs,quietTime} from '../push.js';
test('quiet hours support overnight, midnight and disabled mode',()=>{
  assert.deepEqual(quietArgs(true,'22:00','07:00'),{p_start:1320,p_end:420});
  assert.equal(quietTime(0),'00:00');
  assert.deepEqual(quietArgs(false,'',''),{p_start:null,p_end:null});
  assert.throws(()=>quietArgs(true,'09:00','09:00'));
  assert.throws(()=>quietArgs(true,'24:00','07:00'));
});
