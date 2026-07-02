
create or replace function public.set_updated_at()
returns trigger language plpgsql
set search_path = public
as $$ begin new.updated_at = now(); return new; end $$;

create or replace function public.match_segments(
  _course_id uuid,
  _query_embedding vector(1536),
  _match_count int default 6
) returns table (
  segment_id uuid,
  lesson_id uuid,
  text text,
  page_number int,
  start_sec int,
  end_sec int,
  similarity float
) language sql stable
set search_path = public
as $$
  select s.id, s.lesson_id, s.text, s.page_number, s.start_sec, s.end_sec,
         1 - (e.embedding <=> _query_embedding) as similarity
  from public.segment_embeddings e
  join public.segments s on s.id = e.segment_id
  join public.lessons l on l.id = s.lesson_id
  where l.course_id = _course_id
  order by e.embedding <=> _query_embedding
  limit _match_count;
$$;

revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to service_role;
