CREATE TABLE public.course_transaction_ids (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL,
  transaction_id text NOT NULL,
  normalized_transaction_id text NOT NULL,
  used_by uuid,
  used_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT course_transaction_ids_transaction_length CHECK (char_length(transaction_id) BETWEEN 3 AND 160),
  CONSTRAINT course_transaction_ids_normalized_length CHECK (char_length(normalized_transaction_id) BETWEEN 3 AND 160),
  CONSTRAINT course_transaction_ids_unique_per_course UNIQUE (course_id, normalized_transaction_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_transaction_ids TO authenticated;
GRANT ALL ON public.course_transaction_ids TO service_role;

ALTER TABLE public.course_transaction_ids ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Teachers manage course transaction ids"
ON public.course_transaction_ids
FOR ALL
TO authenticated
USING (
  teacher_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_transaction_ids.course_id
      AND c.teacher_id = auth.uid()
  )
)
WITH CHECK (
  teacher_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_transaction_ids.course_id
      AND c.teacher_id = auth.uid()
  )
);

CREATE TRIGGER set_course_transaction_ids_updated_at
BEFORE UPDATE ON public.course_transaction_ids
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX course_transaction_ids_course_idx ON public.course_transaction_ids(course_id);
CREATE INDEX course_transaction_ids_available_idx ON public.course_transaction_ids(course_id, normalized_transaction_id) WHERE used_by IS NULL;

CREATE TABLE public.enrollment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  student_id uuid NOT NULL,
  transaction_id text NOT NULL,
  normalized_transaction_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  matched_transaction_id uuid REFERENCES public.course_transaction_ids(id) ON DELETE SET NULL,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT enrollment_requests_transaction_length CHECK (char_length(transaction_id) BETWEEN 3 AND 160),
  CONSTRAINT enrollment_requests_normalized_length CHECK (char_length(normalized_transaction_id) BETWEEN 3 AND 160),
  CONSTRAINT enrollment_requests_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'already_used')),
  CONSTRAINT enrollment_requests_unique_student_course UNIQUE (course_id, student_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.enrollment_requests TO authenticated;
GRANT ALL ON public.enrollment_requests TO service_role;

ALTER TABLE public.enrollment_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students create own enrollment requests"
ON public.enrollment_requests
FOR INSERT
TO authenticated
WITH CHECK (
  student_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = enrollment_requests.course_id
      AND c.is_published = true
  )
);

CREATE POLICY "Students read own enrollment requests"
ON public.enrollment_requests
FOR SELECT
TO authenticated
USING (student_id = auth.uid());

CREATE POLICY "Teachers read requests for own courses"
ON public.enrollment_requests
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = enrollment_requests.course_id
      AND c.teacher_id = auth.uid()
  )
);

CREATE POLICY "Teachers update requests for own courses"
ON public.enrollment_requests
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = enrollment_requests.course_id
      AND c.teacher_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = enrollment_requests.course_id
      AND c.teacher_id = auth.uid()
  )
);

CREATE TRIGGER set_enrollment_requests_updated_at
BEFORE UPDATE ON public.enrollment_requests
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX enrollment_requests_course_idx ON public.enrollment_requests(course_id, status);
CREATE INDEX enrollment_requests_student_idx ON public.enrollment_requests(student_id, status);

CREATE OR REPLACE VIEW public.classroom_search
WITH (security_invoker=on) AS
SELECT
  c.id,
  c.title,
  c.description,
  c.subject,
  c.level,
  c.cover_url,
  c.teacher_id,
  p.display_name AS teacher_name,
  c.created_at
FROM public.courses c
LEFT JOIN public.profiles p ON p.user_id = c.teacher_id
WHERE c.is_published = true;

GRANT SELECT ON public.classroom_search TO authenticated;
GRANT ALL ON public.classroom_search TO service_role;