(async () => {
  const SUPABASE_URL = 'https://voumtuvtbrkbdmkqfmzy.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_KO5mI0KB4Ou5uvuTDAjk0A_eU63pJYu';
  const headers = { 'apikey': SUPABASE_ANON_KEY, 'Authorization': `Bearer ${SUPABASE_ANON_KEY}` };
  const path = window.location.pathname.split('/').pop() || 'index.html';

  try {
    // 记录一次访问
    await fetch(`${SUPABASE_URL}/rest/v1/page_views`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
      body: JSON.stringify({ path })
    });
    // 读取该文章累计阅读量
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/page_views?select=count&path=eq.${encodeURIComponent(path)}`, { headers });
    if (resp.ok) {
      const data = await resp.json();
      const el = document.getElementById('article-views');
      if (el && data[0] && data[0].count != null) el.textContent = `阅读 ${data[0].count} 次`;
    }
  } catch (e) {
    console.warn('Failed to record visit:', e);
  }
})();

// 动态计算阅读时间
const postInfo = document.querySelector('.post-info');
if (postInfo) {
  const spans = postInfo.querySelectorAll('span');
  spans.forEach(span => {
    if (span.textContent.includes('阅读约')) {
      const content = document.querySelector('.post-content');
      if (content) {
        const chars = content.textContent.replace(/\s+/g, '').length;
        const minutes = Math.max(1, Math.round(chars / 400));
        span.textContent = `阅读约 ${minutes} 分钟`;
      }
    }
  });
}

// 阅读进度条
window.addEventListener('scroll', () => {
  const bar = document.getElementById('progress');
  if (!bar) return;
  const doc = document.documentElement;
  bar.style.width = (doc.scrollTop / (doc.scrollHeight - doc.clientHeight) * 100) + '%';
}, { passive: true });

// 代码块复制按钮
document.querySelectorAll('pre').forEach(pre => {
  const wrap = document.createElement('div');
  wrap.className = 'pre-wrap';
  pre.parentNode.insertBefore(wrap, pre);
  wrap.appendChild(pre);
  const btn = document.createElement('button');
  btn.className = 'copy-btn';
  btn.textContent = '复制';
  btn.addEventListener('click', () => {
    navigator.clipboard.writeText(pre.querySelector('code')?.innerText || pre.innerText).then(() => {
      btn.textContent = '已复制';
      btn.classList.add('copied');
      setTimeout(() => { btn.textContent = '复制'; btn.classList.remove('copied'); }, 2000);
    });
  });
  wrap.appendChild(btn);
});
