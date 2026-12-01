// ===== صفحة الدعوة الشخصية (w.html?i=<رمز>): ترحيب باسم المدعو، الفيديو التعريفي، تفعيل الحساب فوراً، وطلب جولة تعريفية =====
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const cfg = window.AHC_CONFIG || {};
const sb = createClient(cfg.url, cfg.anon, { auth: { persistSession: true, autoRefreshToken: true } });
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const token = new URLSearchParams(location.search).get('i') || '';
const home = location.pathname.replace(/w\.html$/, '');
const IC = {
  net: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><circle cx="4" cy="6" r="2"/><circle cx="20" cy="6" r="2"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="18" r="2"/><path d="M6 7l4 3M18 7l-4 3M6 17l4-3M18 17l-4-3"/></svg>',
  prj: '<svg viewBox="0 0 24 24"><path d="M3 21h18M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/></svg>',
  ops: '<svg viewBox="0 0 24 24"><path d="M4 4h16v12H7l-3 3z"/><path d="M8 9h8M8 12h5"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  book: '<svg viewBox="0 0 24 24"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M8 7h7M8 11h5"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/></svg>',
  hand: '<svg viewBox="0 0 24 24"><path d="M7 11V6a2 2 0 0 1 4 0v4M11 10V4a2 2 0 0 1 4 0v6M15 10V6a2 2 0 0 1 4 0v8a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3.5L3 14a2 2 0 0 1 3.4-2L8 14"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg>'
};
const FEATURES = [
  ['net', 'الإدارة الحية', 'ثمانية أقسام فنية في شاشة واحدة: كل طلب يصل لقسمه، وكل إحالة بين الأقسام تُرى لحظة حدوثها.'],
  ['prj', 'المشاريع من الفكرة إلى الضمان', 'الدراسة والتصميم والطرح والتنفيذ والاستلام، بجداول الكميات والمستخلصات والجداول الزمنية.'],
  ['ops', 'البلاغات والطلبات', 'بلاغ المنشأة يُستلم ويُكلَّف ويُتابع بمهلة معلنة، ويؤكد صاحبه المعالجة ويقيّمها.'],
  ['chart', 'تقارير بنقرة', 'تقرير شهري وعروض تنفيذية وروابط مباشرة للقيادة، من البيانات الحية لا من ملفات متفرقة.'],
  ['book', 'حوكمة ومعايير موثقة', 'إجراءات الأقسام ومعايير التجمع والمواد المعتمدة وأدلة المنشآت، وكل شيء يرجع لمصدره.'],
  ['phone', 'على الجوال والحاسب', 'تعمل كتطبيق على الجوال مع إشعارات فورية، ومن أي جهاز بلا تثبيت.']
];
const netBg = () => { const pts = Array.from({ length: 18 }, (_, i) => [((i * 53) % 100), ((i * 37 + 11) % 100)]);
  const lines = []; pts.forEach((a, i) => pts.forEach((b, j) => { if (j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 30) lines.push([a, b]); }));
  return `<svg class="wnet" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${lines.map(([a, b], k) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" style="--d:${(k % 9) * .4}s"/>`).join('')}${pts.map((p, k) => `<circle cx="${p[0]}" cy="${p[1]}" r=".32" style="--d:${(k % 7) * .5}s"/>`).join('')}</svg>`; };

async function main() {
  if (!cfg.url) { app.innerHTML = '<p class="wbad">الإعداد غير مكتمل.</p>'; return; }
  let info = { state: 'invalid' };
  if (/^[0-9a-f-]{36}$/i.test(token)) { try { const { data } = await sb.rpc('invite_info', { t: token }); if (data) info = data; } catch (e) { } }
  const full = [info.honorific, info.name].filter(Boolean).join(' ');
  document.title = full ? `دعوة خاصة — ${full}` : document.title;
  app.innerHTML = `
  <header class="whero">${netBg()}
    <div class="wh-in">
      <img class="wlogo" src="assets/logo.png" alt="تجمع الأحساء الصحي">
      <span class="wchip">دعوة خاصة</span>
      ${info.state === 'invalid' ? `<h1>منصة إدارة الخدمات الفنية</h1><p class="wlead">هذا الرابط غير صالح. إن وصلك رابط دعوة، تأكد من نسخه كاملاً أو تواصل مع إدارة الخدمات الفنية.</p>`
      : `<h1><span class="wgreet">مرحباً</span> ${esc(full)}</h1>${info.title ? `<p class="wtitle">${esc(info.title)}</p>` : ''}
      <p class="wlead">تسعد إدارة الخدمات الفنية بتجمع الأحساء الصحي أن تضع بين أيديكم منصتها الرقمية: الأقسام الثمانية والمشاريع والتشغيل في مكان واحد، تتحدث لحظياً من عمل الفرق نفسها، وقد هُيئت لكم مساحة خاصة تعرض ما يهمكم مباشرة.</p>
      ${info.note ? `<p class="wnote">${esc(info.note)}</p>` : ''}
      <div class="wcta"><a class="wbtn pri" href="#act">${info.state === 'used' ? 'الدخول إلى المنصة' : 'تفعيل حسابكم'}</a><a class="wbtn" href="#film">${IC.play} شاهد التعريف</a></div>`}
    </div>
    <a class="wscroll" href="#film" aria-label="المزيد"></a>
  </header>
  ${info.state === 'invalid' ? '' : `
  <section class="wfilm" id="film">
    <div class="wf-txt"><small>في دقيقة</small><h2>تعرّف على المنصة</h2><p>جولة قصيرة تعرض كيف تتحول الطلبات والمشاريع والتقارير إلى صورة واحدة واضحة لاتخاذ القرار.</p></div>
    <div class="wphone"><video id="wvid" src="assets/intro.mp4" poster="assets/intro.jpg" playsinline muted loop preload="metadata"></video><button class="wplay" id="wplay" aria-label="تشغيل">${IC.play}</button></div>
  </section>
  <section class="wfeat"><h2>ما الذي تجدونه في المنصة</h2><div class="wgrid">${FEATURES.map(([i, t, d], k) => `<div class="wcard" style="--d:${k * 70}ms"><i>${IC[i]}</i><b>${t}</b><p>${d}</p></div>`).join('')}</div>
    <p class="wpersona">${IC.eye}<span>كل مستخدم تتشكل له المنصة بحسب منصبه: القيادة ترى نظرة شاملة للأقسام والمشاريع، ورئيس القسم يرى قسمه، والمهندس يرى مشاريعه، ومدير المرفق يرى منشآته.</span></p></section>

  <section class="wstory"><div class="ws-in"><small>ليست عمل يوم</small><h2>منظومة بُنيت لتبقى</h2>
    <p class="ws-lead">المنصة ليست برنامجاً جاهزاً ولا عملاً أُنجز في يوم؛ هي حصيلة <b>أكثر من أربعة أشهر من البناء التراكمي المتواصل</b> داخل إدارة الخدمات الفنية، صُممت حول طريقة عملنا الفعلية، ونضجت عبر <b>أكثر من 130 تحديثاً متتالياً</b>.</p>
    <div class="ws-stats">${[['+4', 'أشهر بناء متواصل'], ['+130', 'تحديثاً متتالياً'], ['69', 'إجراءً موثقاً مترابطاً'], ['87', 'مرحلة بناء لقاعدة البيانات']].map(([n, l], k) => `<div style="--d:${k * 90}ms"><b>${n}</b><span>${l}</span></div>`).join('')}</div>
    <div class="ws-pil">${[
      ['مترابطة من أولها لآخرها', 'كل إجراء متصل بما قبله وما بعده: البلاغ يصبح عملاً، والعمل يُحال بين الأقسام، والاحتياج يصبح مشروعاً يمر بمراحله حتى الضمان — دون إعادة إدخال ولا ضياع.'],
      ['مرجع واحد ومعايير ثابتة', 'معايير التجمع والمواد والمصنّعون المعتمدون وأدلة الإجراءات واشتراطات التسليم في مكتبة واحدة، وكل شاشة تحيل إلى مصدرها.'],
      ['لا مجال للحياد عن الطريق الصحيح', 'الضوابط والصلاحيات مبنية في قاعدة البيانات نفسها: لا عمل بلا إجراء، ولا إغلاق بلا توثيق، ولا تعديل خارج الصلاحية — مهما تغيّر الأشخاص.'],
      ['تقنيات حديثة', 'قاعدة بيانات سحابية آمنة، وإشعارات فورية، وتعمل كتطبيق على الجوال، وتقارير بروابط مباشرة للقيادة.'],
      ['جاهزة للتحول الإلكتروني الكامل', 'صُممت منذ البداية لتتوسع: بنيتها جاهزة للانتقال في أي وقت إلى التعامل والتوثيق الإلكتروني بالكامل — الاعتمادات والمراسلات والمستندات وسجل كل إجراء — دون إعادة بناء.']].map(([t, d], k) => `<div class="wcard" style="--d:${k * 80}ms"><b>${t}</b><p>${d}</p></div>`).join('')}</div></div></section>
  <section class="wact" id="act"><div class="wbox" id="wbox"></div></section>
  <section class="wtour"><div class="wt-ic">${IC.hand}</div><div class="wt-tx"><h3>جولة تعريفية</h3><p>إن رغبتم في جولة تعريفية تشرح المنصة ومزاياها، يسعدنا ترتيبها في الوقت الذي يناسبكم — يكفي إبلاغنا في أي وقت.</p>
    <div class="wsign"><b>صالح السميران</b><small>رئيس قسم المشاريع — إدارة الخدمات الفنية</small></div></div>
    <button class="wbtn pri" id="wtour" ${info.tour ? 'disabled' : ''}>${info.tour ? 'وصل طلبكم — سنتواصل معكم' : 'أرغب في جولة تعريفية'}</button></section>`}
  <footer class="wfoot">© 2026 حقوق النشر محفوظة لتجمع الأحساء الصحي — إدارة الخدمات الفنية</footer>`;
  if (info.state === 'invalid') return;
  // الفيديو: يبدأ عند ظهوره، والزر يشغّل بالصوت إن وُجد
  const v = $('#wvid'), pb = $('#wplay');
  v.addEventListener('error', () => $('.wfilm').classList.add('nofilm'));
  pb.onclick = () => { v.muted = false; v.currentTime = 0; v.play(); pb.classList.add('hide'); };
  v.onclick = () => { if (v.paused) v.play(); else v.pause(); };
  if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) v.play().catch(() => { }); else v.pause(); }), { threshold: .4 }).observe(v);
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .15 }) : null;
  document.querySelectorAll('.wcard,.wfilm,.wact,.wtour,.ws-stats').forEach(el => io ? io.observe(el) : el.classList.add('in'));
  $('#wtour').onclick = async e => { const b = e.currentTarget; b.disabled = true; try { const { data } = await sb.rpc('request_tour', { t: token }); if (!data?.ok) throw 0; b.textContent = 'وصل طلبكم — سنتواصل معكم قريباً'; } catch (er) { b.disabled = false; b.textContent = 'تعذّر الإرسال، حاول مجدداً'; } };
  renderAct(info);
}

function renderAct(info, mode) {
  const box = $('#wbox'), enter = () => location.replace(home + '#/');
  if (info.state === 'used' && !mode) { box.innerHTML = `<div class="wok">${IC.check}</div><h2>حسابكم مفعّل</h2><p>ادخلوا إلى المنصة بالبريد وكلمة المرور التي اخترتموها.</p><a class="wbtn pri wide" href="${home}">الدخول إلى المنصة</a>`; return; }
  if (['expired', 'revoked'].includes(info.state)) { box.innerHTML = `<h2>${info.state === 'expired' ? 'انتهت صلاحية الرابط' : 'أُلغي هذا الرابط'}</h2><p>يسعدنا إرسال رابط جديد لكم — تواصلوا مع إدارة الخدمات الفنية.</p>`; return; }
  const login = mode === 'login';
  box.innerHTML = `<small class="wstep">${login ? 'لديكم حساب مسبقاً' : 'خطوة واحدة'}</small><h2>${login ? 'سجّلوا الدخول لربط دعوتكم' : 'تفعيل حسابكم'}</h2>
    <p>${login ? 'بعد الدخول تُضاف صلاحيات دعوتكم إلى حسابكم فوراً.' : 'اختاروا بريدكم وكلمة مرور خاصة بكم، ويُفعَّل الحساب فوراً بصلاحياتكم — بلا رسالة تأكيد ولا انتظار.'}</p>
    <form id="wf" autocomplete="on">
      <label><span>البريد الإلكتروني</span><input name="email" type="email" required dir="ltr" autocomplete="email" placeholder="name@moh.gov.sa"></label>
      <label><span>كلمة المرور</span><div class="wpw"><input name="password" type="password" required minlength="8" dir="ltr" autocomplete="${login ? 'current-password' : 'new-password'}" placeholder="8 أحرف على الأقل"><button type="button" class="wshow" aria-label="إظهار">${IC.eye}</button></div></label>
      <button class="wbtn pri wide" id="wsub">${login ? 'دخول وربط الدعوة' : 'تفعيل الحساب والدخول'}</button>
      <p class="werr" id="werr" role="alert"></p></form>
    <button class="wlink" id="wswap">${login ? 'ليس لديكم حساب؟ فعّلوا حساباً جديداً' : 'لديكم حساب في المنصة مسبقاً؟ سجّلوا الدخول'}</button>`;
  $('.wshow', box).onclick = () => { const i = $('[name=password]', box); i.type = i.type === 'password' ? 'text' : 'password'; };
  $('#wswap').onclick = () => renderAct(info, login ? 'signup' : 'login');
  $('#wf').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), email = String(f.get('email')).trim().toLowerCase(), password = String(f.get('password'));
    const btn = $('#wsub'), er = $('#werr'); btn.disabled = true; er.textContent = ''; btn.textContent = 'جارٍ التفعيل…';
    try {
      if (login) {
        const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw new Error('البريد أو كلمة المرور غير صحيحة');
        const { data, error: e2 } = await sb.rpc('claim_invite', { t: token }); if (e2) throw e2; if (!data?.ok) throw new Error('تعذّر ربط الدعوة (' + (data?.state || '') + ')');
        return done();
      }
      const full = [info.honorific, info.name].filter(Boolean).join(' ');
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: full, invite: token }, emailRedirectTo: location.origin + home } });
      if (error) { if (/already|registered|exists/i.test(error.message)) { renderAct(info, 'login'); $('[name=email]').value = email; $('#werr').textContent = 'هذا البريد مسجل في المنصة — أدخلوا كلمة مروره لربط الدعوة.'; return; } throw error; }
      if (!data.session) { const { error: e3 } = await sb.auth.signInWithPassword({ email, password }); if (e3) throw new Error(/confirm/i.test(e3.message) ? 'أُنشئ الحساب، لكن إعدادات البريد تطلب تأكيده — افتحوا رسالة التأكيد ثم ادخلوا.' : e3.message); }
      done();
    } catch (x) { er.textContent = x.message || String(x); btn.disabled = false; btn.textContent = login ? 'دخول وربط الدعوة' : 'تفعيل الحساب والدخول'; }
  };
  function done() { $('#wbox').innerHTML = `<div class="wok pop">${IC.check}</div><h2>تم تفعيل حسابكم</h2><p>هُيئت مساحتكم الخاصة — لحظات وتنتقلون إليها.</p>`; setTimeout(enter, 1800); }
}
main();
