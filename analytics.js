const SUPABASE_URL = 'https://voumtuvtbrkbdmkqfmzy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_KO5mI0KB4Ou5uvuTDAjk0A_eU63pJYu';
const analyticsHeaders = (h = {}) => ({ apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, ...h });

class Analytics {
  constructor() {
    this.stats = null;
    this.readStats = null;
    this.titles = {};
  }

  async init() {
    // fetchArticleTitles() 必须先完成 — 文章排行依赖 this.titles
    await this.fetchArticleTitles();
    await Promise.all([this.loadRealTimeStats(), this.loadReadingStats()]);
    this.renderStats();
  }

  async loadReadingStats() {
    const empty = { reads: {}, times: {}, readTotal: 0, timeTotal: 0 };
    try {
      const [readsResp, statsResp] = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/article_reads?select=path`, { headers: analyticsHeaders() }),
        fetch(`${SUPABASE_URL}/rest/v1/rpc/get_reading_stats`, {
          method: 'POST',
          headers: analyticsHeaders({ 'Content-Type': 'application/json' }),
          body: '{}'
        })
      ]);
      const reads = readsResp.ok ? await readsResp.json() : [];

      const readMap = {};
      reads.forEach(r => { readMap[r.path] = (readMap[r.path] || 0) + 1; });

      const timeMap = {};
      let timeTotal = 0;

      if (statsResp.ok) {
        const stats = await statsResp.json();
        timeTotal = Number(stats.seconds) || 0;
        (stats.paths || []).forEach(item => {
          timeMap[item.path] = Number(item.seconds) || 0;
        });
      } else {
        // 归档 SQL 尚未执行时回退到原始表
        const timesResp = await fetch(`${SUPABASE_URL}/rest/v1/reading_time?select=path,seconds`, { headers: analyticsHeaders() });
        const times = timesResp.ok ? await timesResp.json() : [];
        times.forEach(t => {
          const s = Number(t.seconds) || 0;
          timeMap[t.path] = (timeMap[t.path] || 0) + s;
          timeTotal += s;
        });
      }

      this.readStats = { reads: readMap, times: timeMap, readTotal: reads.length, timeTotal };
    } catch (e) {
      console.warn('Reading stats load error:', e);
      this.readStats = empty;
    }
  }

  async loadRealTimeStats() {
    try {
      const data = await this.fetchStats();
      this.stats = {
        total: data.total || 0,
        today: data.today || 0,
        weekly: data.weekly || 0,
        articles: this.articlesToObject(data.articles || []),
        daily: this.dailyToObject(data.daily || [])
      };
    } catch (e) {
      console.warn('Analytics load error:', e);
      this.stats = { total: 0, today: 0, weekly: 0, articles: {}, daily: {} };
    }
  }

  async fetchStats() {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_view_stats`, {
      method: 'POST',
      headers: analyticsHeaders({ 'Content-Type': 'application/json' }),
      body: '{}'
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.json();
  }

  articlesToObject(arr) {
    const obj = {};
    arr.forEach(a => { obj[a.path] = a.count; });
    return obj;
  }

  dailyToObject(arr) {
    const obj = {};
    arr.sort((a, b) => a.date.localeCompare(b.date)).forEach(d => { obj[d.date] = d.count; });
    return obj;
  }

  async fetchArticleTitles() {
    try {
      const resp = await fetch('index.html');
      const html = await resp.text();
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');
      doc.querySelectorAll('article').forEach(article => {
        const link = article.querySelector('a') || article;
        const href = link.getAttribute('href');
        const h2 = article.querySelector('h2');
        if (href && h2) this.titles[href] = h2.textContent.trim();
      });
    } catch (e) {
      console.warn('Failed to fetch article titles:', e);
    }
  }

  renderStats() {
    this.renderTotalVisits();
    this.renderTodayVisits();
    this.renderWeeklyVisits();
    this.renderArticlesList();
    this.renderDailyChart();
    this.renderReadingStats();
  }

  renderReadingStats() {
    if (!this.readStats) return;
    const { reads, times, readTotal, timeTotal } = this.readStats;
    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setText('reading-total', this.formatDuration(timeTotal));
    setText('reads-total', this.formatNumber(readTotal));
    setText('reads-avg', this.formatDuration(readTotal ? Math.round(timeTotal / readTotal) : 0));

    const renderList = (id, map, format) => {
      const box = document.getElementById(id);
      if (!box) return;
      const rows = Object.entries(map)
        .map(([file, value]) => ({ file, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 10);
      box.innerHTML = rows.length ? rows.map((row, index) => `
      <div class="article-row">
        <span style="margin-right:0.75rem;color:var(--muted)">${index + 1}.</span>
        <span class="article-title">${this.titles[row.file] || row.file}</span>
        <span class="article-views">${format(row.value)}</span>
      </div>
    `).join('') : '<p class="article-views">暂无数据</p>';
    };

    renderList('reads-list', reads, v => `${this.formatNumber(v)} 次`);
    renderList('time-list', times, v => this.formatDuration(v));
  }

  formatDuration(seconds) {
    if (seconds < 60) return `${seconds} 秒`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} 分钟`;
    const hours = Math.floor(minutes / 60);
    return `${hours} 小时 ${minutes % 60} 分钟`;
  }

  renderTotalVisits() {
    const el = document.getElementById('stats-total');
    if (el && this.stats) {
      el.textContent = this.formatNumber(this.stats.total);
    }
  }

  renderTodayVisits() {
    const el = document.getElementById('stats-today');
    if (el && this.stats) {
      el.textContent = this.formatNumber(this.stats.today);
    }
  }

  renderWeeklyVisits() {
    const el = document.getElementById('stats-week');
    if (el && this.stats) {
      el.textContent = this.formatNumber(this.stats.weekly);
    }
  }

  renderArticlesList() {
    const container = document.getElementById('articles-list');
    if (!container || !this.stats?.articles) return;

    const articles = Object.entries(this.stats.articles)
      .map(([file, views]) => ({ file, views }))
      .sort((a, b) => b.views - a.views);

    container.innerHTML = articles.map((article, index) => `
      <div class="article-row">
        <span style="margin-right:0.75rem;color:var(--muted)">${index + 1}.</span>
        <span class="article-title">${this.titles[article.file] || article.file}</span>
        <span class="article-views">${this.formatNumber(article.views)} 次</span>
      </div>
    `).join('');
  }

  renderDailyChart() {
    const canvas = document.getElementById('stats-chart');
    if (!canvas || !this.stats?.daily) return;

    const ctx = canvas.getContext('2d');
    const data = Object.entries(this.stats.daily)
      .slice(-14)
      .map(([date, count]) => ({ date, count }));

    if (data.length < 2) return;

    const width = canvas.width;
    const height = canvas.height;
    const padding = 25;
    const chartWidth = width - padding * 2;
    const chartHeight = height - padding * 2;

    ctx.clearRect(0, 0, width, height);

    const maxCount = Math.max(...data.map(d => d.count), 1);
    const stepX = chartWidth / (data.length - 1);

    ctx.beginPath();
    ctx.moveTo(padding, height - padding - (data[0].count / maxCount) * chartHeight);

    data.forEach((d, i) => {
      const x = padding + i * stepX;
      const y = height - padding - (d.count / maxCount) * chartHeight;
      ctx.lineTo(x, y);
    });

    ctx.strokeStyle = '#e07b58';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.lineTo(padding + (data.length - 1) * stepX, height - padding);
    ctx.lineTo(padding, height - padding);
    ctx.closePath();

    const gradient = ctx.createLinearGradient(0, padding, 0, height - padding);
    gradient.addColorStop(0, 'rgba(224, 123, 88, 0.3)');
    gradient.addColorStop(1, 'rgba(224, 123, 88, 0)');
    ctx.fillStyle = gradient;
    ctx.fill();

    data.forEach((d, i) => {
      const x = padding + i * stepX;
      const y = height - padding - (d.count / maxCount) * chartHeight;

      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#e07b58';
      ctx.fill();
    });

    ctx.fillStyle = 'rgba(240, 237, 232, 0.5)';
    ctx.font = '11px -apple-system, sans-serif';
    ctx.textAlign = 'center';

    data.forEach((d, i) => {
      if (i % 2 === 0) {
        const x = padding + i * stepX;
        const dateStr = d.date.slice(5);
        ctx.fillText(dateStr, x, height - 8);
      }
    });
  }

  formatNumber(num) {
    if (num >= 10000) {
      return (num / 10000).toFixed(1) + 'w';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'k';
    }
    return num.toString();
  }
}
