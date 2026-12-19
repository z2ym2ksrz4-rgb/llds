-- 0087 (runs after 0086): three things around audition mode.
--  A. The audition brief (requirements text + video) no longer lives in the team row, which every approved member can read.
--     It moves to its own closed table; the team's trainers read it, candidates only once the trainer has sent it.
--  B. Publishing a team puts the selected dancers on the team straight away, so everyone on the team sees who made it.
--     Accepting the place and paying still happen afterwards, one by one.
--  C. The website: a hidden team's trainings are not in the public weekly plan.

-- ------------------------------------------------------------------ A. audition brief
create table if not exists audition_brief (
  team_id uuid primary key references team(id) on delete cascade,
  video_url text, text text, updated_at timestamptz not null default now());
alter table audition_brief enable row level security;      -- no policies: only the functions below reach it
revoke all on audition_brief from anon, authenticated;

insert into audition_brief(team_id, video_url, text)
  select id, audition_video_url, audition_text from team where audition_video_url is not null or audition_text is not null
  on conflict (team_id) do nothing;
update team set audition_video_url = null, audition_text = null where audition_video_url is not null or audition_text is not null;

-- one part of the brief ('video' | 'text') – for the team's trainers always, for a candidate (or the parent) once it has been sent
create or replace function audition_brief_part(p_team uuid, p_part text) returns text
language sql stable security definer set search_path = public as $$
  select case p_part when 'video' then b.video_url else b.text end
  from audition_brief b join team t on t.id = b.team_id
  where b.team_id = p_team and (i_am_staff_of(p_team) or (t.audition_sent_at is not null and exists (
    select 1 from audition_candidate c where c.team_id = p_team and c.round = t.audition_round and c.person_id in (select my_people()))))
$$;
grant execute on function audition_brief_part(uuid, text) to authenticated;

create or replace function audition_get_brief(p_team uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when i_am_staff_of(p_team) then coalesce((select jsonb_build_object('video', b.video_url, 'text', b.text) from audition_brief b where b.team_id = p_team), jsonb_build_object('video', null, 'text', null)) end
$$;
grant execute on function audition_get_brief(uuid) to authenticated;

create or replace function audition_set_brief(p_team uuid, p_video text, p_text text, p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not i_am_staff_of(p_team) then raise exception 'not allowed'; end if;
  insert into audition_brief(team_id, video_url, text) values (p_team, p_video, p_text)
    on conflict (team_id) do update set video_url = excluded.video_url, text = excluded.text, updated_at = now();
  update team set audition_event_id = p_event where id = p_team;
end $$;

create or replace function audition_new_round(p_team uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare r int; begin
  if not i_am_staff_of(p_team) then raise exception 'not allowed'; end if;
  delete from audition_brief where team_id = p_team;
  update team set audition_round = audition_round + 1, audition_video_url = null, audition_text = null, audition_event_id = null, audition_sent_at = null, signup_open = true, audition_open = true where id = p_team returning audition_round into r;
  return r;
end $$;

-- same columns as before; the brief now comes through the guarded function
create or replace view audition_candidate_view with (security_invoker = true) as
  select c.id, c.school_id, c.team_id, c.person_id, c.status, c.scores, c.note, c.applied_by, c.decided_at, c.results_sent_at, c.responded_at, c.created_at, c.round,
    person_name(c.person_id) as person_name,
    (select p.birth_year from person p where p.id = c.person_id) as birth_year,
    t.name as team_name,
    audition_brief_part(c.team_id, 'video') as audition_video_url,
    audition_brief_part(c.team_id, 'text') as audition_text,
    t.audition_event_id, t.audition_sent_at,
    (c.round = t.audition_round) as current_round,
    (select e.starts_at from event e where e.id = t.audition_event_id) as audition_at,
    (select e.place from event e where e.id = t.audition_event_id) as audition_place
  from audition_candidate c join team t on t.id = c.team_id;

-- ------------------------------------------------------------------ B. published = the selected dancers are on the team
-- puts this round's selected dancers (whose answer has been sent) on the team; nothing happens while the team is hidden
create or replace function audition_admit(p_team uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n int; begin
  with ins as (
    insert into membership(person_id, team_id, role)
      select c.person_id, c.team_id, 'dancer' from audition_candidate c join team t on t.id = c.team_id
      where c.team_id = p_team and c.round = t.audition_round and c.status in ('selected','accepted') and c.results_sent_at is not null and not t.hidden
      on conflict do nothing returning person_id),
  ok as (
    update person set status = 'approved', updated_at = now()
      where status = 'pending' and id in (select person_id from ins union select g.parent_id from guardian g where g.child_id in (select person_id from ins))
      returning id)
  select count(*) into n from ins;
  return n;
end $$;
revoke all on function audition_admit(uuid) from public, anon, authenticated;

create or replace function trg_team_published() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.hidden and not new.hidden then
    perform audition_admit(new.id);
    perform notify(x, 'message', new.name || ' er offentliggjort', 'Se hvem der er på holdet under Hold.', jsonb_build_object('team_id', new.id)) from team_audience(new.id) x;
  end if;
  return null;
end $$;
drop trigger if exists team_published on team;
create trigger team_published after update of hidden on team for each row execute function trg_team_published();

create or replace function trg_audition_membership() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('selected','accepted') and new.results_sent_at is not null
     and (old.status is distinct from new.status or old.results_sent_at is null) then
    perform audition_admit(new.team_id);          -- no-op while the team is hidden
  elsif old.status in ('selected','accepted') and new.status in ('withdrawn','declined','waitlist') then
    -- said no (or was moved off the list) before paying anything: off the team again
    delete from membership m where m.person_id = new.person_id and m.team_id = new.team_id and m.role = 'dancer'
      and not exists (select 1 from web_signup w where w.dancer_id = new.person_id and w.team_id = new.team_id and (w.status = 'paid' or coalesce(w.rates_paid, 0) >= 1));
  end if;
  return null;
end $$;
drop trigger if exists audition_membership on audition_candidate;
create trigger audition_membership after update on audition_candidate for each row execute function trg_audition_membership();

-- the team row never carries the brief again (older app versions cannot put it back)
create or replace function trg_team_hidden() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.audition_video_url := null; new.audition_text := null;
  if new.admission = 'audition' and new.audition_open and not old.audition_open then new.hidden := true; end if;
  if old.hidden and not new.hidden and auth.uid() is not null and not i_am_admin() then
    raise exception 'only an administrator can publish a hidden team';
  end if;
  if new.hidden and not old.hidden then new.hidden_at := now(); end if;
  if old.hidden and not new.hidden then new.published_at := now(); end if;
  return new;
end $$;

-- ------------------------------------------------------------------ C. website
create or replace view public_schedule as
  select t.school_id, t.id as team_id, t.name, t.style, t.category, t.level, t.closed, t.color, s.id as session_id, s.starts_at, s.ends_at,
    r.name as room, s.cancelled, s.weekly_rule_id, session_moved(s.*) as moved
  from session s join team t on t.id = s.team_id left join room r on r.id = s.room_id
  where t.visibility = 'public' and not t.archived and not t.hidden;

create or replace view public_teams as
  select school_id, id, name, admission, admission_note, closed, punch_card_open, price_full, price_half, price_signup, price_note,
    installments_allowed, signup_open, audition_open, hidden
  from team where visibility = 'public' and not archived;

insert into schema_migration(name) values ('0087_audition_publish') on conflict do nothing;
select (select count(*) from audition_brief) as briefs_moved, (select count(*) from team where audition_text is not null or audition_video_url is not null) as left_in_team_row;
