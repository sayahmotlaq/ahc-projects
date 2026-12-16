// ===== «اسأل المنصة»: محادثة تفاعلية تجيب من بيانات المنصة، برسوم وجداول حية وتصدير =====
// الخادم: دالة الحافة ask (قراءة فقط بصلاحيات المستخدم). الأرقام من قاعدة البيانات، والرسوم يبنيها الخادم من البيانات الأصلية.
import { sb, session, role, q, today } from './api.js';
import { $, $$, esc, money, ico, modal, toast } from './ui.js';

export const ASK_ROLES = ['admin', 'viewer', 'engineer', 'coordinator'];
export const canAsk = () => ASK_ROLES.includes(role());
const S = { msgs: [], busy: false }; // المحادثة تبقى أثناء الجلسة عند التنقل بين الصفحات
const SUGG = ['ملخص وضع المشاريع الآن', 'ما المشاريع المتأخرة عن المخطط ولماذا؟', 'كيف تقدّم الإنجاز خلال آخر شهر؟', 'التزام مديري المشاريع بالتحديث الأسبوعي', 'أين تتركز قيمة المشاريع حسب المنشأة؟', 'كيف أطلب تركيب مكيف؟'];
const COLS = { name: 'الاسم', stage: 'المرحلة', facility: 'المنشأة', engineer: 'مدير المشروع', value: 'القيمة (ر.س)', count: 'العدد', planned: 'المخطط %', actual: 'الفعلي %', gap: 'الفجوة', end: 'الانتهاء', status: 'الحالة', last_update_days: 'آخر تحديث (يوم)', projects: 'المشاريع', exec: 'تحت التنفيذ', updated_7d: 'محدّثة 7 أيام', updated_pct: 'نسبة التحديث %', late: 'متأخرة', avg_gap: 'متوسط الفجوة', missing_data: 'بيانات ناقصة', week: 'الأسبوع', from_actual: 'الفعلي في البداية', to_actual: 'الفعلي الآن', delta: 'التغيّر', label: 'المؤشر', sub: 'تفصيل' };
const mln = v => { v = Number(v) || 0; return v >= 1e6 ? (v / 1e6).toFixed(1) + ' م' : v >= 1e3 ? Math.round(v / 1e3) + ' ألف' : String(Math.round(v)); };
const sg = g => { if (g === null || g === undefined || g === '') return '—'; g = Math.round(Number(g)); return `<bdi dir="ltr">${g > 0 ? '−' + g : g < 0 ? '+' + -g : '0'}</bdi>`; };

// نص مبسّط آمن: **عريض**، نقاط، روابط داخلية فقط
function md(t) {
  const line = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((#\/[^)\s]+)\)/g, (m, a, h) => `<a href="${h.replace(/"/g, '')}">${a}</a>`);
  const out = []; let list = null;
  String(t || '').split('\n').forEach(l => { const m = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)/); const h = l.match(/^\s*#{1,4}\s+(.*)/);
    if (m) { (list ||= []).push(`<li>${line(m[1])}</li>`); return; } if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
    if (h) out.push(`<h4>${line(h[1])}</h4>`); else if (l.trim()) out.push(`<p>${line(l)}</p>`); });
  if (list) out.push(`<ul>${list.join('')}</ul>`); return out.join('');
}
const cell = (k, v) => v === null || v === undefined || v === '' ? '—' : k === 'value' ? money(v) : k === 'gap' || k === 'avg_gap' ? sg(v) : k === 'delta' ? (v > 0 ? '+' + v : v) : esc(String(v));
const named = r => r.link ? `<a href="${esc(r.link)}">${esc(r.name)}</a>` : esc(r.name ?? r.label ?? r.week ?? '');

function viewHtml(v, i) {
  const R = v.rows || []; let body = '';
  if (v.kind === 'kpis') body = `<div class="ak-kpis">${R.map(r => `<div class="${r.tone || ''}"><span>${esc(r.label)}</span><b>${esc(String(r.value))}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</div>`).join('')}</div>`;
  else if (v.kind === 'bar') { const k = v.metric && R.some(r => r[v.metric] != null) ? v.metric : (R.some(r => r.value) ? 'value' : 'count'); const mx = Math.max(1, ...R.map(r => Math.abs(Number(r[k]) || 0)));
    body = `<div class="ak-bars">${R.map(r => `<div class="ak-bar" title="${esc(r.name)}: ${esc(String(r[k] ?? ''))}"><span class="n">${named(r)}</span><span class="t"><i style="width:${Math.max(2, Math.abs(Number(r[k]) || 0) / mx * 100)}%"></i></span><b>${k === 'value' ? mln(r[k]) : esc(String(r[k] ?? '—'))}${k.endsWith('pct') ? '%' : ''}</b>${r.count != null && k !== 'count' ? `<em>${r.count}</em>` : ''}</div>`).join('')}</div>`; }
  else if (v.kind === 'dumbbell') { const a = r => Math.round(Number(r.actual ?? r.to_actual) || 0), p = r => Math.round(Number(r.planned) || 0);
    body = `<div class="in-legend"><span><i class="lg-a"></i>الفعلي</span><span><i class="lg-p"></i>المخطط</span><span><i class="lg-b"></i>متأخر 10 نقاط فأكثر</span></div><div class="in-db">${R.filter(r => r.planned != null || r.actual != null || r.to_actual != null).map(r => { const g = p(r) - a(r);
      return `<a class="in-dbr" ${r.link ? `href="${esc(r.link)}"` : ''} title="${esc(r.name)} — فعلي ${a(r)}% · مخطط ${p(r)}%"><span class="in-dbn">${esc(r.name)}</span><span class="in-dbt"><i class="in-dba ${g >= 10 ? 'b' : ''}" style="width:${a(r)}%"></i><i class="in-dbp" style="right:calc(${p(r)}% - 1px)"></i></span><span class="in-dbg ${g >= 10 ? 'bad' : g > 0 ? 'mid' : 'ok'}">${sg(g)}</span></a>`; }).join('')}</div>`; }
  else if (v.kind === 'line') body = lineSvg(R);
  else { const cols = (v.cols || Object.keys(R[0] || {})).filter(k => k !== 'link' && k !== 'id');
    body = `<div style="overflow:auto"><table class="lst"><thead><tr>${cols.map(k => `<th>${esc(COLS[k] || k)}</th>`).join('')}</tr></thead><tbody>${R.map(r => `<tr>${cols.map(k => `<td>${k === 'name' ? named(r) : cell(k, r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; }
  const more = v.total > R.length ? `<small class="muted">يعرض ${R.length} من ${v.total}</small>` : '';
  return `<div class="ak-view" data-v="${i}"><div class="ak-vh"><b>${esc(v.title || '')}</b>${more}<span class="sp"></span>${v.kind !== 'kpis' ? `<button type="button" class="ak-ic" data-xl="${i}" title="تصدير Excel">${ico('download')}</button>` : ''}</div>${body}</div>`;
}
function lineSvg(R) {
  const pts = R.filter(r => r.actual != null); if (pts.length < 2) return `<p class="muted small">سجل اللقطات الأسبوعية بدأ حديثاً؛ يظهر المنحنى بعد أسبوعين من التسجيل.${pts[0] ? ` الآن: الفعلي ${pts[0].actual}% والمخطط ${pts[0].planned}%.` : ''}</p>`;
  const W = 560, H = 190, P = 30, n = pts.length, xs = i => W - P - i * (W - 2 * P) / (n - 1), ys = v => H - P - (v / 100) * (H - 2 * P);
  const path = k => pts.map((r, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(Number(r[k]) || 0).toFixed(1)}`).join('');
  return `<svg class="ak-line" viewBox="0 0 ${W} ${H}" role="img" aria-label="منحنى الإنجاز">${[0, 25, 50, 75, 100].map(v => `<line x1="${P}" x2="${W - P}" y1="${ys(v)}" y2="${ys(v)}" class="g"/><text x="${W - P + 6}" y="${ys(v) + 4}">${v}%</text>`).join('')}
    <path d="${path('planned')}" class="p"/><path d="${path('actual')}" class="a"/>${pts.map((r, i) => `<circle cx="${xs(i)}" cy="${ys(Number(r.actual) || 0)}" r="4.5" class="a"><title>${esc(r.week)}: فعلي ${r.actual}% · مخطط ${r.planned}%</title></circle><text x="${xs(i)}" y="${H - 8}" text-anchor="middle">${esc(String(r.week).slice(5))}</text>`).join('')}</svg>
    <div class="in-legend"><span><i class="lg-a"></i>متوسط الفعلي</span><span><i class="lg-p" style="width:14px!important;height:3px!important"></i>متوسط المخطط</span></div>`;
}

export async function mountAsk(root, params) {
  if (!canAsk()) { root.innerHTML = '<div class="empty-boq">«اسأل المنصة» غير متاح لدورك حالياً.</div>'; return; }
  const isAdm = role() === 'admin', isEng = role() === 'engineer', isCo = role() === 'coordinator', isIT = isCo && (session.profile?.unit || '') === 'IT';
  const sugg = () => isIT ? SUGG_IT : isCo ? SUGG_CO : isEng ? SUGG_ENG : isAdm ? SUGG_DEC.concat(SUGG, SUGG_ACT) : SUGG_DEC.slice(0, 2).concat(SUGG);
  const chips = () => isIT ? SUGG_IT.slice(0, 4) : isCo ? SUGG_CO.slice(0, 4) : isEng ? SUGG_ENG.slice(0, 3) : SUGG_DEC;
  const draw = () => {
    root.innerHTML = `<div class="ask">
      <div class="ak-head"><div class="ak-logo">${ico('sparkle')}</div><div><h1>اسأل المنصة</h1><p>اسأل، اطلب خيارات لقرار، أو تقريراً أو خطاباً، أو كلّفه بإجراء — وأنت تؤكّد قبل أي تنفيذ.</p></div>
        <span class="sp"></span><button type="button" class="btn sm" id="akHist">${ico('clock')} المحادثات</button>${S.msgs.length ? `<button type="button" class="btn sm" id="akNew">محادثة جديدة</button>` : ''}</div>
      <div class="ak-log" id="akLog">${S.msgs.length ? S.msgs.map(msgHtml).join('') : `${isEng || isCo ? '' : briefHtml()}<div class="ak-empty"><p>جرّب:</p><div class="ak-sugg">${sugg().map(s => `<button type="button" data-s="${esc(s)}" class="${SUGG_DEC.includes(s) || s === SUGG_CO[0] || s === SUGG_IT[0] ? 'dec' : ''}">${SUGG_DEC.includes(s) || s === SUGG_CO[0] || s === SUGG_IT[0] ? ico('flag') + ' ' : ''}${esc(s)}</button>`).join('')}</div></div>`}
      ${S.busy ? `<div class="ak-msg bot"><div class="ak-typing"><i></i><i></i><i></i><span>${esc(S.busyText || 'يجمع البيانات ويحللها…')}</span></div></div>` : ''}</div>
      ${S.msgs.length && !S.busy ? `<div class="ak-chips">${chips().map(s => `<button type="button" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
      <form class="ak-in" id="akForm"><textarea id="akQ" rows="1" placeholder="${matchMedia('(max-width:900px)').matches ? 'اكتب سؤالك أو طلبك…' : 'اسأل أو اطلب… مثل: أنشئ مهمة لكل مشروع بلا تحديث، أو اكتب خطاباً للمقاول'}" ${S.busy ? 'disabled' : ''}></textarea><button class="ak-send" ${S.busy ? 'disabled' : ''} aria-label="إرسال">${ico('send')}</button></form>
      <p class="ak-foot">الأرقام من قاعدة بيانات المنصة بصلاحياتك. لا يُنفَّذ أي إجراء إلا بضغطك «تأكيد».<span id="akUse"></span></p></div>`;
    bind(); const log = $('#akLog', root); if (log && S.msgs.length) log.lastElementChild?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  // ===== الموجز التنفيذي الأسبوعي =====
  function briefHtml() {
    if (isEng || isCo) return ''; const B = S.brief; if (B === undefined) return '<div class="ak-brief skel"><div class="ak-typing"><i></i><i></i><i></i><span>يحمّل موجز الأسبوع…</span></div></div>';
    if (!B) return '';
    return `<div class="ak-brief"><div class="ak-bh"><span class="ak-logo sm">${ico('calendar')}</span><div><b>الموجز التنفيذي الأسبوعي</b><small>أسبوع ${esc(B.wk)}</small></div><span class="sp"></span>${isAdm ? `<button type="button" class="btn sm" data-bshare>${ico('link')} رابط للمشاركة</button>` : ''}<button type="button" class="btn sm" data-bpdf>${ico('print')} PDF</button></div>
      <div class="ak-ans">${md(B.text)}</div>${(B.views || []).map((v, i) => viewHtml(v, 'b:' + i)).join('')}</div>`;
  }
  async function loadBrief() {
    try { const { data } = await sb.from('ai_briefs').select('*').order('wk', { ascending: false }).limit(1); S.brief = data?.[0] || null;
      const wk = (() => { const d = new Date(Date.now() + 3 * 36e5); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.toISOString().slice(0, 10); })();
      if (!S.brief || S.brief.wk !== wk) { if (!S.msgs.length) draw(); S.briefBusy = true;
        const { data: d } = await sb.functions.invoke('ask', { body: { mode: 'brief' } }); if (d?.brief) S.brief = d.brief; if (d?.usage) S.usage = d.usage; }
    } catch (e) { S.brief = S.brief || null; }
    S.briefBusy = false; if (!S.msgs.length) draw();
  }
  // ===== الرسائل: الإجابة، المستندات، الرسوم، الإجراءات =====
  const docHtml = (d, id) => `<div class="ak-doc"><div class="ak-dh"><span class="ak-dk">${esc(DOCK[d.kind] || 'مستند')}</span><b>${esc(d.title)}</b><span class="sp"></span><button type="button" class="btn sm primary" data-dpdf="${id}">${ico('print')} PDF بهوية التجمع</button><button type="button" class="btn sm" data-dcopy="${id}">نسخ</button></div>
    <div class="ak-paper">${d.to ? `<p><b>${esc(d.kind === 'letter' ? 'المكرم/' : 'إلى: ')}</b> ${esc(d.to)}</p>` : ''}${d.subject ? `<p><b>الموضوع:</b> ${esc(d.subject)}</p>` : ''}${md(d.body)}${d.signer ? `<p class="ak-sign">${esc(d.signer).replace(/\n/g, "<br>")}</p>` : ''}</div></div>`;
  const actHtml = (a, id) => `<div class="ak-act ${a.state || ''}" data-act="${id}"><div class="ak-ah"><span class="ak-ai">${ico(ACTICO[a.type] || 'check')}</span><b>${esc(a.label)}</b><span class="sp"></span>${a.state === 'done' ? `<span class="badge ok">نُفّذ ✓</span>` : a.state === 'cancelled' ? '<span class="badge">أُلغي</span>' : a.state === 'failed' ? '<span class="badge bad">تعذّر</span>' : '<span class="badge warn">بانتظار تأكيدك</span>'}</div>
    <dl>${(a.fields || []).filter(f => f[1] !== '' && f[1] != null).map(f => `<dt>${esc(f[0])}</dt><dd>${esc(String(f[1]))}</dd>`).join('')}</dl>
    ${a.error ? `<p class="ak-err small">${esc(a.error)}</p>` : ''}
    ${!a.state || a.state === 'failed' ? `<div class="ak-ab"><button type="button" class="btn primary sm" data-ok="${id}">تأكيد وتنفيذ</button><button type="button" class="btn sm" data-no="${id}">إلغاء</button></div>` : a.state === 'done' && a.done_link ? `<a class="btn sm" href="${esc(a.done_link)}">فتح ‹</a>` : ''}</div>`;
  // ===== خيارات القرار: بطاقات بإيجابيات وسلبيات وتوصية، و«اعتمد هذا الخيار» ينفّذ إجراءاته بعد التأكيد
  const optsHtml = (O, mi, oi) => `<div class="ak-opts" data-o="${mi}:${oi}">${O.question ? `<div class="ak-oq">${ico('flag')}<div><b>${esc(O.question)}</b>${O.context ? `<small>${esc(O.context)}</small>` : ''}</div></div>` : ''}
    <div class="ak-og">${O.options.map((o, k) => { const st = O.chosen === undefined ? '' : O.chosen === k ? 'chosen' : 'off';
      return `<div class="ak-op ${o.recommended ? 'rec' : ''} ${st}"><div class="ak-oh"><span class="ak-on">${k + 1}</span><b>${esc(o.title)}</b>${o.recommended ? '<em>موصى به</em>' : ''}</div>
        <p>${esc(o.summary)}</p>${o.why && o.recommended ? `<p class="ak-why">${esc(o.why)}</p>` : ''}
        ${(o.pros || []).length ? `<ul class="pro">${o.pros.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${(o.cons || []).length ? `<ul class="con">${o.cons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${(o.actions || []).length ? `<div class="ak-oa"><small>ينفّذه:</small>${o.actions.map(a => `<span class="${a.state || ''}">${ico(ACTICO[a.type] || 'check')} ${esc(a.label)}: ${esc(String(a.fields?.[0]?.[1] ?? '').slice(0, 60))}${a.state === 'done' ? ' ✓' : a.state === 'failed' ? ' ✗' : ''}${a.state === 'done' && a.done_link ? ` <a href="${esc(a.done_link)}">فتح</a>` : ''}</span>`).join('')}</div>` : ''}
        ${O.chosen === undefined ? `<button type="button" class="btn ${o.recommended ? 'primary' : ''} sm" data-pick="${mi}:${oi}:${k}">${ico('check')} اعتمد هذا الخيار</button>` : O.chosen === k ? '<span class="badge ok">اعتمدته</span>' : ''}</div>`; }).join('')}</div></div>`;
  const msgHtml = (m, mi) => m.role === 'user' ? `<div class="ak-msg me"><div>${esc(m.content)}</div></div>`
    : `<div class="ak-msg bot" data-m="${mi}"><div class="ak-ans">${m.error ? `<p class="ak-err">${esc(m.content)}</p>` : md(m.content)}</div>${(m.docs || []).map((d, i) => docHtml(d, mi + ':' + i)).join('')}${(m.views || []).map((v, i) => viewHtml(v, mi + ':' + i)).join('')}${(m.options || []).map((O, i) => optsHtml(O, mi, i)).join('')}
      ${(m.actions || []).length ? `<div class="ak-acts-list">${m.actions.length > 1 && m.actions.some(a => !a.state) ? `<button type="button" class="btn primary sm ak-all" data-okall="${mi}">تأكيد الكل (${m.actions.filter(a => !a.state).length})</button>` : ''}${m.actions.map((a, i) => actHtml(a, mi + ':' + i)).join('')}</div>` : ''}
      ${!m.error ? `<div class="ak-acts"><button type="button" class="btn sm" data-pdf="${mi}">${ico('print')} PDF</button><button type="button" class="btn sm" data-copy="${mi}">نسخ النص</button><a class="btn sm" href="#/insights">مؤشرات المحفظة</a></div>` : ''}</div>`;
  const send = async q => {
    q = String(q || '').trim(); if (!q || S.busy) return;
    S.msgs.push({ role: 'user', content: q }); S.busy = true; S.busyText = /أنشئ|سوّ|سو |جهّز|اكتب|خطاب|محضر|جدول كميات|عرض/.test(q) ? 'يجمع البيانات ويجهّز المطلوب…' : 'يجمع البيانات ويحللها…'; draw();
    try {
      const { data, error } = await sb.functions.invoke('ask', { body: { messages: S.msgs.filter(m => !m.error).map(m => ({ role: m.role, content: m.role === 'assistant' ? ctxOf(m) : m.content })) } });
      let d = data; if (error) { try { d = await error.context?.json?.(); } catch (e) { } }
      if (!d || d.error) S.msgs.push({ role: 'assistant', error: true, content: d?.message || 'تعذّر الحصول على إجابة الآن.' });
      else { S.msgs.push({ role: 'assistant', content: d.text || '', views: d.views || [], actions: d.actions || [], docs: d.docs || [], options: d.options || [] }); if (d.usage) S.usage = d.usage; }
    } catch (e) { S.msgs.push({ role: 'assistant', error: true, content: 'تعذّر الاتصال بالمساعد.' }); }
    S.busy = false; draw(); saveChat(); setTimeout(() => $('#akQ', root)?.focus({ preventScroll: true }), 50);
  };
  // ما يُرسل للمساعد عن ردوده السابقة: النص + ملخص ما عُرض ونُفّذ (حتى يكمل السياق دون إعادة البيانات)
  const ctxOf = m => [m.content, ...(m.docs || []).map(d => `[مستند: ${d.title}]`), ...(m.options || []).map(O => `[خيارات القرار «${O.question}»: ${O.options.map((o, k) => (k + 1) + ') ' + o.title + (o.recommended ? ' (موصى به)' : '')).join('، ')} — ${O.chosen === undefined ? 'لم يختر بعد' : 'اختار المستخدم: ' + O.options[O.chosen].title}]`), ...(m.actions || []).map(a => `[إجراء «${a.label}»: ${a.state === 'done' ? 'نُفّذ' : a.state === 'cancelled' ? 'ألغاه المستخدم' : 'لم يُؤكَّد بعد'} — ${(a.fields || []).slice(0, 2).map(f => f[1]).join(' / ')}]`)].join('\n');
  // ===== تنفيذ الإجراءات بصلاحيات المستخدم =====
  async function runAction(a) {
    const me = session.user.id, P = a.payload;
    if (a.type === 'create_task') { await q(sb.from('tasks').insert({ ...P, created_by: me })); return a.link; }
    if (a.type === 'send_message') { await q(sb.from('messages').insert({ author_id: me, kind: 'direct', body: P.body, audience: 'users', recipients: P.recipients, visibility: 'private', link: P.link || null })); return '#/today'; }
    if (a.type === 'add_note') { await q(sb.from('project_updates').insert({ project_id: P.project_id, kind: P.kind || 'note', body: P.body, happened_on: today(), created_by: me })); return a.link; }
    if (a.type === 'set_status') { await q(sb.from('projects').update({ status_note: P.status_note || '' }).eq('id', P.project_id)); return a.link; }
    if (a.type === 'create_boq') { const { defaultNotes } = await import('./lumpsum.js');
      const b = await q(sb.from('boqs').insert({ project_id: P.project_id, name: P.name, status: 'draft', pricing: 'lumpsum', hide_prices: true, notes: await defaultNotes(), created_by: me }).select('id').single());
      const L = await q(sb.from('ls_items').select('code,title,descr,unit,div_code,sort').in('code', P.codes)); L.sort((x, y) => P.codes.indexOf(x.code) - P.codes.indexOf(y.code));
      await q(sb.from('boq_lines').insert(L.map((it, i) => ({ boq_id: b.id, kind: 'free', ls_code: it.code, title: it.title, descr: it.descr, unit: it.unit || 'مقطوعية', qty: 1, unit_price: null, div_code: it.div_code || null, sort: i }))));
      return `#/project/${P.project_id}/boq/${b.id}`; }
    if (a.type === 'create_brief') { const br = await q(sb.from('briefs').insert({ kind: 'update', title: P.title, intro: P.intro || '', status: 'draft', created_by: me }).select('id').single());
      if (P.items?.length) await q(sb.from('brief_items').insert(P.items.map((it, k) => ({ brief_id: br.id, title: it.title, project_id: it.project_id, sort: k + 1 }))));
      return `#/briefs/${br.id}`; }
    if (a.type === 'record_decision') { const m = await q(sb.from('chat_messages').insert({ room: 'team', body: 'قرار: ' + P.body, project_id: P.project_id || null }).select('id').single());
      const r = await q(sb.rpc('chat_mark', { p_id: m.id, p_kind: 'decision', p_payload: {} })); if (r?.error) throw new Error('تعذّر تسجيل القرار'); return a.link; }
    if (a.type === 'throw_inbox') { const it = await q(sb.from('inbox_items').insert({ body: P.body, owner_id: P.owner_id || me, status: P.owner_id && P.owner_id !== me ? 'presorted' : 'new', suggestion: P.project_id ? { project_id: P.project_id, project_name: P.project_name, summary: P.body.slice(0, 140), by: me } : { summary: P.body.slice(0, 140), by: me } }).select('id').single()); return '#/inbox?i=' + it.id; }
    if (a.type === 'create_project') { const r = await q(sb.from('projects').insert({ name: P.name, facility_id: P.facility_id, facility: P.facility || '', type: P.type, engineer_id: P.engineer_id || (role() === 'engineer' ? me : null), engineer_name: P.engineer_name || '', notes: P.notes, created_by: me }).select('id').single());
      await sb.from('project_stage_log').insert({ project_id: r.id, from_stage: null, to_stage: 'request', note: 'إنشاء المشروع من «اسأل المنصة»', by_user: me }); return `#/project/${r.id}/overview`; }
    throw new Error('نوع إجراء غير معروف');
  }
  async function pickOption(mi, oi, k) {
    const O = S.msgs[mi].options[oi], o = O.options[k], canDec = ['admin', 'coordinator'].includes(role());
    const ok = await modal(`<p class="m0"><b>${esc(o.title)}</b></p><p class="muted small">${esc(o.summary)}</p>
      ${(o.actions || []).length ? `<div class="ak-pk">${o.actions.map((a, i) => `<label class="chk"><input type="checkbox" data-a="${i}" checked> ${ico(ACTICO[a.type] || 'check')} <b>${esc(a.label)}</b> — ${esc((a.fields || []).filter(f => f[1]).slice(0, 2).map(f => f[1]).join(' · ').slice(0, 140))}</label>`).join('')}</div>` : '<p class="muted small">لا إجراءات مرفقة بهذا الخيار.</p>'}
      ${canDec && !(o.actions || []).some(a => a.type === 'record_decision') ? `<label class="chk mt8"><input type="checkbox" id="pkDec" checked> سجّل القرار في «سجل القرارات»</label>` : ''}
      <div class="btnrow end mt10"><button class="btn" data-x>إلغاء</button><button class="btn primary" id="pkGo">${ico('check')} اعتمد ونفّذ</button></div>`,
      { title: 'اعتماد الخيار', onOpen: (w, close) => { $('#pkGo', w).onclick = () => close({ sel: $$('[data-a]', w).filter(c => c.checked).map(c => +c.dataset.a), dec: !!$('#pkDec', w)?.checked }); } });
    if (!ok) return;
    O.chosen = k; draw(); let fail = 0;
    for (const i of ok.sel) { const a = o.actions[i]; try { a.done_link = await runAction(a); a.state = 'done'; } catch (e) { a.state = 'failed'; a.error = e?.message || ''; fail++; } }
    if (ok.dec) { try { await runAction({ type: 'record_decision', payload: { body: `${O.question ? O.question + ' — ' : ''}اعتُمد: ${o.title}. ${o.summary}`.slice(0, 1500), project_id: o.actions?.find(a => a.payload?.project_id)?.payload.project_id || null }, link: '#/chat?l=dec' }); } catch (e) { fail++; } }
    toast(fail ? `اعتُمد الخيار، وتعذّر ${fail} إجراء` : 'اعتُمد الخيار ونُفّذت إجراءاته ✓', fail ? 'bad' : ''); draw(); saveChat();
  }
  async function doAct(mi, ai) { const a = S.msgs[mi].actions[ai]; if (a.state === 'done') return;
    try { a.done_link = await runAction(a); a.state = 'done'; a.error = ''; } catch (e) { a.state = 'failed'; a.error = (e?.message || String(e)).includes('row-level') ? 'ليست لديك صلاحية هذا الإجراء.' : (e?.message || 'تعذّر التنفيذ'); } }
  // ===== حفظ المحادثات واسترجاعها =====
  async function saveChat() {
    try { const title = (S.msgs.find(m => m.role === 'user')?.content || 'محادثة').slice(0, 90), messages = S.msgs.slice(-40);
      if (S.chatId) await sb.from('ai_chats').update({ title, messages, updated_at: new Date().toISOString() }).eq('id', S.chatId);
      else { const { data } = await sb.from('ai_chats').insert({ title, messages }).select('id').single(); S.chatId = data?.id; } } catch (e) { }
  }
  async function openHistory() {
    const { modal } = await import('./ui.js'); let L = [];
    try { L = await q(sb.from('ai_chats').select('id,title,updated_at').order('updated_at', { ascending: false }).limit(25)); } catch (e) { }
    modal(`<div class="ak-hist">${L.length ? L.map(c => `<button type="button" data-c="${c.id}"><b>${esc(c.title)}</b><small>${new Date(c.updated_at).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { dateStyle: 'medium', timeStyle: 'short' })}</small></button>`).join('') : '<p class="muted">لا محادثات محفوظة بعد.</p>'}</div>`, { title: 'المحادثات السابقة', onOpen: w => $$('[data-c]', w).forEach(b => b.onclick = async () => {
      try { const c = await q(sb.from('ai_chats').select('*').eq('id', b.dataset.c).single()); S.msgs = c.messages || []; S.chatId = c.id; w.close(null); draw(); } catch (e) { } }) });
  }
  function bind() {
    const ta = $('#akQ', root), f = $('#akForm', root);
    ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; };
    ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } };
    f.onsubmit = e => { e.preventDefault(); send(ta.value); };
    $$('[data-s]', root).forEach(b => b.onclick = () => send(b.dataset.s));
    const nw = $('#akNew', root); if (nw) nw.onclick = () => { S.msgs = []; S.chatId = null; draw(); };
    $('#akHist', root).onclick = openHistory;
    const V = id => { const [mi, vi] = id.split(':'); return mi === 'b' ? S.brief.views[+vi] : S.msgs[+mi].views[+vi]; };
    $$('[data-xl]', root).forEach(b => b.onclick = async () => { const v = V(b.dataset.xl);
      const cols = (v.cols || Object.keys(v.rows[0] || {})).filter(k => k !== 'link' && k !== 'id');
      const { exportTable } = await import('./xlsx.js');
      exportTable(v.title || 'اسأل المنصة', 'البيانات', cols.map(k => ({ h: COLS[k] || k, k, w: k === 'name' ? 40 : 16, t: k === 'value' ? 'money' : undefined })), v.rows, { title: v.title, subtitle: 'من «اسأل المنصة» — ' + new Date().toLocaleDateString('ar-SA-u-ca-gregory-nu-latn') }); });
    $$('[data-copy]', root).forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(S.msgs[+b.dataset.copy].content); b.textContent = 'نُسخ ✓'; } catch (e) { } });
    $$('[data-pdf]', root).forEach(b => b.onclick = () => { const m = S.msgs[+b.dataset.pdf]; toPdf('اسأل المنصة', S.msgs[+b.dataset.pdf - 1]?.content || '', m.content, m.views); });
    const bsh = $('[data-bshare]', root); if (bsh) bsh.onclick = () => shareBrief(S.brief);
    const bp = $('[data-bpdf]', root); if (bp) bp.onclick = () => toPdf('الموجز التنفيذي الأسبوعي — ' + S.brief.wk, '', S.brief.text, S.brief.views);
    const D = id => { const [mi, di] = id.split(':').map(Number); return S.msgs[mi].docs[di]; };
    $$('[data-dpdf]', root).forEach(b => b.onclick = () => docPdf(D(b.dataset.dpdf)));
    $$('[data-dcopy]', root).forEach(b => b.onclick = async () => { const d = D(b.dataset.dcopy); try { await navigator.clipboard.writeText([d.to && 'إلى: ' + d.to, d.subject && 'الموضوع: ' + d.subject, d.body, d.signer].filter(Boolean).join('\n\n')); b.textContent = 'نُسخ ✓'; } catch (e) { } });
    $$('[data-ok]', root).forEach(b => b.onclick = async () => { const [mi, ai] = b.dataset.ok.split(':').map(Number); b.disabled = true; b.textContent = 'يُنفّذ…'; await doAct(mi, ai); draw(); saveChat(); });
    $$('[data-no]', root).forEach(b => b.onclick = () => { const [mi, ai] = b.dataset.no.split(':').map(Number); S.msgs[mi].actions[ai].state = 'cancelled'; draw(); saveChat(); });
    $$('[data-pick]', root).forEach(b => b.onclick = () => { const [mi, oi, k] = b.dataset.pick.split(':').map(Number); pickOption(mi, oi, k); });
    $$('[data-okall]', root).forEach(b => b.onclick = async () => { const mi = +b.dataset.okall; b.disabled = true; b.textContent = 'يُنفّذ…'; for (let i = 0; i < S.msgs[mi].actions.length; i++) if (!S.msgs[mi].actions[i].state) await doAct(mi, i); draw(); saveChat(); });
    if (S.usage && isAdm) $('#akUse', root).textContent = ` · استهلاك الشهر ${S.usage.month}$ من ${S.usage.budget}$`;
  }
  const PCSS = `.aq{background:#E8F6FC;border-right:4px solid #27A8DF;padding:10px 14px;border-radius:6px;margin-bottom:12px}.aq small{display:block;color:#5B6B7A}.aa p{margin:0 0 8px}.aa ul{margin:0 0 8px;padding-inline-start:20px}.aa h4{margin:12px 0 6px;color:#153E5C}.aa a{color:#153E5C;text-decoration:none}
      .tb{width:100%;border-collapse:collapse;font-size:9.6pt;margin-bottom:6px}.tb th{background:#153E5C;color:#fff;padding:5px 8px;text-align:right}.tb td{border-bottom:1px solid #E3EAF0;padding:5px 8px}
      .bar{display:inline-block;height:8px;border-radius:4px;background:#27A8DF;vertical-align:middle}.barp{display:inline-block;width:2px;height:12px;background:#153E5C;vertical-align:middle}
      .kp{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0}.kp div{border:1px solid #E3EAF0;border-radius:8px;padding:8px 10px}.kp span{display:block;color:#5B6B7A;font-size:9pt}.kp b{font-size:16pt;color:#153E5C}.kp small{display:block;color:#5B6B7A;font-size:8.5pt}
      .ak-line{width:100%;max-width:520px}.ak-line .g{stroke:#E3EAF0}.ak-line text{font-size:10px;fill:#5B6B7A}.ak-line path{fill:none;stroke-width:2.5}.ak-line path.a{stroke:#27A8DF}.ak-line path.p{stroke:#153E5C;stroke-dasharray:5 4}.ak-line circle{fill:#27A8DF}.in-legend{display:none}`;
  function printView(v) { const R = v.rows || [], h = `<h3 style="margin:16px 0 6px">${esc(v.title || '')}</h3>`;
    if (v.kind === 'kpis') return h + `<div class="kp">${R.map(r => `<div><span>${esc(r.label)}</span><b>${esc(String(r.value))}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</div>`).join('')}</div>`;
    if (v.kind === 'line') return h + lineSvg(R);
    if (v.kind === 'dumbbell') return h + `<table class="tb"><thead><tr><th>المشروع</th><th>المخطط</th><th>الفعلي</th><th style="width:40%">الإنجاز</th><th>الفجوة</th></tr></thead><tbody>${R.map(r => { const a = Math.round(+(r.actual ?? r.to_actual) || 0), p = Math.round(+r.planned || 0); return `<tr><td>${esc(r.name)}</td><td>${p}%</td><td>${a}%</td><td><span class="bar" style="width:${a}%;${p - a >= 10 ? 'background:#C0392B' : ''}"></span></td><td>${sg(p - a)}</td></tr>`; }).join('')}</tbody></table>`;
    if (v.kind === 'bar') { const k = v.metric && R.some(r => r[v.metric] != null) ? v.metric : (R.some(r => r.value) ? 'value' : 'count'), mx = Math.max(1, ...R.map(r => Math.abs(+r[k] || 0)));
      return h + `<table class="tb"><tbody>${R.map(r => `<tr><td style="width:38%">${esc(r.name)}</td><td style="width:44%"><span class="bar" style="width:${Math.max(2, Math.abs(+r[k] || 0) / mx * 100)}%"></span></td><td>${k === 'value' ? money(r[k]) : esc(String(r[k] ?? ''))}${k.endsWith('pct') ? '%' : ''}</td></tr>`).join('')}</tbody></table>`; }
    const cols = (v.cols || Object.keys(R[0] || {})).filter(k => k !== 'link' && k !== 'id');
    return h + `<table class="tb"><thead><tr>${cols.map(k => `<th>${esc(COLS[k] || k)}</th>`).join('')}</tr></thead><tbody>${R.map(r => `<tr>${cols.map(k => `<td>${k === 'name' ? esc(r.name ?? '') : cell(k, r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }
  async function toPdf(title, q, text, views) {
    const { prepDoc, openDoc } = await import('./pdfdoc.js'); const win = prepDoc(); if (!win) return;
    const body = `<h2 style="margin:0 0 10px">${esc(title)}</h2>${q ? `<div class="aq"><small>السؤال</small><b>${esc(q)}</b></div>` : ''}<div class="aa">${md(text)}</div>${(views || []).map(printView).join('')}
      <p style="color:#5B6B7A;font-size:9pt;margin-top:14px">أُعدّ من «اسأل المنصة» بتاريخ ${new Date().toLocaleDateString('ar-SA-u-ca-gregory-nu-latn')} — الأرقام من قاعدة بيانات المنصة وقت الإعداد.</p>`;
    openDoc({ win, title: title + (q ? ' — ' + q.slice(0, 50) : ''), body, css: PCSS });
  }
  async function docPdf(d) {
    const { prepDoc, openDoc } = await import('./pdfdoc.js'); const win = prepDoc(); if (!win) return;
    const dt = new Date(), body = `<div class="lt"><div class="lt-meta"><span>التاريخ: ${dt.toLocaleDateString('ar-SA-u-ca-gregory-nu-latn')}</span><span>${esc(dt.toLocaleDateString('ar-SA-u-ca-islamic-umalqura-nu-latn'))}</span></div>
      ${d.kind === 'letter' || d.kind === 'memo' ? `${d.to ? `<p class="lt-to">${d.kind === 'letter' ? 'المكرم / ' : 'إلى: '}<b>${esc(d.to)}</b>${d.kind === 'letter' ? '<span>المحترم</span>' : ''}</p>` : ''}${d.kind === 'letter' ? '<p>السلام عليكم ورحمة الله وبركاته، وبعد:</p>' : ''}` : `<h2 class="lt-h">${esc(d.title)}</h2>`}
      ${d.subject ? `<p class="lt-sub"><b>الموضوع:</b> ${esc(d.subject)}</p>` : ''}<div class="aa">${md(d.body)}</div>
      ${d.kind === 'letter' ? '<p style="margin-top:14px">وتقبلوا وافر التحية والتقدير،،،</p>' : ''}${d.signer ? `<div class="lt-sign">${esc(d.signer).replace(/\n/g, '<br>')}</div>` : ''}</div>`;
    openDoc({ win, title: d.title, body, css: PCSS + `.lt{font-size:12pt;line-height:2}.lt-meta{display:flex;justify-content:space-between;color:#5B6B7A;font-size:10pt;margin-bottom:18px}.lt-to{font-size:13pt}.lt-to span{margin-inline-start:40px}.lt-sub{background:#F3F5F8;padding:6px 12px;border-radius:6px}.lt-h{font-size:17pt;margin-bottom:12px}.lt-sign{margin-top:36px;margin-inline-start:auto;width:fit-content;text-align:center;font-weight:700;color:#153E5C}` });
  }
  draw();
  if (!isEng && (!S.msgs.length || params?.get?.('brief'))) loadBrief();
  if (params?.get?.('brief')) { S.msgs = []; S.chatId = null; window.history.replaceState(null, '', '#/ask'); }
  const q0 = params?.get?.('q'); if (q0) { window.history.replaceState(null, '', '#/ask'); send(q0); }
}

const DOCK = { letter: 'خطاب', minutes: 'محضر', memo: 'مذكرة', report: 'تقرير' };
const ACTICO = { create_task: 'check', send_message: 'chat', add_note: 'edit', set_status: 'flag', create_boq: 'coins', create_brief: 'print', record_decision: 'flag', throw_inbox: 'inbox', create_project: 'folder' };
const SUGG_DEC = ['وش يحتاج قرار مني اليوم؟', 'وش المتأخر ووش خياراتي فيه؟', 'أي المشاريع نعطيها الأولوية هالشهر؟'];
const SUGG_IT = ['وش بلاغات التقنية اللي ما استُلمت أو تأخرت؟', 'وش الأعمال المعلقة بين التقنية والأقسام الثانية؟', 'جهّزي لي ملخص تنسيق التقنية لمدير الإدارة', 'أي قسم عنده أكثر بلاغات متأخرة؟ اعرضها برسم', 'عندي مقترح تطوير، ساعدني أصيغه وأرميه في السلة', 'وش ينتظرني اليوم؟'];
const SUGG_CO = ['وش اللي ينتظر متابعتي اليوم؟', 'مين ما حدّث مشاريعه هالأسبوع؟ جهّز لهم تذكير', 'وش في السلة متأخر عند المهندسين؟', 'وش ناقص من بيانات المشاريع؟', 'وش منشآت المتابعة اللي ما حدّثت جولتها؟', 'كيف أسجّل محضر اجتماع في المنصة؟'];
const SUGG_ENG = ['وش ينتظرني اليوم؟', 'ملخص مشاريعي الآن', 'وش المتأخر عندي عن المخطط؟', 'أي مشاريعي ما حدّثتها من فترة؟', 'اكتب خطاباً رسمياً للمقاول عن تأخر الأعمال في مشروعي', 'وش إجراء استلام المشروع ابتدائياً؟'];
// مشاركة الموجز برابط عام (للقيادة بلا حساب) — يُحفظ إصداراً مجمّداً في التقارير المشاركة ويعمل 30 يوماً
async function shareBrief(B) {
  if (!B) return; const { modal, toast, err } = await import('./ui.js');
  const t = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  try { await q(sb.from('shared_reports').insert({ token: t, title: 'الموجز التنفيذي الأسبوعي — أسبوع ' + B.wk, data: { kind: 'brief', wk: B.wk, text: B.text, views: B.views || [] }, expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), created_by: session.user.id })); }
  catch (e) { return err(e); }
  const url = location.origin + location.pathname.replace(/[^/]*$/, '') + 'r.html?t=' + t;
  try { await navigator.clipboard.writeText(url); } catch (e) { }
  modal(`<p class="m0">رابط الموجز جاهز ونُسخ — يفتح بلا حساب لمدة 30 يوماً، ويستطيع المستلم كتابة ملاحظة تصلك.</p><input class="mt8" value="${esc(url)}" dir="ltr" readonly onclick="this.select()" style="width:100%"><div class="btnrow end mt10"><a class="btn" href="https://wa.me/?text=${encodeURIComponent('الموجز التنفيذي الأسبوعي لمحفظة المشاريع: ' + url)}" target="_blank" rel="noopener">واتساب</a><button type="button" class="btn primary" data-x>تم</button></div>`, { title: 'مشاركة الموجز' });
  toast('نُسخ الرابط');
}
const SUGG_ACT = ['أنشئ مهمة تحديث لكل مشروع تحت التنفيذ بلا تحديث منذ 14 يوماً', 'اكتب خطاباً رسمياً لمقاول أكثر مشروع متأخر عن المخطط', 'جهّز عرضاً تنفيذياً للمشاريع المتأخرة', 'اقترح مسودة جدول كميات مقطوعية لتطوير مدخل رئيسي في مستشفى'];

// صندوق السؤال السريع (يُدرج في نظرة القيادة ولوحة الإدارة)
export function askBox() {
  if (!canAsk()) return '';
  return `<form class="ak-box" onsubmit="event.preventDefault();const v=this.q.value.trim();if(v)location.hash='#/ask?q='+encodeURIComponent(v)"><span class="ak-logo sm">${ico('sparkle')}</span><input name="q" placeholder="اسأل المنصة… مثل: نسبة إنجاز المشاريع خلال آخر شهر" autocomplete="off"><a class="btn sm ak-bl" href="#/ask?brief=1">موجز الأسبوع</a><button class="btn primary sm">اسأل</button></form>`;
}
