-- 0091: who is asked to pay, who is told when it is paid, and parents answering for dancers under 18.
--  A. pay_recipients(dancer): under 13 → the parents only; 13 and older → the dancer and the parents; no parents → the dancer.
--     Used by the payment request after an audition and by the administrator's payment request.
--  B. When a payment (or a rate) is registered, everybody who was asked gets a confirmation.
--  C. A dancer under 18 with a parent in the app can sign up for an audition, but the parent answers a binding place and
--     pays; signing up for an ordinary team is sent to the parent (ask_parent_signup). The parent is told at each step.

create or replace function needs_parent(p_person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select person_age(p) < 18 from person p where p.id = p_person), false)
     and exists (select 1 from guardian g where g.child_id = p_person)
$$;
-- for the app: me, or a person I may act for (an administrator looking at the app as somebody else)
create or replace function i_need_parent(p_person uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_person is null or p_person = my_person_id() or p_person in (select my_people()) or i_am_admin()
    then needs_parent(coalesce(p_person, my_person_id())) else false end $$;
revoke all on function i_need_parent(uuid) from public, anon; grant execute on function i_need_parent(uuid) to authenticated;
revoke all on function needs_parent(uuid) from public, anon; grant execute on function needs_parent(uuid) to authenticated;

create or replace function pay_recipients(p_dancer uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select g.parent_id from guardian g where g.child_id = p_dancer
  union
  select p.id from person p where p.id = p_dancer
    and (not exists (select 1 from guardian g where g.child_id = p_dancer) or coalesce(person_age(p), 99) >= 13)
$$;
revoke all on function pay_recipients(uuid) from public, anon, authenticated;

-- the dancer's card must know that the parent answers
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
    case when c.offer_sent_at is not null or i_am_admin() then c.offer_team_id end as offer_team_id,
    case when c.offer_sent_at is not null or i_am_admin() then (select o.name from team o where o.id = c.offer_team_id) end as offer_team_name,
    case when c.offer_sent_at is not null or i_am_admin() then c.offer_status end as offer_status,
    c.offer_sent_at,
    c.pay_requested_at,
    (c.status = 'accepted' and c.pay_requested_at is not null and not t.hidden
      and not exists (select 1 from web_signup w where w.dancer_id = c.person_id and w.team_id = c.team_id and w.status <> 'cancelled')) as pay_due,
    needs_parent(c.person_id) as needs_parent
  from audition_candidate c join team t on t.id = c.team_id;

-- ---------------------------------------------------------------- A. who is asked to pay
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
    perform notify_mail(x, 'message', 'Betaling for ' || tm.name, person_name(r.person_id) || ': holdet er offentliggjort. Vælg betaling på forsiden i appen – så er pladsen helt på plads.', jsonb_build_object('audition_team', p_team))
      from pay_recipients(r.person_id) x;
  end loop;
  return n;
end $$;

-- small helper: put a line in front of (or after) a known line of an existing function, once
create or replace function pg_temp.patch_fn(p_fn regprocedure, p_mark text, p_find text, p_new text) returns void language plpgsql as $$
declare d text; n text; begin
  d := pg_get_functiondef(p_fn);
  if position(p_mark in d) > 0 then return; end if;
  n := replace(d, p_find, p_new);
  if n = d then raise exception '%: line not found', p_fn; end if;
  execute n;
end $$;

-- the administrator's own payment request follows the same rule
select pg_temp.patch_fn('request_payment(uuid,uuid[],text,integer,integer,text)', 'pay_recipients',
  E'    perform notify(contact, ''payment'',', E'    perform notify(x, ''payment'',');
select pg_temp.patch_fn('request_payment(uuid,uuid[],text,integer,integer,text)', 'from pay_recipients',
  E'jsonb_build_object(''payment_id'', wid));\n    if contact <> pid then perform notify(pid, ''payment'', ''Betaling: '' || tm.name, amount || '' kr.'', jsonb_build_object(''payment_id'', wid)); end if;',
  E'jsonb_build_object(''payment_id'', wid)) from pay_recipients(pid) x;');

-- ---------------------------------------------------------------- B. confirmation to everybody who was asked
create or replace function trg_web_signup_first_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rates_paid >= 1 and (old.rates_paid is null or old.rates_paid < 1) and new.status <> 'paid' then
    insert into membership(person_id, team_id, role) values (new.dancer_id, new.team_id, 'dancer') on conflict do nothing;
    update person set status = 'approved', updated_at = now() where id in (new.dancer_id, new.contact_id) and status = 'pending';
  end if; return new;       -- the "rate received" message now comes from web_signup_paid_notify, to everybody who was asked
end $$;

create or replace function trg_web_signup_paid_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare tm text; ttl text; body text; begin
  if (new.status = 'paid' and old.status is distinct from 'paid') or coalesce(new.rates_paid, 0) > coalesce(old.rates_paid, 0) then
    select name into tm from team where id = new.team_id;
    ttl := case when new.status = 'paid' then 'Betaling modtaget ✓ – ' || coalesce(tm, '')
                else 'Rate ' || new.rates_paid || ' af ' || new.installments || ' modtaget ✓ – ' || coalesce(tm, '') end;
    body := person_name(new.dancer_id) || case when new.status = 'paid' and new.amount_dkk is not null then ' · ' || new.amount_dkk || ' kr.' else '' end;
    perform notify(x, 'payment', ttl, body, jsonb_build_object('payment_id', new.id))
      from (select pay_recipients(new.dancer_id) as x union select new.contact_id) r where x is not null;
  end if;
  return null;
end $$;
drop trigger if exists web_signup_paid_notify on web_signup;
create trigger web_signup_paid_notify after update on web_signup for each row execute function trg_web_signup_paid_notify();

-- ---------------------------------------------------------------- C. the parent answers and pays for a dancer under 18
select pg_temp.patch_fn('audition_respond(uuid,boolean,text)', 'parent must answer',
  E'  if c.status <> ''selected'' then raise exception ''not selected''; end if;',
  E'  if c.person_id = me and needs_parent(me) then raise exception ''parent must answer''; end if;\n  if c.status <> ''selected'' then raise exception ''not selected''; end if;');
select pg_temp.patch_fn('audition_offer_respond(uuid,boolean,text)', 'parent must answer',
  E'  if c.offer_team_id is null or c.offer_sent_at is null',
  E'  if c.person_id = me and needs_parent(me) then raise exception ''parent must answer''; end if;\n  if c.offer_team_id is null or c.offer_sent_at is null');
select pg_temp.patch_fn('audition_pay(uuid,text)', 'parent must answer',
  E'  if c.status <> ''accepted'' then raise exception ''not accepted''; end if;',
  E'  if c.person_id = me and needs_parent(me) then raise exception ''parent must answer''; end if;\n  if c.status <> ''accepted'' then raise exception ''not accepted''; end if;');
select pg_temp.patch_fn('app_signup_team(uuid,uuid,text)', 'parent must sign up',
  E'  select * into tm from team where id = p_team and school_id = my_school_id() and not archived and visibility = ''public'';',
  E'  if p_person = me and needs_parent(me) then raise exception ''parent must sign up''; end if;\n  select * into tm from team where id = p_team and school_id = my_school_id() and not archived and visibility = ''public'';');
-- the parent is told when the child signs up for an audition
select pg_temp.patch_fn('apply_audition(uuid,uuid)', 'needs_parent',
  E'  perform notify(s, ''signup'', ''Ny til audition: '' || tm.name,',
  E'  if p_person = me and needs_parent(me) then\n    perform notify_mail(g.parent_id, ''message'', fn || '' har meldt sig til audition – '' || tm.name, ''Du får besked, når der er svar. Det er dig, der accepterer pladsen og betaler.'', jsonb_build_object(''audition_team'', p_team)) from guardian g where g.child_id = me;\n  end if;\n  perform notify(s, ''signup'', ''Ny til audition: '' || tm.name,');

-- a dancer under 18 asks the parent to sign up and pay for an ordinary team
create or replace function ask_parent_signup(p_team uuid, p_person uuid default null) returns integer
language plpgsql security definer set search_path = public as $$
declare me uuid := coalesce(p_person, my_person_id()); tm team; fn text; n int := 0; begin
  if my_person_id() is null or not i_am_approved() then raise exception 'not allowed'; end if;
  if me <> my_person_id() and not i_am_admin() then raise exception 'not allowed'; end if;   -- an administrator may try it as a test person
  select * into tm from team where id = p_team and school_id = my_school_id() and not archived; if tm.id is null then raise exception 'unknown team'; end if;
  if not exists (select 1 from guardian g where g.child_id = me) then raise exception 'no parent'; end if;
  if exists (select 1 from notification x join guardian g on g.parent_id = x.person_id where g.child_id = me and x.ref->>'join_team' = p_team::text and x.ref->>'person_id' = me::text and x.created_at > now() - interval '1 day') then
    return 0; end if;                                             -- already asked today
  select first_name into fn from person where id = me;
  with s as (select notify_mail(g.parent_id, 'message', fn || ' vil gerne tilmeldes ' || tm.name, 'Åbn appen og tryk Tilmeld hold på forsiden – så tilmelder og betaler du for ' || fn || '.', jsonb_build_object('join_team', p_team, 'person_id', me)) from guardian g where g.child_id = me)
  select count(*) into n from s;
  return n;
end $$;
revoke all on function ask_parent_signup(uuid, uuid) from public, anon; grant execute on function ask_parent_signup(uuid, uuid) to authenticated;
