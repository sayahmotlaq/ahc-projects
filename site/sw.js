// عامل الخدمة: إشعارات الجهاز + حفظ ملفات المنصة على الجهاز لفتح أسرع
// - الملفات ذات الإصدار (?v=… أو اسم فيه رقم الإصدار) تُقرأ من الجهاز مباشرة، وكل نشر جديد يأتي بروابط جديدة فتُحمَّل مرة واحدة
// - الصفحات (HTML) من الشبكة أولاً، ومن الجهاز عند انقطاع الاتصال
// - config.js وبيانات Supabase لا تُخزَّن أبداً
const CACHE = 'ahc-static-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(Promise.all([self.clients.claim(), caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ahc-static-') && k !== CACHE).map(k => caches.delete(k))))])));
const isVersioned = u => u.searchParams.has('v') || /\/vendor\/|\/assets\/leaflet\//.test(u.pathname);
const isAsset = u => /\/assets\/.*\.(png|jpe?g|webp|svg|woff2?)$/.test(u.pathname);
// إعادة المحاولة عند انقطاع لحظي (تبدّل الشبكة) بدل فشل الصفحة كاملة
async function fetchRetry(req, n = 3) { for (let i = 0; ; i++) { try { return await fetch(req); } catch (e) { if (i >= n - 1) throw e; await new Promise(r => setTimeout(r, 350 * (i + 1))); } } }
async function fromCache(req, u) {
  const c = await caches.open(CACHE); let hit = null; try { hit = await c.match(req); } catch (e) { } if (hit) return hit;
  const res = await fetchRetry(req); if (res.ok && res.type === 'basic') { c.put(req, res.clone());
    if (u.searchParams.has('v')) c.keys().then(ks => ks.forEach(k => { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) c.delete(k); })); }
  return res;
}
async function staleRevalidate(req) { const c = await caches.open(CACHE); const hit = await c.match(req); const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit); return hit || net; }
async function networkFirst(req) { const c = await caches.open(CACHE); try { const r = await fetchRetry(req, 2); if (r.ok) c.put(req, r.clone()); return r; } catch (e) { return (await c.match(req)) || (await c.match('./')) || Response.error(); } }
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); if (u.origin !== location.origin) return;
  if (/config\.js$/.test(u.pathname)) return e.respondWith(fetchRetry(req));
  if (req.mode === 'navigate') return e.respondWith(networkFirst(req));
  if (isVersioned(u)) return e.respondWith(fromCache(req, u));
  if (isAsset(u) || /manifest\.json$/.test(u.pathname)) return e.respondWith(staleRevalidate(req));
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (er) { d = { title: 'منصة المشاريع', body: e.data ? e.data.text() : '' }; }
  const base = self.registration.scope;
  const p = self.registration.showNotification(d.title || 'إدارة الخدمات الفنية', { body: d.body || '', icon: base + 'assets/icon-192.png', badge: base + 'assets/badge.png', dir: 'rtl', lang: 'ar', tag: 'ahc-' + (d.id || Date.now()), renotify: false, data: { link: d.link || '' } });
  e.waitUntil(Promise.all([p, (self.navigator.setAppBadge && d.badge != null) ? self.navigator.setAppBadge(d.badge).catch(() => { }) : Promise.resolve()]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = self.registration.scope + (e.notification.data?.link || '');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { for (const c of cs) { if ('focus' in c) { c.navigate(url); return c.focus(); } } return self.clients.openWindow(url); }));
});
