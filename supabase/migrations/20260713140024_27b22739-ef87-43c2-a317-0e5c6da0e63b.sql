
-- Restrict policies to authenticated role
DROP POLICY IF EXISTS "teachers read samples in own courses" ON public.attention_samples;
CREATE POLICY "teachers read samples in own courses"
ON public.attention_samples
FOR SELECT
TO authenticated
USING (EXISTS (
  SELECT 1 FROM study_sessions s
  JOIN lessons l ON l.id = s.lesson_id
  JOIN courses c ON c.id = l.course_id
  WHERE s.id = attention_samples.session_id AND c.teacher_id = auth.uid()
));

DROP POLICY IF EXISTS "teachers read sessions in own courses" ON public.study_sessions;
CREATE POLICY "teachers read sessions in own courses"
ON public.study_sessions
FOR SELECT
TO authenticated
USING (EXISTS (
  SELECT 1 FROM lessons l
  JOIN courses c ON c.id = l.course_id
  WHERE l.id = study_sessions.lesson_id AND c.teacher_id = auth.uid()
));

DROP POLICY IF EXISTS "teachers manage notes on their courses" ON public.student_notes;
CREATE POLICY "teachers manage notes on their courses"
ON public.student_notes
FOR ALL
TO authenticated
USING (EXISTS (
  SELECT 1 FROM courses c
  WHERE c.id = student_notes.course_id AND c.teacher_id = auth.uid()
))
WITH CHECK ((teacher_id = auth.uid()) AND EXISTS (
  SELECT 1 FROM courses c
  WHERE c.id = student_notes.course_id AND c.teacher_id = auth.uid()
));

-- Prevent anonymous users from reading the invite join_code column
REVOKE SELECT (join_code) ON public.courses FROM anon;
