// ===== «اسأل المنصة»: محادثة تفاعلية تجيب من بيانات المنصة، برسوم وجداول حية وتصدير =====
// الخادم: دالة الحافة ask (قراءة فقط بصلاحيات المستخدم). الأرقام من قاعدة البيانات، والرسوم يبنيها الخادم من البيانات الأصلية.
import { sb, session, role } from './api.js';
import { $, $$, esc, money, ico } from './ui.js';

export const ASK_ROLES = ['admin', 'viewer'];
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
  if (!canAsk()) { root.innerHTML = '<div class="empty-boq">«اسأل المنصة» متاح حالياً للقيادة ومدراء النظام.</div>'; return; }
  const draw = () => {
    root.innerHTML = `<div class="ask">
      <div class="ak-head"><div class="ak-logo">${ico('sparkle')}</div><div><h1>اسأل المنصة</h1><p>اسأل بلغتك عن المشاريع والمؤشرات والإجراءات، وتأتيك الإجابة من بيانات المنصة مباشرة.</p></div>${S.msgs.length ? `<button type="button" class="btn sm" id="akNew">محادثة جديدة</button>` : ''}</div>
      <div class="ak-log" id="akLog">${S.msgs.length ? S.msgs.map(msgHtml).join('') : `<div class="ak-empty"><p>جرّب:</p><div class="ak-sugg">${SUGG.map(s => `<button type="button" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`}
      ${S.busy ? '<div class="ak-msg bot"><div class="ak-typing"><i></i><i></i><i></i><span>يجمع البيانات ويحللها…</span></div></div>' : ''}</div>
      <form class="ak-in" id="akForm"><textarea id="akQ" rows="1" placeholder="${matchMedia('(max-width:900px)').matches ? 'اكتب سؤالك…' : 'اكتب سؤالك… مثل: وش المشاريع المتأخرة عند سعد؟'}" ${S.busy ? 'disabled' : ''}></textarea><button class="ak-send" ${S.busy ? 'disabled' : ''} aria-label="إرسال">${ico('send') || '➤'}</button></form>
      <p class="ak-foot">الأرقام من قاعدة بيانات المنصة بصلاحياتك. المساعد للقراءة والتحليل فقط ولا يعدّل شيئاً.<span id="akUse"></span></p></div>`;
    bind(); const log = $('#akLog', root); if (log && S.msgs.length) log.lastElementChild?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const msgHtml = (m, mi) => m.role === 'user' ? `<div class="ak-msg me"><div>${esc(m.content)}</div></div>`
    : `<div class="ak-msg bot" data-m="${mi}"><div class="ak-ans">${m.error ? `<p class="ak-err">${esc(m.content)}</p>` : md(m.content)}</div>${(m.views || []).map((v, i) => viewHtml(v, mi + ':' + i)).join('')}
      ${!m.error ? `<div class="ak-acts"><button type="button" class="btn sm" data-pdf="${mi}">${ico('print')} PDF</button><button type="button" class="btn sm" data-copy="${mi}">نسخ النص</button><a class="btn sm" href="#/insights">مؤشرات المحفظة</a></div>` : ''}</div>`;
  const send = async q => {
    q = String(q || '').trim(); if (!q || S.busy) return;
    S.msgs.push({ role: 'user', content: q }); S.busy = true; draw();
    try {
      const { data, error } = await sb.functions.invoke('ask', { body: { messages: S.msgs.filter(m => !m.error).map(m => ({ role: m.role, content: m.content })) } });
      let d = data; if (error) { try { d = await error.context?.json?.(); } catch (e) { } }
      if (!d || d.error) S.msgs.push({ role: 'assistant', error: true, content: d?.message || 'تعذّر الحصول على إجابة الآن.' });
      else { S.msgs.push({ role: 'assistant', content: d.text || '', views: d.views || [] }); if (d.usage) S.usage = d.usage; }
    } catch (e) { S.msgs.push({ role: 'assistant', error: true, content: 'تعذّر الاتصال بالمساعد.' }); }
    S.busy = false; draw(); setTimeout(() => $('#akQ', root)?.focus({ preventScroll: true }), 50);
  };
  function bind() {
    const ta = $('#akQ', root), f = $('#akForm', root);
    ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; };
    ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } };
    f.onsubmit = e => { e.preventDefault(); send(ta.value); };
    $$('[data-s]', root).forEach(b => b.onclick = () => send(b.dataset.s));
    const nw = $('#akNew', root); if (nw) nw.onclick = () => { S.msgs = []; draw(); };
    $$('[data-xl]', root).forEach(b => b.onclick = async () => { const [mi, vi] = b.dataset.xl.split(':').map(Number); const v = S.msgs[mi].views[vi];
      const cols = (v.cols || Object.keys(v.rows[0] || {})).filter(k => k !== 'link' && k !== 'id');
      const { exportTable } = await import('./xlsx.js');
      exportTable(v.title || 'اسأل المنصة', 'البيانات', cols.map(k => ({ h: COLS[k] || k, k, w: k === 'name' ? 40 : 16, t: k === 'value' ? 'money' : undefined })), v.rows, { title: v.title, subtitle: 'من «اسأل المنصة» — ' + new Date().toLocaleDateString('ar-SA-u-ca-gregory-nu-latn') }); });
    $$('[data-copy]', root).forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(S.msgs[+b.dataset.copy].content); b.textContent = 'نُسخ ✓'; } catch (e) { } });
    $$('[data-pdf]', root).forEach(b => b.onclick = () => toPdf(+b.dataset.pdf));
    if (S.usage && role() === 'admin') $('#akUse', root).textContent = ` · استهلاك الشهر ${S.usage.month}$ من ${S.usage.budget}$`;
  }
  async function toPdf(mi) {
    const { prepDoc, openDoc } = await import('./pdfdoc.js'); const win = prepDoc(); if (!win) return;
    const q = S.msgs[mi - 1]?.content || '', m = S.msgs[mi];
    const tbl = v => { const cols = (v.cols || Object.keys(v.rows[0] || {})).filter(k => k !== 'link' && k !== 'id'); return `<h3 style="margin:16px 0 6px">${esc(v.title || '')}</h3><table class="tb"><thead><tr>${cols.map(k => `<th>${esc(COLS[k] || k)}</th>`).join('')}</tr></thead><tbody>${v.rows.map(r => `<tr>${cols.map(k => `<td>${k === 'name' ? esc(r.name ?? '') : cell(k, r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`; };
    const body = `<div class="aq"><small>السؤال</small><b>${esc(q)}</b></div><div class="aa">${md(m.content)}</div>${(m.views || []).map(v => v.kind === 'line' ? `<h3 style="margin:16px 0 6px">${esc(v.title || '')}</h3>${lineSvg(v.rows)}` : tbl(v)).join('')}
      <p style="color:#5B6B7A;font-size:9pt;margin-top:14px">أُعدّ من «اسأل المنصة» بتاريخ ${new Date().toLocaleDateString('ar-SA-u-ca-gregory-nu-latn')} — الأرقام من قاعدة بيانات المنصة وقت الإعداد.</p>`;
    const css = `.aq{background:#E8F6FC;border-right:4px solid #27A8DF;padding:10px 14px;border-radius:6px;margin-bottom:12px}.aq small{display:block;color:#5B6B7A}.aa p{margin:0 0 8px}.aa ul{margin:0 0 8px;padding-inline-start:20px}.aa h4{margin:12px 0 6px;color:#153E5C}
      .tb{width:100%;border-collapse:collapse;font-size:9.6pt}.tb th{background:#153E5C;color:#fff;padding:5px 8px;text-align:right}.tb td{border-bottom:1px solid #E3EAF0;padding:5px 8px}
      .ak-line{width:100%;max-width:520px}.ak-line .g{stroke:#E3EAF0}.ak-line text{font-size:10px;fill:#5B6B7A}.ak-line path{fill:none;stroke-width:2.5}.ak-line path.a{stroke:#27A8DF}.ak-line path.p{stroke:#153E5C;stroke-dasharray:5 4}.ak-line circle{fill:#27A8DF}.in-legend{display:none}`;
    openDoc({ win, title: 'اسأل المنصة — ' + q.slice(0, 60), body, css });
  }
  draw();
  const q0 = params?.get?.('q'); if (q0) { history.replaceState(null, '', '#/ask'); send(q0); }
}

// صندوق السؤال السريع (يُدرج في نظرة القيادة ولوحة الإدارة)
export function askBox() {
  if (!canAsk()) return '';
  return `<form class="ak-box" onsubmit="event.preventDefault();const v=this.q.value.trim();if(v)location.hash='#/ask?q='+encodeURIComponent(v)"><span class="ak-logo sm">${ico('sparkle')}</span><input name="q" placeholder="اسأل المنصة… مثل: نسبة إنجاز المشاريع خلال آخر شهر" autocomplete="off"><button class="btn primary sm">اسأل</button></form>`;
}
