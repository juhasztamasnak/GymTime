import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { notificationPayload, allowedEndpoint, classifyPushError } from "./delivery.mjs";

const env = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing ${name}`);
  return value;
};
Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return new Response("Method not allowed", {status:405});
  try {
    if (request.headers.get("x-gym-cron-secret") !== env("GYM_CRON_SECRET")) return new Response("Unauthorized", {status:401});
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {auth:{persistSession:false,autoRefreshToken:false}});
    webpush.setVapidDetails(env("GYM_VAPID_SUBJECT"), env("GYM_VAPID_PUBLIC"), env("GYM_VAPID_PRIVATE"));
    const {data:jobs,error} = await db.rpc("gym_push_claim");
    if (error) throw new Error("Claim failed");
    const results = await Promise.all(jobs.map(async (job: any) => {
      let result = "failed";
      try {
        const ttl = Math.min(3600,Math.floor((Date.parse(job.expires_at)-Date.now())/1000));
        const {data:ready,error:checkError}=await db.rpc("gym_push_ready",{
          p_id:job.id,p_lease:job.lease,p_endpoint:job.endpoint
        });
        if (checkError) result="retry";
        else if (ready===true && allowedEndpoint(job.endpoint) && ttl>0) {
          await webpush.sendNotification({endpoint:job.endpoint,keys:{p256dh:job.p256dh,auth:job.auth}},
            JSON.stringify(notificationPayload(job)),{TTL:ttl,timeout:10000,urgency:"normal"});
          result="sent";
        }
      } catch(error) { result=classifyPushError(error); }
      const {error:finishError}=await db.rpc("gym_push_finish",{p_id:job.id,p_lease:job.lease,p_result:result});
      return finishError?"finish_error":result;
    }));
    // Never log subscription endpoints, private keys or notification contents.
    return Response.json({processed:results.length,results:results.reduce((a:Record<string,number>,r:string)=>{a[r]=(a[r]||0)+1;return a;},{})});
  } catch { return new Response("Push worker failed", {status:500}); }
});
