-- 统计归档与清理：page_views / reading_time
-- 用法：先运行 supabase_views.sql 和 supabase_reading_time.sql，再运行本文件
-- 作用：每天把 30 天前的原始行聚合进归档表并删除原始行，统计函数同时读取归档
-- 注意：如果再重新运行 supabase_views.sql / supabase_reading_time.sql，会覆盖本文件里的统计函数，需要再运行一次本文件

create extension if not exists pg_cron;

create table if not exists page_views_archive (
  day date not null,
  path text not null,
  count bigint not null,
  primary key (day, path)
);

create table if not exists reading_time_archive (
  day date not null,
  path text not null,
  seconds bigint not null,
  primary key (day, path)
);

alter table page_views_archive enable row level security;
alter table reading_time_archive enable row level security;
-- 不创建策略：归档表只通过下面的 security definer 函数读取

create or replace function archive_stats()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into page_views_archive (day, path, count)
  select viewed_at::date, path, count(*)::bigint
  from page_views
  where viewed_at < now() - interval '30 days'
  group by 1, 2
  on conflict (day, path) do update
    set count = page_views_archive.count + excluded.count;

  delete from page_views where viewed_at < now() - interval '30 days';

  insert into reading_time_archive (day, path, seconds)
  select recorded_at::date, path, sum(seconds)::bigint
  from reading_time
  where recorded_at < now() - interval '30 days'
  group by 1, 2
  on conflict (day, path) do update
    set seconds = reading_time_archive.seconds + excluded.seconds;

  delete from reading_time where recorded_at < now() - interval '30 days';
end;
$$;

revoke all on function archive_stats() from public, anon, authenticated;

-- 每天 03:15 UTC 执行（北京时间 11:15）
select cron.unschedule(jobid) from cron.job where jobname = 'archive-stats-daily';
select cron.schedule('archive-stats-daily', '15 3 * * *', $$select archive_stats()$$);

-- 访问统计：原始 + 归档
create or replace function get_view_stats()
returns json
language sql
stable
security definer
set search_path = public
as $$
  with all_views as (
    select path, count(*)::bigint as count from page_views group by path
    union all
    select path, count from page_views_archive
  )
  select json_build_object(
    'total', (select coalesce(sum(count), 0)::bigint from all_views),
    'today', (select count(*)::int from page_views where viewed_at >= date_trunc('day', now())),
    'weekly', (select count(*)::int from page_views where viewed_at >= now() - interval '7 days'),
    'daily', (select coalesce(json_agg(t), '[]'::json) from (
                select to_char(day, 'YYYY-MM-DD') as date, cnt as count
                from (
                  select date_trunc('day', viewed_at) as day, count(*)::int as cnt
                  from page_views
                  where viewed_at >= now() - interval '14 days'
                  group by day
                ) s
              ) t),
    'articles', (select coalesce(json_agg(a), '[]'::json) from (
                  select path, sum(count)::bigint as count
                  from all_views
                  group by path
                  order by count desc
                ) a)
  );
$$;

-- 单篇文章累计阅读时长：原始 + 归档
create or replace function get_article_reading_time(p_path text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'seconds', (
      select coalesce(sum(seconds), 0)::bigint
      from (
        select seconds from reading_time where path = p_path
        union all
        select seconds from reading_time_archive where path = p_path
      ) s
    )
  );
$$;

-- 后台阅读时长汇总：原始 + 归档
create or replace function get_reading_stats()
returns json
language sql
stable
security definer
set search_path = public
as $$
  with per_path as (
    select path, sum(seconds)::bigint as seconds
    from (
      select path, seconds from reading_time
      union all
      select path, seconds from reading_time_archive
    ) s
    group by path
  )
  select json_build_object(
    'seconds', (select coalesce(sum(seconds), 0)::bigint from per_path),
    'paths', (select coalesce(json_agg(json_build_object('path', path, 'seconds', seconds)), '[]'::json) from per_path)
  );
$$;
