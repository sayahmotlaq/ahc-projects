// ===== دليلا القسم: دليل التشغيل ودليل الإجراءات — يُبنيان لحظياً من الحوكمة، فأي تعديل فيها يظهر في الدليل =====
import { $, $$, esc, ico, toast } from './ui.js';
import { sb, q } from './api.js';
import { OPSM, REL } from './deptmanual_data.js';
import { SHEETS } from './details_data.js';

const PFX = { PRJ: 'P', FAC: 'F', MNT: 'M', SAF: 'H', BME: 'B', MED: 'E', GEN: 'S', IT: 'T', TRN: 'V' }, MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
let D = null;
async function load() {
  if (D) return D; const t = (n, s = 'sort') => q(sb.from(n).select('*').order(s));
  const [units, procs, rules, hand, frame, kinds, acts] = await Promise.all([t('gov_units'), t('gov_processes', 'code'), t('gov_rules', 'code'), t('gov_handoffs'), t('gov_frame'), t('ops_kinds'), t('gov_activities')]);
  const on = a => (a || []).filter(x => x.active !== false); return D = { U: Object.fromEntries((units || []).map(u => [u.code, u])), units: on(units).filter(u => u.kind === 'unit'), procs: on(procs), rules: on(rules), hand: hand || [], frame: on(frame), kinds: on(kinds), acts: acts || [] };
}
const XU = { HEAD: 'رئيس القسم', EMP: 'الموظف', '—': '—' }, un = c => D.U[c]?.short || XU[c] || (D.frame.find(f => f.code === c)?.title) || c;
const link = c => /^R-/.test(c) ? `#/gov/rules/${c}` : /^[ACK]-/.test(c) ? `#/gov/frame/${{ A: 'auth', C: 'comm', K: 'cal' }[c[0]]}?h=${c}` : `#/gov/sop/${c}`;
const ref = c => c ? `<a class="gref" href="${link(c)}" ${/^[AK]-|^C-/.test(c) ? '' : `data-peek="${c}"`}>${c}</a>` : '';
const own = c => { const p = D.procs.filter(x => x.code.startsWith(PFX[c] + '-')), g = D.procs.filter(x => x.code.startsWith('G-') && x.owner === c), s = D.procs.filter(x => x.code.startsWith('G-') && x.owner !== c && ((x.units || []).includes(c) || (x.steps || []).some(y => y.unit === c))); const z = (a, b) => a.code.localeCompare(b.code); return { mine: [...g.sort(z), ...p.sort(z)], shared: s.sort(z) }; };
const relSheets = c => SHEETS.filter(s => (REL[c] || []).some(k => k === s.c || k === s.c.slice(0, 2)));

// ---------- صفحة كل الأدلة (#/deptmanuals)
export async function mountDeptManuals(root) {
  await load();
  root.innerHTML = `<h1 class="pagetitle">أدلة الأقسام</h1><p class="muted">دليلان لكل قسم. <b>دليل التشغيل</b>: من يعمل ماذا، والروتين اليومي والشهري، والمواقف الطارئة وحدود القسم. <b>دليل الإجراءات</b>: كل إجراء بخطواته ومسؤوله ومدته ومخرجاته. مسودات للمراجعة قبل الاعتماد.</p>
    <div class="dm-grid">${D.units.filter(u => OPSM[u.code]).map(u => { const o = own(u.code); return `<article class="dm-card" style="--c:#${esc(u.color)}"><h2><a href="#/dept/${u.code}/manual">${esc(u.name)}</a></h2><p>${esc(u.mission || '')}</p><div class="dm-n"><span><b>${o.mine.length}</b> إجراء</span><span><b>${D.rules.filter(r => r.owner === u.code).length}</b> قاعدة</span><span><b>${OPSM[u.code].cases.length}</b> موقف</span></div><div class="dm-b"><button class="btn sm primary" data-dm="op:${u.code}">${ico('print')} دليل التشغيل</button><button class="btn sm" data-dm="sop:${u.code}">${ico('print')} دليل الإجراءات</button></div></article>`; }).join('')}</div>`;
  bind(root);
}
const bind = root => $$('[data-dm]', root).forEach(b => b.onclick = () => { const [k, c] = b.dataset.dm.split(':'); printManual(k, c).catch(e => toast(e.message || 'تعذّر إعداد الدليل', 'bad')); });

// ---------- في تبويب «دليل القسم»
export async function opsBlock(el, code) {
  const o = OPSM[code]; if (!o) return; await load();
  const col = (t, a) => `<div><h3>${t}</h3><ul>${a.map(([x, r]) => `<li>${esc(x)} ${ref(r)}</li>`).join('')}</ul></div>`, rs = relSheets(code);
  el.innerHTML = `<div class="pcard"><h2>دليل التشغيل <span class="badge skel">مسودة للمراجعة</span></h2><div class="dm-b"><button class="btn sm primary" data-dm="op:${code}">${ico('print')} دليل التشغيل PDF</button><button class="btn sm" data-dm="sop:${code}">${ico('print')} دليل الإجراءات PDF</button></div><div class="dm-r">${col('كل يوم', o.day)}${col('كل أسبوع', o.week)}${col('كل شهر', o.month)}</div></div>
    <div class="pcard"><h2>إذا حصل كذا</h2><div class="dm-c">${o.cases.map(([t, d, r]) => `<details><summary>${esc(t)}</summary><p>${esc(d)} ${ref(r)}</p></details>`).join('')}</div></div>
    ${rs.length ? `<div class="pcard"><h2>رسومات تخص القسم</h2><p class="dt-refs">${rs.map(s => `<a class="gref" href="#/details/${s.c}"><b>${s.c}</b> ${esc(s.t)}</a>`).join(' ')}</p></div>` : ''}`;
  bind(el);
}

// ---------- PDF
const CSS = `.ch{break-before:page}.ch:first-child{break-before:auto}.ch>h2,.sop-h,.ch>.si{break-after:avoid}.ch>h2{font-size:17pt;font-weight:800;border-bottom:3px solid var(--n);padding-bottom:7px;margin-bottom:10px;display:flex;gap:10px;align-items:center}.ch>h2 i{font-style:normal;background:var(--n);color:#fff;border-radius:8px;min-width:32px;height:32px;display:grid;place-items:center;font-size:13pt;padding:0 7px}.nb{break-before:auto!important;margin-top:20px}
h3{font-size:12.5pt;margin:14px 0 5px;break-after:avoid}.ml{margin:4px 0;padding-right:18px}.ml li{margin:3px 0;line-height:1.75}.rf{white-space:nowrap;direction:ltr;unicode-bidi:isolate;display:inline-block;background:var(--s2);color:var(--n);font-weight:700;font-size:8.4pt;border-radius:4px;padding:0 6px;line-height:1.7}
.rt{display:grid;grid-template-columns:1fr;gap:10px}.rt section{border:1px solid var(--l);border-radius:9px;overflow:hidden;break-inside:avoid}.rt h3{margin:0;background:var(--n);color:#fff;padding:6px 13px;font-size:11.5pt}.rt ul{list-style:none;margin:0;padding:3px 13px}.rt li{display:flex;gap:9px;padding:6px 0;border-bottom:1px solid var(--l);align-items:baseline}.rt li:last-child{border:0}.rt li:before{content:'☐';color:var(--s);font-weight:700}.rt li span:first-of-type{flex:1}
.cs{border:1px solid var(--l);border-right:4px solid var(--w);border-radius:8px;padding:8px 13px;margin:0 0 8px;break-inside:avoid}.cs b{color:var(--n);font-size:11pt}.cs p{margin:2px 0 0;line-height:1.75}
.sop{break-before:page}.sop-h{display:flex;gap:12px;align-items:center;border-bottom:3px solid var(--n);padding-bottom:8px;margin-bottom:9px}.sop-h .c{background:var(--n);color:#fff;border-radius:7px;padding:5px 11px;font-weight:800;direction:ltr}.sop-h h2{flex:1;font-size:15.5pt;line-height:1.4}.sop-h small{color:var(--g);font-size:8.8pt;text-align:left}
.kv{display:grid;grid-template-columns:1fr 1fr;gap:0 16px;margin:6px 0 10px}.kv div{border-bottom:1px solid var(--l);padding:5px 0;font-size:9.8pt;line-height:1.65}.kv b{color:var(--n)}.kv .w{grid-column:1/-1}
.st td:first-child{width:28px;text-align:center;font-weight:800;color:var(--s)}.st td{line-height:1.6}.st tr.d td{background:#FFF8E8!important}.st .u{font-weight:700;color:var(--n);white-space:nowrap}.sop .tbl td,.sop .tbl th{padding:3px 7px;font-size:9pt;line-height:1.5}.sop h3{margin:8px 0 3px;font-size:11.5pt}.sop p{margin:2px 0;font-size:9.8pt;line-height:1.6}.sop .kv{margin:3px 0 7px}.sop .kv div{padding:3px 0;font-size:9.4pt;line-height:1.5}.sop .ml li{margin:1px 0;line-height:1.55;font-size:9.4pt}.toc td{padding:5px 8px}.sg{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:22px;break-inside:avoid}.sg div{border:1px solid var(--l);border-radius:8px;padding:9px 12px;height:86px;font-size:9.6pt;color:var(--g)}.sg b{display:block;color:var(--n)}`;
const R = c => c ? `<span class="rf">${esc(c)}</span>` : '', tb = (h, rows, c = '') => rows.length ? `<table class="tbl ${c}"><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => Array.isArray(r) ? `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>` : `<tr class="${r.c}">${r.r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="muted">لا يوجد.</p>';
const txt = x => typeof x === 'string' ? esc(x) : '';

function sopHtml(p) {
  const d = p.doc || {}, list = v => Array.isArray(v) ? v : [], arr = (t, v, f) => list(v).length ? `<h3>${t}</h3>${f(list(v))}` : '';
  return `<section class="sop"><div class="sop-h"><span class="c">${esc(p.code)}</span><h2>${esc(p.title)}</h2><small>المالك: ${esc(un(p.owner))}<br>${p.status === 'approved' ? 'معتمد' : 'مسودة'} · الإصدار ${esc(p.version || '1.0')}</small></div>
    <div class="kv"><div class="w"><b>الغرض:</b> ${esc(p.goal || '')}</div>${list(d.scope).length || typeof d.scope === 'string' ? `<div class="w"><b>النطاق:</b> ${typeof d.scope === 'string' ? esc(d.scope) : d.scope.map(txt).filter(Boolean).join('، ')}</div>` : ''}${typeof d.out_of_scope === 'string' && d.out_of_scope ? `<div class="w"><b>لا يشمل:</b> ${esc(d.out_of_scope)}</div>` : ''}<div class="w"><b>متى يبدأ:</b> ${esc(p.trigger || '')}</div><div><b>المدخلات:</b> ${esc(p.inputs || '—')}</div><div><b>المخرجات:</b> ${esc(p.outputs || '—')}</div></div>
    ${tb(['م', 'الخطوة', 'المسؤول', 'المدة', 'أين تُسجَّل'], (p.steps || []).map((s, i) => ({ c: s.kind === 'decision' ? 'd' : '', r: [i + 1, (s.kind === 'decision' ? '<b>قرار:</b> ' : '') + esc(s.action || ''), `<span class="u">${esc(un(s.unit))}</span>`, esc(s.sla || '—'), esc(s.where || '—')] })), 'st')}
    ${arr('الاستثناءات', d.exceptions, v => tb(['الحالة', 'التصرف'], v.map(x => [`<b>${esc(x.case || '')}</b>`, esc(x.action || '')])))}${arr('المخاطر والضوابط', d.risks, v => tb(['الخطر', 'الضابط'], v.map(x => [`<b>${esc(x.risk || '')}</b>`, esc(x.control || '')])))}${arr('السجلات', d.records, v => tb(['السجل', 'مكانه', 'مدة الحفظ'], v.map(x => [esc(x.name || ''), esc(x.where || ''), esc(x.keep || '')])))}
    <h3>مؤشر الأداء</h3>${list(d.kpis).length ? tb(['المؤشر', 'طريقة الحساب', 'المستهدف', 'التكرار'], d.kpis.map(k => [esc(k.name || ''), esc(k.formula || ''), `<b>${esc(k.target || '')}</b>`, esc(k.freq || '')])) : `<p>${esc(p.kpi || '—')}</p>`}${p.notes ? `<h3>ملاحظات</h3><p>${esc(p.notes)}</p>` : ''}${arr('المراجع', d.refs, v => `<ul class="ml">${v.map(x => `<li>${esc(x.std || '')}${x.title ? ` — ${esc(x.title)}` : ''}</li>`).join('')}</ul>`)}</section>`;
}
const sign = u => `<div class="sg"><div><b>أعدّه</b>${esc(u.name)}</div><div><b>راجعه</b></div><div><b>اعتمده</b>مدير إدارة الخدمات الفنية</div></div>`;

export async function printManual(kind, code) {
  const { prepDoc, openDoc, coverHtml } = await import('./pdfdoc.js'), w = prepDoc(); if (!w) return; await load();
  const u = D.U[code], o = OPSM[code], P = own(code), date = new Date().toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }), op = kind === 'op', rules = D.rules.filter(r => r.owner === code), nm = u.name;
  const cover = coverHtml({ tag: 'مسودة للمراجعة', kicker: nm, title: op ? 'دليل التشغيل' : 'دليل الإجراءات', sub: op ? 'الأدوار، والروتين اليومي والأسبوعي والشهري، والصلاحيات، والمواقف، وحدود القسم مع بقية الأقسام.' : 'كل إجراء بخطواته، والمسؤول عن كل خطوة، ومدتها، ومخرجاتها، ومؤشر أدائها.', dept: 'إدارة الخدمات الفنية', edition: 'الإصدار 0.1', date });
  let body = '';
  if (op) {
    let n = 0; const ch = (t, h, c = '') => `<section class="ch ${c}"><h2><i>${++n}</i>${t}</h2>${h}</section>`;
    const auth = D.frame.filter(f => f.kind === 'auth' && ['propose', 'review', 'approve'].some(k => (f.data?.[k] || []).includes(code))), cal = D.frame.filter(f => f.kind === 'cal' && [code, 'HEAD'].includes(f.data?.owner)), comm = D.frame.filter(f => f.kind === 'comm' && f.data?.chair === code), risk = D.frame.filter(f => f.kind === 'risk' && f.data?.owner === code), hin = D.hand.filter(h => h.to_unit === code), hout = D.hand.filter(h => h.from_unit === code), kinds = D.kinds.filter(k => k.unit === code), r17 = D.rules.find(r => r.code === 'R-17'), rs = relSheets(code), who = a => (a || []).map(un).map(esc).join('، ') || '—';
    const rout = (t, a) => `<section><h3>${t}</h3><ul>${a.map(([x, r]) => `<li><span>${esc(x)}</span>${R(r)}</li>`).join('')}</ul></section>`;
    body = ch('القسم ومهامه', `<p class="lead">${esc(u.mission || '')}</p><h3>المهام</h3><ul class="ml">${(u.duties || []).filter(x => !/^دليل الإجراءات/.test(x)).map(x => `<li>${esc(x)}</li>`).join('')}</ul><h3>ليس من عمل القسم</h3>${tb(['العمل', 'القسم المختص'], o.not.map(([a, b]) => [esc(a), `<b>${esc(un(b))}</b>`]))}`)
      + ch('الأدوار داخل القسم', `${tb(['الدور', 'المسؤولية'], o.roles.map(([a, b]) => [`<b>${esc(a)}</b>`, esc(b)]))}<p class="si">الأدوار وظائف عمل وليست مسميات تعاقدية، وقد يجمع الشخص الواحد أكثر من دور.</p>${sign(u)}`, 'nb')
      + ch('الروتين', `<div class="rt">${rout('كل يوم', o.day)}${rout('كل أسبوع', o.week)}${rout('كل شهر', o.month)}</div>${cal.length ? `<h3>المواعيد السنوية التي لا تفوت</h3>${tb(['النشاط', 'التكرار', 'الأشهر', 'الرمز'], cal.map(c => [esc(c.title), esc(c.data.freq || ''), (c.data.months || []).length === 12 ? 'كل شهر' : (c.data.months || []).map(m => MON[m - 1]).join('، '), R(c.code)]))}` : ''}`)
      + ch('استقبال العمل وأولوياته', `${kinds.length ? `<h3>ما يستقبله القسم عبر المنصة</h3>${tb(['النوع', 'الوصف', 'الإجراء'], kinds.map(k => [`<b>${esc(k.name)}</b>`, esc(k.descr || ''), R(k.proc)]))}` : ''}${r17 && ['MNT', 'FAC', 'BME', 'IT', 'SAF', 'GEN'].includes(code) ? `<h3>أولوية البلاغ بأثره لا بمن رفعه ${R('R-17')}</h3><ul class="ml">${(r17.criteria || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`, 'nb')
      + ch('إذا حصل كذا', o.cases.map(([t, d, r]) => `<div class="cs"><b>${esc(t)}</b> ${R(r)}<p>${esc(d)}</p></div>`).join(''), 'nb')
      + ch('حدود الاعتماد', `<p class="si">من يقترح ومن يراجع ومن يعتمد. الحدود المالية مقترحة حتى تُطابق مع لائحة الصلاحيات.</p>${tb(['القرار', 'يقترح', 'يراجع', 'يعتمد', 'الحد'], auth.map(a => [`<b>${esc(a.title)}</b>`, who(a.data.propose), who(a.data.review), `<b>${who(a.data.approve)}</b>`, esc(a.data.limit || '')]))}`, 'nb')
      + ch('العلاقة مع الأقسام', `<h3>ما نستلمه</h3>${tb(['من', 'متى', 'ماذا نستلم', 'المدة'], hin.map(h => [`<b>${esc(un(h.from_unit))}</b>`, esc(h.trigger), esc(h.deliverable), esc(h.sla)]))}<h3>ما نسلّمه</h3>${tb(['إلى', 'متى', 'ماذا نسلّم', 'المدة'], hout.map(h => [`<b>${esc(un(h.to_unit))}</b>`, esc(h.trigger), esc(h.deliverable), esc(h.sla)]))}`, 'nb')
      + (rules.length ? ch('القواعد التي يملكها القسم', tb(['الرمز', 'القاعدة', 'نصها'], rules.map(r => [R(r.code), `<b>${esc(r.title)}</b>`, esc(r.statement)])), 'nb') : '')
      + (risk.length ? ch('مخاطر القسم وضوابطها', tb(['الخطر', 'الأثر', 'الضوابط'], risk.map(r => [`<b>${esc(r.title)}</b>`, esc(r.data.effect || ''), (r.data.controls || []).map(esc).join('<br>')])), 'nb') : '')
      + ch('قياس الأداء', tb(['الإجراء', 'المؤشر والمستهدف'], P.mine.filter(p => p.kpi).map(p => [`${R(p.code)} <b>${esc(p.title)}</b>`, esc(p.kpi)])) + (comm.length ? `<h3>اجتماعات يرأسها القسم</h3>${tb(['الاجتماع', 'موعده', 'مهامه'], comm.map(c => [`<b>${esc(c.title)}</b>`, esc(c.data.freq || ''), (c.data.duties || []).map(esc).join('<br>')]))}` : '') + (rs.length ? `<h3>لوحات المرجع المصوّر الخاصة بالقسم</h3><p>${rs.map(s => `${R(s.c)} ${esc(s.t)}`).join(' · ')}</p>` : ''), 'nb');
  } else {
    const toc = (t, l) => `<h3>${t}</h3>${tb(['الرمز', 'الإجراء', 'الخطوات', 'الحالة'], l.map(p => [R(p.code), `<b>${esc(p.title)}</b>`, (p.steps || []).length, p.status === 'approved' ? 'معتمد' : 'مسودة']), 'toc')}`;
    body = `<section class="ch"><h2>المحتويات</h2>${toc('إجراءات القسم', P.mine)}${P.shared.length ? toc('إجراءات مشتركة يشارك فيها القسم', P.shared) + '<p class="si">نصوص الإجراءات المشتركة في أدلة الأقسام المالكة لها، وعلى المنصة.</p>' : ''}<h3>كيف يُقرأ الإجراء</h3><ul class="ml"><li>كل خطوة لها مسؤول واحد ومدة ومكان تُسجَّل فيه.</li><li>الصف الملوّن قرار: يحدد المسار التالي.</li><li>تعديل أي إجراء باقتراح من رئيس القسم واعتماد مدير الإدارة، ويُرفع رقم الإصدار (A-24).</li></ul>${sign(u)}</section>${P.mine.map(sopHtml).join('')}`;
  }
  await openDoc({ title: `${op ? 'دليل التشغيل' : 'دليل الإجراءات'} — ${nm}`, win: w, css: CSS, cover, body });
}
