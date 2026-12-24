// ===== مؤشرات المحفظة: لوحة تحليل قابلة للتصفية (مدير/منشأة/فئة/نطاق) مع تعمّق بالنقر وتصدير Excel وطباعة =====
import { sb, q, today, stageOf, STAGES, endOf } from './api.js';
import { $, $$, esc, money, dateAr, ico } from './ui.js';
import { isLate, isStale, STALE_DAYS } from './projects.js';
import { missingOf, requiredOf, isMulti } from './workbench.js';
import { exportTable } from './xlsx.js';

const CLOSED = ['closed', 'cancelled'];
const CATS = ['حكومي', 'شراء مباشر', 'شراكة مجتمعية'];
const SCOPES = [['active', 'المشاريع القائمة'], ['exec', 'تحت التنفيذ'], ['all', 'الكل']];
const FOCUS = { late: 'متأخرة / متعثرة', behind: 'إنجاز أقل من المخطط بـ10 نقاط فأكثر', stale: `بلا تحديث منذ ${STALE_DAYS} يوماً`, nodata: 'بيانات ناقصة', exec: 'تحت التنفيذ' };
const val = p => Number(p.contract_value || p.budget || 0);
const gap = p => Math.round(Number(p.progress_planned || 0) - Number(p.progress_actual || 0));
const sg = g => `<bdi dir="ltr">${g > 0 ? '−' + g : g < 0 ? '+' + -g : '0'}</bdi>`;
const mln = v => !v ? '0' : v >= 1e6 ? (v / 1e6).toFixed(1) + ' م' : v >= 1e3 ? Math.round(v / 1e3) + ' ألف' : money(Math.round(v));
const pctOf = (a, b) => b ? Math.round(a / b * 100) : 0;
const days = d => d ? Math.floor((Date.now() - new Date(d)) / 864e5) : null;

export async function mountInsights(root, params) {
  root.innerHTML = '<div class="loading"><div class="spin"></div>جارٍ إعداد المؤشرات…</div>';
  const [projects, actRows, profiles, facilities] = await Promise.all([
    q(sb.from('projects').select('id,name,ref,stage,category,facility,facility_id,engineer_id,engineer_name,contractor,budget,contract_base,contract_value,paid_amount,start_date,end_date,revised_end_date,progress_planned,progress_actual,status_note,updated_at,archived').eq('archived', false)),
    q(sb.from('v_project_activity').select('*')),
    q(sb.from('profiles').select('id,full_name,role').order('full_name')),
    q(sb.from('facilities').select('id,name').eq('active', true).order('sort').order('name'))]);
  const act = {}; actRows.forEach(r => act[r.project_id] = r.last_activity);
  const eng = profiles.filter(p => ['admin', 'engineer'].includes(p.role));
  const fname = id => facilities.find(f => f.id === id)?.name;
  projects.forEach(p => {
    p._eng = profiles.find(x => x.id === p.engineer_id)?.full_name || p.engineer_name || '—';
    p._fac = fname(p.facility_id) || (isMulti(p.facility) ? 'عدة منشآت' : (p.facility || 'غير محدد'));
    p._fk = p.facility_id ? String(p.facility_id) : isMulti(p.facility) ? 'multi' : 'none';
    p._act = act[p.id] || p.updated_at; p._late = isLate(p); p._stale = isStale(p, act); p._miss = missingOf(p).length;
    p._behind = p.stage === 'execution' && gap(p) >= 10;
  });
  const F = { e: params.get('e') || '', f: params.get('f') || '', c: params.get('c') || '', s: params.get('s') || 'active', x: params.get('x') || '' };
  let sortK = 'gap', sortD = -1;
  const keep = () => { const u = new URLSearchParams(); Object.entries(F).forEach(([k, v]) => v && !(k === 's' && v === 'active') && u.set(k, v)); history.replaceState(null, '', '#/insights' + (u.toString() ? '?' + u : '')); };

  const draw = () => {
    const pool = projects.filter(p => (!F.e || p.engineer_id === F.e) && (!F.f || p._fk === F.f) && (!F.c || (p.category || 'حكومي') === F.c)
      && (F.s === 'all' || (F.s === 'exec' ? p.stage === 'execution' : !CLOSED.includes(p.stage))));
    const exec = pool.filter(p => p.stage === 'execution');
    const late = pool.filter(p => p._late), stale = pool.filter(p => p._stale), behind = pool.filter(p => p._behind), nodata = pool.filter(p => p._miss);
    const V = pool.reduce((a, p) => a + val(p), 0), paid = pool.reduce((a, p) => a + Number(p.paid_amount || 0), 0);
    const avgA = exec.length ? Math.round(exec.reduce((a, p) => a + Number(p.progress_actual || 0), 0) / exec.length) : 0;
    const avgP = exec.length ? Math.round(exec.reduce((a, p) => a + Number(p.progress_planned || 0), 0) / exec.length) : 0;
    const fresh = pool.filter(p => !CLOSED.includes(p.stage) && days(p._act) <= 7).length, live = pool.filter(p => !CLOSED.includes(p.stage)).length;
    const list = (F.x === 'late' ? late : F.x === 'stale' ? stale : F.x === 'behind' ? behind : F.x === 'nodata' ? nodata : F.x === 'exec' ? exec : pool).slice();
    const SK = { name: p => p.name, stage: p => STAGES.findIndex(s => s.key === p.stage), fac: p => p._fac, eng: p => p._eng, val: val, plan: p => +p.progress_planned || 0, act: p => +p.progress_actual || 0, gap: p => p.stage === 'execution' ? gap(p) : -999, end: p => endOf(p) || '9999', last: p => p._act || '' };
    list.sort((a, b) => { const x = SK[sortK](a), y = SK[sortK](b); return (typeof x === 'string' ? x.localeCompare(y, 'ar') : x > y ? 1 : x < y ? -1 : 0) * sortD; });

    // توزيعات
    const byStage = STAGES.map(s => { const ps = pool.filter(p => p.stage === s.key); return { k: s.key, t: s.ar, c: s.color, n: ps.length, v: ps.reduce((a, p) => a + val(p), 0) }; }).filter(r => r.n);
    const facMap = {}; pool.forEach(p => { const k = p._fk; (facMap[k] ||= { k, t: p._fac === 'غير محدد' ? 'غير محددة' : (k === 'multi' ? 'عدة منشآت' : p._fac), n: 0, v: 0, late: 0 }); facMap[k].n++; facMap[k].v += val(p); facMap[k].late += p._late ? 1 : 0; });
    const byFac = Object.values(facMap).sort((a, b) => (a.k === 'none') - (b.k === 'none') || b.v - a.v || b.n - a.n);
    const byEng = eng.map(e => { const ps = projects.filter(p => p.engineer_id === e.id && !CLOSED.includes(p.stage) && (!F.f || p._fk === F.f) && (!F.c || (p.category || 'حكومي') === F.c)); const ex = ps.filter(p => p.stage === 'execution');
      return { e, n: ps.length, ex: ex.length, fresh: ps.filter(p => days(p._act) <= 7).length, late: ps.filter(p => p._late).length, gapAvg: ex.length ? Math.round(ex.reduce((a, p) => a + gap(p), 0) / ex.length) : null, q: (() => { const req = ps.reduce((a, p) => a + requiredOf(p).length, 0); return req ? 100 - Math.round(ps.reduce((a, p) => a + p._miss, 0) / req * 100) : null; })() }; }).filter(r => r.n);
    const vMaxS = Math.max(1, ...byStage.map(r => r.v)), vMaxF = Math.max(1, ...byFac.map(r => r.v)), nMaxF = Math.max(1, ...byFac.map(r => r.n));
    const execS = exec.slice().sort((a, b) => gap(b) - gap(a));

    const opt = (v, t, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`;
    const kpi = (x, label, big, sub, cls = '') => `<button type="button" class="in-k ${cls} ${F.x === x ? 'on' : ''}" data-x="${x}"><span>${label}</span><b>${big}</b><small>${sub}</small></button>`;
    const th = (k, t, c = '') => `<th class="${c} in-sort ${sortK === k ? 'on' : ''}" data-s="${k}">${t}${sortK === k ? (sortD > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    const filtTxt = [F.e && eng.find(e => e.id === F.e)?.full_name, F.f && (F.f === 'multi' ? 'عدة منشآت' : F.f === 'none' ? 'منشأة غير محددة' : fname(+F.f)), F.c, SCOPES.find(s => s[0] === F.s)?.[1]].filter(Boolean).join(' · ');

    root.innerHTML = `<div class="insights">
    <div class="toolbar"><div><h1 class="pagetitle">${ico('chart')} مؤشرات المحفظة</h1><p class="muted">${esc(filtTxt)} — ${new Date().toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' })}</p></div><span class="sp"></span>
      <div class="btnrow noprint"><button class="btn" id="inXl">${ico('download')} Excel</button><button class="btn" id="inPr">${ico('print')} طباعة / PDF</button><a class="btn" href="#/report">التقرير التنفيذي</a></div></div>
    <div class="in-filters noprint">
      <label class="fld"><span>مدير المشروع</span><select data-f="e"><option value="">الكل</option>${eng.map(e => opt(e.id, e.full_name, F.e)).join('')}</select></label>
      <label class="fld"><span>المنشأة</span><select data-f="f"><option value="">كل المنشآت</option>${facilities.map(f => opt(String(f.id), f.name, F.f)).join('')}${opt('multi', 'عدة منشآت / جميع المرافق', F.f)}${opt('none', 'غير محددة', F.f)}</select></label>
      <label class="fld"><span>الفئة</span><select data-f="c"><option value="">كل الفئات</option>${CATS.map(c => opt(c, c, F.c)).join('')}</select></label>
      <div class="fld"><span>النطاق</span><div class="wb-seg">${SCOPES.map(([k, t]) => `<button type="button" data-sc="${k}" class="${F.s === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      ${F.e || F.f || F.c || F.s !== 'active' || F.x ? '<button class="btn sm" id="inReset" style="align-self:flex-end">مسح التصفية</button>' : ''}
    </div>
    <div class="in-kpis">
      ${kpi('', 'المشاريع', pool.length, `قيمتها ${mln(V)} ر.س`)}
      ${kpi('exec', 'تحت التنفيذ', exec.length, exec.length ? `إنجاز ${avgA}% مقابل مخطط ${avgP}%` : '—')}
      ${kpi('behind', 'متأخرة عن المخطط', behind.length, 'فجوة 10 نقاط فأكثر', behind.length ? 'warn' : '')}
      ${kpi('late', 'متأخرة / متعثرة', late.length, 'تجاوزت الموعد أو موسومة', late.length ? 'bad' : '')}
      ${kpi('stale', 'بلا تحديث', stale.length, `منذ ${STALE_DAYS} يوماً · المحدّث أسبوعياً ${pctOf(fresh, live)}%`, stale.length ? 'warn' : '')}
      ${kpi('nodata', 'بيانات ناقصة', nodata.length, 'مشروع يحتاج إكمال', nodata.length ? 'warn' : '')}
      <div class="in-k static"><span>نسبة الصرف</span><b>${pctOf(paid, V)}%</b><small>${mln(paid)} من ${mln(V)} ر.س</small></div>
    </div>
    <div class="in-two">
      <div class="pcard"><h2>الإنجاز الفعلي مقابل المخطط <small class="muted">مرتّبة من الأكثر تأخراً · اضغط المشروع لفتحه</small></h2>
        ${execS.length ? `<div class="in-legend"><span><i class="lg-a"></i>الفعلي</span><span><i class="lg-p"></i>المخطط</span><span><i class="lg-b"></i>متأخر 10 نقاط فأكثر</span></div><div class="in-db">${execS.map(p => { const a = +p.progress_actual || 0, pl = +p.progress_planned || 0, g = pl - a;
          return `<a class="in-dbr" href="#/project/${p.id}/overview" title="${esc(p.name)} — فعلي ${a}% · مخطط ${pl}%"><span class="in-dbn">${esc(p.name)}</span><span class="in-dbt"><i class="in-dba ${g >= 10 ? 'b' : ''}" style="width:${a}%"></i><i class="in-dbp" style="right:calc(${pl}% - 1px)"></i></span><span class="in-dbg ${g >= 10 ? 'bad' : g > 0 ? 'mid' : 'ok'}">${sg(g)}</span></a>`; }).join('')}</div>` : '<div class="empty-boq">لا مشاريع تحت التنفيذ ضمن التصفية</div>'}
      </div>
      <div class="stack">
        <div class="pcard"><h2>القيمة حسب المرحلة</h2>${byStage.length ? byStage.map(r => `<a class="in-hb" href="#/projects?stage=${r.k}" title="${esc(r.t)}: ${r.n} مشروع · ${money(Math.round(r.v))} ر.س"><span class="in-hl"><i style="background:${r.c}"></i>${esc(r.t)}</span><span class="in-ht"><i style="width:${Math.max(2, r.v / vMaxS * 100)}%"></i></span><b>${mln(r.v)}</b><em>${r.n}</em></a>`).join('') : '<p class="muted">—</p>'}</div>
        <div class="pcard"><h2>حسب المنشأة <small class="muted">اضغط للتصفية</small></h2>${byFac.slice(0, 9).map(r => `<button type="button" class="in-hb" data-fk="${r.k}" title="${esc(r.t)}: ${r.n} مشروع · ${money(Math.round(r.v))} ر.س${r.late ? ' · ' + r.late + ' متأخرة' : ''}"><span class="in-hl">${esc(r.t)}</span><span class="in-ht"><i style="width:${Math.max(2, (vMaxF > 1 ? r.v / vMaxF : r.n / nMaxF) * 100)}%"></i></span><b>${mln(r.v)}</b><em>${r.n}${r.late ? `<sup class="bad">${r.late}</sup>` : ''}</em></button>`).join('')}${byFac.length > 9 ? `<p class="muted small">و${byFac.length - 9} منشآت أخرى</p>` : ''}</div>
      </div>
    </div>
    ${byEng.length > 1 ? `<div class="pcard"><h2>مديرو المشاريع <small class="muted">اضغط الاسم لعرض مشاريعه</small></h2><div style="overflow:auto"><table class="lst in-eng"><thead><tr><th>مدير المشروع</th><th class="c">قائمة</th><th class="c">تحت التنفيذ</th><th>محدّثة خلال 7 أيام</th><th class="c">متأخرة</th><th class="c">متوسط الفجوة</th><th>اكتمال البيانات</th></tr></thead><tbody>${byEng.map(r => { const fp = pctOf(r.fresh, r.n); return `<tr class="${F.e === r.e.id ? 'on' : ''}"><td><button type="button" class="linkbtn" data-eng="${r.e.id}"><b>${esc(r.e.full_name)}</b></button></td><td class="c">${r.n}</td><td class="c">${r.ex}</td><td><span class="in-mini"><i style="width:${fp}%;background:${fp >= 80 ? 'var(--sage)' : fp >= 50 ? 'var(--gold)' : 'var(--red)'}"></i></span> ${r.fresh}/${r.n}</td><td class="c ${r.late ? 'bad' : ''}">${r.late}</td><td class="c ${r.gapAvg >= 10 ? 'bad' : ''}">${r.gapAvg === null ? '—' : sg(r.gapAvg)}</td><td>${r.q === null ? '—' : `<span class="in-mini"><i style="width:${r.q}%;background:${r.q >= 90 ? 'var(--sage)' : r.q >= 70 ? 'var(--gold)' : 'var(--red)'}"></i></span> ${r.q}%`}</td></tr>`; }).join('')}</tbody></table></div></div>` : ''}
    <div class="pcard"><h2>${F.x ? esc(FOCUS[F.x]) : 'المشاريع'} <span class="badge skel">${list.length}</span>${F.x ? ' <button class="btn sm noprint" id="inAll">عرض الكل</button>' : ''}</h2>
      ${list.length ? `<div style="overflow:auto"><table class="lst in-tbl"><thead><tr>${th('name', 'المشروع')}${th('stage', 'المرحلة')}${th('fac', 'المنشأة')}${th('eng', 'مدير المشروع')}${th('val', 'القيمة (ر.س)', 'c')}${th('plan', 'مخطط', 'c')}${th('act', 'فعلي', 'c')}${th('gap', 'الفجوة', 'c')}${th('end', 'الانتهاء')}${th('last', 'آخر نشاط')}</tr></thead><tbody>${list.map(p => { const s = stageOf(p.stage), g = gap(p), d = days(p._act);
        return `<tr><td><a href="#/project/${p.id}/overview"><b>${esc(p.name)}</b></a>${p._late ? ' <span class="badge bad">' + esc(p.status_note || 'متأخر') + '</span>' : ''}${p._miss ? ` <a class="badge warn" href="#/quality" title="حقول ناقصة">${p._miss} ناقص</a>` : ''}</td><td><span class="badge" style="background:${s.color}1f;color:${s.color}">${esc(s.ar)}</span></td><td>${esc(p._fac)}</td><td>${esc(p._eng)}</td><td class="c n">${money(val(p))}</td><td class="c">${p.stage === 'execution' ? (p.progress_planned || 0) + '%' : '—'}</td><td class="c">${p.stage === 'execution' ? (p.progress_actual || 0) + '%' : '—'}</td><td class="c ${p.stage === 'execution' && g >= 10 ? 'bad' : ''}">${p.stage === 'execution' ? sg(g) : '—'}</td><td class="${p._late ? 'bad' : ''}">${dateAr(p.end_date)}</td><td class="${p._stale ? 'bad' : ''}">${d === null ? '—' : d === 0 ? 'اليوم' : `قبل ${d} يوم`}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty-boq">لا مشاريع ضمن هذه التصفية</div>'}
    </div></div>`;

    $$('[data-f]', root).forEach(s => s.onchange = () => { F[s.dataset.f] = s.value; keep(); draw(); });
    $$('[data-sc]', root).forEach(b => b.onclick = () => { F.s = b.dataset.sc; keep(); draw(); });
    $$('[data-x]', root).forEach(b => b.onclick = () => { F.x = F.x === b.dataset.x ? '' : b.dataset.x; keep(); draw(); $('.in-tbl', root)?.closest('.pcard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    $$('[data-fk]', root).forEach(b => b.onclick = () => { F.f = F.f === b.dataset.fk ? '' : b.dataset.fk; keep(); draw(); });
    $$('[data-eng]', root).forEach(b => b.onclick = () => { F.e = F.e === b.dataset.eng ? '' : b.dataset.eng; keep(); draw(); });
    $$('[data-s]', root).forEach(h => h.onclick = () => { const k = h.dataset.s; sortD = sortK === k ? -sortD : (['name', 'fac', 'eng', 'end'].includes(k) ? 1 : -1); sortK = k; draw(); });
    const r0 = $('#inReset', root); if (r0) r0.onclick = () => { Object.assign(F, { e: '', f: '', c: '', s: 'active', x: '' }); keep(); draw(); };
    const all = $('#inAll', root); if (all) all.onclick = () => { F.x = ''; keep(); draw(); };
    $('#inPr', root).onclick = () => window.print();
    $('#inXl', root).onclick = () => exportTable(`مؤشرات المحفظة - ${today()}`, 'المشاريع', [
      { h: 'المشروع', k: 'name', w: 42 }, { h: 'الرقم', k: 'ref', w: 14 }, { h: 'المرحلة', k: p => stageOf(p.stage).ar, w: 16 }, { h: 'الفئة', k: p => p.category || 'حكومي', w: 14 },
      { h: 'المنشأة', k: '_fac', w: 30 }, { h: 'مدير المشروع', k: '_eng', w: 20 }, { h: 'المقاول', k: 'contractor', w: 24 }, { h: 'القيمة (ر.س)', k: val, t: 'money', w: 16 },
      { h: 'المصروف (ر.س)', k: 'paid_amount', t: 'money', w: 16 }, { h: 'المخطط %', k: 'progress_planned', t: 'int', w: 10 }, { h: 'الفعلي %', k: 'progress_actual', t: 'int', w: 10 },
      { h: 'الفجوة', k: p => p.stage === 'execution' ? gap(p) : null, t: 'int', w: 9 }, { h: 'المباشرة', k: 'start_date', t: 'date', w: 13 }, { h: 'الانتهاء', k: p => endOf(p), t: 'date', w: 13 },
      { h: 'الحالة', k: p => p._late ? (p.status_note || 'متأخر') : (p.status_note || ''), w: 12 }, { h: 'آخر نشاط', k: '_act', t: 'date', w: 13 }, { h: 'حقول ناقصة', k: '_miss', t: 'int', w: 11 }],
      list, { title: 'مؤشرات المحفظة — ' + (F.x ? FOCUS[F.x] : 'المشاريع'), subtitle: filtTxt + ' — ' + today() });
  };
  draw();
}
