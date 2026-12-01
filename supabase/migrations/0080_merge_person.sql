-- 0080: one person = one profile.
-- (1) merge_person(keep, drop): admin folds a duplicate profile into the one that stays (teams, children, history, website
--     trainer profile, login) and removes the duplicate.
-- (2) claim_person / sign_up: a login whose e-mail already belongs to a profile without a login takes that profile over
--     instead of creating a second one, also when the register form is submitted.
-- (3) an e-mail can only sit on one profile per school.

create or replace function merge_person(p_keep uuid, p_drop uuid) returns void
language plpgsql security definer set search_path = public as $$
declare k person; d person; r record; rw record; moved int := 0; removed int := 0;
begin
  if not i_am_admin() then raise exception 'not admin'; end if;
  if p_keep = p_drop then raise exception 'same person'; end if;
  select * into k from person where id = p_keep and school_id = my_school_id();
  select * into d from person where id = p_drop and school_id = my_school_id();
  if k.id is null or d.id is null then raise exception 'not found'; end if;
  if k.user_id is not null and d.user_id is not null then raise exception 'both have login'; end if;

  -- every table that points at a person: move the rows; where the kept profile already has the same row, drop the duplicate row
  for r in
    select c.conrelid::regclass as tbl, a.attname as col
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = 'public.person'::regclass and array_length(c.conkey, 1) = 1
      and c.conrelid <> 'public.person'::regclass
  loop
    begin
      execute format('update %s set %I = $1 where %I = $2', r.tbl, r.col, r.col) using p_keep, p_drop;
    exception when unique_violation or check_violation then
      for rw in execute format('select ctid from %s where %I = $1', r.tbl, r.col) using p_drop loop
        begin
          execute format('update %s set %I = $1 where ctid = $2', r.tbl, r.col) using p_keep, rw.ctid; moved := moved + 1;
        exception when unique_violation or check_violation then
          execute format('delete from %s where ctid = $1', r.tbl) using rw.ctid; removed := removed + 1;
        end;
      end loop;
    end;
  end loop;
  delete from guardian where parent_id = child_id;
  update person set supervised_by = p_keep where supervised_by = p_drop and id <> p_keep;
  update person set supervised_by = null where id = p_keep and supervised_by = p_keep;
  update thread set participants = (select array_agg(distinct x) from unnest(array_replace(participants, p_drop, p_keep)) x) where p_drop = any(participants);
  update event set person_ids = (select array_agg(distinct x) from unnest(array_replace(person_ids, p_drop, p_keep)) x) where p_drop = any(person_ids);

  -- the duplicate gives up its login and e-mail first (one e-mail = one profile), then the kept profile fills its blanks
  update person set user_id = null, email = null where id = p_drop;
  update person set
    user_id = coalesce(k.user_id, d.user_id), email = coalesce(k.email, d.email), phone = coalesce(k.phone, d.phone),
    birth_date = coalesce(k.birth_date, d.birth_date), birth_year = coalesce(k.birth_year, d.birth_year),
    photo_path = coalesce(k.photo_path, d.photo_path), bio = coalesce(k.bio, d.bio),
    site_show = k.site_show or d.site_show, site_title = coalesce(k.site_title, d.site_title), site_bio = coalesce(k.site_bio, d.site_bio),
    site_photo = coalesce(k.site_photo, d.site_photo), site_sort = coalesce(k.site_sort, d.site_sort),
    is_admin = k.is_admin or d.is_admin, status = case when k.status = 'approved' or d.status = 'approved' then 'approved' else k.status end,
    supervised_by = coalesce(k.supervised_by, nullif(d.supervised_by, p_keep)), invited_at = coalesce(k.invited_at, d.invited_at),
    first_seen_at = least(k.first_seen_at, d.first_seen_at), last_seen_at = greatest(k.last_seen_at, d.last_seen_at),
    wished_teams = null, updated_at = now()
  where id = p_keep;
  delete from person where id = p_drop;
  insert into audit_log(school_id, actor_user, action, target, detail)
    values (my_school_id(), auth.uid(), 'merge_person', p_keep::text, jsonb_build_object('dropped', p_drop, 'rows_removed', removed));
end $$;
revoke all on function merge_person(uuid, uuid) from public; grant execute on function merge_person(uuid, uuid) to authenticated;

-- (2) the login's e-mail decides: take over the profile that already has it (spaces and case ignored)
create or replace function claim_person() returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; em text;
begin
  select lower(trim(email)) into em from auth.users where id = auth.uid();
  if em is null then return null; end if;
  select id into pid from person where user_id = auth.uid();
  if pid is not null then return pid; end if;
  select id into pid from person where lower(trim(email)) = em and user_id is null and status in ('pending', 'approved')
    order by (status = 'approved') desc, created_at limit 1;
  if pid is null then return null; end if;
  update person set user_id = auth.uid(), updated_at = now() where id = pid;
  return pid;
end $$;

do $$
declare def text; anchor text := 'select id into sid from school where slug = p_school_slug;'; n int := 0; f record;
begin
  for f in select p.oid from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace where ns.nspname = 'public' and p.proname = 'sign_up' loop
    def := pg_get_functiondef(f.oid);
    if position('claim_person()' in def) > 0 then n := n + 1; continue; end if;
    if position(anchor in def) = 0 then raise exception 'sign_up: anchor not found'; end if;
    def := replace(def, anchor, 'pid := claim_person(); if pid is not null then return pid; end if;' || E'\n  ' || anchor);
    execute def; n := n + 1;
  end loop;
  if n = 0 then raise exception 'sign_up not found'; end if;
end $$;

-- (3) one e-mail, one profile
update person set email = lower(trim(email)) where email is not null and email <> lower(trim(email));
do $$ begin
  if exists (select 1 from person where email is not null group by school_id, lower(email) having count(*) > 1) then
    raise notice 'person_school_email_uniq NOT created: duplicate e-mails exist – merge them first';
  else
    create unique index if not exists person_school_email_uniq on person (school_id, lower(email)) where email is not null;
  end if;
end $$;

insert into schema_migration(name) values ('0080_merge_person') on conflict do nothing;
