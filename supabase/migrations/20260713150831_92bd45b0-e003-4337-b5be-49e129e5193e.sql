CREATE POLICY "Authenticated reads published courses"
  ON public.courses FOR SELECT TO authenticated
  USING (is_published = true);

GRANT SELECT ON public.classroom_search TO authenticated;
GRANT SELECT ON public.classroom_search TO anon;
GRANT ALL    ON public.classroom_search TO service_role;