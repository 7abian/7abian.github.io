# 文章发布流程

## 首次准备

```bash
npm install
```

## 新建文章

1. 用脚本生成 Markdown 骨架：
```bash
node tools/new-post.js "我的新文章" "技术"
```

2. 编辑生成的 `content/<时间戳>.md`。开头是 front matter：

```yaml
---
title: 我的新文章
date: 2026-12-07
tag: 技术
file: post-1785....html
excerpt: 文章摘要（可留空，构建时自动从正文第一段提取）
---

正文用 Markdown 编写。
```

- 支持 LaTeX 公式：行内 `\( ... \)`，独立公式 `\[ ... \]`
- 不要把标题写成 `# 一级标题`，标题由模板统一生成
- `file` 决定输出的文章文件名，保持默认即可

3. 运行构建，自动生成文章页、prev/next 导航、首页卡片、`posts.json`、RSS、sitemap：

```bash
node tools/build.js
```

## 发布到 GitHub Pages

```bash
git add .
git commit -m "Add new post: 文章标题"
git push origin main
```

推送后 GitHub Actions 会执行 `npm ci` + 构建并部署，约 1-2 分钟后生效。

## 更新现有文章

- **Markdown 文章**：编辑 `content/<...>.md` → `node tools/build.js` → 提交推送
- **旧 HTML 文章**：直接编辑 `post-*.html`；若标题/日期/标签/摘要有变化，同步修改 `posts.json` 后运行构建

> 每篇文章的「上一篇 / 下一篇」由构建脚本按日期顺序自动生成，不要再手动修改。

## 快速发布命令

```bash
node tools/build.js && git add . && git commit -m "Update blog" && git push
```
