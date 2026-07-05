
CREATE POLICY "Anyone signed-in sees payment methods for published courses"
ON public.course_payment_methods
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.courses c
    WHERE c.id = course_payment_methods.course_id AND c.is_published = true
  )
);
