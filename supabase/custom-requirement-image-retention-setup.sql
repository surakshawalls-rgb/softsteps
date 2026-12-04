-- Before running this script:
-- 1. Apply migration 20261204141000_custom_requirement_image_retention.sql.
-- 2. Generate a random secret of at least 32 characters.
-- 3. Set it as CUSTOM_REQUIREMENT_CLEANUP_SECRET in Edge Function secrets.
-- 4. Add the same value to Supabase Vault with this statement (run it separately):
--    select vault.create_secret('PASTE_RANDOM_SECRET_HERE', 'ss_custom_requirement_cleanup_secret');
-- 5. Deploy cleanup-custom-requirement-images and run this scheduling script.

select cron.unschedule(jobid)
from cron.job
where jobname = 'custom-requirement-image-retention';

select cron.schedule(
  'custom-requirement-image-retention',
  '17 3 * * *',
  $job$
    select net.http_post(
      url := 'https://quunysyiuzjuhytbcpon.supabase.co/functions/v1/cleanup-custom-requirement-images',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable_WZ9BRSlja7Ez00frqn0WHg_SzjxL51A',
        'Authorization', 'Bearer sb_publishable_WZ9BRSlja7Ez00frqn0WHg_SzjxL51A',
        'x-cleanup-secret', (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'ss_custom_requirement_cleanup_secret'
        )
      ),
      body := '{}'::jsonb
    );
  $job$
);
