-- 0090: the audition is ONE process with four steps instead of three independent switches.
--   team.audition_stage: none → signup → review → answers → published   (maintained here, never written by the client)
--     signup    sign-up is open; the team is hidden
--     review    sign-up closed, the trainers score and the administrator decides; hidden
--     answers   the answers have been sent, the dancers accept (binding); hidden
--     published the team is visible again; payment requests are out. "New round" starts over.
--   "Hidden" is no longer something the administrator switches: it follows from the stage.
--   audition_cancel_round(): back to normal without telling anybody (opened by mistake).

alter table team add column if not exists audition_stage text not null default 'none';

create or replace function trg_team_stage() returns trigger
language plpgsql security definer set search_path = public as $$
declare sent boolean; begin
  if new.admission is distinct from 'audition' then new.audition_stage := 'none'; return new; end if;
  if new.audition_open then new.hidden := true; end if;          -- an open sign-up always means a hidden team
  sent := exists (select 1 from audition_candidate c where c.team_id = new.id and c.round = new.audition_round and c.results_sent_at is not null);
  new.audition_stage := case
    when new.hidden and sent then 'answers'
    when new.hidden and new.audition_open then 'signup'
    when new.hidden then 'review'
    when sent then 'published'
    else 'none' end;
  return new;
end $$;
-- runs after team_hidden (triggers fire in name order)
drop trigger if exists team_zz_stage on team;
create trigger team_zz_stage before update on team for each row execute function trg_team_stage();

-- sending answers closes the sign-up and moves the team to "answers"
create or replace function trg_audition_results_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.results_sent_at is not null and old.results_sent_at is null then
    update team set audition_open = false where id = new.team_id and (audition_open or audition_stage not in ('answers', 'published'));
  end if;
  return null;
end $$;
drop trigger if exists audition_results_stage on audition_candidate;
create trigger audition_results_stage after update of results_sent_at on audition_candidate for each row execute function trg_audition_results_stage();

-- publishing: silent when a round is cancelled
create or replace function trg_team_published() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.hidden and not new.hidden and coalesce(current_setting('llds.silent_publish', true), '') <> '1' then
    perform audition_admit(new.id);
    perform notify(x, 'message', new.name || ' er offentliggjort', 'Se hvem der er på holdet under Hold.', jsonb_build_object('team_id', new.id)) from team_audience(new.id) x;
  end if;
  return null;
end $$;

-- administrator: cancel the round before any answer has been sent. The sign-ups of this round are removed, the team is
-- visible again exactly as before, and nobody is notified.
create or replace function audition_cancel_round(p_team uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare tm team; n int := 0; begin
  if not i_am_admin() then raise exception 'not allowed'; end if;
  select * into tm from team where id = p_team and school_id = my_school_id(); if tm.id is null then raise exception 'team not found'; end if;
  if exists (select 1 from audition_candidate c where c.team_id = p_team and c.round = tm.audition_round and c.results_sent_at is not null) then
    raise exception 'answers already sent'; end if;
  with del as (delete from audition_candidate c where c.team_id = p_team and c.round = tm.audition_round returning 1) select count(*) into n from del;
  perform set_config('llds.silent_publish', '1', true);
  update team set audition_open = false, hidden = false where id = p_team;
  perform set_config('llds.silent_publish', '', true);
  insert into audit_log(school_id, actor_user, action, detail) values (my_school_id(), auth.uid(), 'audition_cancel', jsonb_build_object('team', p_team, 'signups_removed', n));
  return n;
end $$;
revoke all on function audition_cancel_round(uuid) from public, anon; grant execute on function audition_cancel_round(uuid) to authenticated;

-- backfill the stage of every team (touches no column another trigger listens to)
update team set audition_stage = audition_stage;
