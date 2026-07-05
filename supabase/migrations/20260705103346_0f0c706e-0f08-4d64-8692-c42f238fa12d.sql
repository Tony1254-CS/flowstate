
-- 1. Hide join_code column from anon/authenticated at column privilege level
REVOKE SELECT (join_code) ON public.courses FROM anon;
REVOKE SELECT (join_code) ON public.courses FROM authenticated;

-- Secure helper so teachers can still fetch their own course join code
CREATE OR REPLACE FUNCTION public.get_course_join_code(_course_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.join_code
  FROM public.courses c
  WHERE c.id = _course_id
    AND c.teacher_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.get_course_join_code(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_course_join_code(uuid) TO authenticated;

-- 2. Tighten profile visibility
DROP POLICY IF EXISTS "Profiles viewable by authenticated" ON public.profiles;

CREATE POLICY "Profiles visible to related users"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.teacher_id = public.profiles.user_id
      AND c.is_published = true
  )
  OR EXISTS (
    SELECT 1 FROM public.enrollments e
    JOIN public.courses c ON c.id = e.course_id
    WHERE e.student_id = public.profiles.user_id
      AND c.teacher_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.enrollments e
    JOIN public.courses c ON c.id = e.course_id
    WHERE c.teacher_id = public.profiles.user_id
      AND e.student_id = auth.uid()
  )
);
