-- 0085: how much room pictures and videos take up – shown in Admin → App insights – and a notice to the administrators
-- when 80 % and 95 % of the plan's storage is used.
-- The limit is school.settings.storage_limit_gb (default 100 = Supabase Pro). Traffic (egress) cannot be read from the
-- database; Supabase mails the organisation's billing address about that.
create or replace function storage_bytes() returns table(total bigint, files bigint, video bigint, image bigint)
language sql stable security definer set search_path = public, storage as $$
  select coalesce(sum(sz), 0)::bigint, count(*)::bigint,
         coalesce(sum(sz) filter (where mt like 'video/%'), 0)::bigint,
         coalesce(sum(sz) filter (where mt like 'image/%'), 0)::bigint
  from (select nullif(o.metadata->>'size', '')::bigint as sz, coalesce(o.metadata->>'mimetype', '') as mt from storage.objects o) x
$$;
revoke all on function storage_bytes() from public;

create or replace function storage_usage() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b record; lim numeric;
begin
  if not i_am_admin() then raise exception 'not admin'; end if;
  select * into b from storage_bytes();
  select coalesce(nullif(settings->>'storage_limit_gb', '')::numeric, 100) into lim from school where id = my_school_id();
  return jsonb_build_object('bytes', b.total, 'files', b.files, 'video_bytes', b.video, 'image_bytes', b.image,
                            'limit_bytes', (lim * 1024 * 1024 * 1024)::bigint,
                            'mails_24h', (select count(*) from mail_log where school_id = my_school_id() and status = 'sent' and created_at > now() - interval '24 hours'),
                            'mail_limit_day', (select coalesce(nullif(settings->>'mail_limit_day', '')::int, 100) from school where id = my_school_id()));
end $$;
revoke all on function storage_usage() from public;
grant execute on function storage_usage() to authenticated;

-- once a day: tell the administrators when 80 % / 95 % is passed (one notice per level; resets when usage drops again)
create or replace function storage_alert() returns void
language plpgsql security definer set search_path = public as $$
declare b record; s record; lim numeric; pct numeric; lvl int; prev int;
begin
  select * into b from storage_bytes();
  for s in select id, settings from school loop
    lim := coalesce(nullif(s.settings->>'storage_limit_gb', '')::numeric, 100) * 1024 * 1024 * 1024;
    pct := case when lim > 0 then b.total * 100.0 / lim else 0 end;
    lvl := case when pct >= 95 then 95 when pct >= 80 then 80 else 0 end;
    prev := coalesce(nullif(s.settings->>'storage_alert_level', '')::int, 0);
    if lvl > prev then
      perform notify_admins(s.id, 'system',
        case when lvl = 95 then 'Pladsen til billeder og video er næsten brugt' else 'Pladsen til billeder og video er ved at være brugt' end,
        round(pct) || ' % af pladsen er brugt (' || round(b.total / 1073741824.0, 1) || ' GB). Se Admin → App insights. Ryd op i gamle videoer, eller udvid pladsen.',
        jsonb_build_object('page', 'insights'));
    end if;
    if lvl <> prev then update school set settings = jsonb_set(settings, '{storage_alert_level}', to_jsonb(lvl)) where id = s.id; end if;
  end loop;
end $$;
revoke all on function storage_alert() from public;

-- every hour: mail. The free mail plan allows 100 mails a day (login codes included – those are not counted here, only the
-- app's own mails: receipts, invitations, important messages). One notice a day at 80 % and one if the mail service rejects mails.
create or replace function mail_alert() returns void
language plpgsql security definer set search_path = public as $$
declare s record; n int; lim int; rej int := 0; today text := to_char(now() at time zone 'Europe/Copenhagen', 'YYYY-MM-DD');
begin
  for s in select id, settings from school loop
    lim := coalesce(nullif(s.settings->>'mail_limit_day', '')::int, 100);
    select count(*) into n from mail_log where school_id = s.id and status = 'sent' and created_at > now() - interval '24 hours';
    if to_regclass('net._http_response') is not null then
      execute 'select count(*) from mail_log m join net._http_response r on r.id = m.request_id where m.school_id = $1 and m.created_at > now() - interval ''3 hours'' and r.status_code >= 400' into rej using s.id;
    end if;
    if rej > 0 and coalesce(s.settings->>'mail_alert_rejected', '') <> today then
      perform notify_admins(s.id, 'system', 'Mails fra appen bliver afvist',
        rej || ' mails er afvist af mailtjenesten de seneste timer. Dagsgrænsen er sandsynligvis nået. Se Admin → App insights.', jsonb_build_object('page', 'insights'));
      update school set settings = jsonb_set(settings, '{mail_alert_rejected}', to_jsonb(today)) where id = s.id;
    elsif n >= lim * 0.8 and coalesce(s.settings->>'mail_alert_near', '') <> today then
      perform notify_admins(s.id, 'system', 'Mailgrænsen er snart nået',
        n || ' mails er sendt fra appen det seneste døgn. Grænsen er ' || lim || ' om dagen, og login-koder tæller oveni.', jsonb_build_object('page', 'insights'));
      update school set settings = jsonb_set(settings, '{mail_alert_near}', to_jsonb(today)) where id = s.id;
    end if;
  end loop;
end $$;
revoke all on function mail_alert() from public;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('mail_alert') where exists (select 1 from cron.job where jobname = 'mail_alert');
    perform cron.schedule('mail_alert', '7 * * * *', 'select mail_alert()');
    perform cron.unschedule('storage_alert') where exists (select 1 from cron.job where jobname = 'storage_alert');
    perform cron.schedule('storage_alert', '20 6 * * *', 'select storage_alert()');
  end if;
end $$;

insert into schema_migration(name) values ('0085_storage_usage') on conflict do nothing;
