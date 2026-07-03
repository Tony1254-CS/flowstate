DROP POLICY IF EXISTS "Users insert own student role" ON public.user_roles;
CREATE POLICY "Users insert own role"
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND role IN ('student'::public.app_role, 'teacher'::public.app_role)
);