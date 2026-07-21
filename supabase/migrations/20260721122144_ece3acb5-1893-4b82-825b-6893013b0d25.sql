CREATE OR REPLACE FUNCTION public.submit_transaction_enrollment(_course_id uuid, _transaction_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_clean_tx text := trim(coalesce(_transaction_id, ''));
  v_normalized text := upper(regexp_replace(trim(coalesce(_transaction_id, '')), '\s+', '', 'g'));
  v_course record;
  v_request_id uuid;
  v_match record;
  v_now timestamptz := now();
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

  SELECT id INTO v_request_id
  FROM public.enrollment_requests
  WHERE course_id = _course_id AND student_id = v_user_id
  LIMIT 1;

  IF v_request_id IS NULL THEN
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
    RETURNING id INTO v_request_id;
  ELSE
    UPDATE public.enrollment_requests
       SET transaction_id = v_clean_tx,
           normalized_transaction_id = v_normalized,
           status = 'pending',
           matched_transaction_id = NULL,
           reviewed_at = NULL,
           updated_at = v_now
     WHERE id = v_request_id;
  END IF;

  SELECT id, used_by
    INTO v_match
  FROM public.course_transaction_ids
  WHERE course_id = _course_id
    AND normalized_transaction_id = v_normalized
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_match.id IS NULL THEN
    UPDATE public.enrollment_requests
       SET status = 'rejected',
           reviewed_at = v_now,
           updated_at = v_now
     WHERE id = v_request_id;

    RETURN jsonb_build_object(
      'status', 'rejected',
      'courseId', _course_id,
      'title', v_course.title,
      'message', 'That transaction ID does not match this classroom yet.'
    );
  END IF;

  IF v_match.used_by IS NOT NULL AND v_match.used_by <> v_user_id THEN
    UPDATE public.enrollment_requests
       SET status = 'already_used',
           matched_transaction_id = v_match.id,
           reviewed_at = v_now,
           updated_at = v_now
     WHERE id = v_request_id;

    RETURN jsonb_build_object(
      'status', 'already_used',
      'courseId', _course_id,
      'title', v_course.title,
      'message', 'That transaction ID has already been used.'
    );
  END IF;

  UPDATE public.course_transaction_ids
     SET used_by = v_user_id,
         used_at = v_now,
         updated_at = v_now
   WHERE id = v_match.id
     AND used_by IS NULL
   RETURNING id INTO v_match.id;

  IF v_match.id IS NULL THEN
    UPDATE public.enrollment_requests
       SET status = 'already_used',
           reviewed_at = v_now,
           updated_at = v_now
     WHERE id = v_request_id;

    RETURN jsonb_build_object(
      'status', 'already_used',
      'courseId', _course_id,
      'title', v_course.title,
      'message', 'That transaction ID has already been used.'
    );
  END IF;

  INSERT INTO public.enrollments (student_id, course_id)
  VALUES (v_user_id, _course_id)
  ON CONFLICT (student_id, course_id) DO NOTHING;

  UPDATE public.enrollment_requests
     SET status = 'approved',
         matched_transaction_id = v_match.id,
         reviewed_at = v_now,
         updated_at = v_now
   WHERE id = v_request_id;

  RETURN jsonb_build_object(
    'status', 'approved',
    'courseId', _course_id,
    'title', v_course.title,
    'message', 'Joined ' || v_course.title || '.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_transaction_enrollment(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_transaction_enrollment(uuid, text) TO authenticated;

DROP POLICY IF EXISTS "Teachers remove enrollments in own courses" ON public.enrollments;
CREATE POLICY "Teachers remove enrollments in own courses"
ON public.enrollments
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.courses c
    WHERE c.id = enrollments.course_id
      AND c.teacher_id = auth.uid()
  )
);