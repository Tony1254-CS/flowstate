
-- 1. Restrict courses.join_code from anon/authenticated/public (SECURITY DEFINER RPC still returns it to teachers)
REVOKE SELECT (join_code) ON public.courses FROM anon, authenticated, PUBLIC;

-- 2. Drop overly permissive payment methods policy
DROP POLICY IF EXISTS "Anyone signed-in sees payment methods for published courses" ON public.course_payment_methods;

-- 3. Lock down SECURITY DEFINER functions from public
REVOKE EXECUTE ON FUNCTION public.get_course_join_code(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_course_join_code(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
