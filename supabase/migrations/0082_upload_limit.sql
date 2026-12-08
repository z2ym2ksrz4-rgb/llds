-- 0082: members put pictures and videos in the team folders – up to 2 GB per file – and the team's trainer can remove content.
-- (1) the media bucket accepts files up to 2 GB (the project-wide upload limit in Storage settings must allow it as well).
update storage.buckets set file_size_limit = 2147483648 where id = 'media';

-- (2) when a trainer deletes somebody else's picture or video from a folder, the file itself is removed too.
--     Until now only the uploader and the administrator could delete the stored file, so the row went but the file stayed.
drop policy if exists media_bucket_delete on storage.objects;
create policy media_bucket_delete on storage.objects for delete using (
  bucket_id = 'media' and (
    i_am_admin() or owner = auth.uid()
    or exists (select 1 from folder f where f.id::text = (storage.foldername(name))[3] and (storage.foldername(name))[2] = 'folders' and i_am_staff_of(f.team_id))
    or exists (select 1 from team t where t.id::text = (storage.foldername(name))[3] and (storage.foldername(name))[2] = 'videos' and i_am_staff_of(t.id))
  )
);

insert into schema_migration(name) values ('0082_upload_limit') on conflict do nothing;
