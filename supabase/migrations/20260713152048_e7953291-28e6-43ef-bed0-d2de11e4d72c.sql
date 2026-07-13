-- Make role checks reliable inside policies/functions by bypassing user_roles RLS safely.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- Classroom data should not be writable by anonymous visitors through the Data API.
REVOKE INSERT, UPDATE, DELETE ON public.courses FROM anon;
REVOKE ALL ON public.course_transaction_ids FROM anon;
REVOKE ALL ON public.enrollment_requests FROM anon;
REVOKE ALL ON public.enrollments FROM anon;
REVOKE ALL ON public.course_payment_methods FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.lessons FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon;

-- Preserve only the public reads that are intentionally safe.
GRANT SELECT ON public.courses TO anon;
GRANT SELECT ON public.classroom_search TO anon;
GRANT SELECT ON public.classroom_search TO authenticated;
GRANT SELECT ON public.classroom_search TO service_role;
REVOKE INSERT, UPDATE, DELETE ON public.classroom_search FROM anon, authenticated;

-- Ensure app users and backend functions have the needed table privileges; RLS still controls rows.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.courses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_transaction_ids TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.enrollment_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.enrollments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_payment_methods TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lessons TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.courses TO service_role;
GRANT ALL ON public.course_transaction_ids TO service_role;
GRANT ALL ON public.enrollment_requests TO service_role;
GRANT ALL ON public.enrollments TO service_role;
GRANT ALL ON public.course_payment_methods TO service_role;
GRANT ALL ON public.lessons TO service_role;
GRANT ALL ON public.profiles TO service_role;
GRANT ALL ON public.user_roles TO service_role;

-- Keep invite codes out of anonymous and ordinary authenticated column access.
REVOKE SELECT (join_code) ON public.courses FROM anon;
REVOKE SELECT (join_code) ON public.courses FROM authenticated;

-- Students need to see how to pay before they can submit a transaction ID.
DROP POLICY IF EXISTS "Authenticated users view published course payment methods" ON public.course_payment_methods;
CREATE POLICY "Authenticated users view published course payment methods"
ON public.course_payment_methods
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.id = course_payment_methods.course_id
      AND c.is_published = true
  )
);

-- Teacher-owned course writes must remain teacher-only.
DROP POLICY IF EXISTS "Teacher writes own courses" ON public.courses;
CREATE POLICY "Teacher writes own courses"
ON public.courses
FOR ALL
TO authenticated
USING (teacher_id = auth.uid() AND public.has_role(auth.uid(), 'teacher'))
WITH CHECK (teacher_id = auth.uid() AND public.has_role(auth.uid(), 'teacher'));

-- Student-created access requests must remain student-only.
DROP POLICY IF EXISTS "Students create own pending enrollment requests" ON public.enrollment_requests;
CREATE POLICY "Students create own pending enrollment requests"
ON public.enrollment_requests
FOR INSERT
TO authenticated
WITH CHECK (
  student_id = auth.uid()
  AND public.has_role(auth.uid(), 'student')
  AND status = 'pending'
  AND matched_transaction_id IS NULL
  AND reviewed_at IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.id = enrollment_requests.course_id
      AND c.is_published = true
  )
);