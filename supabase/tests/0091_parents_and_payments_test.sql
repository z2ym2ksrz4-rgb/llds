begin;
insert into school(id,slug,name) values ('00000000-0000-0000-0000-0000000000a1','t','T');
insert into auth.users(id) select ('00000000-0000-0000-0000-00000000000'||g)::uuid from generate_series(1,6) g on conflict do nothing;
-- 1 admin · 2 parent of 3 (teen, 15, own login) and of 4 (child, 9, no login) · 5 adult dancer · 6 teen without parent in the app
insert into person(id,school_id,user_id,first_name,last_name,status,is_admin,birth_date) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000001','Admin','A','approved',true,'1980-01-01'),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000002','Parent','P','approved',false,'1982-01-01'),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000003','Teen','T','approved',false,current_date - interval '15 years 2 months'),
 ('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-0000000000a1',null,'Kid','K','approved',false,current_date - interval '9 years 2 months'),
 ('10000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000005','Adult','D','approved',false,'1995-01-01'),
 ('10000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000006','Solo','S','approved',false,current_date - interval '16 years 2 months');
insert into guardian(parent_id, child_id) values ('10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003'),('10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000004');
insert into team(id,school_id,name,admission,visibility) values ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','AXIS','audition','public'),('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000a1','OPEN','open','public');
grant usage on schema public to authenticated; grant select,insert,update,delete on all tables in schema public to authenticated; grant execute on all functions in schema public to authenticated;
create or replace function pg_temp.as_user(uid text, q text) returns text language plpgsql as $$
declare r text; begin perform set_config('request.jwt.claim.sub', uid, true); set local role authenticated;
  begin execute q into r; exception when others then r := 'REFUSED (' || sqlerrm || ')'; end; reset role; return coalesce(r,'ok'); end $$;

create or replace function pg_temp.names(ids uuid[]) returns text language sql as $$ select coalesce(string_agg(first_name, ',' order by first_name), '-') from person where id = any(ids) $$;
select 'pay recipients teen 15: ' || pg_temp.names(array(select pay_recipients('10000000-0000-0000-0000-000000000003')));
select 'pay recipients kid 9: ' || pg_temp.names(array(select pay_recipients('10000000-0000-0000-0000-000000000004')));
select 'pay recipients adult: ' || pg_temp.names(array(select pay_recipients('10000000-0000-0000-0000-000000000005')));
select 'pay recipients teen without parent: ' || pg_temp.names(array(select pay_recipients('10000000-0000-0000-0000-000000000006')));
select 'needs parent: teen=' || needs_parent('10000000-0000-0000-0000-000000000003') || ' kid=' || needs_parent('10000000-0000-0000-0000-000000000004') || ' adult=' || needs_parent('10000000-0000-0000-0000-000000000005') || ' solo teen=' || needs_parent('10000000-0000-0000-0000-000000000006');
-- audition: the teen signs up herself, the parent is told
select 'open audition: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$update team set audition_open=true where id='20000000-0000-0000-0000-000000000001' returning audition_stage$q$);
delete from notification;
select 'teen applies herself: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select 'ok '||(apply_audition('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000003') is not null)$q$);
select 'parent told about the sign-up: ' || count(*) from notification where person_id='10000000-0000-0000-0000-000000000002' and title like 'Teen har meldt sig til audition%';
select 'parent applies for the kid: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000002', $q$select 'ok '||(apply_audition('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000004') is not null)$q$);
select 'adult applies: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000005', $q$select 'ok '||(apply_audition('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000005') is not null)$q$);
update audition_candidate set status='selected' where team_id='20000000-0000-0000-0000-000000000001';
select 'admin sends answers: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select audition_send_results('20000000-0000-0000-0000-000000000001')::text$q$);
select 'teen accepts herself: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select audition_respond((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000003'), true)::text$q$);
select 'teen sees needs_parent in view: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select bool_and(needs_parent)::text from audition_candidate_view where person_id='10000000-0000-0000-0000-000000000003'$q$);
select 'parent accepts for teen: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000002', $q$select audition_respond((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000003'), true)->>'pending'$q$);
select 'parent accepts for kid: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000002', $q$select audition_respond((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000004'), true)->>'pending'$q$);
select 'adult accepts: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000005', $q$select audition_respond((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000005'), true)->>'pending'$q$);
delete from notification;
select 'admin publishes: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select publish_team('20000000-0000-0000-0000-000000000001')::text$q$);
select 'payment request went to: ' || coalesce(string_agg(first_name, ',' order by first_name), '-') from (select distinct pe.first_name from notification n join person pe on pe.id = n.person_id where n.title like 'Betaling for%') x;
select 'requests per person: ' || string_agg(first_name || '=' || c, ', ' order by first_name) from (select pe.first_name, count(*) c from notification n join person pe on pe.id = n.person_id where n.title like 'Betaling for%' group by 1) x;
select 'teen picks payment herself: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select audition_pay((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000003'))::text$q$);
select 'parent picks payment for teen: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000002', $q$select (audition_pay((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000003'))->>'ok')$q$);
select 'parent picks payment for kid: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000002', $q$select (audition_pay((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000004'))->>'ok')$q$);
delete from notification;
select 'admin marks teen paid: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select 'ok'||coalesce(mark_payment_paid((select id from web_signup where dancer_id='10000000-0000-0000-0000-000000000003'))::text,'')$q$);
select 'paid confirmation (teen) went to: ' || coalesce(string_agg(first_name, ',' order by first_name), '-') from (select distinct pe.first_name from notification n join person pe on pe.id = n.person_id where n.title like 'Betaling modtaget%') x;
delete from notification;
select 'admin marks kid paid: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select 'ok'||coalesce(mark_payment_paid((select id from web_signup where dancer_id='10000000-0000-0000-0000-000000000004'))::text,'')$q$);
select 'paid confirmation (kid) went to: ' || coalesce(string_agg(first_name, ',' order by first_name), '-') from (select distinct pe.first_name from notification n join person pe on pe.id = n.person_id where n.title like 'Betaling modtaget%') x;
-- ordinary team: the teen asks the parent
delete from notification;
select 'teen signs up for open team herself: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select app_signup_team('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003','full')::text$q$);
select 'teen asks parent: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select ask_parent_signup('20000000-0000-0000-0000-000000000002')::text$q$);
select 'teen asks again same day: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select ask_parent_signup('20000000-0000-0000-0000-000000000002')::text$q$);
select 'parent got: ' || coalesce(string_agg(title, ' | '), '-') from notification where person_id='10000000-0000-0000-0000-000000000002';
select 'parent signs teen up: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000002', $q$select (app_signup_team('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003','full') ? 'id')::text$q$);
select 'solo teen (no parent in app) signs up herself: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000006', $q$select (app_signup_team('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000006','full') ? 'id')::text$q$);
select 'adult asks parent: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000005', $q$select ask_parent_signup('20000000-0000-0000-0000-000000000002')::text$q$);
-- the administrator's own payment request
delete from notification;
select 'admin requests payment for kid+adult: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select request_payment('20000000-0000-0000-0000-000000000002', array['10000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000005']::uuid[], 'full', 1000)::text$q$);
select 'admin request went to: ' || coalesce(string_agg(first_name, ',' order by first_name), '-') from (select distinct pe.first_name from notification n join person pe on pe.id = n.person_id where n.title like 'Betaling:%') x;
rollback;
