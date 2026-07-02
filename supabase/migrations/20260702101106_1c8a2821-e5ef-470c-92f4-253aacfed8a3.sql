
create extension if not exists vector;

-- Roles
do $$ begin
  create type public.app_role as enum ('student', 'teacher');
exception when duplicate_object then null; end $$;

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select, insert, update, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Users read own roles" on public.user_roles for select to authenticated using (user_id = auth.uid());
create policy "Users insert own role" on public.user_roles for insert to authenticated with check (user_id = auth.uid());

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;

-- Profiles
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
grant select on public.profiles to anon;
alter table public.profiles enable row level security;
create policy "Profiles viewable by everyone" on public.profiles for select using (true);
create policy "Users update own profile" on public.profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users insert own profile" on public.profiles for insert to authenticated with check (user_id = auth.uid());

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  ) on conflict (user_id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();

-- Types
do $$ begin
  create type public.lesson_kind as enum ('pdf', 'slides', 'text', 'video_youtube', 'video_upload');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.segment_kind as enum ('pdf_page', 'slide', 'text_chunk', 'video_window');
exception when duplicate_object then null; end $$;

-- Courses
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  slug text not null unique,
  description text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.courses to authenticated;
grant all on public.courses to service_role;
grant select on public.courses to anon;
alter table public.courses enable row level security;
create policy "Anyone reads published courses" on public.courses for select using (is_published = true);
create policy "Teacher reads own courses" on public.courses for select to authenticated using (teacher_id = auth.uid());
create policy "Teacher writes own courses" on public.courses for all to authenticated
  using (teacher_id = auth.uid() and public.has_role(auth.uid(), 'teacher'))
  with check (teacher_id = auth.uid() and public.has_role(auth.uid(), 'teacher'));
drop trigger if exists courses_set_updated_at on public.courses;
create trigger courses_set_updated_at before update on public.courses for each row execute function public.set_updated_at();

-- Enrollments (must precede lessons/segments policies that reference it)
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (student_id, course_id)
);
grant select, insert, delete on public.enrollments to authenticated;
grant all on public.enrollments to service_role;
alter table public.enrollments enable row level security;
create policy "Student manages own enrollments" on public.enrollments for all to authenticated
  using (student_id = auth.uid())
  with check (student_id = auth.uid() and public.has_role(auth.uid(), 'student'));
create policy "Teacher reads enrollments in own courses" on public.enrollments for select to authenticated using (
  exists (select 1 from public.courses c where c.id = course_id and c.teacher_id = auth.uid())
);

-- Lessons
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  order_index int not null default 0,
  kind public.lesson_kind not null,
  source_url text,
  source_storage_path text,
  transcript text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.lessons to authenticated;
grant all on public.lessons to service_role;
alter table public.lessons enable row level security;
create policy "Teacher manages own lessons" on public.lessons for all to authenticated
  using (exists (select 1 from public.courses c where c.id = course_id and c.teacher_id = auth.uid()))
  with check (exists (select 1 from public.courses c where c.id = course_id and c.teacher_id = auth.uid()));
create policy "Enrolled students read lessons" on public.lessons for select to authenticated using (
  exists (select 1 from public.enrollments e where e.course_id = lessons.course_id and e.student_id = auth.uid())
);
drop trigger if exists lessons_set_updated_at on public.lessons;
create trigger lessons_set_updated_at before update on public.lessons for each row execute function public.set_updated_at();

-- Segments
create table if not exists public.segments (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  order_index int not null default 0,
  kind public.segment_kind not null,
  text text,
  page_number int,
  start_sec int,
  end_sec int,
  thumbnail_url text,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.segments to authenticated;
grant all on public.segments to service_role;
alter table public.segments enable row level security;
create index if not exists segments_lesson_idx on public.segments(lesson_id, order_index);
create policy "Teacher manages own segments" on public.segments for all to authenticated
  using (exists (
    select 1 from public.lessons l join public.courses c on c.id = l.course_id
    where l.id = segments.lesson_id and c.teacher_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.lessons l join public.courses c on c.id = l.course_id
    where l.id = segments.lesson_id and c.teacher_id = auth.uid()
  ));
create policy "Enrolled students read segments" on public.segments for select to authenticated using (
  exists (
    select 1 from public.lessons l join public.enrollments e on e.course_id = l.course_id
    where l.id = segments.lesson_id and e.student_id = auth.uid()
  )
);

-- Segment embeddings (1536-dim for openai/text-embedding-3-small, HNSW-friendly)
create table if not exists public.segment_embeddings (
  segment_id uuid primary key references public.segments(id) on delete cascade,
  embedding vector(1536) not null,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.segment_embeddings to authenticated;
grant all on public.segment_embeddings to service_role;
alter table public.segment_embeddings enable row level security;
create policy "Read embeddings if enrolled or teacher" on public.segment_embeddings for select to authenticated using (
  exists (
    select 1 from public.segments s
    join public.lessons l on l.id = s.lesson_id
    join public.courses c on c.id = l.course_id
    where s.id = segment_id
      and (c.teacher_id = auth.uid()
           or exists (select 1 from public.enrollments e where e.course_id = c.id and e.student_id = auth.uid()))
  )
);
create policy "Teacher writes embeddings" on public.segment_embeddings for all to authenticated
  using (exists (
    select 1 from public.segments s join public.lessons l on l.id = s.lesson_id
    join public.courses c on c.id = l.course_id
    where s.id = segment_id and c.teacher_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.segments s join public.lessons l on l.id = s.lesson_id
    join public.courses c on c.id = l.course_id
    where s.id = segment_id and c.teacher_id = auth.uid()
  ));

-- Sessions and samples
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
grant select, insert, update, delete on public.study_sessions to authenticated;
grant all on public.study_sessions to service_role;
alter table public.study_sessions enable row level security;
create policy "Student manages own sessions" on public.study_sessions for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

create table if not exists public.attention_samples (
  id bigserial primary key,
  session_id uuid not null references public.study_sessions(id) on delete cascade,
  segment_id uuid not null references public.segments(id) on delete cascade,
  second_index int not null,
  stable_state text not null,
  confidence real not null default 0,
  raw_scores jsonb,
  created_at timestamptz not null default now()
);
grant select, insert on public.attention_samples to authenticated;
grant all on public.attention_samples to service_role;
alter table public.attention_samples enable row level security;
create index if not exists attention_samples_segment_idx on public.attention_samples(segment_id);
create index if not exists attention_samples_session_idx on public.attention_samples(session_id);
create policy "Student inserts own samples" on public.attention_samples for insert to authenticated with check (
  exists (select 1 from public.study_sessions s where s.id = session_id and s.student_id = auth.uid())
);
create policy "Student reads own samples" on public.attention_samples for select to authenticated using (
  exists (select 1 from public.study_sessions s where s.id = session_id and s.student_id = auth.uid())
);

create table if not exists public.intervention_events (
  id bigserial primary key,
  session_id uuid not null references public.study_sessions(id) on delete cascade,
  segment_id uuid not null references public.segments(id) on delete cascade,
  trigger_state text not null,
  action text not null,
  taken boolean not null default false,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.intervention_events to authenticated;
grant all on public.intervention_events to service_role;
alter table public.intervention_events enable row level security;
create policy "Student manages own interventions" on public.intervention_events for all to authenticated
  using (exists (select 1 from public.study_sessions s where s.id = session_id and s.student_id = auth.uid()))
  with check (exists (select 1 from public.study_sessions s where s.id = session_id and s.student_id = auth.uid()));

create table if not exists public.state_corrections (
  id bigserial primary key,
  session_id uuid not null references public.study_sessions(id) on delete cascade,
  segment_id uuid references public.segments(id) on delete set null,
  reported_state text not null,
  sensor_state text,
  created_at timestamptz not null default now()
);
grant select, insert on public.state_corrections to authenticated;
grant all on public.state_corrections to service_role;
alter table public.state_corrections enable row level security;
create policy "Student manages own corrections" on public.state_corrections for all to authenticated
  using (exists (select 1 from public.study_sessions s where s.id = session_id and s.student_id = auth.uid()))
  with check (exists (select 1 from public.study_sessions s where s.id = session_id and s.student_id = auth.uid()));

-- Aggregate view (k-anonymized to n>=3)
create or replace view public.segment_attention_stats
with (security_invoker = on) as
select
  seg.id as segment_id,
  seg.lesson_id,
  l.course_id,
  count(distinct ss.student_id) as n_students,
  count(*) filter (where a.stable_state = 'focused')::float / greatest(count(a.id), 1) as focused_rate,
  count(*) filter (where a.stable_state = 'confused')::float / greatest(count(a.id), 1) as confused_rate,
  count(*) filter (where a.stable_state = 'overloaded')::float / greatest(count(a.id), 1) as overloaded_rate,
  count(*) filter (where a.stable_state = 'stressed')::float / greatest(count(a.id), 1) as stressed_rate,
  count(*) filter (where a.stable_state in ('confused', 'overloaded'))::float / greatest(count(a.id), 1) as struggle_rate,
  avg(a.confidence)::float as avg_confidence,
  count(a.id) as total_samples
from public.segments seg
join public.lessons l on l.id = seg.lesson_id
left join public.attention_samples a on a.segment_id = seg.id
left join public.study_sessions ss on ss.id = a.session_id
group by seg.id, seg.lesson_id, l.course_id
having count(distinct ss.student_id) >= 3;

grant select on public.segment_attention_stats to authenticated;

-- Match function for RAG retrieval (respects RLS since we're using SECURITY INVOKER default)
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
) language sql stable as $$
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
  limit _match_count;
$$;
