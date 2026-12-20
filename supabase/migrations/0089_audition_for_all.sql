-- 0089: everybody auditions before each season.
--  A. Dancers already on an audition team can sign up for its audition (they have to be picked again).
--  B. Opening an audition tells every member of the school (own notification kind 'audition').
--  C. A dancer who is not picked can be offered a place on another team – the administrator decides; a yes puts the dancer
--     on that team at once, payment follows.
--  D. Publishing: the administrator sees who leaves the team (current dancers not picked this round) and confirms.

-- ------------------------------------------------------------------ A. members may audition for their own team
do $$
declare src text; old_line text := 'if exists (select 1 from membership where person_id = p_person and team_id = p_team) then raise exception ''already member''; end if;';
begin
  select pg_get_functiondef(p.oid) into src from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'apply_audition';
  if src is null then raise exception 'apply_audition not found'; end if;
  if position(old_line in src) > 0 then execute replace(src, old_line, '');
  elsif position('already member' in src) > 0 then raise exception 'member check in apply_audition looks different – not patched'; end if;
end $$;

-- ------------------------------------------------------------------ B. "audition is open" for everyone
create or replace function trg_team_audition_opened() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.admission = 'audition' and new.audition_open and not old.audition_open and not new.archived then
    perform notify(p.id, 'audition', 'Audition er åben: ' || new.name, 'Meld dig til audition fra forsiden i appen.', jsonb_build_object('audition_open', true, 'team_id', new.id))
      from person p where p.school_id = new.school_id and p.status = 'approved' and can_notify(p);
  end if;
  return null;
end $$;
drop trigger if exists team_audition_opened on team;
create trigger team_audition_opened after update of audition_open on team for each row execute function trg_team_audition_opened();

-- ------------------------------------------------------------------ C. offer of a place on another team
alter table audition_candidate add column if not exists offer_team_id uuid references team(id) on delete set null;
alter table audition_candidate add column if not exists offer_status text;          -- offered | accepted | declined
alter table audition_candidate add column if not exists offer_sent_at timestamptz;
alter table audition_candidate add column if not exists pay_requested_at timestamptz;   -- see E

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
    (select e.place from event e where e.id = t.audition_event_id) as audition_place,
    -- the offer is the administrator's until it has been sent: the dancer (and the trainers) first see it then
    case when c.offer_sent_at is not null or i_am_admin() then c.offer_team_id end as offer_team_id,
    case when c.offer_sent_at is not null or i_am_admin() then (select o.name from team o where o.id = c.offer_team_id) end as offer_team_name,
    case when c.offer_sent_at is not null or i_am_admin() then c.offer_status end as offer_status,
    c.offer_sent_at,
    -- E: the payment request goes out when the team is published; the dancer then picks a plan and pays
    c.pay_requested_at,
    (c.status = 'accepted' and c.pay_requested_at is not null and not t.hidden
      and not exists (select 1 from web_signup w where w.dancer_id = c.person_id and w.team_id = c.team_id and w.status <> 'cancelled')) as pay_due
  from audition_candidate c join team t on t.id = c.team_id;

create or replace function audition_offer_send(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c audition_candidate; tm team; ot team; begin
  select * into c from audition_candidate where id = p_id;
  if c.id is null or c.offer_team_id is null or c.offer_sent_at is not null then return; end if;
  select * into tm from team where id = c.team_id; select * into ot from team where id = c.offer_team_id;
  update audition_candidate set offer_sent_at = now(), offer_status = 'offered' where id = p_id;
  perform notify_mail(x, 'message', 'Du tilbydes plads på ' || ot.name,
      'Du blev ikke udtaget til ' || tm.name || ' denne gang – men danseskolen vil gerne tilbyde dig plads på ' || ot.name || '. Svar på forsiden i appen.',
      jsonb_build_object('audition_team', c.team_id, 'offer_team', c.offer_team_id))
    from (select c.person_id as x union select g.parent_id from guardian g where g.child_id = c.person_id) q;
end $$;
revoke all on function audition_offer_send(uuid) from public, anon, authenticated;

-- administrator: offer another team (null = take the offer back). Goes out with the answers, or at once if they are already sent.
create or replace function audition_offer(p_id uuid, p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c audition_candidate; begin
  if not i_am_admin() then raise exception 'not allowed'; end if;
  select * into c from audition_candidate where id = p_id and school_id = my_school_id(); if c.id is null then raise exception 'unknown'; end if;
  if p_team is not null and (p_team = c.team_id or not exists (select 1 from team where id = p_team and school_id = c.school_id and not archived)) then raise exception 'unknown team'; end if;
  if c.offer_status = 'accepted' then raise exception 'offer already accepted'; end if;
  update audition_candidate set offer_team_id = p_team, offer_status = case when p_team is null then null else 'offered' end, offer_sent_at = null where id = p_id;
  if p_team is not null and c.results_sent_at is not null and c.status not in ('selected','accepted') then perform audition_offer_send(p_id); end if;
end $$;
grant execute on function audition_offer(uuid, uuid) to authenticated;

create or replace function trg_audition_offer_sent() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.results_sent_at is null and new.results_sent_at is not null and new.offer_team_id is not null and new.offer_sent_at is null
     and new.status not in ('selected','accepted') then
    perform audition_offer_send(new.id);
  end if;
  return null;
end $$;
drop trigger if exists audition_offer_sent on audition_candidate;
create trigger audition_offer_sent after update of results_sent_at on audition_candidate for each row execute function trg_audition_offer_sent();

-- the dancer (or a parent) answers the offer: yes = on the other team at once, then the payment (same shape as audition_respond)
create or replace function audition_offer_respond(p_id uuid, p_accept boolean, p_plan text default 'full') returns jsonb
language plpgsql security definer set search_path = public as $$
declare c audition_candidate; ot team; me uuid := my_person_id(); q record; ref text; wid uuid; fn text; begin
  select * into c from audition_candidate where id = p_id; if c.id is null then raise exception 'unknown'; end if;
  if not (c.person_id = me or c.person_id in (select my_people())) then raise exception 'not your person'; end if;
  if c.offer_team_id is null or c.offer_sent_at is null or coalesce(c.offer_status, '') <> 'offered' then raise exception 'no offer'; end if;
  select * into ot from team where id = c.offer_team_id; select first_name into fn from person where id = c.person_id;
  if not p_accept then
    update audition_candidate set offer_status = 'declined', responded_at = now() where id = p_id;
    perform notify_admins(c.school_id, 'signup', fn || ' takkede nej til pladsen på ' || ot.name, 'Tilbuddet kom efter audition.', jsonb_build_object('audition_team', c.team_id));
    return jsonb_build_object('ok', true);
  end if;
  update audition_candidate set offer_status = 'accepted', responded_at = now() where id = p_id;
  insert into membership(person_id, team_id, role) values (c.person_id, ot.id, 'dancer') on conflict do nothing;
  if exists (select 1 from web_signup where dancer_id = c.person_id and team_id = ot.id and status <> 'cancelled') then return jsonb_build_object('ok', true, 'already', true); end if;
  select * into q from season_quote(ot.id, me, p_plan);
  ref := left(ot.name, 18) || ' ' || fn;
  insert into web_signup(school_id, dancer_id, contact_id, team_id, plan, amount_dkk, amount_before_dkk, discount_pct, installments, fee_dkk, per_rate_dkk, price_note, reference, source)
  values (ot.school_id, c.person_id, me, ot.id, p_plan, q.amount, q.before, q.discount_pct, q.installments, q.fee, q.per_rate, q.note, ref, 'audition') returning id into wid;
  perform notify_admins(ot.school_id, 'signup', fn || ' har sagt ja til pladsen på ' || ot.name, coalesce(q.amount || ' kr. afventer betaling.', 'Betaling aftales.'), jsonb_build_object('audition_team', c.team_id));
  return jsonb_build_object('ok', true, 'id', wid, 'reference', ref, 'amount_dkk', q.amount, 'amount_before_dkk', q.before, 'discount_pct', q.discount_pct, 'team', ot.name, 'installments', q.installments, 'fee_dkk', q.fee, 'per_rate_dkk', q.per_rate, 'note', q.note);
end $$;
grant execute on function audition_offer_respond(uuid, boolean, text) to authenticated;

-- ------------------------------------------------------------------ D. publishing with the list of dancers who leave
-- The team's roster when it is published = the dancers who have ACCEPTED their place. Current dancers without an accepted
-- place are proposed to leave: 'not_selected' (not picked / said no / never auditioned) or 'no_answer' (picked, has not
-- answered yet – comes back on the team by accepting later). Empty until answers have been sent in this round, so a team
-- hidden by mistake, or before anything is decided, never proposes to remove anybody.
drop function if exists audition_leavers(uuid);
create function audition_leavers(p_team uuid) returns table (person_id uuid, name text, reason text)
language sql stable security definer set search_path = public as $$
  select m.person_id, person_name(m.person_id),
    case when exists (select 1 from audition_candidate c where c.team_id = p_team and c.round = t.audition_round and c.person_id = m.person_id and c.status = 'selected') then 'no_answer' else 'not_selected' end
  from membership m join team t on t.id = m.team_id
  where i_am_admin() and m.team_id = p_team and t.school_id = my_school_id() and m.role = 'dancer'
    and exists (select 1 from audition_candidate c where c.team_id = p_team and c.round = t.audition_round and c.results_sent_at is not null)
    and not exists (select 1 from audition_candidate c where c.team_id = p_team and c.round = t.audition_round and c.person_id = m.person_id and c.status = 'accepted')
  order by 2
$$;
revoke all on function audition_leavers(uuid) from public, anon; grant execute on function audition_leavers(uuid) to authenticated;

-- ------------------------------------------------------------------ E. accept first (binding, no payment), pay after publishing
-- 1) only an accepted place puts a dancer on the team (was: picked or accepted)
create or replace function audition_admit(p_team uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n int; begin
  with ins as (
    insert into membership(person_id, team_id, role)
      select c.person_id, c.team_id, 'dancer' from audition_candidate c join team t on t.id = c.team_id
      where c.team_id = p_team and c.round = t.audition_round and c.status = 'accepted' and not t.hidden
      on conflict do nothing returning person_id),
  ok as (
    update person set status = 'approved', updated_at = now()
      where status = 'pending' and id in (select person_id from ins union select g.parent_id from guardian g where g.child_id in (select person_id from ins))
      returning id)
  select count(*) into n from ins;
  return n;
end $$;

-- 2) accepting while the team is still hidden is binding but creates no payment yet
do $$ declare d text; n text; begin
  d := pg_get_functiondef('audition_respond(uuid,boolean,text)'::regprocedure);
  if position('binding accept' in d) = 0 then
    n := replace(d, E'  update audition_candidate set status = ''accepted'', responded_at = now() where id = p_id;\n',
      E'  update audition_candidate set status = ''accepted'', responded_at = now() where id = p_id;\n'
      || E'  if tm.hidden then   -- binding accept: the payment request follows when the team is published\n'
      || E'    perform notify(s, ''signup'', fn || '' har accepteret pladsen på '' || tm.name, ''Bindende accept. Betalingen sendes ud, når holdet offentliggøres.'', jsonb_build_object(''audition_team'', c.team_id)) from audition_staff_ids(c.team_id) s;\n'
      || E'    perform notify_admins(tm.school_id, ''signup'', fn || '' har accepteret pladsen på '' || tm.name, ''Bindende accept. Betalingen sendes ud, når holdet offentliggøres.'', jsonb_build_object(''audition_team'', c.team_id));\n'
      || E'    return jsonb_build_object(''ok'', true, ''pending'', true, ''team'', tm.name);\n'
      || E'  end if;\n');
    if n = d then raise exception 'audition_respond: accept line not found'; end if;
    execute n;
  end if;
end $$;

-- 3) the payment request: to every dancer with an accepted place in this round who has no payment yet
create or replace function audition_request_payment(p_team uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n int := 0; tm team; r record; begin
  if not i_am_admin() then raise exception 'not allowed'; end if;
  select * into tm from team where id = p_team and school_id = my_school_id(); if tm.id is null then raise exception 'team not found'; end if;
  if tm.hidden then raise exception 'publish the team first'; end if;
  for r in update audition_candidate c set pay_requested_at = now()
      where c.team_id = p_team and c.round = tm.audition_round and c.status = 'accepted' and c.pay_requested_at is null
        and not exists (select 1 from web_signup w where w.dancer_id = c.person_id and w.team_id = c.team_id and w.status <> 'cancelled')
      returning c.person_id loop
    n := n + 1;
    perform notify_mail(x, 'message', 'Betaling for ' || tm.name, 'Holdet er offentliggjort. Vælg betaling på forsiden i appen – så er din plads helt på plads.', jsonb_build_object('audition_team', p_team))
      from (select r.person_id as x union select g.parent_id from guardian g where g.child_id = r.person_id) q;
  end loop;
  return n;
end $$;
revoke all on function audition_request_payment(uuid) from public, anon; grant execute on function audition_request_payment(uuid) to authenticated;

-- 4) the dancer (or a parent) picks a plan for an accepted place: creates the payment (same shape as audition_respond)
create or replace function audition_pay(p_id uuid, p_plan text default 'full') returns jsonb
language plpgsql security definer set search_path = public as $$
declare c audition_candidate; tm team; me uuid := my_person_id(); q record; ref text; wid uuid; fn text; begin
  select * into c from audition_candidate where id = p_id; if c.id is null then raise exception 'unknown'; end if;
  if not (c.person_id = me or c.person_id in (select my_people())) then raise exception 'not your person'; end if;
  if c.status <> 'accepted' then raise exception 'not accepted'; end if;
  select * into tm from team where id = c.team_id; if tm.hidden then raise exception 'not published yet'; end if;
  if exists (select 1 from web_signup where dancer_id = c.person_id and team_id = c.team_id and status <> 'cancelled') then return jsonb_build_object('ok', true, 'already', true); end if;
  select first_name into fn from person where id = c.person_id;
  select * into q from season_quote(tm.id, me, p_plan);
  ref := left(tm.name, 18) || ' ' || fn;
  insert into web_signup(school_id, dancer_id, contact_id, team_id, plan, amount_dkk, amount_before_dkk, discount_pct, installments, fee_dkk, per_rate_dkk, price_note, reference, source)
  values (tm.school_id, c.person_id, me, tm.id, p_plan, q.amount, q.before, q.discount_pct, q.installments, q.fee, q.per_rate, q.note, ref, 'audition') returning id into wid;
  return jsonb_build_object('ok', true, 'id', wid, 'reference', ref, 'amount_dkk', q.amount, 'amount_before_dkk', q.before, 'discount_pct', q.discount_pct, 'team', tm.name, 'installments', q.installments, 'fee_dkk', q.fee, 'per_rate_dkk', q.per_rate, 'note', q.note);
end $$;
revoke all on function audition_pay(uuid, text) from public, anon; grant execute on function audition_pay(uuid, text) to authenticated;

-- 5) administrator: publish the team. The dancers in p_remove (only ever from audition_leavers) leave the team first; the
--    accepted dancers come on the team (trigger team_published) and – unless switched off – get the payment request.
drop function if exists publish_team(uuid, uuid[]);
create or replace function publish_team(p_team uuid, p_remove uuid[] default '{}', p_request_pay boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int := 0; r int := 0; begin
  if not i_am_admin() then raise exception 'not allowed'; end if;
  if not exists (select 1 from team where id = p_team and school_id = my_school_id()) then raise exception 'team not found'; end if;
  with del as (delete from membership m where m.team_id = p_team and m.role = 'dancer' and m.person_id = any(coalesce(p_remove, '{}'))
      and m.person_id in (select l.person_id from audition_leavers(p_team) l) returning 1)
  select count(*) into n from del;
  update team set hidden = false where id = p_team;
  if p_request_pay then r := audition_request_payment(p_team); end if;
  insert into audit_log(school_id, actor_user, action, detail) values (my_school_id(), auth.uid(), 'team_publish', jsonb_build_object('team', p_team, 'removed', n, 'pay_requests', r));
  return jsonb_build_object('removed', n, 'pay_requests', r);
end $$;
revoke all on function publish_team(uuid, uuid[], boolean) from public, anon; grant execute on function publish_team(uuid, uuid[], boolean) to authenticated;
