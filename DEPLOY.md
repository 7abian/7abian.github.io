# 博客部署指南

## 1. 部署到 GitHub Pages

### 步骤 1：创建 GitHub 仓库

```bash
# 初始化 Git 仓库
git init
git add .
git commit -m "Initial commit"

# 创建 GitHub 仓库后推送
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git branch -M main
git push -u origin main
```

### 步骤 2：启用 GitHub Pages

1. 进入仓库 Settings → Pages
2. Source 选择 `GitHub Actions`
3. 等待自动部署完成
4. 访问 `https://YOUR_USERNAME.github.io/YOUR_REPO`

## 2. 集成 Supabase 评论系统

### 配置步骤

1. 访问 https://supabase.com/ 创建项目
2. 在 Supabase SQL Editor 中运行 `supabase_comments.sql`
3. 运行 `supabase_comments_privacy.sql`（禁止匿名读取评论邮箱）
4. 修改 `comments.js` 中的 `SUPABASE_URL` 和 `SUPABASE_ANON_KEY`
5. 每篇文章页面已通过 `<div id="comment-section" data-blog-comments>` 自动加载评论

### 可选：评论防刷（Cloudflare Turnstile）

按顺序完成，最后一步之前评论仍可正常提交：

1. Cloudflare Dashboard → Turnstile → Add site，获取 Site Key 和 Secret Key
2. 登录并关联 Supabase 项目：

```bash
npx supabase login
npx supabase link --project-ref voumtuvtbrkbdmkqfmzy
```

3. 部署 Edge Function 并设置密钥：

```bash
npx supabase functions deploy submit-comment
npx supabase secrets set TURNSTILE_SECRET=你的SecretKey
```

4. 把 Site Key 填入 `comments.js` 的 `TURNSTILE_SITE_KEY`
5. 提交并部署网站后，在 SQL Editor 运行 `supabase_comments_turnstile.sql`，禁止匿名直接写评论

## 3. 集成 Supabase 访问与阅读统计

### 配置步骤

1. 在 Supabase SQL Editor 中运行 `supabase_views.sql`（创建 `page_views` 表和聚合函数）
2. 运行 `supabase_reading_time.sql`（阅读时长统计）
3. 运行 `supabase_article_reads.sql`（停留满 2 分钟计一次阅读）
4. 修改 `analytics.js` 和 `utils.js` 中的 `SUPABASE_URL` / `SUPABASE_ANON_KEY`（默认已配置）
5. 管理后台 `admin.html` 自动展示访问与阅读数据面板
6. 运行 `supabase_stats_maintenance.sql`（每日把 30 天前数据归档并清理；需要 `pg_cron`，若报错请在 Dashboard → Database → Extensions 启用）

## 4. 构建依赖

新建/修改 Markdown 文章或运行构建前：

```bash
npm install
node tools/build.js
```

## 5. 后台访问密码

`admin.html` 顶部的 `ADMIN_PASS_HASH` 是密码的 SHA-256。修改密码：

```bash
node -e "const c=require('crypto');console.log(c.createHash('sha256').update('新密码').digest('hex'))"
```

把输出替换到 `ADMIN_PASS_HASH` 后提交部署。登录状态保存在当前标签页的 `sessionStorage`，关闭标签页即退出。

> 说明：这是前端密码门，只防止随手打开后台；统计数据接口本身仍是公开只读的。

## 6. 更新联系信息

修改 index.html 中的联系链接：

```html
<a href="mailto:your-email@example.com">📧 联系我</a>
<a href="https://github.com/YOUR_USERNAME" target="_blank">GitHub</a>
```

## 完成！

部署完成后，你的博客将具备：
- ✅ 自动部署（推送代码即更新）
- ✅ 评论系统（基于 Supabase）
- ✅ 访问统计（Supabase 实时统计）
- ✅ 搜索和标签过滤
- ✅ 阅读进度条和代码复制
