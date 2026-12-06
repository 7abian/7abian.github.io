#!/usr/bin/env node
// 从 posts.json + content/*.md 生成站点：
// Markdown 渲染、文章页、prev/next 导航、首页卡片、近期文章、rss.xml、sitemap.xml
// 用法：node tools/build.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let marked, katex, hljs;
try {
  ({ marked } = require('marked'));
  katex = require('katex');
  hljs = require('highlight.js');
} catch (e) {
  console.error('❌ 缺少构建依赖，请先在项目根目录运行：npm install');
  process.exit(1);
}

const ROOT = path.join(__dirname, '..');
const CONTENT_DIR = path.join(ROOT, 'content');
const BASE = 'https://7abian.github.io';
const RECENT_COUNT = 3;

const KATEX_CSS = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', 'katex', 'package.json'), 'utf8'));
    return `https://cdn.jsdelivr.net/npm/katex@${pkg.version}/dist/katex.min.css`;
  } catch (e) {
    return 'https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.css';
  }
})();

const HIGHLIGHT_CSS = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', 'highlight.js', 'package.json'), 'utf8'));
    return `https://cdn.jsdelivr.net/npm/highlight.js@${pkg.version}/styles/github-dark.min.css`;
  } catch (e) {
    return 'https://cdn.jsdelivr.net/npm/highlight.js@11.12.0/styles/github-dark.min.css';
  }
})();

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
    if (m) return excerptFromHtml(m[1]);
  } catch (e) {}
  return '';
}

function excerptFromHtml(html) {
  let text = html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (text.length > 100) text = text.slice(0, 100).replace(/[，。、,.; ]+$/, '') + '…';
  return text;
}

// ── Markdown ──
// 先把 LaTeX 公式抽成占位符（避免 marked 转义反斜杠），渲染后再交给 KaTeX
function renderMarkdown(md) {
  const math = [];
  const protectMath = (tex, display) => {
    const token = `@@MATH${math.length}@@`;
    math.push({ tex, display });
    return token;
  };

  // 代码块/行内代码原样保留
  const parts = md.split(/(```[\s\S]*?```|`[^`\n]*`)/g);
  const protectedMd = parts.map((part, i) => {
    if (i % 2 === 1) return part;
    let s = part.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => protectMath(tex, true));
    s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => protectMath(tex, false));
    return s;
  }).join('');

  let html = marked.parse(protectedMd, { gfm: true });
  html = html.replace(/@@MATH(\d+)@@/g, (_, i) => {
    const { tex, display } = math[Number(i)];
    return katex.renderToString(tex.trim(), { displayMode: display, throwOnError: false });
  });

  // 代码高亮
  let usedCode = false;
  html = html.replace(/<pre><code(?: class="language-([\w+-]+)")?>([\s\S]*?)<\/code><\/pre>/g, (m, lang, code) => {
    usedCode = true;
    const decoded = decodeEntities(code);
    let value;
    try {
      value = lang && hljs.getLanguage(lang)
        ? hljs.highlight(decoded, { language: lang }).value
        : hljs.highlightAuto(decoded).value;
    } catch (e) {
      value = hljs.highlightAuto(decoded).value;
    }
    return `<pre><code class="hljs${lang ? ` language-${lang}` : ''}">${value}</code></pre>`;
  });

  // 标题锚点 + 目录
  const headings = [];
  let headingIndex = 0;
  html = html.replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (m, level, inner) => {
    headingIndex++;
    const id = `sec-${headingIndex}`;
    const text = decodeEntities(inner.replace(/<[^>]+>/g, '')).trim();
    headings.push({ level: Number(level), id, text });
    return `<h${level} id="${id}">${inner}</h${level}>`;
  });

  let toc = '';
  if (headings.length >= 2) {
    toc = `<nav class="post-toc" aria-label="文章目录">
<h3>目录</h3>
<ol>
${headings.map(h => `<li class="toc-level-${h.level}"><a href="#${h.id}">${esc(h.text)}</a></li>`).join('\n')}
</ol>
</nav>`;
  }

  return { html, toc, usedMath: math.length > 0, usedCode };
}

function decodeEntities(s) {
  return String(s)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&');
}

function readMarkdownPosts() {
  if (!fs.existsSync(CONTENT_DIR)) return [];
  return fs.readdirSync(CONTENT_DIR).filter(f => /\.md$/i.test(f)).map(name => {
    const raw = fs.readFileSync(path.join(CONTENT_DIR, name), 'utf8');
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!m) throw new Error(`content/${name} 缺少 front matter（--- 开头）`);
    const data = {};
    for (const line of m[1].split(/\r?\n/)) {
      const i = line.indexOf(':');
      if (i === -1) continue;
      const key = line.slice(0, i).trim();
      let val = line.slice(i + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      data[key] = val;
    }
    for (const req of ['title', 'date']) {
      if (!data[req]) throw new Error(`content/${name} 缺少 ${req}`);
    }
    const file = path.basename(data.file || `post-${name.replace(/\.md$/i, '')}.html`);
    return {
      body: m[2],
      draft: data.draft === 'true',
      future: data.date > localDateString(),
      entry: {
        file,
        title: data.title,
        date: data.date,
        tag: data.tag || '技术',
        excerpt: data.excerpt || ''
      }
    };
  });
}

function localDateString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

// ── 文章页模板 ──
function postPage(p, rendered, related) {
  const { html: body, toc, usedMath, usedCode } = rendered;
  const desc = `${p.title} — MRNOKK's Blog ${p.tag}文章`;
  const url = `${BASE}/${p.file}`;
  const pagePath = p.file.replace(/\.html$/i, '');
  const chars = body.replace(/<[^>]+>/g, '').replace(/\s+/g, '').length;
  const minutes = Math.max(1, Math.round(chars / 400));
  const ld = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: p.title,
    description: desc,
    datePublished: p.date,
    dateModified: p.date,
    author: { '@type': 'Person', name: 'MRNOKK' },
    publisher: { '@type': 'Person', name: 'MRNOKK' },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url }
  });

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(p.title + " · MRNOKK's Blog")}">
<meta property="og:description" content="${esc(p.title + ' — 阅读' + p.tag + '文章，分享成长。')}">
<meta property="og:type" content="article">
<link rel="icon" href="images/favicon.svg" type="image/svg+xml">
<title>${esc(p.title + " · MRNOKK's Blog")}</title>
<link rel="stylesheet" href="styles.css">
${usedMath ? `<link rel="stylesheet" href="${KATEX_CSS}">\n` : ''}${usedCode ? `<link rel="stylesheet" href="${HIGHLIGHT_CSS}">\n` : ''}<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${BASE}/images/avatar02.jpg">
<meta name="twitter:card" content="summary">
<link rel="canonical" href="${esc(url)}">
<meta property="article:published_time" content="${esc(p.date)}T00:00:00+08:00">
<meta property="article:modified_time" content="${esc(p.date)}T00:00:00+08:00">
<script type="application/ld+json">${ld}</script>
<link rel="manifest" href="manifest.webmanifest">
<script src="pwa.js" defer></script>
</head>
<body>
<div class="progress-bar" id="progress" aria-hidden="true"></div>
<div class="bg-wrap" aria-hidden="true">
<div class="bg-orb orb-1"></div>
<div class="bg-orb orb-2"></div>
<div class="bg-orb orb-3"></div>
</div>
<header>
<div class="nav-container">
<div class="header-left">
<a href="index.html" class="back-btn">← 返回首页</a>
</div>
<a href="index.html" class="logo">
<img src="images/avatar02.webp" alt="MRNOKK" class="avatar">
<span>MRNOKK's Blog</span>
</a>
</div>
</header>
<div class="post-wrap">
<div class="post-hero">
<div class="post-tag">${esc(p.tag)}</div>
<h1>${esc(p.title)}</h1>
<div class="post-info">
<span>${esc(p.date)}</span>
<span>阅读约 ${minutes} 分钟</span>
<span id="article-views">阅读 -- 次</span>
</div>
</div>
${toc}
<div class="post-content">
${body}
</div>
${renderRelated(related)}
<nav class="post-nav" aria-label="文章导航"></nav>
<div id="comment-section" data-blog-comments data-page-path="${esc(pagePath)}"></div>
</div>
<footer>
<p>&copy; 2026 MRNOKK's Blog. 用心记录，分享成长。</p>
</footer>
<script src="comments.js"></script>
<script src="utils.js"></script>
</body>
</html>
`;
}

function relatedPosts(p, posts) {
  return posts
    .filter(x => x.file !== p.file)
    .sort((a, b) => (b.tag === p.tag) - (a.tag === p.tag))
    .slice(0, 3);
}

function renderRelated(related) {
  if (!related || !related.length) return '';
  return `<aside class="related-posts">
<h2>相关文章</h2>
<ul>
${related.map(r => `<li><a href="${esc(r.file)}">${esc(r.title)}</a><span class="archive-tag">${esc(r.tag)}</span></li>`).join('\n')}
</ul>
</aside>`;
}

function renderNav(prev, next) {
  const prevHtml = prev
    ? `<a href="${esc(prev.file)}">
      <span class="nav-label">← 上一篇</span>
      <span class="nav-title">${esc(prev.title)}</span>
    </a>`
    : '<div class="placeholder"></div>';
  const nextHtml = next
    ? `<a href="${esc(next.file)}" class="next-link">
  <span class="nav-label">下一篇 →</span>
  <span class="nav-title">${esc(next.title)}</span>
  </a>`
    : '<div class="placeholder"></div>';
  return `<nav class="post-nav" aria-label="文章导航">
${prevHtml}
${nextHtml}
</nav>`;
}

function applyNav(posts) {
  posts.forEach((p, i) => {
    const file = path.join(ROOT, p.file);
    if (!fs.existsSync(file)) return;
    const re = /<nav class="post-nav" aria-label="文章导航">[\s\S]*?<\/nav>/;
    let html = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    if (!re.test(html)) {
      console.warn(`⚠ 警告：${p.file} 中未找到 post-nav 标记，跳过导航生成`);
      return;
    }
    html = html.replace(re, renderNav(posts[i - 1], posts[i + 1]));
    fs.writeFileSync(file, html);
  });
}

// 给旧 HTML 文章补 article:published_time / modified_time
function applyArticleMeta(posts) {
  for (const p of posts) {
    const file = path.join(ROOT, p.file);
    if (!fs.existsSync(file)) continue;
    let html = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    if (html.includes('property="article:published_time"')) continue;
    const meta = `<meta property="article:published_time" content="${esc(p.date)}T00:00:00+08:00">
<meta property="article:modified_time" content="${esc(p.date)}T00:00:00+08:00">
</head>`;
    html = html.replace('</head>', meta);
    fs.writeFileSync(file, html);
  }
}

// 根据静态资源内容生成 Service Worker 缓存版本，避免手动改版本号
function updateServiceWorker() {
  const assets = ['styles.css', 'utils.js', 'comments.js', 'analytics.js', 'pwa.js'];
  const hash = crypto.createHash('sha256');
  for (const name of assets) {
    // 统一换行符，保证 Windows 本地与 CI 生成的版本一致
    hash.update(fs.readFileSync(path.join(ROOT, name), 'utf8').replace(/\r\n/g, '\n'));
  }
  const version = hash.digest('hex').slice(0, 10);
  const swFile = path.join(ROOT, 'service-worker.js');
  const sw = fs.readFileSync(swFile, 'utf8').replace(
    /const CACHE = '[^']+';/,
    `const CACHE = 'mrnokk-blog-${version}';`
  );
  fs.writeFileSync(swFile, sw);
}

// ── 主流程 ──
const allMdPosts = readMarkdownPosts();
const mdFiles = new Set(allMdPosts.map(x => x.entry.file));
const mdPosts = allMdPosts.filter(x => !x.draft && !x.future);
if (mdPosts.length !== allMdPosts.length) {
  console.log(`ℹ 跳过 ${allMdPosts.length - mdPosts.length} 篇草稿 / 未来日期的文章`);
}

let legacy = [];
try {
  legacy = JSON.parse(fs.readFileSync(path.join(ROOT, 'posts.json'), 'utf8'));
} catch (e) {
  console.warn('⚠ 无法读取 posts.json，将从 content 重建');
}

const posts = [
  ...mdPosts.map(x => ({ ...x.entry, _md: x.body })),
  ...legacy.filter(p => !mdFiles.has(p.file))
];

posts.sort((a, b) => b.date.localeCompare(a.date));

// 渲染 Markdown 文章（相关文章依赖完整列表）
for (const p of posts) {
  if (!p._md) continue;
  const rendered = renderMarkdown(p._md);
  if (!p.excerpt) p.excerpt = excerptFromHtml(rendered.html);
  fs.writeFileSync(path.join(ROOT, p.file), postPage(p, rendered, relatedPosts(p, posts)));
}

// 文件已不存在的旧条目自动移除（例如删除了对应的 Markdown）
for (let i = posts.length - 1; i >= 0; i--) {
  if (!fs.existsSync(path.join(ROOT, posts[i].file))) {
    console.warn(`⚠ 警告：文章文件 ${posts[i].file} 不存在，已从列表移除（请检查 posts.json / content）`);
    posts.splice(i, 1);
  }
}

// 写回 posts.json（去掉临时字段）
const meta = posts.map(({ file, title, date, tag, excerpt }) => ({ file, title, date, tag, excerpt }));
fs.writeFileSync(path.join(ROOT, 'posts.json'), JSON.stringify(meta, null, 2) + '\n');

// 生成 prev/next 导航
applyNav(posts);

// 补全旧文章的发布时间元数据
applyArticleMeta(posts);

// 更新 Service Worker 缓存版本
updateServiceWorker();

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
    <guid>${BASE}/${esc(p.file)}</guid>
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
  { loc: `${BASE}/archive.html`, lastmod: posts[0].date, priority: '0.6' },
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

// ── 6. 生成 archive.html ──
buildArchive(posts);

console.log(`✅ build 完成：${posts.length} 篇文章（${mdPosts.length} 篇来自 Markdown）→ 文章页 + 目录/相关文章 + 导航 + 归档页 + 首页卡片 + 近期文章 + rss.xml + sitemap.xml 已更新`);

function buildArchive(posts) {
  const years = {};
  posts.forEach(p => {
    const year = p.date.slice(0, 4);
    (years[year] = years[year] || []).push(p);
  });

  const sections = Object.keys(years).sort((a, b) => b.localeCompare(a)).map(year => `
<section class="archive-year">
<h2>${year}</h2>
<ul class="archive-list">
${years[year].map(p => `<li><span class="archive-date">${esc(p.date.slice(5))}</span><a href="${esc(p.file)}">${esc(p.title)}</a><span class="archive-tag">${esc(p.tag)}</span></li>`).join('\n')}
</ul>
</section>`).join('');

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="description" content="MRNOKK's Blog 文章归档 — 按年份浏览全部文章">
<link rel="icon" href="images/favicon.svg" type="image/svg+xml">
<title>文章归档 · MRNOKK's Blog</title>
<link rel="stylesheet" href="styles.css">
<meta property="og:title" content="文章归档 · MRNOKK's Blog">
<meta property="og:type" content="website">
<meta property="og:url" content="${BASE}/archive.html">
<meta name="twitter:card" content="summary">
<link rel="canonical" href="${BASE}/archive.html">
<link rel="manifest" href="manifest.webmanifest">
<script src="pwa.js" defer></script>
</head>
<body>
<header>
<div class="nav-container">
<div class="header-left">
<a href="index.html" class="back-btn">← 返回首页</a>
</div>
<a href="index.html" class="logo">
<img src="images/avatar02.webp" alt="MRNOKK" class="avatar">
<span>MRNOKK's Blog</span>
</a>
</div>
</header>
<main class="archive-wrap">
<h1>文章归档</h1>
<p class="archive-count">共 ${posts.length} 篇文章</p>
${sections}
</main>
<footer>
<p>&copy; 2026 MRNOKK's Blog. 用心记录，分享成长。</p>
</footer>
<script src="utils.js"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(ROOT, 'archive.html'), html);
}

function replaceBetween(html, startTag, endTag, content) {
  const start = `<!-- ${startTag} -->`;
  const end = `<!-- ${endTag} -->`;
  const i = html.indexOf(start);
  const j = html.indexOf(end);
  if (i === -1 || j === -1 || j < i) throw new Error(`缺少标记：${startTag} / ${endTag}`);
  return html.slice(0, i + start.length) + content + html.slice(j);
}
