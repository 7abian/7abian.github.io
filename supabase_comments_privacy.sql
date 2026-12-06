-- 评论隐私修复：禁止匿名用户读取邮箱列
-- 用法：在 Supabase 项目的 SQL Editor 中粘贴并运行本文件（可重复运行）
-- 说明：邮箱数据仍保留在数据库中，可通过 Dashboard / service_role 查看。

revoke select on public.comments from anon, authenticated;

grant select (id, page_path, nickname, content, user_agent, status, created_at, parent_id)
  on public.comments to anon, authenticated;
