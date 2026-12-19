-- 0086: audition mode – a team can be hidden. While it is hidden only the team's own trainer/assistant and administrators
-- can see anything inside it: members, trainings, posts, messages, folders, music, videos, formations.
-- Dancers and parents – also the ones already on the team – see that the team exists (so they can sign up for the audition),
-- and that the room is taken, nothing else. A team is hidden automatically when the audition opens; only an administrator
-- can publish it again.

alter table team add column if not exists hidden boolean not null default false;
alter table team add column if not exists hidden_at timestamptz;
alter table team add column if not exists published_at timestamptz;

-- true = the team is hidden and I am neither its trainer/assistant nor an administrator
create or replace function team_shut(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select t is not null and coalesce((select hidden from team where id = t), false) and not i_am_staff_of(t)
$$;
grant execute on function team_shut(uuid) to authenticated;

-- "my teams" is what most read rules lean on (posts, folders, files, messages, member lists): a hidden team is not one of them
create or replace function my_team_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.team_id from membership m join team t on t.id = m.team_id
  where m.person_id in (select my_people()) and (not t.hidden or i_am_staff_of(m.team_id))
$$;

-- belt and braces: restrictive rules are AND'ed onto every other rule of the table, now and in the future
drop policy if exists session_hidden on session;
create policy session_hidden on session as restrictive for all using (not team_shut(team_id)) with check (not team_shut(team_id));
drop policy if exists post_hidden on post;
create policy post_hidden on post as restrictive for all using (not team_shut(team_id)) with check (not team_shut(team_id));
drop policy if exists folder_hidden on folder;
create policy folder_hidden on folder as restrictive for all using (not team_shut(team_id)) with check (not team_shut(team_id));
drop policy if exists video_hidden on video;
create policy video_hidden on video as restrictive for all using (not team_shut(team_id)) with check (not team_shut(team_id));
drop policy if exists formation_hidden on formation_set;
create policy formation_hidden on formation_set as restrictive for all using (not team_shut(team_id)) with check (not team_shut(team_id));
-- member lists: your own (and your children's) rows stay readable – that is how the app knows the team is yours and hidden
drop policy if exists membership_hidden on membership;
create policy membership_hidden on membership as restrictive for select using (person_id in (select my_people()) or not team_shut(team_id));
-- media rows hang on their folder
drop policy if exists media_hidden on media;
create policy media_hidden on media as restrictive for all
  using (not exists (select 1 from folder f where f.id = media.folder_id and team_shut(f.team_id)))
  with check (not exists (select 1 from folder f where f.id = media.folder_id and team_shut(f.team_id)));

-- a message written only to hidden teams is for those teams' trainers (the general staff rule would show it to every trainer)
drop policy if exists message_hidden on message;
create policy message_hidden on message as restrictive for select using (
  coalesce((audience->>'all')::boolean, false)
  or jsonb_array_length(coalesce(audience->'teams', '[]'::jsonb)) = 0
  or exists (select 1 from jsonb_array_elements_text(audience->'teams') t(value) where not team_shut(t.value::uuid)));

-- notifications from a hidden team (training moved/cancelled, new post, team message) reach its trainers only
create or replace function team_audience(p_team uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct x from (
    select m.person_id as x from membership m join person p on p.id = m.person_id
      where m.team_id = p_team and can_notify(p) and p.status = 'approved'
        and (m.role in ('trainer','assistant') or not coalesce((select hidden from team where id = p_team), false))
    union
    select g.parent_id from membership m join guardian g on g.child_id = m.person_id join person p on p.id = g.parent_id
      where m.team_id = p_team and p.status = 'approved' and not coalesce((select hidden from team where id = p_team), false)
  ) s
$$;

-- the calendar still has to show that the room is taken: time and room, never team, trainer or title
create or replace function busy_slots(p_from timestamptz, p_to timestamptz)
returns table (room_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.room_id, s.starts_at, s.ends_at from session s
  where s.school_id = my_school_id() and i_am_approved() and s.room_id is not null and not s.cancelled
    and s.starts_at < p_to and s.ends_at > p_from and team_shut(s.team_id)
  order by s.starts_at
$$;
grant execute on function busy_slots(timestamptz, timestamptz) to authenticated;

-- opening the audition hides the team; nobody but an administrator can make a hidden team visible again
create or replace function trg_team_hidden() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.admission = 'audition' and new.audition_open and not old.audition_open then new.hidden := true; end if;
  if old.hidden and not new.hidden and auth.uid() is not null and not i_am_admin() then
    raise exception 'only an administrator can publish a hidden team';
  end if;
  if new.hidden and not old.hidden then new.hidden_at := now(); end if;
  if old.hidden and not new.hidden then new.published_at := now(); end if;
  return new;
end $$;
drop trigger if exists team_hidden on team;
create trigger team_hidden before update on team for each row execute function trg_team_hidden();

create or replace function set_team_hidden(p_team uuid, p_hidden boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not i_am_admin() then raise exception 'not allowed'; end if;
  update team set hidden = p_hidden where id = p_team and school_id = my_school_id();
  if not found then raise exception 'team not found'; end if;
  insert into audit_log(school_id, actor_user, action, detail)
    values (my_school_id(), auth.uid(), case when p_hidden then 'team_hide' else 'team_publish' end, jsonb_build_object('team', p_team));
  return p_hidden;
end $$;
grant execute on function set_team_hidden(uuid, boolean) to authenticated;

-- audition teams whose audition is open right now go into audition mode straight away
update team set hidden = true, hidden_at = now() where admission = 'audition' and audition_open and not hidden;

insert into schema_migration(name) values ('0086_hidden_teams') on conflict do nothing;
select count(*) filter (where hidden) as hidden_teams, count(*) as teams from team;
