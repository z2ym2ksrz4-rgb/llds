-- 0084: photo consent is asked at first login (for oneself and for one's children) and can be changed from the profile.
-- person.photo_consent already exists (null = not answered); this adds when it was answered and one safe way to answer.
alter table person add column if not exists photo_consent_at timestamptz;

create or replace function set_photo_consent(p_person uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := my_person_id(); sup uuid;
begin
  if me is null then raise exception 'not allowed'; end if;
  select supervised_by into sup from person where id = p_person and school_id = my_school_id();
  if not found then raise exception 'not found'; end if;
  if p_person = me then
    if sup is not null then raise exception 'parent decides'; end if;   -- a supervised child login: the parent answers
  elsif not exists (select 1 from guardian g where g.parent_id = me and g.child_id = p_person) then
    raise exception 'not allowed';
  end if;
  update person set photo_consent = p_ok, photo_consent_at = now(), updated_at = now() where id = p_person;
end $$;
revoke all on function set_photo_consent(uuid, boolean) from public;
grant execute on function set_photo_consent(uuid, boolean) to authenticated;

insert into schema_migration(name) values ('0084_photo_consent') on conflict do nothing;
