
-- student notes (teacher -> student)
CREATE TABLE IF NOT EXISTS public.student_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id uuid NOT NULL,
  teacher_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_notes TO authenticated;
GRANT ALL ON public.student_notes TO service_role;

ALTER TABLE public.student_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "teachers manage notes on their courses"
  ON public.student_notes FOR ALL
  USING (
    EXISTS (SELECT 1 FROM public.courses c
            WHERE c.id = student_notes.course_id
              AND c.teacher_id = auth.uid())
  )
  WITH CHECK (
    teacher_id = auth.uid() AND
    EXISTS (SELECT 1 FROM public.courses c
            WHERE c.id = student_notes.course_id
              AND c.teacher_id = auth.uid())
  );

CREATE TRIGGER student_notes_set_updated_at
  BEFORE UPDATE ON public.student_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- classroom visibility
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'invite';

-- realtime for live classroom view
ALTER TABLE public.attention_samples REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'attention_samples'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.attention_samples';
  END IF;
END$$;
