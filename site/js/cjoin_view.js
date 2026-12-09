// ===== صفحة دعوة المقاول (c.html?i=<رمز>): ترحيب باسمه وشركته ومشروعه، وتفعيل الحساب بخطوة واحدة =====
import { createClient } from '../vendor/supabase-2.120.0.js';
const cfg = window.AHC_CONFIG || {};
const sb = createClient(cfg.url, cfg.anon, { auth: { persistSession: true, autoRefreshToken: true } });
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const token = new URLSearchParams(location.search).get('i') || '';
const home = location.pathname.replace(/[^/]*$/, '');
const IC = {
  stamp: '<svg viewBox="0 0 24 24"><path d="M5 21h14M6 17h12v-3a3 3 0 0 0-3-3h-1l1-5a3 3 0 1 0-6 0l1 5H9a3 3 0 0 0-3 3z"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg>'
};
const FEAT = [
  ['stamp', 'طلبات الاعتماد', 'ارفعوا العينات والمخططات التنفيذية وطرق التنفيذ والموردين بملفاتها، مربوطة ببنود جدول الكميات، وتابعوا حالتها لحظة بلحظة.'],
  ['doc', 'المستندات المعتمدة', 'العقد والمخططات وآخر مراجعاتها وما يشاركه مهندس المشروع معكم — نسخة واحدة معتمدة دائماً.'],
  ['bell', 'القرارات فوراً', 'يصلكم إشعار بكل قرار (A/B/C/D) مع ملاحظاته، وتعيدون التقديم من الطلب نفسه فيُحفظ تسلسله.'],
  ['shield', 'خاصة بمشروعكم', 'ترون مشاريع شركتكم فقط. كل ما ترفعونه يصل لمهندس المشروع مباشرة ويُحفظ في سجل المشروع.']
];

async function main() {
  if (!cfg.url) { app.innerHTML = '<p class="wbad">الإعداد غير مكتمل.</p>'; return; }
  let info = { state: 'invalid' };
  if (/^[0-9a-f-]{36}$/i.test(token)) { try { const { data } = await sb.rpc('invite_info', { t: token }); if (data) info = data; } catch (e) { } }
  if (info.state !== 'invalid' && info.role !== 'contractor') { location.replace(home + 'w.html' + location.search); return; }
  document.title = info.company ? `بوابة المقاولين — ${info.company}` : document.title;
  app.innerHTML = `
  <header class="whero cj">
    <div class="wh-in">
      <img class="wlogo" src="assets/logo.png" alt="تجمع الأحساء الصحي">
      <span class="wchip">بوابة المقاولين</span>
      ${info.state === 'invalid' ? `<h1>بوابة المقاولين</h1><p class="wlead">هذا الرابط غير صالح. تأكدوا من نسخه كاملاً أو اطلبوا رابطاً جديداً من مهندس المشروع.</p>`
      : `<h1><span class="wgreet">مرحباً</span> ${esc(info.name)}</h1>${info.company ? `<p class="wtitle">${esc(info.company)}${info.title ? ' — ' + esc(info.title) : ''}</p>` : ''}
      <p class="wlead">تدعوكم إدارة الخدمات الفنية بتجمع الأحساء الصحي إلى بوابة المقاولين لمتابعة مشروعكم معنا في مكان واحد.</p>
      ${info.project ? `<div class="cj-proj"><small>المشروع</small><b>${esc(info.project)}</b>${info.engineer ? `<span>مهندس المشروع: م. ${esc(info.engineer)}</span>` : ''}</div>` : ''}
      <div class="wcta"><a class="wbtn pri" href="#act">${info.state === 'used' ? 'الدخول إلى البوابة' : 'تفعيل حسابكم'}</a></div>`}
    </div>
  </header>
  ${info.state === 'invalid' ? '' : `
  <section class="wfeat"><h2>ما الذي تقدمه لكم البوابة</h2><div class="wgrid">${FEAT.map(([i, t, d]) => `<div class="wcard in"><i>${IC[i]}</i><b>${t}</b><p>${d}</p></div>`).join('')}</div></section>
  <section class="wact in" id="act"><div class="wbox" id="wbox"></div></section>
  <section class="cj-terms"><h3>قبل البدء</h3><ul><li>الحساب شخصي لممثل الشركة؛ لكل موظف رابط دعوة خاص به يطلبه من مهندس المشروع.</li><li>ما ترفعونه يُعدّ تقديماً رسمياً من شركتكم ويُحفظ في سجل المشروع، والقرار النهائي يصدر من الإدارة.</li><li>بيانات المشروع ومستنداته سرية ولا تُستخدم إلا لأغراض المشروع.</li></ul></section>`}
  <footer class="wfoot">© 2026 حقوق النشر محفوظة لتجمع الأحساء الصحي — إدارة الخدمات الفنية</footer>`;
  if (info.state !== 'invalid') renderAct(info);
}

function renderAct(info, mode) {
  const box = $('#wbox'), enter = () => location.replace(home + '#/c');
  if (info.state === 'used' && !mode) { box.innerHTML = `<div class="wok">${IC.check}</div><h2>حسابكم مفعّل</h2><p>ادخلوا إلى البوابة بالبريد وكلمة المرور التي اخترتموها.</p><a class="wbtn pri wide" href="${home}#/c">الدخول إلى البوابة</a>`; return; }
  if (['expired', 'revoked'].includes(info.state)) { box.innerHTML = `<h2>${info.state === 'expired' ? 'انتهت صلاحية الرابط' : 'أُلغي هذا الرابط'}</h2><p>اطلبوا رابطاً جديداً من مهندس المشروع.</p>`; return; }
  const login = mode === 'login';
  box.innerHTML = `<small class="wstep">${login ? 'لديكم حساب مسبقاً' : 'خطوة واحدة'}</small><h2>${login ? 'سجّلوا الدخول لربط الدعوة' : 'تفعيل حسابكم'}</h2>
    <p>${login ? 'بعد الدخول يُربط حسابكم بشركتكم ومشروعها.' : 'اختاروا بريد العمل وكلمة مرور خاصة بكم، ويُفعَّل الحساب فوراً وتدخلون على مشروعكم.'}</p>
    <form id="wf" autocomplete="on">
      <label><span>البريد الإلكتروني</span><input name="email" type="email" required dir="ltr" autocomplete="email" placeholder="name@company.com"></label>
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
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: info.name, invite: token }, emailRedirectTo: location.origin + home } });
      if (error) { if (/already|registered|exists/i.test(error.message)) { renderAct(info, 'login'); $('[name=email]').value = email; $('#werr').textContent = 'هذا البريد مسجل مسبقاً — أدخلوا كلمة مروره لربط الدعوة.'; return; } throw error; }
      if (!data.session) { const { error: e3 } = await sb.auth.signInWithPassword({ email, password }); if (e3) throw new Error(/confirm/i.test(e3.message) ? 'أُنشئ الحساب، لكن يلزم تأكيد البريد من الرسالة المرسلة إليكم ثم الدخول.' : e3.message); }
      done();
    } catch (x) { er.textContent = x.message || String(x); btn.disabled = false; btn.textContent = login ? 'دخول وربط الدعوة' : 'تفعيل الحساب والدخول'; }
  };
  function done() { $('#wbox').innerHTML = `<div class="wok pop">${IC.check}</div><h2>تم تفعيل حسابكم</h2><p>لحظات وتنتقلون إلى مشروعكم.</p>`; setTimeout(enter, 1600); }
}
main();
