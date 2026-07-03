
-- 1) has_role -> SECURITY INVOKER (still safe: only ever called with auth.uid(), and user_roles RLS allows reading own rows)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- 2) profiles: restrict SELECT to authenticated users
DROP POLICY IF EXISTS "Profiles viewable by everyone" ON public.profiles;
REVOKE SELECT ON public.profiles FROM anon;
CREATE POLICY "Profiles viewable by authenticated"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (true);

-- 3) user_roles: prevent privilege escalation on self-insert
DROP POLICY IF EXISTS "Users insert own role" ON public.user_roles;
CREATE POLICY "Users insert own student role"
  ON public.user_roles
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() AND role = 'student'::public.app_role);
