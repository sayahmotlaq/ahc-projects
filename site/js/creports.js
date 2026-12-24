// ===== تقارير المقاول اليومية والأسبوعية، ومقترحات تحديث الجدول الزمني — للمقاول (بوابته) وللمهندس (المراجعة والاعتماد) =====
import { sb, q, session, isAdmin, today } from './api.js';
import { $, $$, esc, ico, toast, err, modal, field, inp, sel, formData, confirm, dateAr } from './ui.js';
import { uploadOne, BUCKET } from './docs.js';

const KIND = { daily: 'تقرير يومي', weekly: 'تقرير أسبوعي' };
const RST = { submitted: ['بانتظار مراجعة المهندس', 'ovr'], accepted: ['معتمد', 'full'], returned: ['أُعيد للتعديل', 'bad'] };
const WEATHER = ['مشمس', 'حار جداً', 'غبار / رياح', 'غائم', 'ممطر'];
const TRADES = ['مهندس موقع', 'مشرف', 'نجار', 'حداد', 'بنّاء', 'مليّس', 'بلّاط', 'دهّان', 'كهربائي', 'سبّاك', 'فني تكييف', 'لحّام', 'عامل'];
const rstB = s => `<span class="badge ${RST[s]?.[1] || ''}">${RST[s]?.[0] || s}</span>`;
const men = r => (r.manpower || []).reduce((a, x) => a + (Number(x.n) || 0), 0);
const isMgr = p => isAdmin() || p.engineer_id === session.user.id;
const sec = (t, v) => v ? `<div class="cr-sec"><b>${t}</b><p class="pre">${esc(v)}</p></div>` : '';
async function photoUrls(list) { const ps = (list || []).map(x => x.path).filter(Boolean); if (!ps.length) return []; const { data } = await sb.storage.from(BUCKET).createSignedUrls(ps, 3600); return (data || []).map((d, i) => ({ url: d.signedUrl, name: list[i]?.file_name || '' })); }

// عرض التقرير (مشترك)
// طباعة التقرير بنموذج التجمع (المقاول والمهندس)
let CUR = null, LASTP = null;
document.addEventListener('click', async e => { const b = e.target.closest('[data-rpdf]'); if (!b || !CUR) return;
  try { const { r, company, ph } = CUR; let P = LASTP;
    if (!sb || !P) return; const isC = !!P.engineer && !P.engineer_id;
    if (!isC) { const full = await q(sb.from('projects').select('id,name,ref,type,stage,facility,facility_id,contractor,contract_value,start_date,end_date,revised_end_date,extra_days,progress_actual,engineer_name').eq('id', P.id).maybeSingle()); if (full) P = full; }
    const ids = [r.created_by, r.reviewed_by].filter(Boolean); const names = ids.length ? await q(sb.rpc('c_names', { ids })).catch(() => ({})) : {};
    let co = company || P.contractor || ''; if (!co && isC) { const me = await q(sb.rpc('c_me')).catch(() => null); co = me?.name || ''; }
    (await import('./formpdf.js')).creportPdf(r, P, co, ph, names || {}); } catch (x) { err(x); } });
async function reportView(r, company, actions = '') {
  const ph = await photoUrls(r.photos); CUR = { r, company, ph };
  return `<div class="kvs"><div class="kv"><span>النوع</span><b>${KIND[r.kind]}</b></div><div class="kv"><span>${r.kind === 'weekly' ? 'الفترة' : 'التاريخ'}</span><b>${r.kind === 'weekly' && r.period_from ? dateAr(r.period_from) + ' — ' : ''}${dateAr(r.report_date)}</b></div>${company ? `<div class="kv"><span>المقاول</span><b>${esc(company)}</b></div>` : ''}<div class="kv"><span>الحالة</span><b>${rstB(r.status)}</b></div>${r.weather ? `<div class="kv"><span>الطقس</span><b>${esc(r.weather)}</b></div>` : ''}${r.progress != null ? `<div class="kv"><span>تقدير المقاول للإنجاز</span><b>${Number(r.progress)}%</b></div>` : ''}</div>
    ${r.status === 'returned' && r.review_note ? `<div class="alert bad">${ico('alert')} ملاحظة المهندس: ${esc(r.review_note)}</div>` : r.status === 'accepted' && r.review_note ? `<div class="alert ok">${esc(r.review_note)}</div>` : ''}
    ${sec('الأعمال المنفذة', r.work_done)}
    ${(r.manpower || []).length ? `<div class="cr-sec"><b>العمالة في الموقع (${men(r)})</b><div class="cr-men">${r.manpower.map(x => `<span>${esc(x.t)} <em>${Number(x.n) || 0}</em></span>`).join('')}</div></div>` : ''}
    ${sec('المعدات', r.equipment)}${sec('المواد الموردة', r.materials)}${sec('الأعمال المخططة للفترة القادمة', r.next_plan)}${sec('المعوقات والملاحظات', r.issues)}${sec('السلامة والصحة المهنية', r.hse)}
    ${ph.length ? `<div class="cr-sec"><b>الصور (${ph.length})</b><div class="cr-ph">${ph.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener"><img src="${esc(x.url)}" alt="${esc(x.name)}" loading="lazy"></a>`).join('')}</div></div>` : ''}
    <div class="btnrow end wrap mt12">${actions}<span class="sp"></span><button class="btn" data-rpdf>${ico('print')} التقرير PDF</button><button class="btn" data-x>إغلاق</button></div>`;
}

// ================= المقاول: تقاريري
export async function cReportsPage(t, p, params, refresh) {
  LASTP = p;
  const rows = await q(sb.from('c_reports').select('*').eq('project_id', p.id).order('report_date', { ascending: false }).order('id', { ascending: false }));
  const due = p.report_freq === 'daily' ? 'يومياً' : p.report_freq === 'weekly' ? 'أسبوعياً' : '';
  t.innerHTML = `<div class="pcard"><div class="toolbar"><h2 class="h2s">تقارير الموقع</h2><span class="sp"></span>${p.stage === 'execution' || rows.length ? `<button class="btn primary" data-k="daily">${ico('plus')} تقرير يومي</button><button class="btn" data-k="weekly">${ico('plus')} تقرير أسبوعي</button>` : ''}</div>
    ${due ? `<p class="muted small">المطلوب من شركتكم في هذا المشروع: تقرير ${due}. يصل التقرير لمهندس المشروع فيعتمده أو يعيده بملاحظة.</p>` : ''}
    ${rows.length ? `<div class="cr-list">${rows.map(r => `<button class="cr-row" data-r="${r.id}"><div class="cr-d"><b>${dateAr(r.report_date)}</b><small>${KIND[r.kind]}</small></div><div class="cr-t">${esc((r.work_done || '').split('\n')[0].slice(0, 120))}<small>${men(r) ? `${men(r)} عامل` : ''}${(r.photos || []).length ? ` · ${(r.photos || []).length} صورة` : ''}</small></div>${rstB(r.status)}</button>`).join('')}</div>` : '<p class="muted">لا تقارير بعد.</p>'}</div>`;
  const re = async () => { await refresh?.(); dispatchEvent(new HashChangeEvent('hashchange')); };
  $$('[data-k]', t).forEach(b => b.onclick = () => reportForm(p, null, b.dataset.k, re));
  const open = async r => { const html = await reportView(r, null, ['submitted', 'returned'].includes(r.status) ? `${r.status === 'submitted' && r.created_by === session.user.id ? '<button class="btn danger" data-del>حذف</button>' : ''}<button class="btn primary" data-ed>${r.status === 'returned' ? 'تعديل وإعادة الإرسال' : 'تعديل'}</button>` : '');
    modal(html, { title: `${KIND[r.kind]} — ${dateAr(r.report_date)}`, wide: true, onOpen: (w, close) => {
      const e = $('[data-ed]', w); if (e) e.onclick = () => { close(); reportForm(p, r, r.kind, re); };
      const d = $('[data-del]', w); if (d) d.onclick = async () => { if (!await confirm('حذف التقرير وصوره؟', 'حذف', true)) return; try { const ps = (r.photos || []).map(x => x.path).filter(Boolean); if (ps.length) { try { await sb.storage.from(BUCKET).remove(ps); } catch (x) { } } await q(sb.from('c_reports').delete().eq('id', r.id)); toast('حُذف'); close(); re(); } catch (x) { err(x); } };
    } }); };
  $$('[data-r]', t).forEach(b => b.onclick = () => open(rows.find(x => x.id === +b.dataset.r)));
  const rid = +params?.get('r'); if (rid) { const r = rows.find(x => x.id === rid); if (r) open(r); }
  if (params?.get('new') === '1') { history.replaceState(null, '', `#/c/p/${p.id}/rep`); reportForm(p, null, p.report_freq === 'weekly' ? 'weekly' : 'daily', re); }
}

async function reportForm(p, r, kind, done) {
  const v = r || { kind, report_date: today(), manpower: [], weather: '' };
  const manRow = (x = {}) => `<div class="cr-mrow"><input list="crTrades" name="mt" value="${esc(x.t || '')}" placeholder="المهنة"><input name="mn" type="number" min="0" inputmode="numeric" value="${x.n ?? ''}" placeholder="العدد"><button type="button" class="btn sm ghost" data-rm>✕</button></div>`;
  await modal(`<form id="f" class="pgrid">
    ${r?.status === 'returned' && r.review_note ? `<p class="wide alert bad">ملاحظة المهندس: ${esc(r.review_note)}</p>` : ''}
    ${field('نوع التقرير', sel('kind', Object.entries(KIND), v.kind))}
    ${field('التاريخ', inp('report_date', v.report_date, `type="date" max="${today()}" required`))}
    ${field('الطقس', sel('weather', [['', '—'], ...WEATHER.map(w => [w, w])], v.weather || ''))}
    ${field('تقديركم لنسبة الإنجاز (%) — اختياري', inp('progress', v.progress ?? '', 'type="number" min="0" max="100" step="0.5" inputmode="decimal"'))}
    ${field('الأعمال المنفذة *', `<textarea name="work_done" rows="4" required placeholder="مثال: صب أعمدة الدور الأرضي محور A-C، تركيب مواسير الصرف في دورات المياه…">${esc(v.work_done || '')}</textarea>`, 'wide')}
    <div class="fld wide"><span>العمالة في الموقع</span><div id="mrows">${(v.manpower.length ? v.manpower : [{}]).map(manRow).join('')}</div><datalist id="crTrades">${TRADES.map(x => `<option value="${x}">`).join('')}</datalist><button type="button" class="btn sm" id="mAdd">＋ مهنة</button></div>
    ${field('المعدات في الموقع', inp('equipment', v.equipment || '', 'placeholder="رافعة، خلاطة، مضخة خرسانة…"'), 'wide')}
    ${field('المواد الموردة', inp('materials', v.materials || ''), 'wide')}
    ${field('الأعمال المخططة للفترة القادمة', `<textarea name="next_plan" rows="2">${esc(v.next_plan || '')}</textarea>`, 'wide')}
    ${field('المعوقات والملاحظات (تحتاج تدخل التجمع)', `<textarea name="issues" rows="2">${esc(v.issues || '')}</textarea>`, 'wide')}
    ${field('السلامة والصحة المهنية', inp('hse', v.hse || '', 'placeholder="لا حوادث — التزام بمعدات الوقاية…"'), 'wide')}
    <div class="fld wide"><span>صور من الموقع (حتى 12 صورة)${(v.photos || []).length ? ` — مرفق حالياً ${(v.photos || []).length}، والجديدة تُضاف إليها` : ''}</span><input type="file" name="photos" multiple accept="image/*" capture="environment"></div>
    <div class="btnrow end wide"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">${r ? 'حفظ وإرسال' : 'إرسال التقرير'}</button></div></form>`,
  { title: `${r ? 'تعديل' : ''} ${KIND[v.kind]} — ${p.name}`, wide: true, onOpen: (w, close) => {
    const mr = $('#mrows', w), bindRm = () => $$('[data-rm]', mr).forEach(b => b.onclick = () => { if ($$('.cr-mrow', mr).length > 1) b.parentElement.remove(); else $$('input', b.parentElement).forEach(i => i.value = ''); });
    bindRm(); $('#mAdd', w).onclick = () => { mr.insertAdjacentHTML('beforeend', manRow()); bindRm(); };
    $('#f', w).onsubmit = async e => { e.preventDefault(); const f = formData(e.target), btn = e.target.querySelector('button.primary');
      const files = [...e.target.querySelector('[name=photos]').files]; if (files.length + (v.photos || []).length > 12) return err('12 صورة بحد أقصى');
      const mt = $$('[name=mt]', w).map(i => i.value.trim()), mn = $$('[name=mn]', w).map(i => i.value);
      const manpower = mt.map((t, i) => ({ t, n: Number(mn[i]) || 0 })).filter(x => x.t && x.n);
      const row = { kind: f.kind, report_date: f.report_date, weather: f.weather, progress: f.progress !== '' ? Number(f.progress) : null, work_done: f.work_done.trim(), manpower, equipment: f.equipment.trim(), materials: f.materials.trim(), next_plan: f.next_plan.trim(), issues: f.issues.trim(), hse: f.hse.trim() };
      btn.disabled = true; btn.textContent = 'جارٍ الإرسال…';
      try { let id = r?.id;
        if (r) await q(sb.from('c_reports').update(row).eq('id', r.id)); else id = (await q(sb.from('c_reports').insert({ ...row, project_id: p.id, created_by: session.user.id }).select('id').single())).id;
        if (files.length) { const ph = [...(v.photos || [])]; for (let i = 0; i < files.length; i++) { btn.textContent = `رفع الصور ${i + 1}/${files.length}…`; ph.push(await uploadOne(files[i], `c/${p.id}/rep/${id}`)); } await q(sb.from('c_reports').update({ photos: ph }).eq('id', id)); }
        toast('أُرسل التقرير لمهندس المشروع'); close(); done(); }
      catch (er) { err(/one_per_day|duplicate/i.test(er.message || '') ? 'يوجد تقرير من هذا النوع لنفس التاريخ — افتحه من القائمة وعدّله' : er); btn.disabled = false; btn.textContent = 'إعادة المحاولة'; } };
  } });
}

// ================= المقاول: الجدول الزمني واقتراح التحديث
export async function cSchedPage(t, p) {
  const [items, props] = await Promise.all([q(sb.from('schedule_items').select('*').eq('project_id', p.id).order('sort').order('id')), q(sb.from('c_sched_updates').select('*').eq('project_id', p.id).order('id', { ascending: false }).limit(12))]);
  const pk = items.filter(i => i.kind === 'package'), ms = items.filter(i => i.kind === 'milestone'), open = props.find(x => x.status === 'submitted' && (x.kind || 'progress') === 'progress'), openPlan = props.find(x => x.status === 'submitted' && x.kind === 'plan');
  if (!items.length) { t.innerHTML = `<div class="pcard"><div class="cempty"><i>${ico('calendar')}</i><div><b>لم يُعدّ الجدول الزمني للمشروع بعد</b><p>يُعدّه مهندس المشروع من البرنامج الزمني المعتمد، وبعدها تقترحون تحديث الإنجاز من هنا.</p></div></div></div>`; return; }
  const tw = pk.reduce((a, x) => a + Number(x.weight || 0), 0) || 1, act = Math.round(pk.reduce((a, x) => a + Number(x.weight || 0) * Number(x.pct || 0) / 100, 0) / tw * 1000) / 10;
  const prop = id => open?.items?.find(x => +x.id === id);
  t.innerHTML = `${open ? `<div class="alert info">${ico('clock')} مقترحكم بتاريخ ${dateAr(open.as_of)} بانتظار اعتماد مهندس المشروع. <button class="btn sm" id="sEd">تعديل المقترح</button> <button class="btn sm ghost" id="sDel">سحبه</button></div>` : ''}
    ${openPlan ? `<div class="alert warn">${ico('calendar')} طلب تعديل الخطة (${esc(openPlan.reason.slice(0, 70))}) بانتظار اعتماد مهندس المشروع. <button class="btn sm" id="pEd">تعديل الطلب</button> <button class="btn sm ghost" id="pDel">سحبه</button></div>` : ''}
    <div class="pcard"><div class="toolbar"><h2 class="h2s">حزم الأعمال <span class="muted">· الإنجاز المعتمد ${act}%</span></h2><span class="sp"></span>${!openPlan ? `<button class="btn" id="pNew" title="تواريخ مخططة جديدة مع السبب — يعتمدها مهندس المشروع">${ico('calendar')} طلب تعديل الخطة</button>` : ''}${!open && p.stage === 'execution' ? `<button class="btn primary" id="sNew">${ico('edit')} اقتراح تحديث الإنجاز</button>` : ''}</div>
      <table class="lst"><thead><tr><th>الحزمة</th><th class="c">الوزن</th><th>المخطط</th><th>الفعلي</th><th>الإنجاز المعتمد</th>${open ? '<th>المقترح</th>' : ''}</tr></thead><tbody>${pk.map(i => { const pr = prop(i.id); return `<tr><td><b>${esc(i.name)}</b></td><td class="c">${Number(i.weight || 0)}%</td><td class="small">${dateAr(i.planned_start)} — ${dateAr(i.planned_end)}</td><td class="small">${i.actual_start ? dateAr(i.actual_start) : '—'}${i.actual_end ? ' — ' + dateAr(i.actual_end) : ''}</td><td><div class="cpc-pr"><div class="bar2"><i style="width:${Number(i.pct || 0)}%"></i></div><span><b>${Number(i.pct || 0)}%</b></span></div></td>${open ? `<td>${pr ? `<b class="${Number(pr.pct) !== Number(i.pct) ? 'skytx' : ''}">${Number(pr.pct)}%</b>` : '—'}</td>` : ''}</tr>`; }).join('')}</tbody></table></div>
    ${ms.length ? `<div class="pcard"><h2 class="h2s">المعالم</h2><ul class="cr-ms">${ms.map(m => `<li class="${m.actual_end ? 'done' : m.planned_end && m.planned_end < today() ? 'late' : ''}"><i></i><b>${esc(m.name)}</b><small>مخطط ${dateAr(m.planned_end)}${m.actual_end ? ' · تحقق ' + dateAr(m.actual_end) : ''}</small></li>`).join('')}</ul></div>` : ''}
    ${props.filter(x => x.status !== 'submitted').length ? `<div class="pcard"><h2 class="h2s">مقترحات سابقة</h2><ul class="cp-rec">${props.filter(x => x.status !== 'submitted').map(x => `<li>${x.kind === 'plan' ? 'تعديل الخطة · ' : ''}${dateAr(x.as_of)} <span class="badge ${x.status === 'approved' ? 'full' : 'bad'}">${x.status === 'approved' ? 'اعتُمد' : 'لم يُعتمد'}</span>${x.review_note ? `<small class="muted">${esc(x.review_note)}</small>` : ''}</li>`).join('')}</ul></div>` : ''}`;
  const re = () => dispatchEvent(new HashChangeEvent('hashchange'));
  const n = $('#sNew', t); if (n) n.onclick = () => schedForm(p, items, null, re);
  const e = $('#sEd', t); if (e) e.onclick = () => schedForm(p, items, open, re);
  const d = $('#sDel', t); if (d) d.onclick = async () => { if (!await confirm('سحب المقترح؟', 'سحب', true)) return; try { await q(sb.from('c_sched_updates').delete().eq('id', open.id)); re(); } catch (x) { err(x); } };
  const pn = $('#pNew', t); if (pn) pn.onclick = () => planForm(p, items, null, re);
  const pe = $('#pEd', t); if (pe) pe.onclick = () => planForm(p, items, openPlan, re);
  const pd = $('#pDel', t); if (pd) pd.onclick = async () => { if (!await confirm('سحب طلب تعديل الخطة؟', 'سحب', true)) return; try { await q(sb.from('c_sched_updates').delete().eq('id', openPlan.id)); re(); } catch (x) { err(x); } };
}
// طلب تعديل الخطة: تواريخ مخططة جديدة للحزم والمعالم مع السبب
const PLAN_WHY = ['تأخر اعتماد المواد أو المخططات', 'أعمال إضافية أو أمر تغيير', 'ظروف الموقع أو التشغيل في المنشأة', 'تأخر تسليم الموقع أو العوائق', 'إعادة ترتيب تسلسل الأعمال', 'أخرى'];
async function planForm(p, items, open, done) {
  const cur = id => open?.items?.find(x => +x.id === id) || {};
  const [why0, ...rest] = (open?.reason || '').split(' — ');
  await modal(`<form id="f"><p class="muted small">اكتبوا التواريخ المخططة الجديدة للبنود التي تتغير فقط، واذكروا السبب. تبقى الخطة المعتمدة كما هي حتى يعتمد مهندس المشروع الطلب؛ وإن تجاوزت الخطة تاريخ انتهاء العقد فيلزم طلب تمديد.</p>
    <div class="cr-pl">${items.map(i => { const c = cur(i.id), ms = i.kind === 'milestone';
      return `<div class="cr-plr" data-id="${i.id}" data-ps="${i.planned_start || ''}" data-pe="${i.planned_end || ''}"><div class="cr-pln"><b>${esc(i.name)}</b>${ms ? ` <small class="muted">${ico('flag')} معلم</small>` : ''}<small class="muted">المعتمد: ${ms ? '' : dateAr(i.planned_start) + ' — '}${dateAr(i.planned_end)}</small></div>${ms ? '<span></span>' : `<label>بداية جديدة<input type="date" name="ps" value="${c.planned_start || i.planned_start || ''}"></label>`}<label>${ms ? 'تاريخ جديد' : 'نهاية جديدة'}<input type="date" name="pe" value="${c.planned_end || i.planned_end || ''}"></label></div>`; }).join('')}</div>
    <div class="pgrid mt8">${field('السبب *', sel('why', ['', ...PLAN_WHY], why0 || ''))}${field('التفاصيل *', `<textarea name="det" rows="2" placeholder="مثال: تأخر اعتماد عينة البلاط 3 أسابيع (الطلب SUB-004)">${esc(rest.join(' — '))}</textarea>`, 'wide')}</div>
    <div class="btnrow end"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">${open ? 'حفظ الطلب' : 'إرسال الطلب للمهندس'}</button></div></form>`,
  { title: 'طلب تعديل الخطة الزمنية', wide: true, onOpen: (w, close) => { $('#f', w).onsubmit = async e => { e.preventDefault(); const f = e.target;
    const L = $$('.cr-plr', w).map(tr => { const ps = tr.querySelector('[name=ps]')?.value || '', pe = tr.querySelector('[name=pe]').value || ''; const o = { id: +tr.dataset.id }; if (ps && ps !== tr.dataset.ps) o.planned_start = ps; if (pe && pe !== tr.dataset.pe) o.planned_end = pe; return o; }).filter(o => o.planned_start || o.planned_end);
    if (!L.length) return toast('لم يتغير أي تاريخ', 'bad'); if (!f.why.value || f.det.value.trim().length < 6) return toast('اختر السبب واكتب التفاصيل', 'bad');
    const row = { project_id: p.id, kind: 'plan', items: L, reason: f.why.value + ' — ' + f.det.value.trim(), as_of: today() };
    try { if (open) await q(sb.from('c_sched_updates').update(row).eq('id', open.id)); else await q(sb.from('c_sched_updates').insert({ ...row, created_by: session.user.id })); toast('أُرسل طلب تعديل الخطة لمهندس المشروع'); close(); done(); } catch (x) { err(x); } }; } });
}
async function schedForm(p, items, open, done) {
  const cur = id => open?.items?.find(x => +x.id === id) || {};
  await modal(`<form id="f"><p class="muted small">اكتبوا نسبة إنجاز كل حزمة حتى تاريخ التحديث، وتاريخ بدئها وانتهائها الفعلي. لا تتغير الأرقام المعتمدة إلا بعد اعتماد مهندس المشروع.</p>
    <div class="pgrid">${field('حتى تاريخ', inp('as_of', open?.as_of || today(), `type="date" max="${today()}"`))}</div>
    <div class="cr-sf">${items.map(i => { const c = cur(i.id); return i.kind === 'package' ? `<div class="cr-si" data-id="${i.id}"><b>${esc(i.name)} <small class="muted">· الوزن ${Number(i.weight || 0)}% · المعتمد ${Number(i.pct || 0)}%</small></b>
      <label><span>الإنجاز %</span><input type="number" name="pct" min="0" max="100" step="1" inputmode="numeric" value="${c.pct ?? Number(i.pct || 0)}"></label>
      <label><span>بدأت فعلياً</span><input type="date" name="as" value="${c.actual_start || i.actual_start || ''}"></label>
      <label><span>انتهت فعلياً</span><input type="date" name="ae" value="${c.actual_end || i.actual_end || ''}"></label></div>`
      : `<div class="cr-si ms" data-id="${i.id}"><b>${ico('flag')} ${esc(i.name)} <small class="muted">· مخطط ${dateAr(i.planned_end)}</small></b><label><span>تحقق في</span><input type="date" name="ae" value="${c.actual_end || i.actual_end || ''}"></label></div>`; }).join('')}</div>
    ${field('ملاحظة على التحديث', `<textarea name="note" rows="2">${esc(open?.note || '')}</textarea>`)}
    <div class="btnrow end"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">${open ? 'حفظ المقترح' : 'إرسال المقترح للمهندس'}</button></div></form>`,
  { title: 'اقتراح تحديث الإنجاز — ' + p.name, wide: true, onOpen: (w, close) => {
    $('#f', w).onsubmit = async e => { e.preventDefault(); const f = formData(e.target), btn = e.target.querySelector('button.primary');
      const its = $$('.cr-si', w).map(el => { const it = items.find(x => x.id === +el.dataset.id), pct = el.querySelector('[name=pct]'), as = el.querySelector('[name=as]'), ae = el.querySelector('[name=ae]');
        const o = { id: it.id }; if (pct) o.pct = Math.max(0, Math.min(100, Number(pct.value) || 0)); else o.pct = ae.value ? 100 : 0; if (as?.value) o.actual_start = as.value; if (ae) o.actual_end = ae.value || ''; return o; })
        .filter(o => { const it = items.find(x => x.id === o.id); return it.kind === 'package' ? (o.pct !== Number(it.pct || 0) || (o.actual_start || '') !== (it.actual_start || '') || (o.actual_end || '') !== (it.actual_end || '')) : (o.actual_end || '') !== (it.actual_end || ''); });
      if (!its.length) return err('لم تغيّروا شيئاً عن الأرقام المعتمدة');
      btn.disabled = true;
      try { const row = { as_of: f.as_of || today(), items: its, note: f.note.trim() };
        if (open) await q(sb.from('c_sched_updates').update(row).eq('id', open.id)); else await q(sb.from('c_sched_updates').insert({ ...row, project_id: p.id, kind: 'progress', created_by: session.user.id }));
        toast('أُرسل المقترح لمهندس المشروع'); close(); done(); } catch (er) { err(er); btn.disabled = false; } };
  } });
}

// ================= المهندس: تقارير المقاول في المشروع
export async function projectCReports(t, p, params) {
  LASTP = p;
  const [rows, team] = await Promise.all([q(sb.from('c_reports').select('*').eq('project_id', p.id).order('report_date', { ascending: false }).order('id', { ascending: false })), q(sb.rpc('c_project_team', { p: p.id }))]);
  const cn = id => team.find(c => c.id === id)?.name || '';
  const mgr = isMgr(p), pend = rows.filter(r => r.status === 'submitted');
  const m30 = rows.filter(r => r.report_date >= new Date(Date.now() - 30 * 864e5).toLocaleDateString('sv-SE'));
  const avgMen = m30.length ? Math.round(m30.reduce((a, r) => a + men(r), 0) / m30.length) : 0;
  let flt = pend.length ? 'pend' : '';
  const draw = () => { const L = rows.filter(r => !flt || r.status === 'submitted');
    $('#crl', t).innerHTML = L.length ? `<div class="cr-list">${L.map(r => `<button class="cr-row" data-r="${r.id}"><div class="cr-d"><b>${dateAr(r.report_date)}</b><small>${KIND[r.kind]}</small></div><div class="cr-t">${esc((r.work_done || '').split('\n')[0].slice(0, 140))}<small>${esc(cn(r.contractor_id))}${men(r) ? ` · ${men(r)} عامل` : ''}${(r.photos || []).length ? ` · ${(r.photos || []).length} صورة` : ''}${r.issues ? ' · <b class="bad">معوقات</b>' : ''}</small></div>${rstB(r.status)}</button>`).join('')}</div>` : `<p class="muted">${rows.length ? 'لا تقارير بانتظار المراجعة.' : 'لم يرفع المقاول تقارير بعد. التقارير تصل من «بوابة المقاولين» — ادعُ المقاول من «الملخص ← المقاول وبوابته».'}</p>`;
    $$('[data-r]', t).forEach(b => b.onclick = () => openR(rows.find(x => x.id === +b.dataset.r)));
    $$('[data-f]', t).forEach(b => b.classList.toggle('on', b.dataset.f === flt)); };
  t.innerHTML = `<div class="pcard"><div class="toolbar"><h2><span class="ic"></span>تقارير المقاول</h2><span class="sp"></span><a class="btn sm" href="#/project/${p.id}/contractor">${ico('building')} المقاول وبوابته</a></div>
    <div class="cstats"><a><b>${pend.length}</b><span>بانتظار مراجعتك</span></a><a><b>${m30.length}</b><span>تقرير آخر 30 يوماً</span></a><a><b>${avgMen || '—'}</b><span>متوسط العمالة اليومية</span></a></div>
    <div class="seg2"><button data-f="pend">بانتظار المراجعة <em>${pend.length}</em></button><button data-f="">الكل <em>${rows.length}</em></button></div><div id="crl"></div></div>`;
  $$('[data-f]', t).forEach(b => b.onclick = () => { flt = b.dataset.f; draw(); }); draw();
  async function openR(r) {
    const html = await reportView(r, cn(r.contractor_id), mgr && r.status !== 'accepted' ? `<button class="btn" data-ret>${ico('alert')} إعادة للتعديل</button><button class="btn primary" data-acc>${ico('check')} اعتماد التقرير</button>` : '');
    modal(html, { title: `${KIND[r.kind]} — ${dateAr(r.report_date)}`, wide: true, onOpen: (w, close) => {
      const set = async (status, note) => { try { await q(sb.from('c_reports').update({ status, review_note: note || '' }).eq('id', r.id)); toast(status === 'accepted' ? 'اعتُمد التقرير' : 'أُعيد للمقاول'); close(); projectCReports(t, p); } catch (x) { err(x); } };
      const a = $('[data-acc]', w); if (a) a.onclick = () => set('accepted', '');
      const b = $('[data-ret]', w); if (b) b.onclick = async () => { const note = prompt('ملاحظتك للمقاول (ما المطلوب تعديله؟)'); if (note && note.trim()) set('returned', note.trim()); };
    } });
  }
  const rid = +params?.get('r'); if (rid) { const r = rows.find(x => x.id === rid); if (r) openR(r); }
}

// ================= المهندس: شريط مقترح المقاول أعلى الجدول الزمني
export async function schedBanner(t, p) {
  const { data } = await sb.from('c_sched_updates').select('*').eq('project_id', p.id).eq('status', 'submitted').limit(2);
  const items = await q(sb.from('schedule_items').select('*').eq('project_id', p.id).order('sort').order('id'));
  const mgr = isMgr(p);
  const pl = (data || []).find(x => x.kind === 'plan'); if (pl) planBanner(t, p, pl, items, mgr);
  const u = (data || []).find(x => (x.kind || 'progress') === 'progress'); if (!u) return;
  t.insertAdjacentHTML('afterbegin', `<div class="alert info cr-ban">${ico('building')} <span>مقترح تحديث الإنجاز من المقاول حتى ${dateAr(u.as_of)} — ${u.items.length} بند${u.note ? ` · «${esc(u.note.slice(0, 80))}»` : ''}</span>${mgr ? '<button class="btn sm primary" id="crRev">مراجعة واعتماد</button>' : '<small class="muted">بانتظار اعتماد مهندس المشروع</small>'}</div>`);
  const b = $('#crRev', t); if (!b) return;
  b.onclick = () => modal(`<form id="f"><p class="muted small">القيم المقترحة قابلة للتعديل قبل الاعتماد. الاعتماد يحدّث الجدول ونسبة المشروع (إن كان مصدرها الجدول).</p>
    <table class="lst"><thead><tr><th>البند</th><th>المعتمد الآن</th><th>المقترح</th><th>بدأ</th><th>انتهى</th></tr></thead><tbody>${u.items.map(x => { const i = items.find(s => s.id === +x.id); if (!i) return ''; return `<tr data-id="${i.id}"><td><b>${esc(i.name)}</b>${i.kind === 'milestone' ? ' <small class="muted">(معلم)</small>' : ''}</td><td>${i.kind === 'package' ? Number(i.pct || 0) + '%' : (i.actual_end ? dateAr(i.actual_end) : '—')}</td><td>${i.kind === 'package' ? `<input type="number" name="pct" min="0" max="100" value="${Number(x.pct)}" style="width:80px">%` : ''}</td><td>${i.kind === 'package' ? `<input type="date" name="as" value="${x.actual_start || i.actual_start || ''}">` : ''}</td><td><input type="date" name="ae" value="${x.actual_end ?? i.actual_end ?? ''}"></td></tr>`; }).join('')}</tbody></table>
    ${field('ملاحظتك للمقاول', '<textarea name="note" rows="2"></textarea>')}
    <div class="btnrow end"><button type="button" class="btn danger" data-rej>عدم الاعتماد</button><span class="sp"></span><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">اعتماد التحديث</button></div></form>`,
  { title: 'مقترح تحديث الإنجاز من المقاول', wide: true, onOpen: (w, close) => {
    const vals = () => $$('tr[data-id]', w).map(tr => { const o = { id: +tr.dataset.id }; const pc = tr.querySelector('[name=pct]'), as = tr.querySelector('[name=as]'), ae = tr.querySelector('[name=ae]'); if (pc) o.pct = Number(pc.value) || 0; else o.pct = ae.value ? 100 : 0; if (as?.value) o.actual_start = as.value; o.actual_end = ae.value || ''; return o; });
    const go = async ok => { const note = w.querySelector('[name=note]').value.trim(); if (!ok && !note) return err('اكتب سبب عدم الاعتماد للمقاول');
      try { const r = await q(sb.rpc('c_sched_review', { p_id: u.id, p_approve: ok, p_note: note, p_items: ok ? vals() : null })); toast(ok ? `اعتُمد — حُدّث ${r.applied} بند` : 'أُبلغ المقاول بعدم الاعتماد'); close(); dispatchEvent(new HashChangeEvent('hashchange')); } catch (x) { err(x); } };
    $('#f', w).onsubmit = e => { e.preventDefault(); go(true); }; $('[data-rej]', w).onclick = () => go(false);
  } });
}

// مراجعة طلب تعديل الخطة (للمهندس): القديم مقابل المقترح، قابل للتعديل، ثم تنبيه إن تجاوزت الخطة تاريخ انتهاء العقد
function planBanner(t, p, u, items, mgr) {
  t.insertAdjacentHTML('afterbegin', `<div class="alert warn cr-ban">${ico('calendar')} <span>طلب تعديل الخطة الزمنية من المقاول — ${u.items.length} بند · السبب: ${esc(u.reason.slice(0, 90))}</span>${mgr ? '<button class="btn sm primary" id="crPl">مراجعة الطلب</button>' : '<small class="muted">بانتظار اعتماد مهندس المشروع</small>'}</div>`);
  const b = $('#crPl', t); if (!b) return;
  b.onclick = () => modal(`<form id="f"><div class="alert small">${ico('alert')} السبب: ${esc(u.reason)}</div>
    <div class="cr-pl">${u.items.map(x => { const i = items.find(s => s.id === +x.id); if (!i) return ''; const ms = i.kind === 'milestone', dd = x.planned_end && i.planned_end ? Math.round((new Date(x.planned_end) - new Date(i.planned_end)) / 864e5) : 0;
      return `<div class="cr-plr" data-id="${i.id}"><div class="cr-pln"><b>${esc(i.name)}</b>${ms ? ` <small class="muted">${ico('flag')} معلم</small>` : ''}<small class="muted">المعتمد: ${ms ? '' : dateAr(i.planned_start) + ' — '}${dateAr(i.planned_end)}${dd ? ` · <span class="${dd > 0 ? 'cr-pl-late' : 'cr-pl-early'}">${dd > 0 ? 'تأخير ' + dd : 'تقديم ' + -dd} يوم</span>` : ''}</small></div>${ms ? '<span></span>' : `<label>البداية المقترحة<input type="date" name="ps" value="${x.planned_start || i.planned_start || ''}"></label>`}<label>${ms ? 'التاريخ المقترح' : 'النهاية المقترحة'}<input type="date" name="pe" value="${x.planned_end || i.planned_end || ''}"></label></div>`; }).join('')}</div>
    ${field('ملاحظتك للمقاول', '<textarea name="note" rows="2"></textarea>')}
    <div class="btnrow end"><button type="button" class="btn danger" data-rej>عدم الاعتماد</button><span class="sp"></span><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">اعتماد الخطة المعدّلة</button></div></form>`,
  { title: 'طلب تعديل الخطة الزمنية', wide: true, onOpen: (w, close) => {
    const vals = () => $$('.cr-plr', w).map(tr => ({ id: +tr.dataset.id, planned_start: tr.querySelector('[name=ps]')?.value || '', planned_end: tr.querySelector('[name=pe]').value || '' }));
    const go = async ok => { const note = w.querySelector('[name=note]').value.trim(); if (!ok && !note) return err('اكتب سبب عدم الاعتماد للمقاول');
      try { const r = await q(sb.rpc('c_sched_review', { p_id: u.id, p_approve: ok, p_note: note, p_items: ok ? vals() : null })); close();
        if (ok && r.beyond) await modal(`<p>اعتُمدت الخطة المعدّلة، وتنتهي الآن في <b>${dateAr(r.plan_end)}</b> بعد تاريخ انتهاء العقد <b>${dateAr(r.contract_end)}</b>.</p><p class="muted small">لا يتغير تاريخ انتهاء العقد إلا بتمديد معتمد — سجّله من «أوامر التغيير والتمديدات».</p><div class="btnrow end"><button class="btn" data-x>لاحقاً</button><a class="btn primary" href="#/project/${p.id}/changes" data-x>تسجيل تمديد</a></div>`, { title: 'الخطة تتجاوز مدة العقد' });
        else toast(ok ? `اعتُمد — عُدّل ${r.applied} بند` : 'أُبلغ المقاول بعدم الاعتماد');
        dispatchEvent(new HashChangeEvent('hashchange')); } catch (x) { err(x); } };
    $('#f', w).onsubmit = e => { e.preventDefault(); go(true); }; $('[data-rej]', w).onclick = () => go(false);
  } });
}
