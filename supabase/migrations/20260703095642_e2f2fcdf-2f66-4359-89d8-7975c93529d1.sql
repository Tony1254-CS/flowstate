
CREATE POLICY "teachers read sessions in own courses"
  ON public.study_sessions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.lessons l
      JOIN public.courses c ON c.id = l.course_id
      WHERE l.id = study_sessions.lesson_id
        AND c.teacher_id = auth.uid()
    )
  );

CREATE POLICY "teachers read samples in own courses"
  ON public.attention_samples FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.study_sessions s
      JOIN public.lessons l ON l.id = s.lesson_id
      JOIN public.courses c ON c.id = l.course_id
      WHERE s.id = attention_samples.session_id
        AND c.teacher_id = auth.uid()
    )
  );
