CREATE OR REPLACE FUNCTION public.rematch_requests_for_new_transaction_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.enrollment_requests
     SET status = 'pending',
         updated_at = now()
   WHERE course_id = NEW.course_id
     AND normalized_transaction_id = NEW.normalized_transaction_id
     AND status IN ('pending', 'rejected')
     AND NOT EXISTS (
       SELECT 1
       FROM public.enrollments e
       WHERE e.course_id = enrollment_requests.course_id
         AND e.student_id = enrollment_requests.student_id
     );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.rematch_requests_for_new_transaction_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rematch_requests_for_new_transaction_id() FROM anon;
REVOKE ALL ON FUNCTION public.rematch_requests_for_new_transaction_id() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.rematch_requests_for_new_transaction_id() TO service_role;

DROP TRIGGER IF EXISTS course_transaction_ids_rematch_after_insert ON public.course_transaction_ids;
CREATE TRIGGER course_transaction_ids_rematch_after_insert
AFTER INSERT ON public.course_transaction_ids
FOR EACH ROW
EXECUTE FUNCTION public.rematch_requests_for_new_transaction_id();