-- 启用 Cloudflare Turnstile 后运行：
-- 禁止匿名用户直接向 comments 写入，评论只能通过 submit-comment Edge Function（service_role）提交
--
-- 前置条件（缺一不可，否则评论会提交失败）：
-- 1. 已部署 supabase/functions/submit-comment
-- 2. 已设置 TURNSTILE_SECRET
-- 3. comments.js 中已填入 TURNSTILE_SITE_KEY

drop policy if exists "Anyone can create comments" on public.comments;
drop policy if exists "Anyone can create pending comments" on public.comments;

revoke insert on public.comments from anon, authenticated;
