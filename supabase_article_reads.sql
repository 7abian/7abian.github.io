-- 文章阅读次数统计：单次停留满 10 秒计一次阅读；退出后重新进入重新计时
-- 用法：在 Supabase 项目的 SQL Editor 中粘贴并运行本文件（可重复运行）

create table if not exists article_reads (
  id bigint generated always as identity primary key,
  path text not null,
  read_at timestamptz not null default now()
);

create index if not exists article_reads_path_idx on article_reads (path);

-- 允许匿名用户上报阅读、读取统计（配合 RLS）
alter table article_reads enable row level security;

drop policy if exists "anon insert article reads" on article_reads;
create policy "anon insert article reads" on article_reads
  for insert to anon with check (true);

drop policy if exists "anon select article reads" on article_reads;
create policy "anon select article reads" on article_reads
  for select to anon using (true);

-- 返回某篇文章的累计阅读次数
create or replace function get_article_read_count(p_path text)
returns json
language sql
stable
as $$
  select json_build_object(
    'count', count(*)::int
  )
  from article_reads
  where path = p_path;
$$;
