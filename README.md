# MRNOKK's Blog

个人技术博客，记录学习、生活与思考的点滴。

## 功能特性

- 🎨 现代化玻璃态设计
- 🔍 实时搜索与标签过滤
- 📊 阅读进度条
- 📋 代码一键复制
- 💬 评论系统（Supabase 自建评论）
- 📈 访问统计（CountAPI 实时统计）

## 本地预览

直接用浏览器打开 `index.html` 即可预览。

## 部署到 GitHub Pages

1. 创建 GitHub 仓库（如 `username.github.io`）
2. 推送代码到仓库
3. 在仓库 Settings → Pages 中启用 GitHub Pages
4. 选择 `main` 分支，根目录 `/`
5. 访问 `https://username.github.io`

## 文章管理

新文章使用 Markdown 编写（支持 LaTeX 公式），构建脚本会生成文章页、导航、首页、RSS 和 sitemap：

```bash
npm install
node tools/new-post.js "文章标题" "标签"
# 编辑 content/<时间戳>.md
node tools/build.js
```

详见 [PUBLISH.md](PUBLISH.md)。

## 技术栈

- 纯 HTML/CSS/JavaScript
- Supabase（评论系统）
- CountAPI（访问统计）

## License

MIT
