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
  } catch (e) {
    console.warn('Failed to record visit:', e);
  }
})();

// ── 阅读统计：仅页面可见时计时；停留满 10 秒计一次阅读；离开后重新进入重新计时 ──
(() => {
  if (!document.querySelector('.post-content')) return;

  const SUPABASE_URL = 'https://voumtuvtbrkbdmkqfmzy.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_KO5mI0KB4Ou5uvuTDAjk0A_eU63pJYu';
  const headers = { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` };
  const path = window.location.pathname.split('/').pop() || 'index.html';
  const MAX_SECONDS = 3600; // 单次页面停留最多计入 1 小时，避免挂机刷时长
  const READ_THRESHOLD = 10; // 停留满 10 秒计一次阅读

  let activeSince = document.visibilityState === 'visible' ? Date.now() : null;
  let totalMs = 0;
  let sentSeconds = 0;
  let readCounted = false;
  let readBaseline = 0; // 本轮阅读计时的起点（秒）
  let readTimer = null;

  const activeSeconds = () =>
    Math.floor((totalMs + (activeSince !== null ? Date.now() - activeSince : 0)) / 1000);

  const pause = () => {
    if (activeSince !== null) {
      totalMs += Date.now() - activeSince;
      activeSince = null;
    }
    clearTimeout(readTimer);
    readTimer = null;
  };

  const resume = () => {
    if (activeSince === null && document.visibilityState === 'visible') {
      activeSince = Date.now();
    }
  };

  // 到达 10 秒时立即计数；计数后本轮不再重复
  const scheduleRead = () => {
    clearTimeout(readTimer);
    if (readCounted || document.visibilityState !== 'visible') return;
    const remaining = READ_THRESHOLD - (activeSeconds() - readBaseline);
    readTimer = setTimeout(() => {
      if (readCounted || document.visibilityState !== 'visible') return;
      if (activeSeconds() - readBaseline >= READ_THRESHOLD) recordRead();
      else scheduleRead();
    }, Math.max(0, remaining) * 1000 + 50);
  };

  const flush = () => {
    const seconds = Math.min(activeSeconds() - sentSeconds, MAX_SECONDS - sentSeconds);
    if (seconds >= 3) {
      sentSeconds += seconds;
      fetch(`${SUPABASE_URL}/rest/v1/reading_time`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
        body: JSON.stringify({ path, seconds }),
        keepalive: true
      }).catch(() => {});
    }
    if (!readCounted && activeSeconds() - readBaseline >= READ_THRESHOLD) recordRead();
  };

  const recordRead = () => {
    readCounted = true;
    fetch(`${SUPABASE_URL}/rest/v1/article_reads`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
      body: JSON.stringify({ path }),
      keepalive: true
    }).then(resp => {
      if (resp.ok) showReadCount();
      else readCounted = false;
    }).catch(() => { readCounted = false; });
  };

  const showReadCount = async () => {
    try {
      const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_article_read_count`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_path: path })
      });
      if (!resp.ok) return;
      const data = await resp.json();
      const el = document.getElementById('article-views');
      if (el && data.count != null) el.textContent = `阅读 ${data.count} 次`;
    } catch (e) {
      console.warn('Failed to load read count:', e);
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { resume(); scheduleRead(); }
    else { pause(); flush(); }
  });
  window.addEventListener('pagehide', () => { pause(); flush(); });
  window.addEventListener('pageshow', e => {
    // 从 bfcache 返回（退出文章后重新进入）：重置本轮计数，重新计时 10 秒
    if (e.persisted) { readCounted = false; readBaseline = activeSeconds(); }
    resume();
    scheduleRead();
  });
  setInterval(flush, 60000);
  scheduleRead();
  showReadCount();

  const formatDuration = s => {
    if (s < 60) return `${s} 秒`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m} 分钟`;
    const h = Math.floor(m / 60);
    return `${h} 小时 ${m % 60} 分钟`;
  };

  (async () => {
    try {
      const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_article_reading_time`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_path: path })
      });
      if (!resp.ok) return;
      const data = await resp.json();
      const span = [...document.querySelectorAll('.post-info span')]
        .find(s => s.textContent.includes('阅读约'));
      if (span && data.seconds != null) {
        span.textContent = `累计阅读 ${formatDuration(Number(data.seconds))}`;
      }
    } catch (e) {
      console.warn('Failed to load reading time:', e);
    }
  })();
})();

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
