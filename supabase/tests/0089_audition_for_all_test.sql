begin;
insert into school(id,slug,name) values ('00000000-0000-0000-0000-0000000000a1','t','T');
insert into auth.users(id) select ('00000000-0000-0000-0000-00000000000'||g)::uuid from generate_series(1,5) g on conflict do nothing;
-- 1 admin, 2 trainer of AXIS, 3 dancer of AXIS, 4 trainer of OTHER, 5 parent of child 6 (dancer AXIS)
insert into person(id,school_id,user_id,first_name,last_name,status,is_admin) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000001','Admin','A','approved',true),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000002','Trainer','A','approved',false),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000003','Dancer','A','approved',false),
 ('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000004','Other','T','approved',false),
 ('10000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000005','Parent','P','approved',false),
 ('10000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-0000000000a1',null,'Child','C','approved',false);
insert into guardian(parent_id, child_id) values ('10000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000006');
insert into team(id,school_id,name,admission) values ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','AXIS','audition'),('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000a1','OTHER','open');
insert into membership(person_id,team_id,role) values
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','trainer'),
 ('10000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000001','dancer'),
 ('10000000-0000-0000-0000-000000000006','20000000-0000-0000-0000-000000000001','dancer'),
 ('10000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000002','trainer'),
 ('10000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000002','dancer');
insert into room(id,school_id,name) values ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','Store');
insert into session(school_id,team_id,room_id,starts_at,ends_at) values
 ('00000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',now()+interval '1 day',now()+interval '1 day 1 hour'),
 ('00000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001',now()+interval '2 day',now()+interval '2 day 1 hour');
insert into post(school_id,team_id,channel,author_id,body) values ('00000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-000000000001','team','10000000-0000-0000-0000-000000000002','secret'),('00000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-000000000002','team','10000000-0000-0000-0000-000000000004','open');
insert into folder(id,school_id,team_id,name) values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-000000000001','Musik');
insert into media(folder_id,uploader_id,storage_path) values ('40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','x/folders/40000000-0000-0000-0000-000000000001/a.mp3');
insert into video(team_id,uploader_id,title,storage_path) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','v','x/videos/a.mp4');
insert into formation_set(team_id,title,created_by) values ('20000000-0000-0000-0000-000000000001','f','10000000-0000-0000-0000-000000000002');
insert into message(school_id,author_id,title,body,audience) values ('00000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-000000000002','m','b','{"teams":["20000000-0000-0000-0000-000000000001"]}');
grant usage on schema public to authenticated; grant select,insert,update,delete on all tables in schema public to authenticated; grant execute on all functions in schema public to authenticated;
create or replace function pg_temp.probe(label text, uid text) returns text language plpgsql as $$
declare r text; begin
  perform set_config('request.jwt.claim.sub', uid, true);
  set local role authenticated;
  select format('%s: sessions=%s posts=%s folders=%s media=%s videos=%s formations=%s messages=%s members_axis=%s dancers_rpc=%s busy=%s myteams=%s audience=%s',
    label, (select count(*) from session), (select count(*) from post), (select count(*) from folder), (select count(*) from media), (select count(*) from video),
    (select count(*) from formation_set), (select count(*) from message), (select count(*) from membership where team_id='20000000-0000-0000-0000-000000000001'),
    (select count(*) from team_dancers('20000000-0000-0000-0000-000000000001')), (select count(*) from busy_slots(now(), now()+interval '7 day')),
    (select count(*) from my_team_ids()), (select count(*) from team_audience('20000000-0000-0000-0000-000000000001'))) into r;
  reset role; return r; end $$;
-- 0089: everybody auditions; offer of another team; publish with leavers
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000007') on conflict do nothing;
insert into person(id,school_id,user_id,first_name,last_name,status,is_admin) values ('10000000-0000-0000-0000-000000000007','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000007','Cand','New','approved',false);
insert into team(id,school_id,name,admission) values ('20000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000a1','THIRD','open');
create or replace function pg_temp.as_user(uid text, q text) returns text language plpgsql as $$
declare r text; begin perform set_config('request.jwt.claim.sub', uid, true); set local role authenticated;
  begin execute q into r; exception when others then r := 'REFUSED (' || sqlerrm || ')'; end; reset role; return coalesce(r,'ok'); end $$;
delete from notification;
select 'admin opens audition: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$update team set audition_open = true where id='20000000-0000-0000-0000-000000000001' returning 'hidden='||hidden$q$);
select 'stage after opening: ' || (select audition_stage||'/hidden='||hidden||'/open='||audition_open from team where id='20000000-0000-0000-0000-000000000001');
select 'audition notifications: ' || count(*) || ' (kinds: ' || string_agg(distinct kind, ',') || ')' from notification where kind = 'audition';
select 'member applies to own team: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select 'ok '||(apply_audition('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000003') is not null)$q$);
select 'new dancer applies: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000007', $q$select 'ok '||(apply_audition('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000007') is not null)$q$);
select 'admin closes sign-up: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$update team set audition_open=false where id='20000000-0000-0000-0000-000000000001' returning audition_stage$q$);
select 'apply after closing: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000007', $q$select apply_audition('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000007')::text$q$);
select 'trainer decides: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000002', $q$select audition_decide((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000007'),'selected',null,null)::text || audition_decide((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000003'),'declined',null,null)::text$q$);
select 'trainer offers another team: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000002', $q$select audition_offer((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000003'),'20000000-0000-0000-0000-000000000003')::text$q$);
select 'admin offers another team: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select 'ok'||audition_offer((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000003'),'20000000-0000-0000-0000-000000000003')::text$q$);
select 'offer before answers are sent: status=' || offer_status || ' sent=' || (offer_sent_at is not null) from audition_candidate where person_id='10000000-0000-0000-0000-000000000003';
select 'dancer sees unsent offer: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select coalesce(max(offer_team_name),'-')||' / '||coalesce(max(offer_status),'-') from audition_candidate_view$q$);
select 'leavers before answers are sent: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select count(*)::text from audition_leavers('20000000-0000-0000-0000-000000000001')$q$);
select 'admin sends answers: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select audition_send_results('20000000-0000-0000-0000-000000000001')::text$q$);
select 'stage after answers: ' || (select audition_stage||'/hidden='||hidden||'/open='||audition_open from team where id='20000000-0000-0000-0000-000000000001');
select 'cancel after answers: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select audition_cancel_round('20000000-0000-0000-0000-000000000001')::text$q$);
select 'offer after answers: status=' || offer_status || ' sent=' || (offer_sent_at is not null) || ' offer-notifications=' || (select count(*) from notification where title like 'Du tilbydes%') from audition_candidate where person_id='10000000-0000-0000-0000-000000000003';
select 'dancer sees offer in view: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select coalesce(max(offer_team_name),'-')||' / '||coalesce(max(offer_status),'-') from audition_candidate_view$q$);
select 'leavers (admin): ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select string_agg(name, ', ' order by name) from audition_leavers('20000000-0000-0000-0000-000000000001')$q$);
select 'leavers (trainer): ' || pg_temp.as_user('00000000-0000-0000-0000-000000000002', $q$select count(*)::text from audition_leavers('20000000-0000-0000-0000-000000000001')$q$);
select 'leavers with reason (admin): ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select string_agg(name||'='||reason, ', ' order by name) from audition_leavers('20000000-0000-0000-0000-000000000001')$q$);
select 'selected dancer accepts while hidden: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000007', $q$select audition_respond((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000007' and team_id='20000000-0000-0000-0000-000000000001'), true)::text$q$);
select 'after binding accept: status=' || c.status || ' member=' || exists(select 1 from membership m where m.person_id=c.person_id and m.team_id=c.team_id) || ' payments=' || (select count(*) from web_signup w where w.dancer_id=c.person_id and w.team_id=c.team_id) from audition_candidate c where c.person_id='10000000-0000-0000-0000-000000000007' and c.team_id='20000000-0000-0000-0000-000000000001';
select 'pay before publish: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000007', $q$select audition_pay((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000007' and team_id='20000000-0000-0000-0000-000000000001'))::text$q$);
select 'trainer publishes: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000002', $q$select publish_team('20000000-0000-0000-0000-000000000001', array['10000000-0000-0000-0000-000000000003']::uuid[])::text$q$);
select 'admin publishes, removes Dancer A only (+ tries to remove the trainer and the accepted): ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select publish_team('20000000-0000-0000-0000-000000000001', array['10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000007']::uuid[])::text$q$);
select 'AXIS after publish: hidden=' || hidden || ' members=' || (select string_agg(person_name(m.person_id)||':'||m.role, ', ' order by person_name(m.person_id)) from membership m where m.team_id = team.id) from team where name='AXIS';
select 'stage after publish: ' || (select audition_stage||'/hidden='||hidden||'/open='||audition_open from team where id='20000000-0000-0000-0000-000000000001');
select 'payment requests: ' || (select count(*) from notification where title like 'Betaling for%') || ' · dancer sees pay_due=' || pg_temp.as_user('00000000-0000-0000-0000-000000000007', $q$select bool_or(pay_due)::text from audition_candidate_view where team_id='20000000-0000-0000-0000-000000000001'$q$);
select 'dancer picks plan: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000007', $q$select (audition_pay((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000007' and team_id='20000000-0000-0000-0000-000000000001')) - 'id')::text$q$);
select 'after paying choice: payments=' || (select count(*) from web_signup w where w.team_id='20000000-0000-0000-0000-000000000001') || ' · pay_due=' || pg_temp.as_user('00000000-0000-0000-0000-000000000007', $q$select bool_or(pay_due)::text from audition_candidate_view where team_id='20000000-0000-0000-0000-000000000001'$q$);
select 'request again (nothing left): ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select audition_request_payment('20000000-0000-0000-0000-000000000001')::text$q$);
select 'dancer accepts offer: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select (audition_offer_respond((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000003'), true) ->> 'ok')$q$);
select 'THIRD members: ' || coalesce(string_agg(person_name(m.person_id), ', '),'-') || ' · payment rows=' || (select count(*) from web_signup where team_id='20000000-0000-0000-0000-000000000003') from membership m where m.team_id='20000000-0000-0000-0000-000000000003';
select 'accept twice: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000003', $q$select (audition_offer_respond((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000003'), true) ->> 'ok')$q$);
-- 0090: cancel a round opened by mistake
select 'second team opened: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$update team set admission='audition', audition_open=true where id='20000000-0000-0000-0000-000000000002' returning audition_stage||'/hidden='||hidden$q$);
select 'someone signs up: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000007', $q$select 'ok '||(apply_audition('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000007') is not null)$q$);
select 'trainer cancels: ' || pg_temp.as_user('00000000-0000-0000-0000-000000000002', $q$select audition_cancel_round('20000000-0000-0000-0000-000000000002')::text$q$);
select 'notifications before cancel: ' || count(*) from notification;
select 'admin cancels: removed=' || pg_temp.as_user('00000000-0000-0000-0000-000000000001', $q$select audition_cancel_round('20000000-0000-0000-0000-000000000002')::text$q$);
select 'after cancel: ' || audition_stage||'/hidden='||hidden||'/open='||audition_open || ' · candidates=' || (select count(*) from audition_candidate where team_id='20000000-0000-0000-0000-000000000002') || ' · notifications=' || (select count(*) from notification) from team where id='20000000-0000-0000-0000-000000000002';
rollback;
