// برنامج Cloudflare (Email Worker) لعنوان in@ahc-tsd.com — يمرّر الرسالة كما هي إلى المنصة
// الربط: عند أول رسالة يولّد مفتاحاً عشوائياً ويحفظه في مخزن KV المربوط باسم AHC، ويسجّله في المنصة
// (يُقبل فقط إن فتح مدير النظام «نافذة الربط» من صفحة السلة). لا أسرار مكتوبة في هذا الملف.
const URL = 'https://ejyebwykojqwsjkyriom.supabase.co/functions/v1/inbox-mail';
export default {
  async email(message, env) {
    let key = await env.AHC.get('key');
    if (!key) {
      const k = crypto.randomUUID() + crypto.randomUUID();
      const r = await fetch(URL, { method: 'POST', headers: { 'x-ahc-pair': k } });
      if (!r.ok) { message.setReject('منصة إدارة الخدمات الفنية: البريد غير مربوط بعد.'); return; }
      await env.AHC.put('key', k); key = k;
    }
    const raw = await new Response(message.raw).arrayBuffer();
    const r = await fetch(URL, { method: 'POST', headers: { 'x-ahc-key': key, 'x-ahc-from': message.from, 'x-ahc-to': message.to, 'content-type': 'message/rfc822' }, body: raw });
    let j = {}; try { j = await r.json(); } catch (e) { }
    if (j.reject) message.setReject(j.reject);
    else if (!r.ok) message.setReject('منصة إدارة الخدمات الفنية: تعذّر الاستلام الآن، أعد الإرسال لاحقاً.');
  }
};
