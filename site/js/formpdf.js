// ===== النماذج الرسمية PDF بهوية التجمع (المحاضر، اعتماد المواد، تقارير المقاول): كليشة موحدة، بطاقة المشروع، أقسام مرقمة، توقيعات =====
import { esc, dateAr, money } from './ui.js';
import { stageOf } from './api.js';

const days = (a, b) => a && b ? Math.round((new Date(b) - new Date(a)) / 864e5) : null;
export const hijri = d => { try { return new Date(d).toLocaleDateString('ar-SA-u-ca-islamic-umalqura-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }); } catch (e) { return ''; } };
// بيانات المشروع للبطاقة (تقبل صف المشروع أو ما تعيده بوابة المقاول)
export function projectRows(p) {
  if (!p) return [];
  const end = p.revised_end_date || p.end_date, d = days(p.start_date, end);
  return [['اسم المشروع', p.name, 'w'], ['رقم المشروع', p.ref], ['المنشأة', p._fac || p.facility], ['نوع المشروع', p.type], ['المرحلة', p.stage ? stageOf(p.stage).ar : ''],
    ['المقاول', p.contractor || p._contractor], ['قيمة العقد', +p.contract_value ? money(p.contract_value) + ' ر.س (قبل الضريبة)' : ''], ['تاريخ المباشرة', p.start_date ? dateAr(p.start_date) : ''],
    [p.revised_end_date ? 'تاريخ الانتهاء (المعدّل)' : 'تاريخ الانتهاء التعاقدي', end ? dateAr(end) : ''], ['مدة التنفيذ', d ? `${d} يوماً${p.extra_days ? ` (منها ${p.extra_days} تمديد)` : ''}` : ''],
    ['نسبة الإنجاز الفعلي', (p.progress_actual ?? p.actual) != null && p.stage === 'execution' ? Math.round(p.progress_actual ?? p.actual) + '٪' : ''], ['مهندس المشروع', p._eng || p.engineer_name || p.engineer?.name]]
    .filter(r => r[2] === 'w' || String(r[1] ?? '').trim());
}
// جدول «عنوان | قيمة» بزوجين في السطر (والصف العريض بخانة كاملة) — القيم HTML جاهزة
export function kv(rows) {
  const out = []; let buf = [];
  rows.forEach(r => { if (r[2] === 'w') { if (buf.length) { out.push(buf); buf = []; } out.push([r]); } else { buf.push(r); if (buf.length === 2) { out.push(buf); buf = []; } } });
  if (buf.length) out.push(buf);
  return `<table class="kv">${out.map(row => `<tr>${row.length === 1 ? `<th>${row[0][0]}</th><td colspan="3">${row[0][1] || '—'}</td>` : row.map(([l, v]) => `<th>${l}</th><td>${v || '—'}</td>`).join('') + (row.length === 1 ? '<th></th><td></td>' : '')}</tr>`).join('')}</table>`;
}
export const box = v => v ? '☑' : '☐';
// يبني المستند ويفتحه: sections = [[عنوان، HTML]]، signs = [[الصفة، الاسم]]
export async function openForm({ title, code, gov = '', refNo = '', date, final = false, status = '', subtitle = '', project = null, sections = [], close = '', signs = [], issueKind = 'frm', issueRef = '' }) {
  const { prepDoc, openDoc } = await import('./pdfdoc.js'); const win = prepDoc(); if (!win) return;
  const { issueDoc } = await import('./docctl.js'); const vcode = await issueDoc({ kind: issueKind, ref: issueRef, title: title + (project?.name ? ' — ' + project.name : '') });
  let n = 0; const H = t => `<h2><span>${++n}</span>${t}</h2>`;
  const all = [...(project ? [['بيانات المشروع', kv(projectRows(project).map(([l, v, w]) => [l, esc(v || ''), w]))]] : []), ...sections.filter(s => s && s[1])];
  const body = `${final ? '' : '<div class="wm">مسودة</div>'}
    <header class="hd"><div class="hd-org"><img src="%%LOGO%%" alt=""><div><b>تجمع الأحساء الصحي</b><span>إدارة الخدمات الفنية — قسم المشاريع</span></div></div>
      <div class="hd-code"><b dir="ltr">${esc(code)}</b><span dir="ltr">Rev. 1.0${gov ? ' · ' + esc(gov) : ''}</span></div></header>
    <div class="hd-t"><h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>
    <div class="hd-m"><div><small>الرقم المرجعي</small><b dir="ltr">${esc(refNo || '—')}</b></div><div><small>التاريخ</small><b>${date ? dateAr(date) : '—'}</b></div><div><small>الموافق</small><b>${date ? hijri(date) : '—'}</b></div><div class="${final ? 'ok' : 'dr'}"><small>الحالة</small><b>${esc(status || (final ? 'معتمد' : 'مسودة'))}</b></div></div>
    ${all.map(([t, h]) => `<section class="sc">${H(t)}${h}</section>`).join('')}
    ${close ? `<p class="cl">${close}</p>` : ''}
    ${signs.length ? `<section class="sc sgw">${H('التوقيعات')}<table class="sg"><thead><tr><th class="c">م</th><th>الصفة</th><th>الاسم</th><th>التوقيع</th><th>التاريخ</th></tr></thead><tbody>${signs.map((s, i) => `<tr><td class="c">${i + 1}</td><td>${esc(s[0] || '')}</td><td><b>${esc(s[1] || '')}</b></td><td></td><td></td></tr>`).join('')}</tbody></table></section>` : ''}`;
  openDoc({ win, title: title + (refNo ? ' ' + refNo : ''), body, docCode: vcode, footC: `${code} · ${refNo || 'مسودة'}`, css: FORM_CSS });
}
const FORM_CSS = `
  .wm{position:fixed;top:50%;left:50%;width:120mm;text-align:center;font-size:90pt;font-weight:800;color:rgba(192,57,43,.055);transform:translate(-50%,-50%) rotate(-30deg);z-index:0;pointer-events:none;white-space:nowrap}
  .hd{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-bottom:9px;border-bottom:2px solid #153E5C}
  .hd-org{display:flex;align-items:center;gap:10px}.hd-org img{height:46px}.hd-org div{display:flex;flex-direction:column;line-height:1.45}.hd-org b{font-size:11.5pt;color:#153E5C}.hd-org span{font-size:8.5pt;color:#5B6B7A}
  .hd-code{display:flex;flex-direction:column;align-items:flex-end;line-height:1.5}.hd-code b{font-size:9pt;color:#153E5C;letter-spacing:.3px}.hd-code span{font-size:7.5pt;color:#8795A3}
  .hd-t{text-align:center;padding:12px 0 8px}.hd-t h1{display:inline-block;margin:0;font-size:19pt;color:#153E5C;padding-bottom:5px;border-bottom:3px solid #27A8DF;line-height:1.35}.hd-t p{margin:6px 0 0;color:#5B6B7A;font-size:9.5pt}
  .hd-m{display:grid;grid-template-columns:1.25fr 1fr 1fr .8fr;border:1px solid #DCE5EC;border-radius:6px;overflow:hidden;margin-bottom:6px}
  .hd-m div{padding:5px 10px;background:#F6F9FB;border-left:1px solid #DCE5EC}.hd-m div:last-child{border-left:0}.hd-m small{display:block;font-size:7.5pt;color:#8795A3}.hd-m b{font-size:9.5pt;color:#153E5C}
  .hd-m .ok b{color:#0F7B5F}.hd-m .dr b{color:#B5651D}
  .sc{position:relative;z-index:1}
  h2{display:flex;align-items:center;gap:7px;font-size:10.5pt;color:#153E5C;margin:13px 0 5px;padding-bottom:4px;border-bottom:1px solid #DCE5EC;break-after:avoid}
  h2 span{background:#153E5C;color:#fff;border-radius:50%;width:18px;height:18px;display:inline-grid;place-items:center;font-size:8pt}
  table.kv,table.ck,table.tb,table.sg{width:100%;border-collapse:collapse;font-size:9.5pt}
  table.kv{table-layout:fixed}table.kv th{background:#F1F6FA;color:#153E5C;text-align:right;font-weight:700;width:19%;padding:5px 8px;border:1px solid #DCE5EC;font-size:8.5pt;line-height:1.4}table.kv td{padding:5px 8px;border:1px solid #DCE5EC;width:31%}
  table.ck th,table.tb th,table.sg th{background:#153E5C;color:#fff;padding:5px 6px;text-align:right;border:1px solid #153E5C;font-size:8.5pt;font-weight:700}
  table.ck td,table.tb td,table.sg td{border:1px solid #DCE5EC;padding:5px 6px;vertical-align:top}
  td.c,th.c{text-align:center!important;width:28px}table.ck td.bx,table.ck th.bx{width:60px;text-align:center!important;white-space:nowrap}table.ck td.bx{font-size:12pt;line-height:1}table.ck td.y{color:#0F7B5F}table.ck td.n{color:#C0392B}
  td.num{text-align:left;direction:ltr}table.tb tbody tr{height:24px}table.tb tfoot td{font-weight:700;background:#F6F9FB}
  .tx{border:1px solid #DCE5EC;border-radius:4px;padding:8px 10px;font-size:10pt;line-height:1.9;min-height:34px}
  .chips{display:flex;flex-wrap:wrap;gap:6px}.chips span{border:1px solid #DCE5EC;border-radius:6px;padding:4px 10px;font-size:9.5pt}.chips span.on{border-color:#153E5C;background:#EAF3F9;font-weight:700;color:#153E5C}
  .ph{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.ph figure{margin:0;break-inside:avoid}.ph img{width:100%;height:52mm;object-fit:cover;border-radius:4px;border:1px solid #DCE5EC}.ph figcaption{font-size:7.5pt;color:#8795A3;text-align:center}
  .cl{margin:12px 0 0;padding:8px 12px;border-right:3px solid #27A8DF;background:#F7FAFC;font-size:9.5pt;line-height:1.9;position:relative;z-index:1}
  .sgw{break-inside:avoid}table.sg td{height:34px;vertical-align:middle}table.sg td:nth-child(4){width:24%}table.sg td:nth-child(5){width:15%}
  tr{break-inside:avoid}`;

// ---------- نموذج طلب اعتماد (مادة / عينة / مخطط تنفيذي…) من سجل الطلب ومراجعته وقراره
const SK = { material: 'عينة / مادة', shop_drawing: 'مخطط تنفيذي', method: 'طريقة تنفيذ', subcontractor: 'مقاول باطن', supplier: 'مورد', other: 'أخرى' };
const DEC = [['approved', 'A — معتمد'], ['approved_notes', 'B — معتمد بملاحظات'], ['resubmit', 'C — يُعاد التقديم'], ['rejected', 'D — مرفوض']];
const REC = { approve: 'approved', approve_notes: 'approved_notes', resubmit: 'resubmit', reject: 'rejected' };
export async function submittalPdf(s, project, files = [], names = {}) {
  const no = `SUB-${String(s.no).padStart(3, '0')}-R${s.rev || 0}`, sub = files.filter(f => f.side !== 'response'), resp = files.filter(f => f.side === 'response');
  const chips = v => `<div class="chips">${DEC.map(([k, l]) => `<span class="${v === k ? 'on' : ''}">${box(v === k)} ${l}</span>`).join('')}</div>`;
  const flist = L => L.length ? `<table class="tb"><thead><tr><th class="c">م</th><th>الملف</th></tr></thead><tbody>${L.map((f, i) => `<tr><td class="c">${i + 1}</td><td>${esc(f.file_name || f.link || 'ملف')}</td></tr>`).join('')}</tbody></table>` : '';
  await openForm({ title: s.kind === 'material' ? 'نموذج طلب اعتماد مادة / عينة' : 'نموذج طلب اعتماد — ' + (SK[s.kind] || ''), code: 'AHC-TSD-PRJ-F-SUB', gov: 'الإجراء P-08',
    refNo: (project?.ref ? project.ref + '/' : '') + no, date: s.decided_at || s.submitted_on, final: s.status === 'decided', status: s.status === 'decided' ? (DEC.find(d => d[0] === s.decision)?.[1] || 'مقرر') : s.status === 'reviewed' ? 'بانتظار القرار' : 'بانتظار المراجعة',
    project, issueKind: 'sub', issueRef: s.id,
    sections: [
      ['بيانات الطلب', kv([['رقم الطلب', `<span dir="ltr">${no}</span>`], ['نوع الطلب', SK[s.kind] || ''], ['عنوان الطلب', esc(s.title || ''), 'w'], ...(s.spec_ref || s.spec_title ? [[s.boq_line_id ? 'بند جدول الكميات' : 'البند المرجعي', esc([s.spec_ref, s.spec_title].filter(Boolean).join(' — ')), 'w']] : []),
        ['مقدّم الطلب', esc(s.submitted_by || '')], ['تاريخ التقديم', s.submitted_on ? dateAr(s.submitted_on) : ''], ['موعد الرد', s.due_on ? dateAr(s.due_on) : ''], ['قناة التقديم', s.via === 'portal' ? 'بوابة المقاولين' : 'المنصة']])],
      s.description ? ['وصف المادة / الطلب', `<div class="tx">${esc(s.description).replace(/\n/g, '<br>')}</div>`] : null,
      sub.length ? ['المرفقات المقدمة', flist(sub)] : null,
      ['مراجعة مهندس المشروع', kv([['التوصية', s.engineer_recommend ? chips(REC[s.engineer_recommend]) : '—', 'w'], ['ملاحظات المهندس', esc(s.engineer_note || '').replace(/\n/g, '<br>'), 'w'], ['المراجع', esc(names[s.engineer_by] || '')], ['تاريخ المراجعة', s.engineer_at ? dateAr(s.engineer_at) : '']])],
      ['القرار', kv([['قرار الاعتماد', chips(s.decision), 'w'], ['ملاحظات القرار', esc(s.decision_note || '').replace(/\n/g, '<br>'), 'w'], ['صاحب القرار', esc(names[s.decided_by] || '')], ['تاريخ القرار', s.decided_at ? dateAr(s.decided_at) : '']])],
      resp.length ? ['مرفقات الرد', flist(resp)] : null],
    close: 'اعتماد المادة أو العينة لا يُعفي المقاول من مسؤوليته عن مطابقة التوريد والتركيب للمواصفات والعينة المعتمدة، وتُحفظ العينة المعتمدة في الموقع حتى الاستلام.',
    signs: [['مقدّم الطلب — المقاول', s.submitted_by || ''], ['مهندس المشروع', names[s.engineer_by] || ''], ['صاحب القرار', names[s.decided_by] || '']] });
}

// ---------- تقرير المقاول الدوري (يومي / أسبوعي)
export async function creportPdf(r, project, company = '', photos = [], names = {}) {
  const men = (r.manpower || []).reduce((a, x) => a + (Number(x.n) || 0), 0), wk = r.kind === 'weekly';
  const tx = v => v ? `<div class="tx">${esc(v).replace(/\n/g, '<br>')}</div>` : '';
  await openForm({ title: wk ? 'تقرير المقاول الأسبوعي' : 'تقرير المقاول اليومي', code: 'AHC-TSD-PRJ-F-' + (wk ? 'WR' : 'DR'), gov: 'الإجراء P-05',
    refNo: `${wk ? 'WR' : 'DR'}-${r.report_date}`, date: r.report_date, final: r.status === 'accepted', status: { submitted: 'بانتظار المراجعة', accepted: 'معتمد', returned: 'مُعاد للتعديل' }[r.status] || '',
    project: project ? { ...project, contractor: company || project.contractor } : null, issueKind: 'crep', issueRef: r.id,
    sections: [
      ['بيانات التقرير', kv([['المقاول', esc(company || '')], ['نوع التقرير', wk ? 'أسبوعي' : 'يومي'], [wk ? 'الفترة' : 'التاريخ', (wk && r.period_from ? dateAr(r.period_from) + ' — ' : '') + dateAr(r.report_date)], ['الطقس', esc(r.weather || '')], ['تقدير المقاول للإنجاز', r.progress != null ? Math.round(r.progress) + '٪' : ''], ['إجمالي العمالة', men ? men + ' عامل' : '']])],
      (r.manpower || []).length ? ['العمالة في الموقع', `<table class="tb"><thead><tr><th class="c">م</th><th>المهنة</th><th class="c" style="width:90px">العدد</th></tr></thead><tbody>${r.manpower.map((x, i) => `<tr><td class="c">${i + 1}</td><td>${esc(x.t)}</td><td class="c">${Number(x.n) || 0}</td></tr>`).join('')}</tbody><tfoot><tr><td></td><td>الإجمالي</td><td class="c">${men}</td></tr></tfoot></table>`] : null,
      r.work_done ? ['الأعمال المنفذة', tx(r.work_done)] : null, r.next_plan ? ['الأعمال المخططة للفترة القادمة', tx(r.next_plan)] : null,
      r.equipment ? ['المعدات', tx(r.equipment)] : null, r.materials ? ['المواد الموردة', tx(r.materials)] : null,
      r.issues ? ['المعوقات والملاحظات', tx(r.issues)] : null, r.hse ? ['السلامة والصحة المهنية', tx(r.hse)] : null,
      photos.length ? ['الصور', `<div class="ph">${photos.slice(0, 12).map(p => `<figure><img src="${esc(p.url)}" alt=""><figcaption>${esc(p.name || '')}</figcaption></figure>`).join('')}</div>`] : null,
      r.status !== 'submitted' ? ['مراجعة مهندس المشروع', kv([['النتيجة', r.status === 'accepted' ? '☑ معتمد' : '☑ مُعاد للتعديل'], ['التاريخ', r.reviewed_at ? dateAr(r.reviewed_at) : ''], ['الملاحظة', esc(r.review_note || ''), 'w']])] : null],
    signs: [['ممثل المقاول', names[r.created_by] || ''], ['مهندس المشروع', names[r.reviewed_by] || '']] });
}
