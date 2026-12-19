-- Run only AFTER deploying the Edge Function and creating the two Vault secrets.
-- Vault names: gym_push_url (full Edge Function URL), gym_push_cron_secret (same as GYM_CRON_SECRET).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('gymtime-push-minute','* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='gym_push_url'),
    headers := jsonb_build_object('Content-Type','application/json','x-gym-cron-secret',
      (select decrypted_secret from vault.decrypted_secrets where name='gym_push_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 20000
  );
$$);
