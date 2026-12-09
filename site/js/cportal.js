// ===== بوابة المقاول (#/c): مشاريعه فقط، طلبات الاعتماد، والمستندات والمخططات المشاركة =====
import { sb, q, session, stageOf } from './api.js';
import { $, $$, esc, ico, toast, err, modal, field, inp, sel, formData, confirm, dateAr } from './ui.js';
import { uploadOne, openFile, SUB_KIND, DECISION, DOC_CAT, DISC, DWG_ST, dwgBadge, decBadge, isOverdue, BUCKET } from './docs.js';

let ME = null, PJ = null;
const load = async (force) => { if (!ME || force) [ME, PJ] = await Promise.all([q(sb.rpc('c_me')), q(sb.rpc('c_my_projects'))]); return PJ; };
const subNo = s => `SUB-${String(s.no).padStart(3, '0')}${s.rev ? '-R' + s.rev : ''}`;
const waNum = ph => { let n = String(ph || '').replace(/\D/g, ''); if (n.startsWith('05')) n = '966' + n.slice(1); return n; };
const daysTo = d => d ? Math.ceil((new Date(d + 'T12:00:00') - Date.now()) / 864e5) : null;
const pct = v => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
const ST = s => s.status === 'decided' ? decBadge(s.decision) : `<span class="badge ${s.status === 'reviewed' ? 'info' : 'ovr'}">${s.status === 'reviewed' ? 'قيد القرار' : 'قيد مراجعة المهندس'}</span>`;
export const repDue = p => { if (!p.report_freq || p.report_freq === 'none' || p.stage !== 'execution') return false; const d = p.last_report ? (Date.now() - new Date(p.last_report + 'T12:00:00')) / 864e5 : 99; return p.report_freq === 'daily' ? d > (new Date().getDay() === 0 ? 3 : 1.5) : d > 7; };
const needsResub = (s, all) => s.status === 'decided' && ['resubmit', 'rejected'].includes(s.decision) && !all.some(x => x.parent_id === s.id);

export async function mountCPortal(root, parts, params) {
  await load(true);
  if (!ME) { root.innerHTML = `<div class="empty-boq">حسابكم غير مربوط بشركة مقاولات بعد — تواصلوا مع مهندس المشروع.</div>`; return; }
  if (parts[1] === 'p' && parts[2]) return projectPage(root, parts[2], parts[3] || 'overview', params);
  if (parts[1] === 'sub') return subsPage(root, null, params);
  if (parts[1] === 'docs') return docsPage(root, null);
  return home(root);
}

// ---------- الرئيسية
async function home(root) {
  const subs = PJ.length ? await q(sb.from('submittals').select('id,project_id,no,rev,title,status,decision,parent_id,decided_at,submitted_on').in('project_id', PJ.map(p => p.id)).order('id', { ascending: false })) : [];
  const back = subs.filter(s => needsResub(s, subs)), open = subs.filter(s => s.status !== 'decided');
  const recent = subs.filter(s => s.decided_at && Date.now() - new Date(s.decided_at) < 14 * 864e5).slice(0, 5);
  const first = (session.profile?.full_name || '').trim().split(/\s+/)[0] || '';
  const card = p => { const st = stageOf(p.stage), dl = daysTo(p.end_date), gap = pct(p.planned) - pct(p.actual);
    return `<article class="cpc"><a class="cpc-h" href="#/c/p/${p.id}"><div><b>${esc(p.name)}</b><small>${esc(p.facility || '')}${p.kind === 'sub' ? ' · مقاول باطن' : ''}</small></div><span class="badge" style="--c:${st.color}">${esc(st.ar)}</span></a>
      ${['execution', 'handover', 'warranty'].includes(p.stage) ? `<div class="cpc-pr"><div class="bar2"><i style="width:${pct(p.actual)}%"></i><em style="inset-inline-start:${pct(p.planned)}%" title="المخطط"></em></div><span><b>${pct(p.actual)}%</b> فعلي · ${pct(p.planned)}% مخطط${gap >= 10 ? ` · <b class="bad">متأخر ${gap} نقطة</b>` : ''}</span></div>` : ''}
      <div class="cpc-m">${p.end_date ? `<span>${ico('calendar')} الانتهاء ${dateAr(p.end_date)}${dl !== null && p.stage === 'execution' ? ` <b class="${dl < 0 ? 'bad' : dl < 30 ? 'warn' : ''}">(${dl < 0 ? 'متجاوز ' + -dl : 'باقي ' + dl} يوماً)</b>` : ''}</span>` : ''}
        ${p.engineer ? `<span>${ico('user')} م. ${esc(p.engineer.name || '')}</span>` : ''}</div>
      <div class="cpc-c">${p.report_freq && p.report_freq !== 'none' && p.stage === 'execution' ? `<a class="${repDue(p) ? 'bad' : ''}" href="#/c/p/${p.id}/rep">${ico('clipok')} ${p.last_report ? 'آخر تقرير ' + dateAr(p.last_report) : 'لم يُرفع تقرير بعد'}${repDue(p) ? ' — مطلوب' : ''}</a>` : ''}${p.rep_back ? `<a class="bad" href="#/c/p/${p.id}/rep"><b>${p.rep_back}</b> تقرير أُعيد للتعديل</a>` : ''}<a href="#/c/p/${p.id}/sub"><b>${p.sub_open}</b> قيد الإجراء</a>${p.sub_back ? `<a class="bad" href="#/c/p/${p.id}/sub"><b>${p.sub_back}</b> مطلوب إعادة تقديمه</a>` : ''}<a href="#/c/p/${p.id}/docs"><b>${p.docs}</b> مستند ومخطط</a></div>
      <div class="cpc-f"><button class="btn primary sm" data-new="${p.id}">${ico('plus')} طلب اعتماد</button>${p.stage === 'execution' ? `<a class="btn sm" href="#/c/p/${p.id}/rep?new=1">${ico('clipok')} تقرير ${p.report_freq === 'daily' ? 'اليوم' : 'الأسبوع'}</a>` : ''}${p.engineer?.phone ? `<a class="btn sm" href="tel:${esc(p.engineer.phone)}">${ico('phone')} اتصال بالمهندس</a><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/${waNum(p.engineer.phone)}?text=${encodeURIComponent('بخصوص مشروع ' + p.name + ': ')}">واتساب</a>` : ''}</div></article>`; };
  root.innerHTML = `<div class="cp-hero"><div><small>بوابة المقاولين — تجمع الأحساء الصحي</small><h1>مرحباً ${esc(first)}</h1><p>${esc(ME.name)}</p></div>
      <div class="cp-k"><div><b>${PJ.length}</b><span>${PJ.length === 1 ? 'مشروع' : 'مشاريع'}</span></div><div><b>${open.length}</b><span>طلب قيد الإجراء</span></div><div class="${back.length ? 'bad' : ''}"><b>${back.length}</b><span>مطلوب إعادة تقديمه</span></div></div></div>
    ${back.length ? `<div class="alert bad">${ico('alert')} ${back.length === 1 ? 'طلب يحتاج' : back.length + ' طلبات تحتاج'} إعادة تقديم: ${back.slice(0, 3).map(s => `<a href="#/c/p/${s.project_id}/sub?s=${s.id}"><b class="ltr">${subNo(s)}</b> ${esc(s.title)}</a>`).join('، ')}</div>` : ''}
    ${PJ.length ? `<div class="cp-grid">${PJ.map(card).join('')}</div>` : `<div class="cempty"><i>${ico('folder')}</i><div><b>لا مشاريع مرتبطة بشركتكم حالياً</b><p>يظهر المشروع هنا حين يربطه مهندس المشروع بشركتكم.</p></div></div>`}
    ${recent.length ? `<div class="pcard"><h2 class="h2s">آخر القرارات</h2><ul class="cp-rec">${recent.map(s => `<li><a href="#/c/p/${s.project_id}/sub?s=${s.id}"><b class="ltr">${subNo(s)}</b> ${esc(s.title)}</a>${decBadge(s.decision)}<small class="muted">${dateAr(s.decided_at)}</small></li>`).join('')}</ul></div>` : ''}
    <div class="cp-how"><h2 class="h2s">كيف تعمل البوابة</h2><ol><li><b>ارفعوا طلب الاعتماد</b> بملفاته (عينة، مخطط تنفيذي، طريقة تنفيذ، مورد أو مقاول باطن) مربوطاً ببنده في جدول الكميات.</li><li><b>يراجعه مهندس المشروع</b> ثم يصدر القرار: معتمد (A)، معتمد بملاحظات (B)، أعد التقديم (C)، مرفوض (D).</li><li><b>يصلكم إشعار بالقرار</b>، وعند (C) أو (D) تعيدون التقديم من الطلب نفسه فيُحفظ تسلسل مراجعاته.</li></ol>
      <div class="btnrow"><button class="btn" id="cpPush">${ico('bell')} فعّل الإشعارات على هذا الجهاز</button></div></div>`;
  bindNew(root);
  $('#cpPush', root).onclick = async () => { try { const n = await import('./notif.js'); if (!n.pushSupport()) return err('المتصفح لا يدعم الإشعارات — على iPhone ثبّت المنصة على الشاشة الرئيسية أولاً'); await n.enablePush(); toast('فُعّلت الإشعارات'); } catch (e) { err(e); } };
}
const bindNew = root => $$('[data-new]', root).forEach(b => b.onclick = () => subForm(PJ.find(p => p.id === b.dataset.new), null, null, () => dispatchEvent(new HashChangeEvent('hashchange'))));
export async function cNew() { const L = await load(); if (!L.length) return err('لا مشاريع مرتبطة بشركتكم'); let p = L[0];
  if (L.length > 1) { const id = await modal(`<div class="ch-menu">${L.map(x => `<button data-pp="${x.id}">${ico('folder')} ${esc(x.name)}</button>`).join('')}</div>`, { title: 'طلب اعتماد — اختر المشروع', onOpen: (w, c) => $$('[data-pp]', w).forEach(b => b.onclick = () => c(b.dataset.pp)) }); if (!id) return; p = L.find(x => x.id === id); }
  subForm(p, null, null, () => { location.hash = `#/c/p/${p.id}/sub`; dispatchEvent(new HashChangeEvent('hashchange')); }); }

// ---------- صفحة المشروع
async function projectPage(root, id, tab, params) {
  const p = PJ.find(x => x.id === id);
  if (!p) { root.innerHTML = `<div class="empty-boq">هذا المشروع غير متاح لحسابكم.</div><p class="c"><a class="btn" href="#/c">مشاريعي</a></p>`; return; }
  const st = stageOf(p.stage);
  const TABS = [['overview', 'نظرة عامة', 'dash'], ['sub', 'طلبات الاعتماد', 'stamp'], ['rep', 'التقارير', 'clipok'], ['sched', 'الجدول الزمني', 'calendar'], ['claims', 'المستخلصات', 'coins'], ['docs', 'المستندات والمخططات', 'doc']];
  root.innerHTML = `<div class="phead"><div class="crumb"><a href="#/c">مشاريعي</a><span class="sep">‹</span><span>${esc(p.name)}</span></div>
    <div class="ptitle"><div><h1>${esc(p.name)}</h1><div class="muted small">${esc(p.facility || '')}${p.ref ? ` · <span class="ltr">${esc(p.ref)}</span>` : ''}</div></div><div class="btnrow"><span class="badge" style="--c:${st.color}">${esc(st.ar)}</span><button class="btn primary" data-new="${p.id}">${ico('plus')} طلب اعتماد</button></div></div>
    <div class="tabs">${TABS.map(([k, t, i]) => `<a href="#/c/p/${p.id}/${k}" class="${tab === k ? 'on' : ''}">${ico(i)} ${t}${k === 'sub' && p.sub_open ? ` <em class="tcnt">${p.sub_open}</em>` : ''}${k === 'rep' && repDue(p) ? ' <em class="tcnt bad">!</em>' : ''}</a>`).join('')}</div></div><div id="ctab"></div>`;
  bindNew(root);
  const t = $('#ctab', root);
  if (tab === 'sub') return subsPage(t, p, params);
  if (tab === 'docs') return docsPage(t, p);
  if (tab === 'rep') return (await import('./creports.js')).cReportsPage(t, p, params, () => load(true));
  if (tab === 'sched') return (await import('./creports.js')).cSchedPage(t, p);
  if (tab === 'claims') return (await import('./cclaims.js')).cClaimsPage(t, p, params);
  const V = (k, v) => v ? `<div class="kv"><span>${k}</span><b>${v}</b></div>` : '';
  const dl = daysTo(p.end_date);
  t.innerHTML = `<div class="pcard"><div class="kvs">${V('المنشأة', esc(p.facility || ''))}${V('نوع المشروع', esc(p.type || ''))}${V('صفتكم', p.kind === 'sub' ? 'مقاول باطن' : 'المقاول الرئيسي')}${V('المرحلة', esc(st.ar))}${V('تاريخ البدء', dateAr(p.start_date))}${V('تاريخ الانتهاء', p.end_date ? dateAr(p.end_date) + (dl !== null && p.stage === 'execution' ? ` <small class="${dl < 0 ? 'bad' : ''}">(${dl < 0 ? 'متجاوز ' + -dl : 'باقي ' + dl} يوماً)</small>` : '') : '')}${V('مدة العقد', p.duration_days ? p.duration_days + ' يوماً' : '')}${p.contract_value ? V('قيمة العقد (قبل الضريبة)', Number(p.contract_value).toLocaleString('en') + ' ر.س') : ''}${V('الاستلام الابتدائي', dateAr(p.handover_initial_date))}${V('نهاية الضمان', dateAr(p.warranty_end))}</div>
      ${['execution', 'handover', 'warranty'].includes(p.stage) ? `<h3 class="sub-h">نسبة الإنجاز المعتمدة</h3><div class="cpc-pr big"><div class="bar2"><i style="width:${pct(p.actual)}%"></i><em style="inset-inline-start:${pct(p.planned)}%"></em></div><span><b>${pct(p.actual)}%</b> فعلي · ${pct(p.planned)}% مخطط</span></div><p class="muted small">النسبة يعتمدها مهندس المشروع من تحديثاته.</p>` : ''}</div>
    <div class="pcard"><h2 class="h2s">التواصل</h2><ul class="cc-u">${p.engineer ? `<li><i class="av">${esc((p.engineer.name || '?').charAt(0))}</i><div><b>م. ${esc(p.engineer.name || '')}</b><small>${esc(p.engineer.title || 'مهندس المشروع')} — تجمع الأحساء الصحي</small></div>${p.engineer.phone ? `<a class="btn sm" href="tel:${esc(p.engineer.phone)}">${ico('phone')}</a><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/${waNum(p.engineer.phone)}">واتساب</a>` : ''}</li>` : ''}
      ${(ME.users || []).map(u => `<li><i class="av off">${esc((u.name || '?').charAt(0))}</i><div><b>${esc(u.name)}</b><small>${esc(u.title || '')} — ${esc(ME.name)}</small></div></li>`).join('')}</ul></div>`;
}

// ---------- طلبات الاعتماد (لمشروع أو لكل المشاريع)
async function subsPage(t, p, params) {
  const ids = p ? [p.id] : PJ.map(x => x.id);
  const rows = ids.length ? await q(sb.from('submittals').select('*').in('project_id', ids).order('no', { ascending: false }).order('rev', { ascending: false })) : [];
  const pn = id => PJ.find(x => x.id === id)?.name || '';
  let flt = params?.get('f') || '';
  const draw = () => {
    const L = rows.filter(s => !flt || (flt === 'open' ? s.status !== 'decided' : flt === 'back' ? needsResub(s, rows) : flt === 'ok' ? ['approved', 'approved_notes'].includes(s.decision) : true));
    $('#cl', t).innerHTML = L.length ? `<table class="lst"><thead><tr><th class="c">الرقم</th>${p ? '' : '<th>المشروع</th>'}<th>النوع</th><th>العنوان</th><th>التقديم</th><th>موعد الرد</th><th>الحالة</th><th></th></tr></thead><tbody>${L.map(s => `<tr class="${s.status === 'decided' && !needsResub(s, rows) ? 'off' : ''}"><td class="c ltr"><b>${subNo(s)}</b></td>${p ? '' : `<td>${esc(pn(s.project_id))}</td>`}<td>${SUB_KIND[s.kind] || ''}</td><td><b>${esc(s.title)}</b>${s.spec_title ? `<br><small class="muted">${s.spec_ref ? `<span class="cd">${esc(s.spec_ref)}</span> ` : ''}${esc(s.spec_title)}</small>` : ''}${s.via !== 'portal' ? ' <span class="badge off" title="سجّله فريق المشروع">من الفريق</span>' : ''}</td><td>${dateAr(s.submitted_on)}</td><td class="${isOverdue(s) ? 'bad' : ''}">${dateAr(s.due_on)}</td><td>${ST(s)}${needsResub(s, rows) ? '<br><small class="bad">أعد التقديم</small>' : ''}</td><td><button class="btn sm" data-s="${s.id}">فتح</button></td></tr>`).join('')}</tbody></table>` : `<p class="muted">${rows.length ? 'لا طلبات بهذا التصنيف.' : 'لا طلبات اعتماد بعد — ابدأ بـ«＋ طلب اعتماد».'}</p>`;
    $$('[data-s]', t).forEach(b => b.onclick = () => detail(rows.find(x => x.id === +b.dataset.s), rows));
    $$('[data-f]', t).forEach(b => b.classList.toggle('on', b.dataset.f === flt));
  };
  const n = k => rows.filter(s => k === 'open' ? s.status !== 'decided' : k === 'back' ? needsResub(s, rows) : k === 'ok' ? ['approved', 'approved_notes'].includes(s.decision) : true).length;
  t.innerHTML = `${p ? '' : '<div class="toolbar"><h1 class="pagetitle">طلبات الاعتماد</h1><span class="sp"></span><button class="btn primary" id="cpN">＋ طلب اعتماد</button></div>'}
    <div class="pcard"><div class="seg2">${[['', 'الكل'], ['open', 'قيد الإجراء'], ['back', 'أعد التقديم'], ['ok', 'معتمد']].map(([k, l]) => `<button data-f="${k}">${l} <em>${n(k)}</em></button>`).join('')}</div><div id="cl"></div></div>`;
  $$('[data-f]', t).forEach(b => b.onclick = () => { flt = b.dataset.f; draw(); });
  const nb = $('#cpN', t); if (nb) nb.onclick = cNew;
  draw();
  const sId = +params?.get('s'); if (sId) { const s = rows.find(x => x.id === sId); if (s) detail(s, rows); }
}

async function detail(s, rows) {
  const p = PJ.find(x => x.id === s.project_id);
  const files = await q(sb.from('submittal_files').select('*').eq('submittal_id', s.id).order('id'));
  const names = s.decided_by || s.engineer_by ? await q(sb.rpc('c_names', { ids: [s.decided_by, s.engineer_by].filter(Boolean) })) : {};
  const chain = rows.filter(x => x.no === s.no && x.project_id === s.project_id && x.id !== s.id).sort((a, b) => a.rev - b.rev);
  const mine = s.status === 'submitted' && s.via === 'portal', canResub = s.via === 'portal' && needsResub(s, rows) || (s.status === 'decided' && s.decision === 'approved_notes' && !rows.some(x => x.parent_id === s.id) && s.via === 'portal');
  const fl = side => { const a = files.filter(f => f.side === side); return a.length ? a.map(f => `<button class="btn sm" data-file="${f.id}">${ico('clip')} ${esc((f.file_name || 'ملف').slice(0, 34))}</button>`).join(' ') : '<span class="muted">—</span>'; };
  const step = (on, cur, t1, t2) => `<li class="${on ? 'done' : ''} ${cur ? 'cur' : ''}"><i></i><b>${t1}</b><small>${t2 || ''}</small></li>`;
  await modal(`<ol class="cp-steps">${step(true, s.status === 'submitted', 'قُدّم الطلب', dateAr(s.submitted_on))}${step(s.status !== 'submitted', s.status === 'reviewed', 'مراجعة المهندس', s.status === 'submitted' ? 'موعد الرد ' + dateAr(s.due_on) : 'تمت')}${step(s.status === 'decided', false, 'القرار', s.decided_at ? dateAr(s.decided_at) : '')}</ol>
    <div class="kvs"><div class="kv"><span>المشروع</span><b>${esc(p?.name || '')}</b></div><div class="kv"><span>النوع</span><b>${SUB_KIND[s.kind] || ''}</b></div><div class="kv"><span>الحالة</span><b>${ST(s)}</b></div>${s.status !== 'decided' ? `<div class="kv"><span>موعد الرد</span><b class="${isOverdue(s) ? 'bad' : ''}">${dateAr(s.due_on)}</b></div>` : ''}</div>
    ${s.spec_title ? `<div class="specbox"><b>البند:</b> ${s.spec_ref ? `<span class="cd">${esc(s.spec_ref)}</span> ` : ''}${esc(s.spec_title)}</div>` : ''}
    ${s.description ? `<p class="pre">${esc(s.description)}</p>` : ''}
    <h3 class="sub-h">ملفات التقديم</h3><div>${fl('submitted')}</div>
    ${s.status === 'decided' ? `<div class="cp-dec d-${s.decision}"><div>${decBadge(s.decision)}<small class="muted">${esc(names[s.decided_by] || '')} · ${dateAr(s.decided_at)}</small></div>${s.decision_note ? `<p class="pre">${esc(s.decision_note)}</p>` : ''}${s.engineer_note ? `<p class="pre small"><b>الملاحظات الفنية:</b> ${esc(s.engineer_note)}</p>` : ''}</div>
      ${files.some(f => f.side === 'response') ? `<h3 class="sub-h">مرفقات الرد</h3><div>${fl('response')}</div>` : ''}` : ''}
    ${chain.length ? `<h3 class="sub-h">تسلسل التقديمات</h3><ul class="rlist">${chain.map(c => `<li><span class="ltr">${c.rev ? 'R' + c.rev : 'الأصل'}</span> — ${dateAr(c.submitted_on)} — ${c.status === 'decided' ? DECISION[c.decision] : 'قيد الإجراء'}</li>`).join('')}</ul>` : ''}
    <div class="btnrow end wrap mt12"><button class="btn" data-spdf>${ico('print')} النموذج PDF</button>${mine ? '<button class="btn danger" data-del>حذف الطلب</button><button class="btn" data-edit>تعديل وإضافة ملفات</button>' : ''}${canResub ? '<button class="btn primary" data-resub>إعادة التقديم</button>' : ''}<span class="sp"></span><button class="btn" data-x>إغلاق</button></div>`,
  { title: `${subNo(s)} — ${s.title}`, wide: true, onOpen: (w, close) => {
    $$('[data-file]', w).forEach(b => b.onclick = () => openFile(files.find(f => f.id === +b.dataset.file)));
    $('[data-spdf]', w).onclick = async () => (await import('./formpdf.js')).submittalPdf(s, p ? { ...p, contractor: ME?.name || '', engineer_name: p.engineer?.name || '', progress_actual: p.actual } : null, files, names || {});
    const re = () => dispatchEvent(new HashChangeEvent('hashchange'));
    const e = $('[data-edit]', w); if (e) e.onclick = () => { close(); subForm(p, s, null, re); };
    const r = $('[data-resub]', w); if (r) r.onclick = () => { close(); subForm(p, null, s, re); };
    const d = $('[data-del]', w); if (d) d.onclick = async () => { if (!await confirm('حذف طلب الاعتماد وملفاته؟', 'حذف', true)) return; try { const paths = files.filter(f => f.path).map(f => f.path); if (paths.length) { try { await sb.storage.from(BUCKET).remove(paths); } catch (x) { } } await q(sb.from('submittals').delete().eq('id', s.id)); toast('حُذف الطلب'); close(); re(); } catch (x) { err(x); } };
  } });
}

// نموذج طلب الاعتماد: جديد، أو تعديل (قبل المراجعة)، أو إعادة تقديم
async function subForm(p, s, parent, done) {
  const v = s || parent || { kind: 'material' };
  const lines = await q(sb.rpc('c_boq_lines', { p: p.id })).catch(() => []);
  const boqs = [...new Set(lines.map(l => l.boq))];
  const cur = v.boq_line_id ? String(v.boq_line_id) : (v.spec_title ? 'free' : '');
  const lbl = l => `${l.code ? l.code + ' — ' : ''}${l.title || ''}${l.variant ? ' (' + l.variant + ')' : ''}${l.qty ? ' × ' + Number(l.qty) + ' ' + (l.unit || '') : ''}${l.loc ? ' — ' + l.loc : ''}`;
  await modal(`<form id="f" class="pgrid">
    ${parent ? `<p class="wide alert info">إعادة تقديم <b class="ltr">${subNo(parent)}</b> — عالجوا ملاحظات القرار وأرفقوا الملفات المحدّثة.${parent.decision_note ? `<br><small>${esc(parent.decision_note)}</small>` : ''}</p>` : ''}
    ${field('نوع الطلب *', sel('kind', Object.entries(SUB_KIND), v.kind))}
    ${field('العنوان *', inp('title', v.title || '', 'required placeholder="مثال: عينة بلاط بورسلين 60×60 — المورد"'), 'wide')}
    <div class="fld wide"><span>البند في جدول الكميات</span><select name="line" id="lnSel"><option value="">— اختر البند —</option>${boqs.map(b => `<optgroup label="${esc(b)}">${lines.filter(l => l.boq === b).map(l => `<option value="${l.id}" ${cur === String(l.id) ? 'selected' : ''}>${esc(lbl(l).slice(0, 160))}</option>`).join('')}</optgroup>`).join('')}<option value="free" ${cur === 'free' ? 'selected' : ''}>بند غير مدرج — أكتب وصفه</option></select>${!lines.length ? '<small class="muted">لا يوجد جدول كميات معتمد مشارك لهذا المشروع — اكتب وصف البند.</small>' : ''}</div>
    <div class="wide" id="freeW">${field('وصف البند كما ورد في العقد', inp('free', !v.boq_line_id ? (v.spec_title || '') : ''))}</div>
    ${field('الوصف / المواصفة المقدمة', `<textarea name="description" rows="4" placeholder="الشركة المصنّعة، الموديل، بلد المنشأ، المطابقة للمواصفة…">${esc(s ? s.description || '' : '')}</textarea>`, 'wide')}
    <div class="fld wide"><span>الملفات (PDF، صور، مخططات، كتالوجات — حتى 10 ملفات، 50 م.ب للملف)</span><input type="file" name="files" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.dwg,.dxf,.zip"></div>
    <p class="wide muted small">${ico('shield')} يصل الطلب لمهندس المشروع للمراجعة، ومهلة الرد تُحسب تلقائياً من تاريخ التقديم.</p>
    <div class="btnrow end wide"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">${s ? 'حفظ التعديل' : parent ? 'إرسال إعادة التقديم' : 'إرسال الطلب'}</button></div></form>`,
  { title: s ? `تعديل ${subNo(s)}` : parent ? 'إعادة تقديم' : 'طلب اعتماد جديد — ' + p.name, wide: true, onOpen: (w, close) => {
    const ls = $('#lnSel', w), tog = () => { $('#freeW', w).hidden = ls.value !== 'free' && !!lines.length; }; ls.onchange = tog; tog();
    $('#f', w).onsubmit = async e => { e.preventDefault(); const f = formData(e.target), btn = e.target.querySelector('button.primary');
      const fl = [...e.target.querySelector('[name=files]').files]; if (fl.length > 10) return err('عشرة ملفات بحد أقصى');
      if (!s && !fl.length && !await confirm('لم ترفقوا أي ملف. إرسال الطلب بلا ملفات؟', 'إرسال')) return;
      btn.disabled = true; btn.textContent = 'جارٍ الإرسال…';
      try { const l = lines.find(x => String(x.id) === f.line);
        const row = { kind: f.kind, title: f.title.trim(), description: f.description.trim(), spec_source: l ? 'boq' : 'free', boq_line_id: l ? l.id : null, spec_ref: l ? (l.code || '') : '', spec_title: l ? (l.title || '') + (l.variant ? ' — ' + l.variant : '') : (f.free || '').trim() };
        let sid = s?.id;
        if (s) await q(sb.from('submittals').update(row).eq('id', s.id));
        else sid = (await q(sb.from('submittals').insert({ ...row, project_id: p.id, parent_id: parent?.id || null, created_by: session.user.id }).select('id').single())).id;
        for (let i = 0; i < fl.length; i++) { btn.textContent = `رفع الملفات ${i + 1}/${fl.length}…`; const u = await uploadOne(fl[i], `c/${p.id}/sub/${sid}`); await q(sb.from('submittal_files').insert({ submittal_id: sid, side: 'submitted', ...u, created_by: session.user.id })); }
        toast(s ? 'حُفظ التعديل' : 'أُرسل الطلب لمهندس المشروع'); close(); done(); }
      catch (er) { err(er); btn.disabled = false; btn.textContent = 'إعادة المحاولة'; } };
  } });
}

// ---------- المستندات والمخططات المشاركة
async function docsPage(t, p) {
  const ids = p ? [p.id] : PJ.map(x => x.id);
  const [docs, dwgs] = ids.length ? await Promise.all([q(sb.from('documents').select('*').in('project_id', ids).order('doc_date', { ascending: false })), q(sb.from('drawings').select('*').in('project_id', ids).order('discipline').order('dwg_no'))]) : [[], []];
  const revs = dwgs.length ? await q(sb.from('drawing_revisions').select('*').in('drawing_id', dwgs.map(d => d.id)).order('id', { ascending: false })) : [];
  const pn = id => PJ.find(x => x.id === id)?.name || '';
  const fb = (r, k) => r.path || r.link ? `<button class="btn sm" data-${k}="${r.id}">${ico('clip')} فتح</button>` : '<span class="muted">—</span>';
  t.innerHTML = `${p ? '' : '<div class="toolbar"><h1 class="pagetitle">المستندات والمخططات</h1></div>'}
    <div class="pcard"><h2 class="h2s">المستندات <span class="muted">(${docs.length})</span></h2>${docs.length ? `<table class="lst"><thead><tr><th>المستند</th>${p ? '' : '<th>المشروع</th>'}<th>النوع</th><th>الرقم</th><th>التاريخ</th><th></th></tr></thead><tbody>${docs.map(d => `<tr><td><b>${esc(d.title)}</b>${d.notes ? `<br><small class="muted">${esc(d.notes.slice(0, 90))}</small>` : ''}</td>${p ? '' : `<td>${esc(pn(d.project_id))}</td>`}<td>${esc(DOC_CAT[d.category] || '')}</td><td class="ltr">${esc(d.doc_no || '')}</td><td>${dateAr(d.doc_date)}</td><td>${fb(d, 'd')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">لم يُشارك معكم مستند بعد.</p>'}</div>
    <div class="pcard"><h2 class="h2s">المخططات <span class="muted">(${dwgs.length})</span></h2>${dwgs.length ? `<table class="lst"><thead><tr><th>رقم المخطط</th><th>العنوان</th>${p ? '' : '<th>المشروع</th>'}<th>التخصص</th><th>آخر مراجعة</th><th>الحالة</th><th></th></tr></thead><tbody>${dwgs.map(d => { const r = revs.find(x => x.drawing_id === d.id); return `<tr><td class="ltr"><b>${esc(d.dwg_no || '—')}</b></td><td>${esc(d.title)}</td>${p ? '' : `<td>${esc(pn(d.project_id))}</td>`}<td>${esc(DISC[d.discipline] || '')}</td><td class="ltr">${r ? esc(r.rev) : '—'}</td><td>${r ? dwgBadge(r.status) : ''}</td><td>${r ? fb(r, 'r') : ''}</td></tr>`; }).join('')}</tbody></table><p class="muted small">تُعرض آخر مراجعة لكل مخطط. اعتمدوا دائماً المراجعة المعتمدة الأحدث.</p>` : '<p class="muted">لم يُشارك معكم مخطط بعد.</p>'}</div>`;
  $$('[data-d]', t).forEach(b => b.onclick = () => openFile(docs.find(x => x.id === +b.dataset.d)));
  $$('[data-r]', t).forEach(b => b.onclick = () => openFile(revs.find(x => x.id === +b.dataset.r)));
}
