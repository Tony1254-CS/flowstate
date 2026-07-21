DROP POLICY IF EXISTS "Students create own pending enrollment requests" ON public.enrollment_requests;
CREATE POLICY "Students create own enrollment requests"
ON public.enrollment_requests
FOR INSERT
TO authenticated
WITH CHECK (
  student_id = auth.uid()
  AND public.has_role(auth.uid(), 'student'::public.app_role)
  AND status IN ('pending', 'approved', 'rejected', 'already_used')
  AND EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.id = enrollment_requests.course_id
      AND c.is_published = true
  )
);

DROP POLICY IF EXISTS "Students update own enrollment requests" ON public.enrollment_requests;
CREATE POLICY "Students update own enrollment requests"
ON public.enrollment_requests
FOR UPDATE
TO authenticated
USING (student_id = auth.uid())
WITH CHECK (
  student_id = auth.uid()
  AND public.has_role(auth.uid(), 'student'::public.app_role)
  AND status IN ('pending', 'approved', 'rejected', 'already_used')
  AND EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.id = enrollment_requests.course_id
      AND c.is_published = true
  )
);