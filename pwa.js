// 注册 Service Worker（PWA 离线缓存）
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('service-worker.js').catch(err => {
      console.warn('Service Worker 注册失败:', err);
    });
  });
}
