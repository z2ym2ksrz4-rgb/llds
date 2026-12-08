-- 0081: a team's trainer (not only the administrator) can change the pictures on the team page:
-- the top picture and the picture under "Om holdet". Tapped straight from the picture in the app.
create or replace function set_team_image(p_team uuid, p_kind text, p_ref text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (i_am_admin() or i_am_trainer_of(p_team)) then raise exception 'not allowed'; end if;
  if p_kind = 'cover' then
    update team set cover_url = nullif(p_ref, ''), focus = null where id = p_team and school_id = my_school_id();
  elsif p_kind = 'about' then
    update team set about_url = nullif(p_ref, '') where id = p_team and school_id = my_school_id();
  else
    raise exception 'unknown kind';
  end if;
end $$;
revoke all on function set_team_image(uuid, text, text) from public;
grant execute on function set_team_image(uuid, text, text) to authenticated;

insert into schema_migration(name) values ('0081_team_image') on conflict do nothing;
