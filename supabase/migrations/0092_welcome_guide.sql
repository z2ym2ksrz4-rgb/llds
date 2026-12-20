-- 0092: the welcome mail (sent when the administrator approves a new user) carries a link to the guide that fits the
-- person's role: dancers, parents, trainers – and the manual for administrators. The pages live on the school's website
-- under /vejledning/<role>/ (published by scripts/site-gen.py).

create or replace function guide_links(p_person uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare p person; base text; l text := ''; is_staff boolean; is_parent boolean; is_dancer boolean; begin
  select * into p from person where id = p_person; if p.id is null then return ''; end if;
  base := school_site_url(p.school_id) || 'vejledning/';
  is_staff := exists (select 1 from membership m where m.person_id = p.id and m.role <> 'dancer') or 'trainer' = any(p.wished_roles) or 'assistant' = any(p.wished_roles);
  is_parent := exists (select 1 from guardian g where g.parent_id = p.id) or 'parent' = any(p.wished_roles);
  is_dancer := exists (select 1 from membership m where m.person_id = p.id and m.role = 'dancer') or 'dancer' = any(p.wished_roles) or not (is_staff or is_parent or p.is_admin);
  if p.is_admin then l := l || '<li><a href="' || base || 'admin/" style="color:#e6c87a">Manual til administratorer</a></li>'; end if;
  if is_staff or p.is_admin then l := l || '<li><a href="' || base || 'traenere/" style="color:#e6c87a">Vejledning til trænere</a></li>'; end if;
  if is_parent then l := l || '<li><a href="' || base || 'foraeldre/" style="color:#e6c87a">Vejledning til forældre</a></li>'; end if;
  if is_dancer then l := l || '<li><a href="' || base || 'dansere/" style="color:#e6c87a">Vejledning til dansere</a></li>'; end if;
  return '<p style="margin:16px 0 6px">Kom godt i gang – her står det vigtigste, med billeder:</p><ul style="margin:0;padding-left:20px;line-height:1.7">' || l || '</ul>';
end $$;
revoke all on function guide_links(uuid) from public, anon, authenticated;

create or replace function trg_person_approved_mail() returns trigger
language plpgsql security definer set search_path = public as $$
declare tms text; begin
  if new.status = 'approved' and old.status = 'pending' and new.email is not null and new.supervised_by is null then
    tms := access_phrase(new.id);
    perform send_mail(new.school_id, new.email, 'Du er inde – LL Dance Studio', app_mail_html(new.school_id, 'Du er godkendt', new.first_name,
      '<p>Line har godkendt din profil' || coalesce(' ' || tms, '') || '. Appen er åben for dig nu: træningstider, afbud, beskeder fra træneren, koreografi og betalinger.</p>'
      || guide_links(new.id)), 'approved', jsonb_build_object('person_id', new.id));
    perform notify(new.id, 'system', 'Du er godkendt 🎉', 'Velkommen i LL Dance Studio' || coalesce(' ' || tms, ''), jsonb_build_object('person_id', new.id));
  end if; return new;
end $$;
