// Seoul Letters の前のアドレス。ここで動いていた裏方（Service Worker）と控えを片づけて、開いているページを読み直す（案内のページになる）。
// 保存場所は taa28d.github.io のほかのアプリと共有なので、消してよいのはこの名前で始まるものだけ
const PREFIX = 'korean-number-quiz-';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(PREFIX)).map(name => caches.delete(name)));
    await self.registration.unregister();
    const pages = await self.clients.matchAll({ type: 'window' });
    // 読み直せないブラウザでは、次に開いたときに案内のページになる
    await Promise.all(pages.map(page => page.navigate?.(page.url).catch(() => {})));
  })());
});
