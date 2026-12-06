#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const title = process.argv[2];
const tag = process.argv[3] || '技术';

if (!title) {
  console.log('用法: node tools/new-post.js "文章标题" "标签"');
  process.exit(1);
}

const ROOT = path.join(__dirname, '..');
const stamp = Date.now();
const file = `post-${stamp}.html`;
const now = new Date();
const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const mdPath = path.join(ROOT, 'content', `${stamp}.md`);

const frontMatter = `---
title: ${title}
date: ${date}
tag: ${tag}
file: ${file}
excerpt:
---

在这里编写文章内容……

## 第一节

段落内容。
`;

fs.mkdirSync(path.dirname(mdPath), { recursive: true });
fs.writeFileSync(mdPath, frontMatter);
console.log(`✅ 创建成功: content/${stamp}.md`);
console.log('📝 编辑该 Markdown 文件（支持 LaTeX: \\(...\\) 和 \\[...\\]），然后运行：node tools/build.js');
