-- 文章阅读时长统计
-- 用法：在 Supabase 项目的 SQL Editor 中粘贴并运行本文件（可重复运行）

create table if not exists reading_time (
  id bigint generated always as identity primary key,
  path text not null,
  seconds integer not null check (seconds > 0 and seconds <= 3600),
  recorded_at timestamptz not null default now()
);

create index if not exists reading_time_path_idx on reading_time (path);

-- 允许匿名用户上报时长、读取统计（配合 RLS）
alter table reading_time enable row level security;

drop policy if exists "anon insert reading time" on reading_time;
create policy "anon insert reading time" on reading_time
  for insert to anon with check (true);

drop policy if exists "anon select reading time" on reading_time;
create policy "anon select reading time" on reading_time
  for select to anon using (true);

-- 返回某篇文章的累计阅读时长（秒）
create or replace function get_article_reading_time(p_path text)
returns json
language sql
stable
as $$
  select json_build_object(
    'seconds', coalesce(sum(seconds), 0)::bigint
  )
  from reading_time
  where path = p_path;
$$;
