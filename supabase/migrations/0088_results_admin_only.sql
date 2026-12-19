-- 0088: only an administrator sends the audition answers (udtagelser). Trainers still score and decide; publishing a team was
-- already admin-only (0086). The function body is kept as it is – only the permission line is swapped.
do $$
declare src text; old_line text := 'if not i_am_staff_of(p_team) then raise exception ''not allowed''; end if;';
begin
  select pg_get_functiondef(p.oid) into src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'audition_send_results';
  if src is null then raise exception 'audition_send_results not found'; end if;
  if position('if not i_am_admin() then raise exception ''not allowed''; end if;' in src) > 0 then return; end if;   -- already done
  if position(old_line in src) = 0 then raise exception 'permission line not found in audition_send_results'; end if;
  execute replace(src, old_line, 'if not i_am_admin() then raise exception ''not allowed''; end if;');
end $$;

insert into schema_migration(name) values ('0088_results_admin_only') on conflict do nothing;
select position('i_am_admin()' in pg_get_functiondef(oid)) > 0 as admin_only from pg_proc where proname = 'audition_send_results';
