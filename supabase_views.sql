-- 页面访问统计：用 Supabase 替代第三方 CountAPI
-- 用法：在 Supabase 项目的 SQL Editor 中粘贴并运行本文件（可重复运行）

create table if not exists page_views (
  id bigint generated always as identity primary key,
  path text not null,
  viewed_at timestamptz not null default now()
);

-- 允许匿名用户记录访问、读取统计（配合 RLS）
alter table page_views enable row level security;

drop policy if exists "anon insert views" on page_views;
create policy "anon insert views" on page_views
  for insert to anon with check (true);

drop policy if exists "anon select views" on page_views;
create policy "anon select views" on page_views
  for select to anon using (true);

-- 一次调用返回全部统计数据
create or replace function get_view_stats()
returns json
language sql
stable
as $$
  select json_build_object(
    'total',  (select count(*)::int from page_views),
    'today',  (select count(*)::int from page_views where viewed_at >= date_trunc('day', now())),
    'weekly', (select count(*)::int from page_views where viewed_at >= now() - interval '7 days'),
    'daily',  (select coalesce(json_agg(t), '[]'::json) from (
                select to_char(day, 'YYYY-MM-DD') as date, cnt as count
                from (
                  select date_trunc('day', viewed_at) as day, count(*)::int as cnt
                  from page_views
                  where viewed_at >= now() - interval '14 days'
                  group by day
                ) s
              ) t),
    'articles', (select coalesce(json_agg(a), '[]'::json) from (
                  select path, count(*)::int as count
                  from page_views
                  group by path
                  order by count desc
                ) a)
  );
$$;
