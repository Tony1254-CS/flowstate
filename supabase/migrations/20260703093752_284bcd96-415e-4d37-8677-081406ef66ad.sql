
-- ============ lesson_progress ============
CREATE TABLE public.lesson_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL,
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  segments_seen int NOT NULL DEFAULT 0,
  segments_total int NOT NULL DEFAULT 0,
  focus_rate real NOT NULL DEFAULT 0,
  total_seconds int NOT NULL DEFAULT 0,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(student_id, lesson_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lesson_progress TO authenticated;
GRANT ALL ON public.lesson_progress TO service_role;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "students manage own progress" ON public.lesson_progress
  FOR ALL TO authenticated
  USING (student_id = auth.uid())
  WITH CHECK (student_id = auth.uid());

CREATE POLICY "teachers read progress in own courses" ON public.lesson_progress
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.courses c
    WHERE c.id = lesson_progress.course_id AND c.teacher_id = auth.uid()));

CREATE TRIGGER lesson_progress_updated_at BEFORE UPDATE ON public.lesson_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX lesson_progress_student_idx ON public.lesson_progress(student_id, updated_at DESC);
CREATE INDEX lesson_progress_course_idx ON public.lesson_progress(course_id);

-- ============ review_items ============
CREATE TABLE public.review_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL,
  segment_id uuid NOT NULL REFERENCES public.segments(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  difficulty real NOT NULL DEFAULT 0,
  interval_days int NOT NULL DEFAULT 1,
  due_at timestamptz NOT NULL DEFAULT now(),
  last_reviewed_at timestamptz,
  streak int NOT NULL DEFAULT 0,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(student_id, segment_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.review_items TO authenticated;
GRANT ALL ON public.review_items TO service_role;
ALTER TABLE public.review_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "students manage own review items" ON public.review_items
  FOR ALL TO authenticated
  USING (student_id = auth.uid())
  WITH CHECK (student_id = auth.uid());

CREATE TRIGGER review_items_updated_at BEFORE UPDATE ON public.review_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX review_items_due_idx ON public.review_items(student_id, due_at) WHERE archived = false;

-- ============ achievements ============
CREATE TABLE public.achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL,
  code text NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(student_id, code)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.achievements TO authenticated;
GRANT ALL ON public.achievements TO service_role;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "students manage own achievements" ON public.achievements
  FOR ALL TO authenticated
  USING (student_id = auth.uid())
  WITH CHECK (student_id = auth.uid());

CREATE INDEX achievements_student_idx ON public.achievements(student_id, unlocked_at DESC);
