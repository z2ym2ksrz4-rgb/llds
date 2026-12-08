-- 0083: several MobilePay boxes (e.g. with and without VAT). The admin keeps them in school.appearance.pay
--   { codes: [{id, label, number, image, link}], use: {shop, punch, event, season} }
-- The app reads that directly. This migration makes the website and the e-mails follow the same choice:
-- pay_number(school, kind) = the number of the box chosen for that kind of payment, else the school's standard number.
create or replace function pay_number(p_school uuid, p_kind text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select nullif(trim(c->>'number'), '')
       from school s, jsonb_array_elements(case when jsonb_typeof(s.appearance->'pay'->'codes') = 'array' then s.appearance->'pay'->'codes' else '[]'::jsonb end) c
      where s.id = p_school and c->>'id' = s.appearance->'pay'->'use'->>p_kind limit 1),
    (select nullif(settings->'mobilepay'->>'number', '') from school where id = p_school),
    '46664')
$$;
grant execute on function pay_number(uuid, text) to anon, authenticated;

-- the three website flows: order = shop, team sign-up = season, event sign-up = event
do $$
declare f record; def text; kind text; n int := 0;
  old text := '(select coalesce(settings->''mobilepay''->>''number'', ''46664'') from school where id = sid)';
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
            where ns.nspname = 'public' and p.proname in ('web_order', 'web_signup', 'web_event_signup') loop
    def := pg_get_functiondef(f.oid);
    kind := case f.proname when 'web_order' then 'shop' when 'web_signup' then 'season' else 'event' end;
    if position('pay_number(sid' in def) > 0 then n := n + 1; continue; end if;
    if position(old in def) = 0 then raise exception '%: mobilepay expression not found', f.proname; end if;
    execute replace(def, old, 'pay_number(sid, ''' || kind || ''')');
    n := n + 1;
  end loop;
  if n < 3 then raise exception 'expected 3 functions, patched %', n; end if;
end $$;

insert into schema_migration(name) values ('0083_pay_codes') on conflict do nothing;
