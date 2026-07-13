-- Drop the SECURITY DEFINER RPC that was executable by authenticated users.
DROP FUNCTION IF EXISTS public.get_course_join_code(uuid);

-- Restrict the public read policy to anonymous visitors only. Signed-in users
-- read via "Teacher reads own courses" or enrollment-based policies, none of
-- which expose join_code (column privilege is already revoked from
-- anon/authenticated).
DROP POLICY IF EXISTS "Anyone reads published courses" ON public.courses;
CREATE POLICY "Anon reads published courses"
  ON public.courses FOR SELECT
  TO anon
  USING (is_published = true);
