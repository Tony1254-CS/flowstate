DROP POLICY IF EXISTS "Students create own enrollment requests" ON public.enrollment_requests;

CREATE POLICY "Students create own pending enrollment requests"
ON public.enrollment_requests
FOR INSERT
TO authenticated
WITH CHECK (
  student_id = auth.uid()
  AND status = 'pending'
  AND matched_transaction_id IS NULL
  AND reviewed_at IS NULL
  AND EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = enrollment_requests.course_id
      AND c.is_published = true
  )
);