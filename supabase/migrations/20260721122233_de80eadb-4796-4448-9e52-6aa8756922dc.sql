DROP FUNCTION IF EXISTS public.submit_transaction_enrollment(uuid, text);

CREATE OR REPLACE FUNCTION public.process_enrollment_request_match()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_match record;
  v_now timestamptz := now();
BEGIN
  IF NEW.status <> 'pending' THEN
    RETURN NEW;
  END IF;

  SELECT id, used_by
    INTO v_match
  FROM public.course_transaction_ids
  WHERE course_id = NEW.course_id
    AND normalized_transaction_id = NEW.normalized_transaction_id
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_match.id IS NULL THEN
    NEW.status := 'rejected';
    NEW.reviewed_at := v_now;
    NEW.updated_at := v_now;
    RETURN NEW;
  END IF;

  IF v_match.used_by IS NOT NULL AND v_match.used_by <> NEW.student_id THEN
    NEW.status := 'already_used';
    NEW.matched_transaction_id := v_match.id;
    NEW.reviewed_at := v_now;
    NEW.updated_at := v_now;
    RETURN NEW;
  END IF;

  UPDATE public.course_transaction_ids
     SET used_by = NEW.student_id,
         used_at = v_now,
         updated_at = v_now
   WHERE id = v_match.id
     AND used_by IS NULL
   RETURNING id INTO v_match.id;

  IF v_match.id IS NULL THEN
    NEW.status := 'already_used';
    NEW.reviewed_at := v_now;
    NEW.updated_at := v_now;
    RETURN NEW;
  END IF;

  INSERT INTO public.enrollments (student_id, course_id)
  VALUES (NEW.student_id, NEW.course_id)
  ON CONFLICT (student_id, course_id) DO NOTHING;

  NEW.status := 'approved';
  NEW.matched_transaction_id := v_match.id;
  NEW.reviewed_at := v_now;
  NEW.updated_at := v_now;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.process_enrollment_request_match() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.process_enrollment_request_match() FROM anon;
REVOKE ALL ON FUNCTION public.process_enrollment_request_match() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.process_enrollment_request_match() TO service_role;

DROP TRIGGER IF EXISTS enrollment_request_match_before_write ON public.enrollment_requests;
CREATE TRIGGER enrollment_request_match_before_write
BEFORE INSERT OR UPDATE OF transaction_id, normalized_transaction_id, status
ON public.enrollment_requests
FOR EACH ROW
WHEN (NEW.status = 'pending')
EXECUTE FUNCTION public.process_enrollment_request_match();

CREATE OR REPLACE FUNCTION public.submit_transaction_enrollment(_course_id uuid, _transaction_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_clean_tx text := trim(coalesce(_transaction_id, ''));
  v_normalized text := upper(regexp_replace(trim(coalesce(_transaction_id, '')), '\s+', '', 'g'));
  v_course record;
  v_request record;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Please sign in again.';
  END IF;

  IF length(v_clean_tx) < 3 OR length(v_clean_tx) > 160 THEN
    RAISE EXCEPTION 'Enter a valid transaction ID.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_user_id AND role = 'student'::public.app_role
  ) THEN
    RAISE EXCEPTION 'Student profile required.';
  END IF;

  SELECT id, title, is_published
    INTO v_course
  FROM public.courses
  WHERE id = _course_id;

  IF v_course.id IS NULL OR v_course.is_published IS NOT TRUE THEN
    RAISE EXCEPTION 'Classroom not available for requests.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.enrollments
    WHERE student_id = v_user_id AND course_id = _course_id
  ) THEN
    RETURN jsonb_build_object(
      'status', 'approved',
      'courseId', _course_id,
      'title', v_course.title,
      'message', 'You are already in this classroom.'
    );
  END IF;

  INSERT INTO public.enrollment_requests (
    course_id,
    student_id,
    transaction_id,
    normalized_transaction_id,
    status,
    matched_transaction_id,
    reviewed_at
  ) VALUES (
    _course_id,
    v_user_id,
    v_clean_tx,
    v_normalized,
    'pending',
    NULL,
    NULL
  )
  ON CONFLICT (course_id, student_id) DO UPDATE
     SET transaction_id = excluded.transaction_id,
         normalized_transaction_id = excluded.normalized_transaction_id,
         status = 'pending',
         matched_transaction_id = NULL,
         reviewed_at = NULL,
         updated_at = now()
  RETURNING id, status INTO v_request;

  RETURN jsonb_build_object(
    'status', v_request.status,
    'courseId', _course_id,
    'title', v_course.title,
    'message', CASE
      WHEN v_request.status = 'approved' THEN 'Joined ' || v_course.title || '.'
      WHEN v_request.status = 'already_used' THEN 'That transaction ID has already been used.'
      ELSE 'That transaction ID does not match this classroom yet.'
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_transaction_enrollment(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_transaction_enrollment(uuid, text) TO authenticated;