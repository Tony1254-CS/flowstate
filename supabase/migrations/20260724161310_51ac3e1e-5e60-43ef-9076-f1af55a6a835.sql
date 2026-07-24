
CREATE TABLE public.video_skip_events (
  id bigserial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES public.study_sessions(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  student_id uuid NOT NULL,
  from_segment_id uuid REFERENCES public.segments(id) ON DELETE SET NULL,
  to_segment_id uuid REFERENCES public.segments(id) ON DELETE SET NULL,
  from_sec integer NOT NULL,
  to_sec integer NOT NULL,
  skipped_sec integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('forward','rewind','fast_forward')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_video_skip_events_session ON public.video_skip_events(session_id);
CREATE INDEX idx_video_skip_events_lesson ON public.video_skip_events(lesson_id);
CREATE INDEX idx_video_skip_events_student ON public.video_skip_events(student_id);

GRANT SELECT, INSERT ON public.video_skip_events TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.video_skip_events_id_seq TO authenticated;
GRANT ALL ON public.video_skip_events TO service_role;
GRANT ALL ON SEQUENCE public.video_skip_events_id_seq TO service_role;

ALTER TABLE public.video_skip_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students insert own skip events"
  ON public.video_skip_events FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid());

CREATE POLICY "Students read own skip events"
  ON public.video_skip_events FOR SELECT TO authenticated
  USING (student_id = auth.uid());

CREATE POLICY "Teachers read skip events for own courses"
  ON public.video_skip_events FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lessons l
      JOIN public.courses c ON c.id = l.course_id
      WHERE l.id = video_skip_events.lesson_id
        AND c.teacher_id = auth.uid()
    )
  );

ALTER TABLE public.lesson_progress
  ADD COLUMN IF NOT EXISTS segments_skipped integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS skipped_seconds integer NOT NULL DEFAULT 0;
