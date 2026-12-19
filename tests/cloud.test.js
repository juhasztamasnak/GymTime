import test from "node:test";
import assert from "node:assert/strict";
import {GymCloud,normalizeInvite,validConfig,SESSION_KEY,CloudError,recoveryToken} from "../cloud.js";
const config={url:"https://test-project.supabase.co",publishableKey:"sb_publishable_test"};
function memory(){const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
function response(body,status=200){return new Response(body===null?null:JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});}
const token=(n="one")=>({access_token:"access-"+n,refresh_token:"refresh-"+n,expires_in:3600,user:{email:"person@example.com"}});
test("Only HTTPS Supabase public config is accepted",()=>{
  assert.equal(validConfig(config),true);
  for(const invalid of [{...config,url:"http://test-project.supabase.co"},{...config,url:"https://other.example"},{...config,url:"https://test-project.supabase.co/path"},{...config,publishableKey:"sb_secret_test"},{...config,publishableKey:""}])assert.equal(validConfig(invalid),false);
});
test("Invite normalization rejects malformed codes",()=>{
  assert.equal(normalizeInvite(" ABCDEF0123456789ABCDEF0123456789 "),"abcdef0123456789abcdef0123456789");
  assert.equal(normalizeInvite("bad"),null);
});
test("Sign-in, authenticated RPC, reload and logout",async()=>{
  const storage=memory(),calls=[];
  const fetcher=async(url,options)=>{calls.push({url,...options});
    if(url.includes("grant_type=password"))return response(token());
    if(url.includes("logout"))return response(null,204);
    return response({name:"Tomi",group:null});
  };
  const client=new GymCloud(config,{storage,fetcher,now:()=>1000});
  await client.signIn("person@example.com","password");
  assert.equal(client.signedIn,true);
  assert.equal(calls[0].headers.Authorization,undefined);
  assert.equal(calls[0].headers.apikey,config.publishableKey);
  assert.equal(calls[0].cache,"no-store");
  assert.equal((await client.rpc("gym_dashboard")).name,"Tomi");
  assert.equal(calls[1].headers.Authorization,"Bearer access-one");
  assert.ok(storage.getItem(SESSION_KEY));
  const reopened=new GymCloud(config,{storage,fetcher,now:()=>1000});
  assert.equal(reopened.signedIn,true);
  await reopened.signOut();assert.equal(reopened.signedIn,false);assert.equal(storage.getItem(SESSION_KEY),null);
});
test("Unconfirmed signup does not save a session",async()=>{
  const client=new GymCloud(config,{storage:memory(),fetcher:async()=>response({id:"unconfirmed"})});
  assert.equal(await client.signUp("person@example.com","password"),false);assert.equal(client.signedIn,false);
});
test("Signup redirects to the exact deployed subpath",async()=>{
  let request;
  const client=new GymCloud(config,{storage:memory(),fetcher:async(url,options)=>{request={url,options};return response({id:"unconfirmed"});}});
  const redirect="https://example.github.io/GymTime/";
  assert.equal(await client.signUp("person@example.com","password",redirect),false);
  assert.equal(new URL(request.url).searchParams.get("redirect_to"),redirect);
  assert.equal(JSON.parse(request.options.body).email,"person@example.com");
});
test("Password reset requests are anonymous and point at the current app",async()=>{
  const calls=[],client=new GymCloud(config,{storage:memory(),fetcher:async(url,options)=>{calls.push({url,options});return response({});}});
  const redirect="http://127.0.0.1:8080/";
  await client.requestPasswordReset("person@example.com",redirect);
  assert.equal(new URL(calls[0].url).pathname,"/auth/v1/recover");
  assert.equal(new URL(calls[0].url).searchParams.get("redirect_to"),redirect);
  assert.equal(calls[0].options.method,"POST");assert.equal(calls[0].options.headers.Authorization,undefined);
  assert.deepEqual(JSON.parse(calls[0].options.body),{email:"person@example.com"});
  assert.equal(client.signedIn,false);
});
test("Only recovery callbacks provide a token; password update uses it without persisting a session",async()=>{
  assert.equal(recoveryToken("#type=recovery&access_token=recovery-token&refresh_token=ignored"),"recovery-token");
  for(const hash of ["#type=signup&access_token=x","#type=recovery","#type=recovery&access_token=x&error=expired",""])assert.equal(recoveryToken(hash),null);
  const storage=memory(),calls=[],client=new GymCloud(config,{storage,fetcher:async(url,options)=>{calls.push({url,options});return response({});}});
  await assert.rejects(client.resetPassword(null,"new-password"),{message:"AUTH_REQUIRED"});
  await client.resetPassword("recovery-token","new-password");
  assert.equal(new URL(calls[0].url).pathname,"/auth/v1/user");
  assert.equal(calls[0].options.method,"PUT");assert.equal(calls[0].options.headers.Authorization,"Bearer recovery-token");
  assert.deepEqual(JSON.parse(calls[0].options.body),{password:"new-password"});
  assert.equal(storage.getItem(SESSION_KEY),null);assert.equal(client.signedIn,false);
});
test("Expired session refreshes before RPC",async()=>{
  let t=1000;const calls=[];const client=new GymCloud(config,{storage:memory(),now:()=>t,fetcher:async(url,options)=>{
    calls.push({url,...options});return response(url.includes("grant_type=password")?token():url.includes("refresh_token")?token("two"):{group:null});
  }});
  await client.signIn("a@b.c","password");t+=3700000;
  await client.rpc("gym_dashboard");
  assert.ok(calls[1].url.includes("grant_type=refresh_token"));
  assert.equal(JSON.parse(calls[1].body).refresh_token,"refresh-one");
  assert.equal(calls[2].headers.Authorization,"Bearer access-two");
});
test("Auth refusal clears invalid session, network problems do not",async()=>{
  let t=1000,fail="network";
  const client=new GymCloud(config,{storage:memory(),now:()=>t,fetcher:async url=>{
    if(url.includes("grant_type=password"))return response(token());
    if(fail==="network")throw new Error("offline");
    return response({message:"invalid refresh token"},400);
  }});
  await client.signIn("a@b.c","password");t+=3700000;
  await assert.rejects(client.rpc("gym_dashboard"),{message:"NETWORK"});assert.equal(client.signedIn,true);
  fail="auth";await assert.rejects(client.rpc("gym_dashboard"),CloudError);assert.equal(client.signedIn,false);
});
test("Unsigned users cannot call RPC and sessions cannot cross projects",async()=>{
  const storage=memory(),client=new GymCloud(config,{storage,fetcher:async()=>response(token())});
  await assert.rejects(client.rpc("gym_dashboard"),{message:"AUTH_REQUIRED"});
  await client.signIn("a@b.c","password");
  assert.equal(new GymCloud({...config,url:"https://another.supabase.co"},{storage}).signedIn,false);
});
