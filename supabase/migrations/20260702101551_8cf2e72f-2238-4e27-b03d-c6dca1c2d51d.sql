
drop view if exists public.segment_attention_stats;

create index if not exists segment_embeddings_hnsw
  on public.segment_embeddings using hnsw (embedding vector_cosine_ops);

create view public.segment_attention_stats
with (security_invoker = true)
as
select
  s.id                                                                as segment_id,
  s.lesson_id,
  l.course_id,
  s.order_index,
  s.kind,
  s.text,
  s.page_number,
  s.start_sec,
  s.end_sec,
  count(distinct ss.student_id)                                       as student_count,
  count(*) filter (where a.stable_state = 'focused')::float
    / nullif(count(*), 0)                                             as focused_ratio,
  count(*) filter (where a.stable_state = 'confused')::float
    / nullif(count(*), 0)                                             as confused_ratio,
  count(*) filter (where a.stable_state = 'overloaded')::float
    / nullif(count(*), 0)                                             as overloaded_ratio,
  count(*) filter (where a.stable_state = 'stressed')::float
    / nullif(count(*), 0)                                             as stressed_ratio,
  count(*)                                                            as sample_count
from public.segments s
join public.lessons l on l.id = s.lesson_id
left join public.attention_samples a on a.segment_id = s.id
left join public.study_sessions ss on ss.id = a.session_id
group by s.id, s.lesson_id, l.course_id, s.order_index, s.kind, s.text, s.page_number, s.start_sec, s.end_sec
having count(distinct ss.student_id) >= 3;

grant select on public.segment_attention_stats to authenticated;

create or replace function public.match_segments(
  _course_id uuid,
  _query_embedding vector(1536),
  _match_count int default 6
)
returns table (
  segment_id uuid,
  lesson_id uuid,
  text text,
  page_number int,
  start_sec int,
  end_sec int,
  similarity float
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    s.id as segment_id,
    s.lesson_id,
    s.text,
    s.page_number,
    s.start_sec,
    s.end_sec,
    1 - (e.embedding <=> _query_embedding) as similarity
  from public.segment_embeddings e
  join public.segments s on s.id = e.segment_id
  join public.lessons l on l.id = s.lesson_id
  where l.course_id = _course_id
  order by e.embedding <=> _query_embedding
  limit greatest(1, least(_match_count, 20));
$$;

revoke execute on function public.match_segments(uuid, vector, int) from public, anon;
grant execute on function public.match_segments(uuid, vector, int) to authenticated;
