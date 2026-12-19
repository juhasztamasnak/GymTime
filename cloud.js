export const SESSION_KEY = "gymtime.cloud.session.v1";
export function validConfig(config) {
  try {
    const url = new URL(config.url);
    return url.protocol === "https:" && /^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)
      && !url.username && !url.password && !url.port && url.pathname === "/" && !url.search && !url.hash
      && /^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey);
  } catch { return false; }
}
export function normalizeInvite(value) {
  const code = String(value).trim().toLowerCase();
  return /^[a-f0-9]{32}$/.test(code) ? code : null;
}
export class CloudError extends Error {
  constructor(message, status=0, code="") { super(message); this.status=status; this.code=code; }
}
export function recoveryToken(hash){
  const params=new URLSearchParams(hash.replace(/^#/,""));
  if(params.get("type")!=="recovery"||params.has("error")||params.has("error_code"))return null;
  return params.get("access_token")||null;
}
export class GymCloud {
  constructor(config, {fetcher=globalThis.fetch.bind(globalThis), storage, now=Date.now}={}) {
    this.config=config; this.fetcher=fetcher; this.now=now;
    try{this.storage=storage??globalThis.sessionStorage;}catch{this.storage=null;}
    this.base=validConfig(config)?new URL(config.url).origin:null;
    this.session=null; this.refreshing=null;
    try {
      const saved=JSON.parse(this.storage?.getItem(SESSION_KEY));
      if(this.base && saved?.base===this.base && saved?.key===config.publishableKey && typeof saved.access_token==="string" && typeof saved.refresh_token==="string" && Number.isFinite(saved.expires_at)) this.session=saved;
    } catch {}
  }
  get configured(){return Boolean(this.base);}
  get signedIn(){return Boolean(this.session);}
  saveSession(data) {
    if(!data?.access_token || !data?.refresh_token) throw new CloudError("INVALID_SESSION");
    this.session={base:this.base,key:this.config.publishableKey,access_token:data.access_token,refresh_token:data.refresh_token,
      expires_at:Number(data.expires_at)||Math.floor(this.now()/1000)+Number(data.expires_in||3600),
      email:data.user?.email||this.session?.email||""};
    try{this.storage.setItem(SESSION_KEY,JSON.stringify(this.session));}catch{}
  }
  clearSession(){this.session=null;try{this.storage.removeItem(SESSION_KEY);}catch{}}
  async request(path,body,token,method="POST") {
    if(!this.configured)throw new CloudError("NOT_CONFIGURED");
    const headers={apikey:this.config.publishableKey,"Content-Type":"application/json"};
    if(token)headers.Authorization="Bearer "+token;
    let response;
    try{response=await this.fetcher(this.base+path,{method,headers,body:JSON.stringify(body??{}),cache:"no-store",signal:globalThis.AbortSignal?.timeout?.(15000)});}
    catch{throw new CloudError("NETWORK");}
    if(response.status===204)return null;
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw new CloudError(data?.message||data?.msg||data?.error_description||"REQUEST_FAILED",response.status,data?.error_code||data?.code||"");
    return data;
  }
  async signUp(email,password,redirectTo){
    const path="/auth/v1/signup"+(redirectTo?"?redirect_to="+encodeURIComponent(redirectTo):"");
    const data=await this.request(path,{email,password});
    if(data?.access_token){this.saveSession(data);return true;}
    return false;
  }
  async signIn(email,password){
    const data=await this.request("/auth/v1/token?grant_type=password",{email,password});
    this.saveSession(data);
  }
  async requestPasswordReset(email,redirectTo){
    await this.request("/auth/v1/recover?redirect_to="+encodeURIComponent(redirectTo),{email});
  }
  async resetPassword(accessToken,password){
    if(!accessToken)throw new CloudError("AUTH_REQUIRED");
    await this.request("/auth/v1/user",{password},accessToken,"PUT");
  }
  async refresh(){
    if(!this.session)throw new CloudError("AUTH_REQUIRED");
    if(!this.refreshing){
      this.refreshing=(async()=>{
        try{this.saveSession(await this.request("/auth/v1/token?grant_type=refresh_token",{refresh_token:this.session.refresh_token}));}
        catch(error){if(error.status===400||error.status===401||error.status===403)this.clearSession();throw error;}
      })().finally(()=>{this.refreshing=null;});
    }
    await this.refreshing;
  }
  async rpc(name,body={}){
    if(!this.session)throw new CloudError("AUTH_REQUIRED");
    if(this.session.expires_at<=this.now()/1000+60)await this.refresh();
    try{return await this.request("/rest/v1/rpc/"+name,body,this.session.access_token);}
    catch(error){
      if(error.status!==401)throw error;
      await this.refresh();
      return this.request("/rest/v1/rpc/"+name,body,this.session.access_token);
    }
  }
  async signOut(){
    if(this.session){
      if(this.session.expires_at<=this.now()/1000+60)await this.refresh();
      await this.request("/auth/v1/logout?scope=local",{},this.session.access_token);
    }
    this.clearSession();
  }
}

