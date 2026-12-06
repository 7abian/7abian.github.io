const CACHE = 'mrnokk-blog-59bc552eec';
const ASSETS = [
  '/',
  '/index.html',
  '/archive.html',
  '/styles.css',
  '/utils.js',
  '/comments.js',
  '/analytics.js',
  '/pwa.js',
  '/images/favicon.svg',
  '/images/icon-192.png',
  '/images/icon-512.png',
  '/assets/katex/katex.min.css',
  '/assets/highlight-github-dark.css',
  '/images/avatar02.webp',
  '/images/avatar02.jpg'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;

  if (e.request.mode === 'navigate') {
    // 页面：网络优先，离线时回退缓存
    e.respondWith(
      fetch(e.request).then(res => {
        const clone = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, clone));
        return res;
      }).catch(() => caches.match(e.request).then(r => r || caches.match('/')))
    );
  } else {
    // 静态资源：缓存优先，未命中则联网并缓存
    e.respondWith(
      caches.match(e.request).then(r => r || fetch(e.request).then(res => {
        const clone = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, clone));
        return res;
      }))
    );
  }
});
