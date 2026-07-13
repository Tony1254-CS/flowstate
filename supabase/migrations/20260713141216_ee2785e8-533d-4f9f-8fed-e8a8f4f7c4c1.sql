WITH preferred_roles AS (
  SELECT
    ur.user_id,
    COALESCE(
      CASE
        WHEN au.raw_user_meta_data->>'app_role' IN ('student', 'teacher')
          THEN (au.raw_user_meta_data->>'app_role')::public.app_role
        ELSE NULL
      END,
      (array_agg(ur.role ORDER BY ur.created_at ASC))[1]
    ) AS role
  FROM public.user_roles ur
  JOIN auth.users au ON au.id = ur.user_id
  GROUP BY ur.user_id, au.raw_user_meta_data
), deleted_roles AS (
  DELETE FROM public.user_roles ur
  USING preferred_roles pr
  WHERE ur.user_id = pr.user_id
    AND ur.role <> pr.role
  RETURNING ur.user_id
)
INSERT INTO public.user_roles (user_id, role)
SELECT user_id, role
FROM preferred_roles
ON CONFLICT (user_id, role) DO NOTHING;