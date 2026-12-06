#!/usr/bin/env node
// 构建结果校验：文章文件、导航、站内链接、公式占位符
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const posts = JSON.parse(fs.readFileSync(path.join(ROOT, 'posts.json'), 'utf8'));
let errors = 0;
const fail = message => {
  console.error(`❌ ${message}`);
  errors++;
};

const files = new Set(posts.map(p => p.file));
if (files.size !== posts.length) fail('posts.json 中存在重复文件');

const htmlFiles = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
const allHtml = new Set(htmlFiles);

for (const p of posts) {
  if (!p.title || !p.date || !p.tag) fail(`posts.json 条目字段不完整：${p.file}`);
  if (!allHtml.has(p.file)) fail(`文章文件不存在：${p.file}`);
}

// 上一篇 / 下一篇必须与 posts.json 顺序一致
posts.forEach((p, i) => {
  const file = path.join(ROOT, p.file);
  if (!fs.existsSync(file)) return;
  const html = fs.readFileSync(file, 'utf8');
  const nav = html.match(/<nav class="post-nav"[^>]*>[\s\S]*?<\/nav>/);
  if (!nav) return fail(`${p.file} 缺少 post-nav`);
  const hrefs = [...nav[0].matchAll(/href="([^"]+)"/g)].map(x => x[1]);
  const expected = [posts[i - 1]?.file, posts[i + 1]?.file].filter(Boolean);
  if (hrefs.join(',') !== expected.join(',')) {
    fail(`${p.file} 导航不正确：${hrefs.join(',')} != ${expected.join(',')}`);
  }
});

// 站内 .html 链接必须存在
for (const name of allHtml) {
  const html = fs.readFileSync(path.join(ROOT, name), 'utf8');
  for (const m of html.matchAll(/href="([^"#][^":]*\.html)"/g)) {
    const target = m[1].split('/').pop();
    if (!allHtml.has(target)) fail(`${name} 链接到不存在的 ${m[1]}`);
  }
}

// 公式占位符必须全部渲染
for (const name of allHtml) {
  const html = fs.readFileSync(path.join(ROOT, name), 'utf8');
  if (html.includes('@@MATH')) fail(`${name} 存在未渲染的公式占位符`);
}

if (errors) {
  console.error(`\n共 ${errors} 个问题`);
  process.exit(1);
}
console.log(`✅ 校验通过：${posts.length} 篇文章，${allHtml.size} 个 HTML 页面`);
