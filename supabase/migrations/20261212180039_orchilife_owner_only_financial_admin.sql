-- Keep financial and payment administration exclusively with the project Owner.
do $$
declare r record; v_definition text;
begin
  for r in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'admin_list_payment_requests',
        'admin_confirm_payment_request',
        'admin_reject_payment_request',
        'admin_update_payment_settings',
        'admin_upsert_payment_package',
        'admin_list_audit'
      )
  loop
    v_definition := pg_get_functiondef(r.oid);
    v_definition := replace(v_definition, 'public.is_admin_authorized()', 'public.is_founder()');
    execute v_definition;
  end loop;
end;
$$;
