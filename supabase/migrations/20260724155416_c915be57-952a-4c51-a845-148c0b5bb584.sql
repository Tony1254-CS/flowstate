GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.review_items TO authenticated;
GRANT SELECT ON TABLE public.segments TO authenticated;
GRANT SELECT ON TABLE public.lessons TO authenticated;

GRANT ALL ON TABLE public.review_items TO service_role;
GRANT ALL ON TABLE public.segments TO service_role;
GRANT ALL ON TABLE public.lessons TO service_role;