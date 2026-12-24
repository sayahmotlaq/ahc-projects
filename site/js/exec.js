// ===== «نظرة القيادة» (#/exec): صفحة واحدة تحكي حال الإدارة لمن يقرأ ولا يعدّل =====
import { sb, q, session, STAGES, stageOf, endOf } from './api.js';
import { $, $$, esc, toast, err, dateAr, ico } from './ui.js';
import { O, loadOps, isOpen, isLate, ucolor, uname } from './ops.js';
import { stats, netSvg, bindNet, flows, unitsGrid, fmState } from './depts.js';
import { askBox } from './ask.js';

const mil = v => { const n = Number(v) || 0; return n >= 1e6 ? (n / 1e6).toLocaleString('en', { maximumFractionDigits: 1 }) + '<small> مليون</small>' : n >= 1e3 ? Math.round(n / 1e3).toLocaleString('en') + '<small> ألف</small>' : n.toLocaleString('en'); };
const hijri = d => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(d); } catch (e) { return ''; } };
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'صباح الخير' : 'مساء الخير'; };
const FLOW = ['study', 'design', 'tender', 'award', 'execution', 'handover', 'warranty'];
const PIPE = { study: ['request', 'study', 'approval'], design: ['design'], tender: ['tender'], award: ['award'], execution: ['execution'], handover: ['handover'], warranty: ['warranty'] };
const PIPE_AR = { study: 'دراسة واعتماد', design: 'تصميم', tender: 'طرح', award: 'ترسية', execution: 'تنفيذ', handover: 'استلام', warranty: 'ضمان' };

// توزيع المشاريع على المنشآت (يظهر بدل الإدارة الحية حين لا توجد أعمال تشغيلية بعد)
function facCard(projects) {
  const m = {}; projects.filter(p => p.stage !== 'cancelled').forEach(p => { const f = (p.facility || 'متفرقة').trim(); (m[f] ||= { n: 0, v: 0, x: 0 }); m[f].n++; m[f].v += Number(p.contract_value) || 0; if (p.stage === 'execution') m[f].x++; });
  const rows = Object.entries(m).sort((a, b) => b[1].n - a[1].n).slice(0, 8), max = Math.max(1, ...rows.map(r => r[1].n));
  return `<div class="pcard"><div class="xh2"><h2>المشاريع على المنشآت</h2><a class="small" href="#/map">الخريطة ‹</a></div><p class="muted small">عدد المشاريع في كل منشأة، ومنها الجاري تنفيذه الآن.</p>
    <div class="xfac">${rows.map(([f, r], i) => `<div style="--d:${i * 60}ms"><span>${esc(f)}</span><div class="xfb"><i style="width:${r.n / max * 100}%"></i><em style="width:${r.x / max * 100}%"></em></div><b>${r.n}</b></div>`).join('')}</div>
    <div class="xfk"><span><i class="a"></i>كل المشاريع</span><span><i class="b"></i>قيد التنفيذ</span></div></div>`;
}
export async function mountExec(root) {
  const safe = p => Promise.resolve(p).catch(() => []);
  await loadOps();
  const cnt = t => sb.from(t).select('*', { count: 'exact', head: true }).then(r => r.count || 0).catch(() => 0);
  const [projects, logs, fm, nProc, nRule, nStd, nMat, nMan] = await Promise.all([
    safe(q(sb.from('projects').select('id,name,ref,facility,stage,contract_value,budget,progress_actual,progress_planned,end_date,revised_end_date,start_date,updated_at').eq('archived', false))),
    safe(q(sb.from('project_stage_log').select('project_id,to_stage,at').in('to_stage', ['handover', 'warranty', 'closed']).gte('at', new Date(Date.now() - 200 * 864e5).toISOString()).order('at', { ascending: false }).limit(12))),
    fmState(), cnt('gov_processes'), cnt('gov_rules'), cnt('standards'), cnt('materials'), cnt('manual_templates')]);
  const P = Object.fromEntries(projects.map(p => [p.id, p]));
  const exe = projects.filter(p => p.stage === 'execution').sort((a, b) => (Number(b.contract_value) || 0) - (Number(a.contract_value) || 0));
  const value = exe.reduce((a, p) => a + (Number(p.contract_value) || Number(p.budget) || 0), 0);
  const avg = exe.length ? Math.round(exe.reduce((a, p) => a + (Number(p.progress_actual) || 0), 0) / exe.length) : 0;
  const all = stats(O.items), us = O.G.units.filter(u => u.kind === 'unit' && u.active !== false);
  const pipe = FLOW.map(k => ({ k, n: projects.filter(p => PIPE[k].includes(p.stage)).length }));
  const name = (session.profile?.full_name || '').trim();
  const now = new Date();
  const lateP = exe.filter(p => (Number(p.progress_planned) || 0) - (Number(p.progress_actual) || 0) > 10).length;
  const handed = [...new Map(logs.filter(l => P[l.project_id]).map(l => [l.project_id, l])).values()].slice(0, 6);
  let tourHidden = false; try { tourHidden = localStorage.getItem('ahc_tour_card') === 'x'; } catch (e) { }

  root.innerHTML = `<div class="exec">
  <section class="xhero">
    <div class="xh-glow"></div>
    <div class="xh-top"><span class="xh-chip">${ico('sparkle')} نظرة القيادة</span><span class="xh-date">${dateAr(now)}<i>·</i>${esc(hijri(now))}</span></div>
    <h1>${greet()}${name ? '، ' + esc(name) : ''}</h1>
    <p class="xh-lead">هذه صفحتك في منصة إدارة الخدمات الفنية: صورة واحدة لحال الأقسام الثمانية والمشاريع والتشغيل، تتحدث لحظياً من عمل الفرق نفسها — منظومة مترابطة بُنيت تراكمياً على مدى أكثر من أربعة أشهر، تحكمها مراجع ومعايير ثابتة.</p>
    <div class="xh-story">${[
      [exe.length, 'مشروعاً قيد التنفيذ', 'folder'],
      [mil(value), 'ريال قيمة ما يُنفَّذ الآن', 'coins'],
      [avg + '<small>٪</small>', 'متوسط إنجاز الجاري', 'chart'],
      [projects.filter(p => !['cancelled'].includes(p.stage)).length, 'مشروعاً في المنصة', 'prj'],
      [projects.filter(p => ['handover', 'warranty', 'closed'].includes(p.stage)).length, 'مشروعاً سُلّم أو أُقفل', 'check'],
      ...(O.items.length ? [[all.open, 'عملاً تشغيلياً مفتوحاً', 'inbox']] : [[O.fac.length, 'منشأة صحية', 'hospital']])].map(([b, l, i], k) => `<div class="xs" style="--d:${k * 70}ms">${ico(i)}<b>${b}</b><span>${l}</span></div>`).join('')}</div>
  </section>
  ${askBox()}


  <section class="xgov"><div class="xh2"><h2>المرجع الذي يحكم العمل</h2><a class="small" href="#/library">المكتبة الفنية ‹</a></div>
    <p class="muted small">كل عمل في المنصة يسير وفق إجراء موثق ومعيار معتمد، وكل شاشة تحيل إلى مصدرها — فلا يحيد أحد عن الطريق الصحيح مهما تغيّر الأشخاص.</p>
    <div class="xgv">${[
      ['gov', 'shieldok', nProc, 'إجراءً موثقاً بخطواته', 'الحوكمة والإجراءات', 'من يفعل ماذا ومتى، ومصفوفة المسؤوليات والقواعد (' + nRule + ' قاعدة)'],
      ['standards', 'stamp', nStd + nMat, 'معياراً ومادة معتمدة', 'المعايير والمواد', 'معايير التجمع والأكواد المرجعية والمصنّعون المعتمدون'],
      ['library', 'book', nMan, 'دليلاً وتعليمات عمل', 'الأدلة', 'أدلة الأقسام والمنشآت وتعليمات العمل الميدانية'],
      ['tsd/report', 'chart', 'لحظياً', 'تقارير ومؤشرات للقيادة', 'التقارير والتحليلات', 'التقرير الشهري والمؤشرات والمهل والرضا، وتقارير المشاريع']].map(([h, i, n, l, t, d], k) => `<a class="xgc" href="#/${h}" style="--d:${k * 70}ms"><i>${ico(i)}</i><b>${n}</b><span>${l}</span><em>${t}</em><small>${d}</small></a>`).join('')}</div></section>
  <section class="xgrid2">
    ${!O.items.length ? facCard(projects) : ''}<div class="pcard xnet" ${!O.items.length ? 'hidden' : ''}><div class="xh2"><h2>الإدارة الحية</h2><a class="small" href="#/tsd">لوحة الإدارة ‹</a></div>
      <p class="muted small">مدير الإدارة في المركز والأقسام حوله؛ الرقم في كل دائرة أعماله المفتوحة، والخطوط المتحركة إحالات تجري الآن بين الأقسام.</p>${netSvg(us, flows())}</div>
    <div class="pcard xpipe"><div class="xh2"><h2>رحلة المشاريع</h2><a class="small" href="#/dashboard">لوحة المشاريع ‹</a></div>
      <p class="muted small">كل مشروع يمر بهذه المراحل، والرقم عدد المشاريع في كل مرحلة الآن.</p>
      <ol class="xflow">${pipe.map((s, i) => `<li style="--d:${i * 80}ms;--c:${stageOf(PIPE[s.k][PIPE[s.k].length - 1]).color}"><b>${s.n}</b><span>${PIPE_AR[s.k]}</span></li>`).join('')}</ol>
      <div class="xmini">${lateP ? `<div class="xwarn">${ico('alert')} ${lateP} مشروع إنجازه الفعلي أقل من المخطط بأكثر من 10٪</div>` : `<div class="xok">${ico('check')} المشاريع الجارية على مسارها المخطط</div>`}
        ${all.late ? `<div class="xwarn">${ico('clock')} ${all.late} عمل تشغيلي تجاوز مهلته</div>` : ''}</div></div>
  </section>

  <section class="pcard"><div class="xh2"><h2>المشاريع الجارية</h2><a class="small" href="#/projects">كل المشاريع ‹</a></div>
    ${exe.length ? `<div class="xprojs">${exe.slice(0, 8).map((p, i) => { const a = Math.min(100, Number(p.progress_actual) || 0), pl = Math.min(100, Number(p.progress_planned) || 0), gap = a - pl;
      const st = gap >= 0 ? ['ok', 'على المسار'] : gap > -10 ? ['mid', 'متابعة'] : ['bad', 'متأخر'];
      return `<a class="xp" href="#/project/${p.id}" style="--d:${i * 50}ms"><div class="xp-h"><b>${esc(p.name)}</b><span class="xst ${st[0]}">${st[1]}</span></div>
        <small>${esc(p.facility || '')}${endOf(p) ? ' · التسليم ' + dateAr(endOf(p)) : ''}</small>
        <div class="xbar"><i style="width:${a}%"></i>${pl ? `<em style="inset-inline-start:${pl}%" title="المخطط ${pl}٪"></em>` : ''}</div>
        <div class="xp-f"><span>${a}٪ منجز${pl ? ` · المخطط ${pl}٪` : ''}</span><span>${Number(p.contract_value) ? mil(p.contract_value) + ' ريال' : ''}</span></div></a>`; }).join('')}</div>` : '<p class="muted">لا مشاريع قيد التنفيذ الآن.</p>'}
  </section>

  <section class="pcard"><div class="xh2"><h2>الأقسام الثمانية</h2><a class="small" href="#/units">كل الأقسام ‹</a></div>${unitsGrid(us, fm)}</section>

  <section class="xgrid2">
    <div class="pcard"><div class="xh2"><h2>أُنجز مؤخراً</h2></div>
      ${handed.length ? `<ul class="xtl">${handed.map(l => `<li><i></i><div><b>${esc(P[l.project_id].name)}</b><small>${esc(stageOf(l.to_stage).ar)} · ${dateAr(l.at)}${P[l.project_id].facility ? ' · ' + esc(P[l.project_id].facility) : ''}</small></div></li>`).join('')}</ul>` : '<p class="muted">لا تسليمات خلال الأشهر الأخيرة.</p>'}</div>
    <div class="pcard xlinks"><div class="xh2"><h2>للاطلاع والعرض</h2></div>
      ${[['tsd/report', 'التقرير الشهري للإدارة', 'chart', 'الأقسام والمهل والرضا في شهر'], ['briefs', 'العروض التنفيذية', 'print', 'عروض جاهزة للاجتماعات'], ['map', 'الخريطة', 'map', 'المنشآت والمشاريع والأعمال على الخريطة'], ['library', 'المكتبة الفنية', 'book', 'المعايير والأدلة والإجراءات المعتمدة']].map(([h, t, i, d]) => `<a href="#/${h}">${ico(i)}<div><b>${t}</b><small>${d}</small></div></a>`).join('')}</div>
  </section>

  ${tourHidden ? '' : `<section class="xtour" id="xtour"><button class="x" id="xtourX" title="إخفاء">✕</button>
    <div class="xt-ic">${ico('hand')}</div>
    <div><h3>جولة تعريفية بالمنصة</h3>
      <p>إن رغبتم في جولة تعريفية تشرح المنصة ومزاياها، يسعدنا ترتيبها في الوقت الذي يناسبكم — يكفي إبلاغنا في أي وقت.</p>
      <div class="xt-sign"><b>صالح السميران</b><small>رئيس قسم المشاريع — إدارة الخدمات الفنية</small></div></div>
    <button class="btn primary" id="xtourBtn">أرغب في جولة تعريفية</button></section>`}
  <p class="xcopy">© 2026 حقوق النشر محفوظة لتجمع الأحساء الصحي — إدارة الخدمات الفنية</p>
  </div>`;
  bindNet(root);
  const tb = $('#xtourBtn', root);
  if (tb) tb.onclick = async () => { tb.disabled = true; try { const { data, error } = await sb.rpc('request_tour', { t: null }); if (error) throw error; tb.textContent = 'وصل طلبكم — سنتواصل معكم قريباً'; tb.classList.add('done'); toast('وصل طلب الجولة التعريفية'); } catch (e) { tb.disabled = false; err(e); } };
  const tx = $('#xtourX', root); if (tx) tx.onclick = () => { try { localStorage.setItem('ahc_tour_card', 'x'); } catch (e) { } $('#xtour', root)?.remove(); };
}
