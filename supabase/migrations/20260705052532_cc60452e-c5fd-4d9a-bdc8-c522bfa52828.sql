
-- =========================================================
-- course_payment_methods
-- =========================================================
CREATE TABLE public.course_payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL,
  provider text NOT NULL,
  account_number text NOT NULL,
  account_name text,
  instructions text,
  expected_amount numeric(12,2),
  currency text NOT NULL DEFAULT 'BDT',
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT course_payment_methods_provider_check CHECK (provider IN ('bkash','nagad','rocket','upay','bank','paypal','wise','other')),
  CONSTRAINT course_payment_methods_account_len CHECK (char_length(account_number) BETWEEN 3 AND 120)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_payment_methods TO authenticated;
GRANT ALL ON public.course_payment_methods TO service_role;

ALTER TABLE public.course_payment_methods ENABLE ROW LEVEL SECURITY;

-- Teachers manage rows for courses they own
CREATE POLICY "Teachers manage own payment methods"
ON public.course_payment_methods
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_payment_methods.course_id AND c.teacher_id = auth.uid()
  )
)
WITH CHECK (
  teacher_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_payment_methods.course_id AND c.teacher_id = auth.uid()
  )
);

-- Students who have submitted a request OR are enrolled can view payment methods
CREATE POLICY "Requesters and enrolled see payment methods"
ON public.course_payment_methods
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.enrollment_requests er
    WHERE er.course_id = course_payment_methods.course_id
      AND er.student_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.enrollments e
    WHERE e.course_id = course_payment_methods.course_id
      AND e.student_id = auth.uid()
  )
);

CREATE TRIGGER set_course_payment_methods_updated_at
BEFORE UPDATE ON public.course_payment_methods
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX course_payment_methods_course_idx ON public.course_payment_methods(course_id, display_order);

-- =========================================================
-- Extra fields on existing tables
-- =========================================================
ALTER TABLE public.course_transaction_ids
  ADD COLUMN IF NOT EXISTS expected_amount numeric(12,2),
  ADD COLUMN IF NOT EXISTS currency text,
  ADD COLUMN IF NOT EXISTS note text;

ALTER TABLE public.enrollment_requests
  ADD COLUMN IF NOT EXISTS screenshot_url text;
