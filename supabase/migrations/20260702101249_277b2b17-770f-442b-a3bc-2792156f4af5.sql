
-- Teacher can upload/update/delete files under their own user_id folder
create policy "Teacher writes own lesson media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'lesson-media'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.has_role(auth.uid(), 'teacher')
  );

create policy "Teacher updates own lesson media"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'lesson-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Teacher deletes own lesson media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'lesson-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Teacher reads own lesson media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'lesson-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Enrolled students read lesson media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'lesson-media'
    and exists (
      select 1 from public.lessons l
      join public.enrollments e on e.course_id = l.course_id
      where l.source_storage_path = storage.objects.name
        and e.student_id = auth.uid()
    )
  );
