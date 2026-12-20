begin;
insert into school(id,slug,name) values ('00000000-0000-0000-0000-0000000000a1','t','T');
insert into person(id,school_id,first_name,last_name,status,is_admin,email,wished_roles) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','Dan','D','pending',false,'dan@example.com','{dancer}'),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000a1','Par','P','pending',false,'par@example.com','{parent}'),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000a1','Tra','T','pending',false,'tra@example.com','{trainer,dancer}'),
 ('10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-0000000000a1','Adm','A','pending',true,'adm@example.com','{}'),
 ('10000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-0000000000a1','Non','N','pending',false,'non@example.com','{}');
select set_config('llds.hold_mail','1',true);
update person set status='approved' where school_id='00000000-0000-0000-0000-0000000000a1';
select to_email || ': ' || (select string_agg(m[1], ', ') from regexp_matches(html, 'vejledning/([a-z]+)/', 'g') m) || ' · base=' || substring(html from 'href="([^"]*)vejledning/') from mail_log where kind='approved' order by to_email;
rollback;
