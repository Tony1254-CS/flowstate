-- 1) Prevent anon from reading join_code (invite-only bypass)
REVOKE SELECT (join_code) ON public.courses FROM anon;

-- 2) Add teacher-role check to storage read/update/delete on lesson-media
DROP POLICY IF EXISTS "Teacher reads own lesson media" ON storage.objects;
CREATE POLICY "Teacher reads own lesson media"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'lesson-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.has_role(auth.uid(), 'teacher'::public.app_role)
  );

DROP POLICY IF EXISTS "Teacher updates own lesson media" ON storage.objects;
CREATE POLICY "Teacher updates own lesson media"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'lesson-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.has_role(auth.uid(), 'teacher'::public.app_role)
  )
  WITH CHECK (
    bucket_id = 'lesson-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.has_role(auth.uid(), 'teacher'::public.app_role)
  );

DROP POLICY IF EXISTS "Teacher deletes own lesson media" ON storage.objects;
CREATE POLICY "Teacher deletes own lesson media"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'lesson-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.has_role(auth.uid(), 'teacher'::public.app_role)
  );