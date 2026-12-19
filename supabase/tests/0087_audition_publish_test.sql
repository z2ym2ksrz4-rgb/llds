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
-- 0087: brief closed, selected dancers join on publish, public schedule
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000007'),('00000000-0000-0000-0000-000000000008') on conflict do nothing;
insert into person(id,school_id,user_id,first_name,last_name,status,is_admin) values
 ('10000000-0000-0000-0000-000000000007','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000007','Cand','Selected','pending',false),
 ('10000000-0000-0000-0000-000000000008','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000008','Cand','Waiting','approved',false);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
update team set audition_open = true where id='20000000-0000-0000-0000-000000000001';
insert into audition_candidate(school_id,team_id,person_id,status,round) values
 ('00000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000007','applied',1),
 ('00000000-0000-0000-0000-0000000000a1','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000008','applied',1);
create or replace function pg_temp.brief(label text, uid text) returns text language plpgsql as $$
declare r text; begin perform set_config('request.jwt.claim.sub', uid, true); set local role authenticated;
  select format('%s: team_row_text=%s view_text=%s get_brief=%s part=%s public_sched=%s members_axis=%s', label,
    (select coalesce(audition_text,'-') from team where name='AXIS'), (select coalesce(max(audition_text),'-') from audition_candidate_view),
    coalesce(audition_get_brief('20000000-0000-0000-0000-000000000001')::text,'-'), coalesce(audition_brief_part('20000000-0000-0000-0000-000000000001','text'),'-'),
    (select count(*) from public_schedule where name='AXIS'), (select count(*) from membership where team_id='20000000-0000-0000-0000-000000000001' and role='dancer')) into r;
  reset role; return r; end $$;
do $$ begin perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true); set local role authenticated;
  perform audition_set_brief('20000000-0000-0000-0000-000000000001','https://v/x.mp4','SECRET SONG',null); reset role; end $$;
select '--- brief saved, not sent';
select pg_temp.brief(l,u) from (values ('trainer','00000000-0000-0000-0000-000000000002'),('candidate','00000000-0000-0000-0000-000000000007'),('dancer','00000000-0000-0000-0000-000000000003'),('other-trainer','00000000-0000-0000-0000-000000000004')) v(l,u);
do $$ begin perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true); set local role authenticated;
  perform audition_send_brief('20000000-0000-0000-0000-000000000001');
  perform audition_decide((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000007'),'selected',null,null);
  perform audition_decide((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000008'),'waitlist',null,null);
  begin perform audition_send_results('20000000-0000-0000-0000-000000000001'); raise notice 'TRAINER SEND RESULTS: allowed (BAD)'; exception when others then raise notice 'TRAINER SEND RESULTS: refused (%)', sqlerrm; end;
  reset role; end $$;
do $$ begin perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true); set local role authenticated;
  perform audition_send_results('20000000-0000-0000-0000-000000000001'); raise notice 'ADMIN SEND RESULTS: ok'; reset role; end $$;
select '--- brief + results sent, team still hidden';
select pg_temp.brief(l,u) from (values ('candidate','00000000-0000-0000-0000-000000000007'),('dancer','00000000-0000-0000-0000-000000000003')) v(l,u);
do $$ begin perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true); set local role authenticated;
  perform set_team_hidden('20000000-0000-0000-0000-000000000001', false); reset role; end $$;
select '--- published: selected is on the team, approved; waitlist is not';
select first_name||' '||last_name||': status='||status||' member='||exists(select 1 from membership m where m.person_id=p.id and m.team_id='20000000-0000-0000-0000-000000000001') from person p where last_name in ('Selected','Waiting') order by 1;
select pg_temp.brief(l,u) from (values ('dancer','00000000-0000-0000-0000-000000000003'),('candidate','00000000-0000-0000-0000-000000000007')) v(l,u);
select 'dancers seen by old dancer: '||string_agg(name, ', ' order by name) from (select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',true)) z, team_dancers('20000000-0000-0000-0000-000000000001');
do $$ declare r jsonb; begin perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000007',true); set local role authenticated;
  r := audition_respond((select id from audition_candidate where person_id='10000000-0000-0000-0000-000000000007'), false); reset role; end $$;
select '--- selected said no: off the team, next on the waiting list is in';
select first_name||' '||last_name||': cand='||(select status from audition_candidate c where c.person_id=p.id)||' member='||exists(select 1 from membership m where m.person_id=p.id and m.team_id='20000000-0000-0000-0000-000000000001') from person p where last_name in ('Selected','Waiting') order by 1;
rollback;
