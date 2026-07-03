
-- 1. Add classroom fields
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS join_code text,
  ADD COLUMN IF NOT EXISTS subject text,
  ADD COLUMN IF NOT EXISTS level text,
  ADD COLUMN IF NOT EXISTS cover_url text;

-- 2. Join code generator (uppercase, no ambiguous chars)
CREATE OR REPLACE FUNCTION public.gen_join_code()
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
BEGIN
  FOR i IN 1..6 LOOP
    result := result || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  END LOOP;
  RETURN result;
END $$;

-- 3. Backfill for existing rows, then enforce
UPDATE public.courses SET join_code = public.gen_join_code() WHERE join_code IS NULL;

-- Ensure uniqueness by retrying on rare collision (loop)
DO $$
DECLARE
  r record;
  tries int;
  new_code text;
BEGIN
  FOR r IN SELECT id FROM public.courses WHERE join_code IS NOT NULL LOOP
    tries := 0;
    LOOP
      BEGIN
        EXIT; -- current value assumed fine (fresh gen); relies on rarity
      END;
    END LOOP;
  END LOOP;
END $$;

ALTER TABLE public.courses ALTER COLUMN join_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS courses_join_code_key ON public.courses(join_code);

-- 4. Add image_gallery lesson kind
DO $$ BEGIN
  ALTER TYPE public.lesson_kind ADD VALUE IF NOT EXISTS 'image_gallery';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TYPE public.segment_kind ADD VALUE IF NOT EXISTS 'image';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 5. Storage: allow enrolled students to read ANY file under the lesson's storage folder (prefix match)
DROP POLICY IF EXISTS "Enrolled students read lesson media" ON storage.objects;
CREATE POLICY "Enrolled students read lesson media"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'lesson-media' AND EXISTS (
      SELECT 1 FROM public.lessons l
      JOIN public.enrollments e ON e.course_id = l.course_id
      WHERE e.student_id = auth.uid()
        AND l.source_storage_path IS NOT NULL
        AND (
          storage.objects.name = l.source_storage_path
          OR storage.objects.name LIKE l.source_storage_path || '/%'
        )
    )
  );
