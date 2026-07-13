DROP POLICY IF EXISTS "Anon reads published courses" ON public.courses;
REVOKE SELECT ON public.courses FROM anon;

-- Add explicit write policies on segment_embeddings scoped to teacher-owned segments
DROP POLICY IF EXISTS "Teacher writes embeddings" ON public.segment_embeddings;

CREATE POLICY "Teacher inserts embeddings"
ON public.segment_embeddings
FOR INSERT
TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.segments s
  JOIN public.lessons l ON l.id = s.lesson_id
  JOIN public.courses c ON c.id = l.course_id
  WHERE s.id = segment_embeddings.segment_id AND c.teacher_id = auth.uid()
));

CREATE POLICY "Teacher updates embeddings"
ON public.segment_embeddings
FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.segments s
  JOIN public.lessons l ON l.id = s.lesson_id
  JOIN public.courses c ON c.id = l.course_id
  WHERE s.id = segment_embeddings.segment_id AND c.teacher_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.segments s
  JOIN public.lessons l ON l.id = s.lesson_id
  JOIN public.courses c ON c.id = l.course_id
  WHERE s.id = segment_embeddings.segment_id AND c.teacher_id = auth.uid()
));

CREATE POLICY "Teacher deletes embeddings"
ON public.segment_embeddings
FOR DELETE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.segments s
  JOIN public.lessons l ON l.id = s.lesson_id
  JOIN public.courses c ON c.id = l.course_id
  WHERE s.id = segment_embeddings.segment_id AND c.teacher_id = auth.uid()
));