-- Restrict published-course payment details to requesters/enrolled students plus owning teachers.
DROP POLICY IF EXISTS "Authenticated users view published course payment methods" ON public.course_payment_methods;
DROP POLICY IF EXISTS "Anyone signed-in sees payment methods for published courses" ON public.course_payment_methods;

-- Remove broad table-level public/authenticated course reads that include join_code.
REVOKE SELECT ON public.courses FROM anon;
REVOKE SELECT ON public.courses FROM authenticated;

-- Grant safe column-level reads for public classroom discovery. join_code is intentionally omitted.
GRANT SELECT (id, teacher_id, title, slug, description, created_at, updated_at, subject, level, cover_url, visibility, is_published) ON public.courses TO anon;
GRANT SELECT (id, teacher_id, title, slug, description, created_at, updated_at, subject, level, cover_url, visibility, is_published) ON public.courses TO authenticated;

-- Preserve full teacher/admin app access.
GRANT INSERT, UPDATE, DELETE ON public.courses TO authenticated;
GRANT ALL ON public.courses TO service_role;

-- Ensure the dedicated search view remains usable without exposing join_code.
GRANT SELECT ON public.classroom_search TO anon;
GRANT SELECT ON public.classroom_search TO authenticated;
GRANT SELECT ON public.classroom_search TO service_role;