#!/usr/bin/env node
// 从 posts.json 重新生成：index.html 文章卡片、近期文章、rss.xml、sitemap.xml
// 用法：node tools/build.js
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE = 'https://7abian.github.io';
const RECENT_COUNT = 3;

const esc = s => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#039;');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function pubdate(d) {
  const dt = new Date(d + 'T00:00:00Z');
  return `${DAYS[dt.getUTCDay()]}, ${String(dt.getUTCDate()).padStart(2, '0')} ${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()} 00:00:00 +0800`;
}

// 文章缺少 excerpt 时，从文章文件正文第一个 <p> 自动提取
function getExcerpt(p) {
  if (p.excerpt) return p.excerpt;
  try {
    const html = fs.readFileSync(path.join(ROOT, p.file), 'utf8');
    const m = html.match(/<div class="post-content">\s*(?:<h2>.*?<\/h2>\s*)?(?:<h3>.*?<\/h3>\s*)?<p>([\s\S]*?)<\/p>/);
    if (m) {
      let ex = m[1].replace(/<[^>]+>/g, '').trim();
      if (ex.length > 100) ex = ex.slice(0, 100).replace(/[，。、,.; ]+$/, '') + '…';
      return ex;
    }
  } catch (e) {}
  return '';
}

const posts = JSON.parse(fs.readFileSync(path.join(ROOT, 'posts.json'), 'utf8'));
posts.sort((a, b) => b.date.localeCompare(a.date));

for (const p of posts) {
  if (!fs.existsSync(path.join(ROOT, p.file))) {
    console.warn(`⚠ 警告：文章文件 ${p.file} 不存在，请检查 posts.json`);
  }
}

// ── 1. 生成文章卡片 ──
const cards = posts.map(p => `    <article onclick="location.href='${esc(p.file)}'">
      <div class="post-meta">
        <span>${esc(p.date)}</span>
        <span class="tag">${esc(p.tag)}</span>
      </div>
      <h2>${esc(p.title)}</h2>
      <p>${esc(getExcerpt(p))}</p>
      <a href="${esc(p.file)}" class="read-more">阅读更多 →</a>
    </article>`).join('\n\n');

// ── 2. 生成近期文章 ──
const recent = posts.slice(0, RECENT_COUNT).map(p => `        <li><a href="${esc(p.file)}">${esc(p.title)}</a></li>`).join('\n');

// ── 3. 写 index.html（替换标记区间） ──
const indexFile = path.join(ROOT, 'index.html');
let index = fs.readFileSync(indexFile, 'utf8').replace(/\r\n/g, '\n');
index = replaceBetween(index, 'POSTS_AUTO_START', 'POSTS_AUTO_END', '\n' + cards + '\n  ');
index = replaceBetween(index, 'RECENT_AUTO_START', 'RECENT_AUTO_END', '\n' + recent + '\n      ');
fs.writeFileSync(indexFile, index);

// ── 4. 生成 rss.xml ──
const rssItems = posts.map(p => `  <item>
    <title>${esc(p.title)}</title>
    <link>${BASE}/${esc(p.file)}</link>
    <pubDate>${pubdate(p.date)}</pubDate>
    <description>${esc(getExcerpt(p))}</description>
    <category>${esc(p.tag)}</category>
  </item>`).join('\n');

const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>MRNOKK's Blog</title>
  <link>${BASE}</link>
  <description>记录学习、生活与思考的点滴 — 关于代码、安全与日常。网络安全爱好者、全栈开发者、终身学习者。</description>
  <language>zh-CN</language>
  <lastBuildDate>${pubdate(posts[0].date)}</lastBuildDate>
  <atom:link href="${BASE}/rss.xml" rel="self" type="application/rss+xml"/>

${rssItems}
</channel>
</rss>
`;
fs.writeFileSync(path.join(ROOT, 'rss.xml'), rss);

// ── 5. 生成 sitemap.xml ──
const urls = [
  { loc: `${BASE}/`, lastmod: posts[0].date, priority: '1.0' },
  { loc: `${BASE}/about.html`, lastmod: '2026-05-26', priority: '0.5' },
  { loc: `${BASE}/contact.html`, lastmod: '2026-05-26', priority: '0.5' },
  ...posts.map(p => ({ loc: `${BASE}/${p.file}`, lastmod: p.date, priority: '0.8' }))
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap);

console.log(`✅ build 完成：${posts.length} 篇文章 → 首页卡片 + 近期文章 + rss.xml + sitemap.xml 已更新`);

function replaceBetween(html, startTag, endTag, content) {
  const start = `<!-- ${startTag} -->`;
  const end = `<!-- ${endTag} -->`;
  const i = html.indexOf(start);
  const j = html.indexOf(end);
  if (i === -1 || j === -1 || j < i) throw new Error(`缺少标记：${startTag} / ${endTag}`);
  return html.slice(0, i + start.length) + content + html.slice(j);
}
