# 文章发布流程

## 本地创建文章

1. 用脚本生成文章骨架：
```bash
node tools/new-post.js "我的新文章" "技术"
```

2. 编辑生成的 `post-N.html`，填入正文内容。

3. 在 `posts.json` 里加一条元信息（标题、日期、标签、摘录），按日期顺序插入：
```json
{ "file": "post-N.html", "title": "我的新文章", "date": "2026-12-07", "tag": "技术", "excerpt": "文章摘要..." }
```
> `excerpt` 可留空 `""`，`tools/build.js` 会自动从正文第一段提取。

4. 运行构建脚本，自动更新首页卡片、近期文章、RSS、sitemap：
```bash
node tools/build.js
```

## 发布到 GitHub Pages

```bash
# 1. 配置 Git（首次）
git config user.name "MRNOKK"
git config user.email "your-email@example.com"

# 2. 提交更改
git add .
git commit -m "Add new post: 文章标题"

# 3. 推送到 GitHub
git push origin main
```

推送后，GitHub Actions 会自动部署，约 1-2 分钟后生效。

## 更新现有文章

1. 直接编辑对应的 `post-N.html` 文件
2. 若标题/日期/标签/摘要变了，同步改 `posts.json` 里的对应条目
3. 运行 `node tools/build.js`（会重新生成首页卡片、RSS、sitemap）
4. 保存后执行上述发布流程

## 快速发布命令

```bash
node tools/build.js && git add . && git commit -m "Update blog" && git push
```

