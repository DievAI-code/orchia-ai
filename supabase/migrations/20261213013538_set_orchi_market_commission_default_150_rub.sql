alter table public.marketplace_settings
  alter column commission_kopecks set default 15000;

update public.marketplace_settings
   set commission_kopecks = 15000,
       updated_at = now()
 where id = true
   and commission_kopecks = 9900;
