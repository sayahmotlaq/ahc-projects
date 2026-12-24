// ===== «مركز التنسيق» لمنسق المنصة: كل ما يحتاج حركة اليوم مع زر الإجراء، ونافذة تثقيفية، وجولة تعريفية، ودليل المنسق =====
import { sb, q, session, role, isAdmin, today } from './api.js';
import { $, $$, esc, ico, toast, err, modal, field, inp, sel, formData } from './ui.js';
import { runTour, tourDone } from './tour.js';

const ME = () => session.user.id;
// منسق/ة تقنية المعلومات: نفس دور coordinator مع القسم IT — مساحة خاصة بالتنسيق بين الأقسام والأنظمة
export const isITC = () => role() === 'coordinator' && (session.profile?.unit || '') === 'IT';
const TOUR_KEY = 'ahc_tour_coord_v1';
const DONE = ['handover', 'warranty', 'closed', 'cancelled'];
// نفس تعريف «جودة البيانات»: المشروع على «عدة منشآت» لا يُعد ناقص المنشأة
const isMulti = t => /جميع|عدة|مواقع|مستشفيات|\+| و(مدخل|مستشفى|الأمير|الامير)/.test(t || '');
const dAgo = d => d ? Math.floor((Date.now() - new Date(d)) / 864e5) : 999;
const thisMonth = () => new Date().toLocaleDateString('sv-SE').slice(0, 7) + '-01';
// العدد بالعربية: نAr(3, 'مشروع', 'مشروعان', 'مشاريع')
const nAr = (n, one, two, few, many = one) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
const agoTxt = d => { const h = Math.round((Date.now() - new Date(d)) / 36e5); return h < 1 ? 'قبل دقائق' : h < 24 ? `قبل ${h} س` : `قبل ${Math.round(h / 24)} يوم`; };

async function load() {
  const [ib, prj, act, tasks, prof, rounds, fobs, fac, log] = await Promise.all([
    q(sb.from('inbox_items').select('id,body,suggestion,status,owner_id,created_by,created_at,needs_info,consult').in('status', ['new', 'suggested', 'presorted']).order('created_at')),
    q(sb.from('projects').select('id,name,stage,engineer_id,engineer_name,facility,facility_id,start_date,end_date,contract_value,budget,updated_at').eq('archived', false)),
    q(sb.from('v_project_activity').select('project_id,last_activity')).catch(() => []),
    q(sb.from('tasks').select('id,title,assignee_id,assignee_name,due_date,status').in('status', ['open', 'in_progress'])),
    q(sb.from('profiles').select('id,full_name,role,fac_ids')),
    q(sb.from('fm_rounds').select('facility_id,period,status,track').eq('period', thisMonth())).catch(() => []),
    q(sb.from('fm_obs').select('id,title,due_date,status,facility_id').neq('status', 'closed')).catch(() => []),
    q(sb.from('facilities').select('id,name').eq('active', true).order('sort')).catch(() => []),
    q(sb.from('coord_log').select('*').order('at', { ascending: false }).limit(60)).catch(() => []),
  ]);
  const N = Object.fromEntries(prof.map(p => [p.id, p.full_name || '—'])), A = Object.fromEntries(act.map(a => [a.project_id, a.last_activity]));
  const live = prj.filter(p => !DONE.includes(p.stage));
  live.forEach(p => { p._last = A[p.id] || p.updated_at; p._d = dAgo(p._last);
    p._miss = [!p.facility_id && !isMulti(p.facility) && 'المنشأة', !p.engineer_id && 'المهندس', ...(p.stage === 'execution' ? [!p.start_date && 'تاريخ المباشرة', !p.end_date && 'تاريخ الانتهاء', !(+p.contract_value || +p.budget) && 'القيمة'] : [])].filter(Boolean); });
  const byEng = (L, k = 'engineer_id') => { const m = {}; L.forEach(x => { const e = x[k] || '-'; (m[e] ||= []).push(x); }); return Object.entries(m).sort((a, b) => b[1].length - a[1].length); };
  const td = today();
  const D = {
    N, prof, fac, log,
    ibOpen: ib, ibUnsorted: ib.filter(i => i.status === 'new' || (i.status === 'suggested' && !i.consult)),
    ibWaiting: byEng(ib.filter(i => i.status === 'presorted' && dAgo(i.created_at) >= 2 && !i.consult), 'owner_id'),
    ibConsult: ib.filter(i => i.consult && dAgo(i.consult.at) >= 2), ibInfo: ib.filter(i => i.needs_info),
    stale: byEng(live.filter(p => p._d > 7 && p.engineer_id)), staleN: live.filter(p => p._d > 7).length, stale14: live.filter(p => p._d > 14).length, liveN: live.length,
    miss: byEng(live.filter(p => p._miss.length)), missN: live.filter(p => p._miss.length).length,
    late: byEng(tasks.filter(t => t.due_date && t.due_date < td && t.assignee_id), 'assignee_id'), lateN: tasks.filter(t => t.due_date && t.due_date < td).length,
    fmLate: [], fmNoDue: fobs.filter(o => !o.due_date).length, fmOverdue: fobs.filter(o => o.due_date && o.due_date < td).length,
  };
  const mgr = fid => prof.filter(p => p.role === 'facility' && (p.fac_ids || []).map(Number).includes(fid));
  const done = new Set(rounds.filter(r => (r.track || 'SYS') === 'SYS' && r.status === 'submitted').map(r => r.facility_id));
  D.fmLate = fac.filter(f => !done.has(f.id)).map(f => ({ f, mg: mgr(f.id) }));
  D.lastNudge = (uid, kind) => log.find(l => (l.to_users || []).includes(uid) && (!kind || l.kind === kind));
  return D;
}

// ---------- الصفحة
export async function mountCoord(root, sub, params) {
  if (sub === 'guide') return guide(root);
  if (isITC() || (isAdmin() && params?.get?.('v') === 'it')) return mountIT(root);
  root.innerHTML = '<div class="loading"><div class="spin"></div>يجمع ما يحتاج متابعتك اليوم…</div>';
  let D; try { D = await load(); } catch (e) { root.innerHTML = `<div class="empty-boq">تعذّر التحميل: ${esc(e.message || e)}</div>`; return; }
  const first = (session.profile?.full_name || '').trim().split(' ')[0] || '';
  const dayKey = 'ahc_coord_day_' + today();
  const R = (() => { try { return JSON.parse(localStorage.getItem(dayKey) || '{}'); } catch (e) { return {}; } })();
  const ROUTINE = [['ib', 'افرز ما وصل السلة', '#/inbox?t=all'], ['wait', 'ذكّر من تأخر في اعتماد السلة', '#coSec-inbox'], ['upd', 'تابع التحديث الأسبوعي للمشاريع', '#coSec-upd'], ['task', 'راجع المهام المتأخرة', '#coSec-task'], ['sum', 'اكتب لمدير القسم ما يحتاج قراره', '#/ask?q=' + encodeURIComponent('جهّز ملخص التنسيق لليوم لمدير قسم المشاريع: ما يحتاج قراره، وما تأخر عند من، وما أنجز')]];
  const nb = (uid, kind) => { const l = D.lastNudge(uid, kind); return l ? `<small class="co-nb">ذُكّر ${agoTxt(l.at)}</small>` : ''; };
  const status = n => n ? `<span class="co-st warn">${n}</span>` : `<span class="co-st ok">${ico('check')} ممتاز</span>`;
  const sec = (k, icon, title, why, n, body, foot) => `<section class="co-sec ${n ? 'has' : 'ok'}" id="coSec-${k}" data-k="${k}"><div class="co-sh"><span class="co-si">${ico(icon)}</span><div><h2>${title}</h2><small>${why}</small></div><span class="sp"></span>${status(n)}</div>${body}${foot ? `<div class="co-sf">${foot}</div>` : ''}</section>`;
  const row = (who, txt, btn) => `<div class="co-r"><div><b>${esc(who)}</b><small>${txt}</small></div>${btn}</div>`;
  const kp = [['السلة المفتوحة', D.ibOpen.length, D.ibUnsorted.length ? `${D.ibUnsorted.length} لم تُفرز` : 'كلها مفروزة', D.ibUnsorted.length ? 'warn' : 'ok', '#/inbox?t=all'],
    ['تنتظر المهندسين', D.ibWaiting.reduce((s, x) => s + x[1].length, 0), 'أكثر من يومين', D.ibWaiting.length ? 'bad' : 'ok', '#coSec-inbox'],
    ['مشاريع تحتاج تحديثاً', D.staleN, `من ${D.liveN} نشطة · ${D.stale14} أكثر من أسبوعين`, D.stale14 ? 'bad' : D.staleN ? 'warn' : 'ok', '#coSec-upd'],
    ['نواقص بيانات', D.missN, 'مشاريع ناقصة الحقول', D.missN ? 'warn' : 'ok', '#coSec-data'],
    ['مهام متأخرة', D.lateN, 'تجاوزت موعدها', D.lateN ? 'bad' : 'ok', '#coSec-task'],
    ['جولات لم تُعتمد', D.fmLate.length, 'جولة الأنظمة هذا الشهر', D.fmLate.length ? 'warn' : 'ok', '#coSec-fm']];
  root.innerHTML = `<div class="co">
    <div class="co-hero"><div><small>${new Date().toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })}</small><h1>${first ? 'صباح الخير يا ' + esc(first) : 'مركز التنسيق'}</h1><p>كل ما يحتاج حركة اليوم في مكان واحد. ابدأ من الأحمر، وكل بند جنبه زر إجرائه.</p></div>
      <div class="co-ha"><button class="btn" id="coTour">${ico('target')} الجولة التعريفية</button><a class="btn" href="#/coord/guide">${ico('book')} دليل المنسق</a><a class="btn primary" href="#/ask">${ico('sparkle')} اسأل المنصة</a></div></div>
    <div class="co-learn" id="coLearn"><div class="co-lh"><span class="co-li">${ico('book')}</span><div><b>روتينك اليومي</b><small>خمس خطوات تأخذ نحو 20 دقيقة صباحاً. علّم ما أنجزته؛ تتصفّر كل يوم.</small></div><span class="sp"></span><button type="button" class="btn sm ghost" id="coLearnX" title="طيّ">${ico('chev')}</button></div>
      <ol class="co-rt">${ROUTINE.map(([k, t, h], n) => `<li class="${R[k] ? 'done' : ''}"><label class="chk"><input type="checkbox" data-rt="${k}" ${R[k] ? 'checked' : ''}><span>${n + 1}. ${t}</span></label><a href="${h}" data-go="${esc(h)}">افتح ‹</a></li>`).join('')}</ol>
      <div class="co-tips"><b>تذكّر:</b> أنت تنسّق ولا تنفّذ نيابة عن المهندس — التنفيذ والاعتماد عنده، ودورك أن يصل كل شيء لصاحبه في وقته وأن تبقى البيانات مكتملة. ما يحتاج قراراً ارفعه لمدير القسم بـ«اطلب رأي» أو بموضوع في السلة.</div></div>
    <div class="co-kpis">${kp.map(([l, v, s, c, h]) => `<a class="co-k ${c}" href="${h}" data-go="${h}"><b>${v}</b><span>${l}</span><small>${s}</small></a>`).join('')}</div>
    <div class="co-grid">
    ${sec('inbox', 'inbox', 'السلة', 'ما يُرمى في السلة يجب أن يصل صاحبه ويُعتمد خلال يومين.', D.ibUnsorted.length + D.ibWaiting.length + D.ibConsult.length,
      `${D.ibUnsorted.length ? row('لم يُفرز بعد', `${nAr(D.ibUnsorted.length, 'عنصر واحد', 'عنصران', 'عناصر', 'عنصراً')} — راجع اقتراح المساعد وجهّز الفرز أو حوّله`, `<a class="btn sm primary" href="#/inbox?t=all&st=open">افرز الآن</a>`) : ''}
       ${D.ibWaiting.map(([o, L]) => row(D.N[o] || 'بلا مسؤول', `${nAr(L.length, 'عنصر ينتظر', 'عنصران ينتظران', 'عناصر تنتظر', 'عنصراً ينتظر')} اعتماده · أقدمها ${dAgo(L[0].created_at)} يوم ${nb(o, 'inbox')}`, `<button class="btn sm" data-ibr="${L[0].id}" data-u="${o}">${ico('bell')} ذكّر</button>`)).join('')}
       ${D.ibConsult.map(i => row(D.N[i.consult.to] || '', `طلب رأي من ${esc(D.N[i.consult.by] || '')} منذ ${dAgo(i.consult.at)} يوم: ${esc(i.consult.t.slice(0, 80))}`, `<a class="btn sm" href="#/inbox?i=${i.id}">افتح</a>`)).join('')}
       ${!D.ibUnsorted.length && !D.ibWaiting.length && !D.ibConsult.length ? '<p class="co-empty">السلة منتظمة — لا شيء متأخر.</p>' : ''}`,
      `<a href="#/inbox?t=all">لوحة السلة ‹</a>${D.ibWaiting.length > 1 ? `<button class="btn sm ghost" data-all="inbox">ذكّر الجميع (${D.ibWaiting.length})</button>` : ''}`)}
    ${sec('upd', 'edit', 'التحديث الأسبوعي', 'كل مشروع نشط يُحدَّث مرة في الأسبوع على الأقل، وإلا تفقد التقارير قيمتها.', D.stale.length,
      D.stale.length ? D.stale.map(([e, L]) => row(D.N[e] || L[0].engineer_name || '—', `${nAr(L.length, 'مشروع', 'مشروعان', 'مشاريع', 'مشروعاً')} بلا تحديث منذ أكثر من أسبوع — أقدمها ${Math.max(...L.map(p => p._d))} يوم: ${esc(L.slice(0, 2).map(p => p.name).join('، '))}${L.length > 2 ? '…' : ''} ${nb(e, 'upd')}`, `<button class="btn sm" data-upd="${e}">${ico('bell')} ذكّر</button>`)).join('') : '<p class="co-empty">كل المشاريع النشطة محدّثة خلال الأسبوع.</p>',
      `<a href="#/insights">مؤشرات المحفظة ‹</a>${D.stale.length > 1 ? `<button class="btn sm ghost" data-all="upd">ذكّر الجميع (${D.stale.length})</button>` : ''}`)}
    ${sec('data', 'check', 'اكتمال البيانات', 'المنشأة والمهندس والتواريخ والقيمة: بدونها لا تظهر المشاريع صحيحة في المؤشرات والتقارير.', D.miss.length,
      D.miss.length ? D.miss.map(([e, L]) => row(D.N[e] || 'بلا مهندس', `${nAr(L.length, 'مشروع ناقص', 'مشروعان ناقصان', 'مشاريع ناقصة', 'مشروعاً ناقصاً')}: ${esc(L.slice(0, 2).map(p => `${p.name} (${p._miss.join('، ')})`).join(' · '))}${L.length > 2 ? '…' : ''} ${e !== '-' ? nb(e, 'data') : ''}`, e !== '-' ? `<button class="btn sm" data-miss="${e}">${ico('bell')} اطلب الإكمال</button>` : `<a class="btn sm" href="#/quality">افتح</a>`)).join('') : '<p class="co-empty">بيانات المشاريع النشطة مكتملة.</p>',
      `<a href="#/quality">جودة البيانات ‹</a>`)}
    ${sec('task', 'clock', 'المهام المتأخرة', 'مهمة تجاوزت موعدها: إما تُنجز، أو يُعدَّل موعدها بسبب، أو تُرفع.', D.late.length,
      D.late.length ? D.late.map(([u, L]) => row(D.N[u] || L[0].assignee_name || '—', `${nAr(L.length, 'مهمة متأخرة', 'مهمتان متأخرتان', 'مهام متأخرة', 'مهمة متأخرة')}: ${esc(L.slice(0, 2).map(t => t.title).join('، '))}${L.length > 2 ? '…' : ''} ${nb(u, 'task')}`, `<button class="btn sm" data-task="${u}">${ico('bell')} ذكّر</button>`)).join('') : '<p class="co-empty">لا مهام متأخرة.</p>',
      `<a href="#/work">المهام والطلبات ‹</a>${D.late.length > 1 ? `<button class="btn sm ghost" data-all="task">ذكّر الجميع (${D.late.length})</button>` : ''}`)}
    ${sec('fm', 'pulse', 'جولات المتابعة', `جولة الأنظمة تُعتمد قبل 5 من كل شهر.${D.fmNoDue ? ` و${nAr(D.fmNoDue, 'ملاحظة واحدة', 'ملاحظتان', 'ملاحظات', 'ملاحظة')} بلا موعد معالجة.` : ''}`, D.fmLate.length,
      D.fmLate.length ? D.fmLate.map(({ f, mg }) => row(f.name, mg.length ? `${esc(mg.map(p => p.full_name).join('، '))} ${nb(mg[0].id, 'fm')}` : '<span class="bad">لا مدير مرفق مسنداً — بلّغ مدير القسم</span>', mg.length ? `<button class="btn sm" data-fm="${f.id}">${ico('bell')} ذكّر</button>` : `<a class="btn sm" href="#/fm/round?f=${f.id}">افتح</a>`)).join('') : '<p class="co-empty">كل المنشآت اعتمدت جولة هذا الشهر.</p>',
      `<a href="#/fm/dash?t=SYS">لوحة المتابعة ‹</a>`)}
    <section class="co-sec co-log"><div class="co-sh"><span class="co-si">${ico('bell')}</span><div><h2>آخر التذكيرات</h2><small>ما أُرسل من هنا (لا يتكرر التذكير نفسه للشخص خلال 20 ساعة).</small></div></div>
      ${D.log.length ? `<div class="co-ll">${D.log.slice(0, 8).map(l => `<div><b>${esc(l.title)}</b><small>${esc((l.to_users || []).map(u => D.N[u] || '').join('، '))} · ${agoTxt(l.at)}${l.by_user !== ME() ? ' · ' + esc(D.N[l.by_user] || '') : ''}</small></div>`).join('')}</div>` : '<p class="co-empty">لم تُرسل تذكيرات بعد.</p>'}</section>
    </div></div>`;
  const re = () => mountCoord(root, '', params);
  // الروتين
  $$('[data-rt]', root).forEach(c => c.onchange = () => { R[c.dataset.rt] = c.checked; try { localStorage.setItem(dayKey, JSON.stringify(R)); } catch (e) { } c.closest('li').classList.toggle('done', c.checked); });
  $$('[data-go^="#coSec"]', root).forEach(a => a.onclick = e => { e.preventDefault(); $(a.dataset.go, root)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  const lx = $('#coLearnX', root); const fold = v => { $('#coLearn', root).classList.toggle('fold', v); try { localStorage.setItem('ahc_coord_fold', v ? '1' : ''); } catch (e) { } };
  try { if (localStorage.getItem('ahc_coord_fold')) $('#coLearn', root).classList.add('fold'); } catch (e) { }
  lx.onclick = () => fold(!$('#coLearn', root).classList.contains('fold'));
  $('#coTour', root).onclick = () => startTour();
  // التذكير
  const nudge = async (users, kind, title, body, link) => { const r = await q(sb.rpc('coord_nudge', { p_users: users, p_kind: kind, p_title: title, p_body: body, p_link: link })); if (r?.error) throw new Error(r.error === 'forbidden' ? 'غير مصرح' : r.error); return r; };
  const say = r => toast(r.sent ? `أُرسل التذكير${r.skipped ? ` (وتُرك ${r.skipped} ذُكّر قبل قليل)` : ''}` : 'ذُكّر قبل أقل من 20 ساعة — لم يُكرَّر', r.sent ? '' : 'bad');
  const actOn = (b, fn) => b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { err(e); } await re(); };
  const doUpd = e => { const L = D.stale.find(x => x[0] === e)[1]; return nudge([e], 'upd', 'تذكير: التحديث الأسبوعي لمشاريعك', `${nAr(L.length, 'مشروع', 'مشروعان', 'مشاريع', 'مشروعاً')} بلا تحديث منذ أكثر من أسبوع: ${L.slice(0, 4).map(p => p.name).join('، ')}`, '#/myupdate'); };
  const doTask = u => { const L = D.late.find(x => x[0] === u)[1]; return nudge([u], 'task', 'تذكير: مهام تجاوزت موعدها', L.slice(0, 4).map(t => `${t.title} (${t.due_date})`).join('، '), '#/work'); };
  const doIb = u => { const L = D.ibWaiting.find(x => x[0] === u)[1]; return nudge([u], 'inbox', `تذكير: ${nAr(L.length, 'عنصر', 'عنصران', 'عناصر', 'عنصراً')} في السلة بانتظار اعتمادك`, `أقدمها منذ ${dAgo(L[0].created_at)} يوم`, '#/inbox?t=mine'); };
  $$('[data-upd]', root).forEach(b => actOn(b, async () => say(await doUpd(b.dataset.upd))));
  $$('[data-task]', root).forEach(b => actOn(b, async () => say(await doTask(b.dataset.task))));
  $$('[data-miss]', root).forEach(b => actOn(b, async () => { const L = D.miss.find(x => x[0] === b.dataset.miss)[1]; say(await nudge([b.dataset.miss], 'data', 'نواقص في بيانات مشاريعك', L.slice(0, 4).map(p => `${p.name}: ${p._miss.join('، ')}`).join(' · '), '#/quality')); }));
  $$('[data-ibr]', root).forEach(b => actOn(b, async () => say(await doIb(b.dataset.u))));
  $$('[data-fm]', root).forEach(b => actOn(b, async () => { const r = await q(sb.rpc('fm_remind', { fid: +b.dataset.fm, p_note: '' })); toast(r?.ok ? 'أُرسل التذكير' : 'لا مدير مرفق لهذه المنشأة', r?.ok ? '' : 'bad'); }));
  $$('[data-all]', root).forEach(b => actOn(b, async () => { const k = b.dataset.all; let n = 0;
    if (k === 'upd') for (const [e] of D.stale) { if (e !== '-') n += (await doUpd(e)).sent || 0; }
    if (k === 'task') for (const [u] of D.late) n += (await doTask(u)).sent || 0;
    if (k === 'inbox') for (const [o] of D.ibWaiting) { if (o !== '-') n += (await doIb(o)).sent || 0; }
    toast(n ? `أُرسل ${n} تذكيراً` : 'الجميع ذُكّروا قبل قليل'); }));
  if (role() === 'coordinator' && !isITC() && !tourDone(TOUR_KEY)) setTimeout(() => { if (root.isConnected && $('.co-hero', root) && !document.querySelector('.mwrap, .tr-wrap')) welcome(); }, 700);
}


// ---------- مساحة منسقة تقنية المعلومات: بلاغات القسم، الأعمال بين الأقسام، الأنظمة والأجهزة، المقترحات في السلة
const IB_ST = { new: ['وصل', ''], suggested: ['اقترح المساعد وجهته', 'sky'], presorted: ['عند صاحب القرار', 'warn'], done: ['اعتُمد', 'ok'], discarded: ['استُبعد', ''] };
async function mountIT(root) {
  root.innerHTML = '<div class="loading"><div class="spin"></div>يجمع أعمال تقنية المعلومات وما بين الأقسام…</div>';
  let O, ops, ib, tasks, assets, log;
  try {
    ops = await import('./ops.js'); O = await ops.loadOps();
    [ib, tasks, assets, log] = await Promise.all([
      q(sb.from('inbox_items').select('id,body,suggestion,status,created_at,owner_id,result').eq('created_by', ME()).order('created_at', { ascending: false }).limit(40)),
      q(sb.from('tasks').select('id,title,assignee_id,assignee_name,due_date,status,created_by').in('status', ['open', 'in_progress']).or(`assignee_id.eq.${ME()},created_by.eq.${ME()}`).order('due_date', { nullsFirst: false })),
      q(sb.from('assets').select('id,code,name,status,criticality,facility_id').eq('unit', 'IT').eq('active', true)).catch(() => []),
      q(sb.from('coord_log').select('*').eq('by_user', ME()).order('at', { ascending: false }).limit(30)).catch(() => []),
    ]);
  } catch (e) { root.innerHTML = `<div class="empty-boq">تعذّر التحميل: ${esc(e.message || e)}</div>`; return; }
  const N = id => O.P?.[id]?.full_name || '';
  const FN = id => O.F?.[id]?.name || '';
  const hrs = d => (Date.now() - new Date(d)) / 36e5;
  const team = O.people.filter(p => p.unit === 'IT' && ['tech', 'head'].includes(p.role));
  const heads = team.filter(p => p.role === 'head'); const leads = (heads.length ? heads : team).map(p => p.id);
  const all = O.items.filter(ops.isOpen), IT = all.filter(i => i.unit === 'IT');
  const fresh = IT.filter(i => i.status === 'new' && hrs(i.created_at) >= 4).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const late = IT.filter(ops.isLate).sort((a, b) => new Date(a.due_at) - new Date(b.due_at));
  const noAs = IT.filter(i => !i.assignee_id && i.status !== 'new');
  const cross = all.filter(i => i.parent_id && (i.unit === 'IT' || O.I[i.parent_id]?.unit === 'IT'));
  const down = assets.filter(a => a.status === 'down');
  const myTasks = tasks.filter(t => t.assignee_id === ME()), gave = tasks.filter(t => t.created_by === ME() && t.assignee_id !== ME());
  const td = today(), lateGave = gave.filter(t => t.due_date && t.due_date < td);
  const ibOpen = ib.filter(i => !['done', 'discarded'].includes(i.status));
  const first = (session.profile?.full_name || '').trim().split(' ')[0] || '';
  const dayKey = 'ahc_itc_day_' + td;
  const R = (() => { try { return JSON.parse(localStorage.getItem(dayKey) || '{}'); } catch (e) { return {}; } })();
  const ROUTINE = [['new', 'راجعي بلاغات التقنية الجديدة: هل استُلمت؟', '#itSec-new'], ['late', 'تابعي المتأخر عن مهلته وذكّري المسؤول', '#itSec-late'], ['x', 'تابعي الأعمال بين الأقسام حتى تُغلق', '#itSec-x'],
    ['idea', 'سجّلي ما لاحظتِه أو تقترحينه في السلة', '#/inbox'], ['sum', 'اطلبي ملخص اليوم لمدير الإدارة', '#/ask?q=' + encodeURIComponent('جهّز ملخص تنسيق تقنية المعلومات لليوم: البلاغات الجديدة والمتأخرة، والأعمال المعلقة بين الأقسام، وما يحتاج قرار مدير الإدارة')]];
  const lastN = uid => log.find(l => (l.to_users || []).includes(uid));
  const nb = uid => { const l = uid && lastN(uid); return l ? ` <small class="co-nb">ذُكّر ${agoTxt(l.at)}</small>` : ''; };
  const status = n => n ? `<span class="co-st warn">${n}</span>` : `<span class="co-st ok">${ico('check')} ممتاز</span>`;
  const sec = (k, icon, title, why, n, body, foot) => `<section class="co-sec ${n ? 'has' : 'ok'}" id="itSec-${k}"><div class="co-sh"><span class="co-si">${ico(icon)}</span><div><h2>${title}</h2><small>${why}</small></div><span class="sp"></span>${status(n)}</div>${body}${foot ? `<div class="co-sf">${foot}</div>` : ''}</section>`;
  const iLink = i => `#/ops/list?id=${i.id}`;
  const who = i => i.assignee_id ? N(i.assignee_id) : 'بلا مسند';
  const irow = (i, txt, uids) => `<div class="co-r"><div><b><a href="${iLink(i)}">${esc(i.ref || '')}</a> · ${esc(i.title || '')}</b><small>${txt}${nb((uids || [])[0])}</small></div>${(uids || []).length ? `<button class="btn sm" data-nd="${i.id}" data-u="${uids.join(',')}">${ico('bell')} ذكّر</button>` : `<a class="btn sm" href="${iLink(i)}">افتح</a>`}</div>`;
  const kp = [['بلاغات مفتوحة', IT.length, `${noAs.length ? noAs.length + ' بلا مسند' : 'كلها مسندة'}`, noAs.length ? 'warn' : 'ok', '#/dept/IT'],
    ['لم تُستلم', fresh.length, 'أكثر من 4 ساعات', fresh.length ? 'bad' : 'ok', '#itSec-new'],
    ['متأخرة عن المهلة', late.length, 'تجاوزت SLA', late.length ? 'bad' : 'ok', '#itSec-late'],
    ['بين الأقسام', cross.length, 'إحالات مفتوحة مع التقنية', cross.length ? 'warn' : 'ok', '#itSec-x'],
    ['أجهزة وأنظمة متعطلة', down.length, `من ${assets.length} مسجلة`, down.length ? 'bad' : 'ok', '#itSec-sys'],
    ['مقترحاتي في السلة', ibOpen.length, `${ib.length} منذ البداية`, 'ok', '#itSec-ib']];
  root.innerHTML = `<div class="co">
    <div class="co-hero"><div><small>${new Date().toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })}</small><h1>${first ? 'صباح الخير يا ' + esc(first) : 'تنسيق تقنية المعلومات'}</h1><p>تنسيق تقنية المعلومات بين الأقسام والأنظمة: ما وصل ولم يُستلم، وما تأخر، وما يتنقل بين الأقسام، وما تقترحينه للتطوير.</p></div>
      <div class="co-ha"><button class="btn" id="itIdea">${ico('inbox')} ارمِ في السلة</button><a class="btn" href="#/dept/IT">${ico('dash')} قسم التقنية</a><a class="btn primary" href="#/ask">${ico('sparkle')} اسأل المنصة</a></div></div>
    <div class="co-learn" id="coLearn"><div class="co-lh"><span class="co-li">${ico('book')}</span><div><b>روتينك اليومي</b><small>خمس خطوات صباحية. علّمي ما أنجزتِه؛ تتصفّر كل يوم.</small></div><span class="sp"></span><button type="button" class="btn sm ghost" id="coLearnX" title="طيّ">${ico('chev')}</button></div>
      <ol class="co-rt">${ROUTINE.map(([k, t, h], n) => `<li class="${R[k] ? 'done' : ''}"><label class="chk"><input type="checkbox" data-rt="${k}" ${R[k] ? 'checked' : ''}><span>${n + 1}. ${t}</span></label><a href="${h}" data-go="${esc(h)}">افتح ‹</a></li>`).join('')}</ol>
      <div class="co-tips"><b>دورك:</b> تنسّقين ولا تنفّذين نيابة عن فريق التقنية — الاستلام والمعالجة عندهم، ودورك أن يصل كل بلاغ لصاحبه ويُتابَع حتى يُغلق، وأن تنتظم الأعمال بين الأقسام والأنظمة. أي فكرة أو ملاحظة أو مقترح تطوير: ارميها في السلة، وتصل لمدير النظام يقرر فيها.</div></div>
    <div class="co-kpis">${kp.map(([l, v, sb2, c, h]) => `<a class="co-k ${c}" href="${h}" data-go="${h}"><b>${v}</b><span>${l}</span><small>${sb2}</small></a>`).join('')}</div>
    <div class="co-grid">
    ${sec('new', 'inbox', 'وصلت ولم تُستلم', 'البلاغ الجديد يُستلم خلال ساعات؛ إن لم يُستلم فذكّري رئيس القسم أو الفريق.', fresh.length,
      fresh.length ? fresh.slice(0, 12).map(i => irow(i, `${esc(FN(i.facility_id))} · منذ ${Math.round(hrs(i.created_at))} ساعة · ${esc(who(i))}`, i.assignee_id ? [i.assignee_id] : leads)).join('') : '<p class="co-empty">كل البلاغات الجديدة استُلمت.</p>',
      `<a href="#/dept/IT/work">أعمال القسم ‹</a>`)}
    ${sec('late', 'clock', 'متأخرة عن مهلتها', 'تجاوزت مهلة الأولوية (R-17): إما تُنجز، أو يوضَّح سبب التأخير في العمل نفسه.', late.length,
      late.length ? late.slice(0, 12).map(i => irow(i, `${esc(FN(i.facility_id))} · ${esc(ops.ST?.[i.status]?.ar || i.status)} · تأخر ${Math.max(1, Math.round(hrs(i.due_at) / 24))} يوم · ${esc(who(i))}`, i.assignee_id ? [i.assignee_id] : leads)).join('') : '<p class="co-empty">لا بلاغات متأخرة.</p>',
      noAs.length ? `<span class="muted small">${noAs.length} بلاغ مستلم بلا موظف مسند</span><button class="btn sm ghost" data-noas="1">${ico('bell')} ذكّري رئيس القسم</button>` : '')}
    ${sec('x', 'link', 'بين الأقسام', 'الإحالات المفتوحة بين تقنية المعلومات والأقسام الأخرى — هنا يضيع العمل عادة إن لم يُتابَع.', cross.length,
      cross.length ? cross.slice(0, 14).map(i => { const par = O.I[i.parent_id]; const dir = i.unit === 'IT' ? `من ${esc(ops.uname(par?.unit) || par?.unit || '')} إلى التقنية` : `من التقنية إلى ${esc(ops.uname(i.unit) || i.unit)}`;
        return irow(i, `${dir} · ${esc(ops.ST?.[i.status]?.ar || i.status)} · منذ ${Math.round(hrs(i.created_at) / 24)} يوم · ${esc(who(i))}`, i.assignee_id ? [i.assignee_id] : (i.unit === 'IT' ? leads : [])); }).join('') : '<p class="co-empty">لا إحالات مفتوحة بين الأقسام.</p>',
      `<a href="#/tsd">الإدارة الحية ‹</a>`)}
    ${sec('sys', 'pulse', 'الأنظمة والأجهزة', 'ما سُجّل متعطلاً في أصول تقنية المعلومات.', down.length,
      down.length ? down.map(a => `<div class="co-r"><div><b>${esc(a.code)} · ${esc(a.name)}</b><small>${esc(FN(a.facility_id))}${a.criticality === 'high' ? ' · <span class="bad">حرج</span>' : ''}</small></div><a class="btn sm" href="#/dept/IT/assets">افتح</a></div>`).join('') : `<p class="co-empty">${assets.length ? 'لا أنظمة أو أجهزة متعطلة.' : 'لم تُسجَّل أصول التقنية بعد — يمكن اقتراح ذلك في السلة.'}</p>`,
      `<a href="#/dept/IT/assets">أصول التقنية ‹</a>`)}
    ${sec('ib', 'inbox', 'مقترحاتي في السلة', 'كل ما ترمينه في السلة (فكرة، ملاحظة، مقترح تطوير، مشكلة متكررة) يصل لمدير النظام ليقرر فيه.', 0,
      ib.length ? ib.slice(0, 10).map(i => { const [l, c] = IB_ST[i.status] || [i.status, '']; return `<div class="co-r"><div><b>${esc(String(i.suggestion?.summary || i.body || '').slice(0, 110))}</b><small>${agoTxt(i.created_at)}${i.owner_id ? ' · عند ' + esc(N(i.owner_id)) : ''}</small></div><span class="badge ${c}">${l}</span></div>`; }).join('') : '<p class="co-empty">لم ترمِ شيئاً بعد. أول مقترح يبدأ من زر «ارمِ في السلة».</p>',
      `<a href="#/inbox">السلة ‹</a><button class="btn sm primary" id="itIdea2">${ico('plus')} مقترح جديد</button>`)}
    ${sec('task', 'check', 'مهامي', 'المسندة إليكِ، وما كلّفتِ به غيرك وتأخر.', lateGave.length + myTasks.filter(t => t.due_date && t.due_date < td).length,
      (myTasks.length || gave.length) ? [...myTasks.map(t => `<div class="co-r"><div><b>${esc(t.title)}</b><small>${t.due_date ? 'الموعد ' + t.due_date : 'بلا موعد'}${t.due_date && t.due_date < td ? ' · <span class="bad">متأخرة</span>' : ''}</small></div><a class="btn sm" href="#/work">افتح</a></div>`),
        ...lateGave.map(t => `<div class="co-r"><div><b>${esc(t.title)}</b><small>عند ${esc(t.assignee_name || N(t.assignee_id))} · تأخرت عن ${t.due_date}${nb(t.assignee_id)}</small></div><button class="btn sm" data-tk="${t.id}" data-u="${t.assignee_id}">${ico('bell')} ذكّري</button></div>`)].join('') : '<p class="co-empty">لا مهام مفتوحة.</p>',
      `<a href="#/work">المهام ‹</a>`)}
    </div></div>`;
  const re = () => mountIT(root);
  $$('[data-rt]', root).forEach(c => c.onchange = () => { R[c.dataset.rt] = c.checked; try { localStorage.setItem(dayKey, JSON.stringify(R)); } catch (e) { } c.closest('li').classList.toggle('done', c.checked); });
  $$('[data-go^="#itSec"]', root).forEach(a => a.onclick = e => { e.preventDefault(); $(a.dataset.go, root)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  try { if (localStorage.getItem('ahc_itc_fold')) $('#coLearn', root).classList.add('fold'); } catch (e) { }
  $('#coLearnX', root).onclick = () => { const v = !$('#coLearn', root).classList.contains('fold'); $('#coLearn', root).classList.toggle('fold', v); try { localStorage.setItem('ahc_itc_fold', v ? '1' : ''); } catch (e) { } };
  const idea = () => { location.hash = '#/inbox'; };
  $('#itIdea', root).onclick = idea; $('#itIdea2', root) && ($('#itIdea2', root).onclick = idea);
  const nudge = async (users, kind, title, body, link) => { const r = await q(sb.rpc('coord_nudge', { p_users: users, p_kind: kind, p_title: title, p_body: body, p_link: link })); if (r?.error) throw new Error(r.error === 'forbidden' ? 'غير مصرح' : r.error); return r; };
  const say = r => toast(r.sent ? 'أُرسل التذكير' : 'ذُكّر قبل أقل من 20 ساعة — لم يُكرَّر', r.sent ? '' : 'bad');
  const actOn = (b, fn) => b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { err(e); } await re(); };
  $$('[data-nd]', root).forEach(b => actOn(b, async () => { const i = O.I[+b.dataset.nd]; const u = b.dataset.u.split(',').filter(Boolean);
    const why = i.status === 'new' ? 'لم يُستلم بعد' : ops.isLate(i) ? 'تجاوز مهلته' : 'مفتوح بين الأقسام';
    say(await nudge(u, 'it_' + i.id, `متابعة: ${i.ref || ''} ${why}`, `${i.title || ''}${i.facility_id ? ' — ' + FN(i.facility_id) : ''}`, iLink(i))); }));
  $$('[data-noas]', root).forEach(b => actOn(b, async () => say(await nudge(leads, 'it_noas', `${noAs.length} بلاغ تقني مستلم بلا موظف مسند`, noAs.slice(0, 5).map(i => i.ref).join('، '), '#/dept/IT/work'))));
  $$('[data-tk]', root).forEach(b => actOn(b, async () => { const t = tasks.find(x => x.id == b.dataset.tk); say(await nudge([b.dataset.u], 'task', 'تذكير: مهمة تجاوزت موعدها', `${t.title} (${t.due_date})`, '#/work')); }));
}

// ---------- الترحيب أول مرة ثم الجولة
function welcome() {
  const first = (session.profile?.full_name || '').trim().split(' ')[0] || '';
  modal(`<div class="co-wel"><span class="co-wi">${ico('target')}</span><h2>أهلاً ${esc(first)} — أنت منسق المنصة</h2>
    <p>دورك أن تبقى المنصة حيّة ودقيقة: كل ما يصل يُفرز ويصل صاحبه، والمشاريع تُحدَّث كل أسبوع، والبيانات مكتملة، والمتأخر يُذكَّر، وما يحتاج قراراً يصل مدير القسم.</p>
    <div class="co-wg"><div>${ico('inbox')}<b>السلة</b><small>تفرز وتحوّل وتطلب الرأي</small></div><div>${ico('bell')}<b>التذكير</b><small>بضغطة لمن تأخر</small></div><div>${ico('check')}<b>البيانات</b><small>تتابع اكتمالها</small></div><div>${ico('sparkle')}<b>اسأل المنصة</b><small>إذا احتجت شيئاً</small></div></div>
    <p class="muted small">الجولة التعريفية دقيقتان: تمر على كل شاشة تحتاجها وتشرح ماذا تفعل فيها. تقدر تعيدها أي وقت من «الجولة التعريفية».</p>
    <div class="btnrow end"><button class="btn" data-k="later">لاحقاً</button><button class="btn primary" data-k="go">${ico('target')} ابدأ الجولة</button></div></div>`,
    { title: 'مرحباً بك', onOpen: (w, close) => $$('[data-k]', w).forEach(b => b.onclick = () => close(b.dataset.k)) })
    .then(k => { if (k === 'go') startTour(); else { try { localStorage.setItem(TOUR_KEY, 'later'); } catch (e) { } } });
}
export function startTour() {
  const mob = innerWidth <= 900;
  runTour([
    { route: '#/coord', title: 'مركز التنسيق — صفحتك الرئيسية', text: 'كل صباح تبدأ من هنا. الصفحة تجمع ما يحتاج حركة اليوم من كل المنصة، مرتّباً بالأولوية، وجنب كل بند زر إجرائه.' },
    { sel: '.co-learn', title: 'روتينك اليومي', text: 'خمس خطوات تأخذ نحو 20 دقيقة. علّم كل خطوة بعد إنجازها، وتتصفّر القائمة كل يوم. زر «افتح» يأخذك للمكان مباشرة.' },
    { sel: '.co-kpis', title: 'المؤشرات الست', text: 'الأخضر منتظم، والذهبي يحتاج متابعة، والأحمر متأخر. اضغط أي مؤشر ينقلك لقسمه.' },
    { sel: '#coSec-inbox', title: 'السلة', text: 'هنا ما لم يُفرز، ومن تأخر في اعتماد ما وصله أكثر من يومين، وطلبات الرأي المعلّقة. زر **ذكّر** يرسل له إشعاراً فورياً، ولا يتكرر للشخص نفسه خلال 20 ساعة.' },
    { sel: '#coSec-upd', title: 'التحديث الأسبوعي', text: 'المهندسون الذين لديهم مشاريع بلا تحديث منذ أكثر من أسبوع. **ذكّر** يرسل لكل مهندس قائمة مشاريعه ورابط «تحديثي الأسبوعي». يوم الأحد مناسب لتذكير الجميع.' },
    { sel: '#coSec-data', title: 'اكتمال البيانات', text: 'المشروع الناقص (المنشأة، المهندس، التواريخ، القيمة) لا يظهر صحيحاً في التقارير. اطلب الإكمال من المهندس، أو أرسل له المعلومة عبر السلة.' },
    { sel: '#coSec-task', title: 'المهام المتأخرة', text: 'كل مهمة تجاوزت موعدها مجمّعة بحسب الشخص. ذكّر صاحبها، وإن تكرر التأخر ارفعه لمدير القسم.' },
    { sel: '#coSec-fm', title: 'جولات المتابعة', text: 'جولة الأنظمة الشهرية تُعتمد قبل 5 من كل شهر. ذكّر مدير المرفق بضغطة، وإن لم يكن للمنشأة مدير مسند بلّغ مدير القسم.' },
    { route: '#/inbox?t=all', sel: '.ib-stg', alt: '.ib-kpis', title: 'لوحة السلة', text: 'مراحل كل ما يصل: وصل ← مقترح من المساعد ← بانتظار اعتماد المهندس ← منتهي. افتح أي عنصر لترى «قرار سريع» و«اطلب رأي» و«حوّل لمهندس».' },
    { sel: '.ib-own', alt: '.ib-tbl', title: 'عند من؟', text: 'كم عنصراً ينتظر كل شخص، وأقدمها كم يوماً. الجرس بجانب الاسم يذكّره مباشرة.' },
    { route: '#/ask', sel: '.ak-sugg', alt: '.ak-in', title: 'اسأل المنصة', text: 'اسأله بالعربي كما تتكلم: «وش اللي ينتظر متابعتي اليوم؟» أو «مين ما حدّث مشاريعه؟ جهّز لهم تذكير». يجيب من بيانات المنصة، ويجهّز لك مهمة أو رسالة أو قراراً، ولا ينفّذ شيئاً إلا بعد تأكيدك.' },
    { sel: mob ? '#fabBtn' : '#newBtn', alt: '#newBtn', title: '＋ جديد', text: 'من أي مكان: ارمِ موضوعاً في السلة، أو أنشئ مهمة لشخص، أو سجّل قراراً من اجتماع.' },
    { sel: '#bellhost', title: 'الإشعارات', text: 'يصلك هنا كل جديد: رد على طلب رأي، توضيح على عنصر، أو مهمة. فعّل إشعارات الجوال من «الإعدادات» حتى لا يفوتك شيء.' },
    { route: '#/coord', title: 'جاهز', text: 'القاعدة الذهبية: أنت تنسّق ولا تنفّذ نيابة عن المهندس. التنفيذ والاعتماد عنده، ودورك أن يصل كل شيء لصاحبه في وقته، وأن ترفع لمدير القسم ما يحتاج قراره.\nالدليل الكامل في «دليل المنسق» متى احتجته.' },
  ], { key: TOUR_KEY });
}

// ---------- «＋ جديد» للمنسق
export async function coordNew() {
  const k = await modal(`<div class="co-new">${[['inbox', 'inbox', 'ارمِ في السلة', 'موضوع أو صورة أو ملف لشخص يتابعه'], ['task', 'check', 'مهمة لشخص', 'عمل محدد بموعد'], ['dec', 'flag', 'سجّل قراراً', 'من اجتماع أو توجيه'], ['ask', 'sparkle', 'اسأل المنصة', 'سؤال أو تقرير أو خطاب']].map(([k, i, t, s]) => `<button type="button" data-k="${k}">${ico(i)}<b>${t}</b><small>${s}</small></button>`).join('')}</div>`,
    { title: 'جديد', onOpen: (w, close) => $$('[data-k]', w).forEach(b => b.onclick = () => close(b.dataset.k)) });
  if (k === 'inbox') location.hash = isITC() ? '#/inbox' : '#/inbox?t=all';
  if (k === 'ask') location.hash = '#/ask';
  if (k === 'task' || k === 'dec') {
    const [P, U] = await Promise.all([q(sb.from('projects').select('id,name').eq('archived', false).order('name')), q(sb.from('profiles').select('id,full_name,role').not('role', 'in', '(pending,disabled,contractor,requester)').order('full_name'))]);
    const pOpt = sel('pid', [['', '— بلا مشروع —'], ...P.map(p => [p.id, p.name])], '');
    const in7 = new Date(Date.now() + 7 * 864e5).toLocaleDateString('sv-SE');
    await modal(k === 'task' ? `<form id="nF" class="pgrid">${field('المهمة *', inp('title', '', 'required'), 'wide')}${field('إلى *', sel('to', [['', '— اختر —'], ...U.map(u => [u.id, u.full_name])], ''))}${field('الموعد', inp('due', in7, 'type="date"'))}${field('الأولوية', sel('prio', [['normal', 'عادية'], ['high', 'عالية'], ['urgent', 'عاجلة'], ['low', 'منخفضة']], 'normal'))}${field('مشروع مرتبط', pOpt)}${field('التفاصيل', '<textarea name="det" rows="2"></textarea>', 'wide')}<div class="btnrow end wide"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">إنشاء</button></div></form>`
      : `<form id="nF" class="pgrid">${field('نص القرار *', '<textarea name="t" rows="3" required placeholder="مثال: اعتماد … والمسؤول … قبل …"></textarea>', 'wide')}${field('مشروع مرتبط', pOpt, 'wide')}<p class="muted small wide m0">يُسجَّل في «سجل القرارات» ويظهر في محادثة القسم.</p><div class="btnrow end wide"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">تسجيل</button></div></form>`,
      { title: k === 'task' ? 'مهمة لشخص' : 'تسجيل قرار', wide: true, onOpen: (w, close) => { $('#nF', w).onsubmit = async e => { e.preventDefault(); const v = formData(e.target);
        try { if (k === 'task') { if (!v.to) return toast('اختر الشخص', 'bad'); await q(sb.from('tasks').insert({ title: v.title.trim(), details: v.det || null, assignee_id: v.to, assignee_name: U.find(u => u.id === v.to)?.full_name || '', due_date: v.due || null, priority: v.prio, project_id: v.pid || null, created_by: ME() })); toast('أُنشئت المهمة'); }
          else { const m = await q(sb.from('chat_messages').insert({ room: 'team', body: 'قرار: ' + v.t.trim(), project_id: v.pid || null }).select('id').single()); const r = await q(sb.rpc('chat_mark', { p_id: m.id, p_kind: 'decision', p_payload: {} })); if (r?.error) throw new Error('تعذّر تسجيل القرار'); toast('سُجّل القرار'); }
          close(); } catch (x) { err(x); } }; } });
  }
}

// ---------- دليل المنسق
function guide(root) {
  const S = [
    ['target', 'دورك وحدوده', `<p>منسق المنصة هو من يُبقي المنصة حيّة ودقيقة: يتابع أن كل ما يصل يُفرز ويصل صاحبه، وأن المشاريع تُحدَّث أسبوعياً، وأن البيانات مكتملة، وأن المتأخر يُذكَّر، وأن ما يحتاج قراراً يصل مدير القسم.</p>
      <div class="co-gt"><div class="ok"><b>تستطيع</b><ul><li>رؤية كل المشاريع والمؤشرات والمتابعة</li><li>إدارة السلة: الفرز، التحويل، طلب الرأي، التذكير</li><li>إنشاء مهام لأي موظف، وتسجيل القرارات</li><li>تذكير المهندسين ومدراء المرافق بضغطة</li><li>رفع المستندات، والمحادثة، و«اسأل المنصة»</li></ul></div>
      <div class="no"><b>لا تستطيع (عمداً)</b><ul><li>اعتماد عناصر السلة نيابة عن المهندس المسؤول</li><li>تعديل بيانات المشاريع المالية أو مراحلها</li><li>اعتماد المستخلصات أو الصرف</li><li>إدارة المستخدمين والصلاحيات</li><li>حذف ما أنشأه غيرك</li></ul></div></div>`],
    ['sun', 'الروتين اليومي (نحو 20 دقيقة)', `<ol><li><b>افرز السلة</b>: افتح «لوحة السلة» ← المفتوح. لكل عنصر: راجع اقتراح المساعد، ثم «جهّز الفرز» (يذهب للمهندس ليعتمده) أو «حوّل لمهندس» أو «اطلب رأي».</li><li><b>ذكّر المتأخر</b>: من «مركز التنسيق» ← السلة، اضغط «ذكّر» لكل من عنده عناصر أكثر من يومين.</li><li><b>التحديث الأسبوعي</b>: راجع قائمة المهندسين، وذكّر من تجاوز أسبوعاً.</li><li><b>المهام المتأخرة</b>: ذكّر أصحابها، وإن تكرر التأخر ارفعه.</li><li><b>اكتب لمدير القسم</b>: من «اسأل المنصة»: «جهّز ملخص التنسيق لليوم».</li></ol>`],
    ['calendar', 'الأسبوعي والشهري', `<ul><li><b>الأحد</b>: ذكّر الجميع بالتحديث الأسبوعي («ذكّر الجميع» في قسم التحديث).</li><li><b>الأربعاء</b>: راجع «جودة البيانات» واطلب إكمال النواقص.</li><li><b>الخميس</b>: ملخص أسبوعي لمدير القسم من «اسأل المنصة» (ما أُنجز، ما تأخر عند من، ما يحتاج قراراً) — صدّره PDF.</li><li><b>من 3 إلى 5 من كل شهر</b>: تابع اعتماد جولات المتابعة الشهرية، وذكّر مدراء المرافق.</li></ul>`],
    ['inbox', 'السلة خطوة بخطوة', `<ul><li><b>قرار سريع</b>: افتح العنصر واختر وجهته: تحديث على مشروع، مشروع جديد، مهمة لشخص، مستند رسمي، تحدٍّ، قرار، أو استبعاد. بصفتك منسقاً يُحفظ اختيارك «فرزاً جاهزاً» ويذهب للمسؤول ليعتمده.</li><li><b>حوّل لمهندس</b>: إن كان العنصر يخص مشروع مهندس آخر.</li><li><b>اطلب رأي</b>: ترسل العنصر لشخص بسؤال (مثلاً لمدير القسم: «نحوّله لمشروع جديد؟»)، فيبقى عنده حتى يرد ثم يرجع لك برأيه.</li><li><b>اطلب توضيحاً</b>: إن لم يكن العنصر واضحاً، يُسأل من رماه.</li><li>المساعد يقرأ النص والصور والـPDF ويقترح؛ راجع اقتراحه ولا تعتمده دون قراءة.</li></ul>`],
    ['sparkle', 'اسأل المنصة', `<p>اكتب كما تتكلم. أمثلة:</p><ul><li>«وش اللي ينتظر متابعتي اليوم؟»</li><li>«مين ما حدّث مشاريعه هالأسبوع؟ جهّز لهم تذكير»</li><li>«وش وضع مشروع مدخل العمران؟»</li><li>«اكتب محضر اجتماع اليوم مع المقاول: …» ثم صدّره PDF بهوية التجمع.</li><li>«وش أسوي مع مشروع … متأخر؟» — يعرض لك خيارات بإيجابياتها وسلبياتها وتوصية.</li></ul><p class="muted">لا يُنفَّذ أي إجراء إلا بعد ضغطك «تأكيد». ما خارج صلاحيتك يقترح لك رفعه لمدير القسم.</p>`],
    ['pulse', 'المتابعة (الأنظمة الحرجة)', `<ul><li>كل منشأة لها جولة شهرية لأنظمتها يعتمدها مدير المرفق قبل 5 من الشهر. «المراكز الصحية» منشأة واحدة تجمع كل المراكز.</li><li>تابع من «مركز التنسيق» ← جولات المتابعة، وذكّر بضغطة.</li><li>الملاحظة بلا موعد معالجة لا تُتابع: نبّه صاحبها ليحدد الموعد.</li><li>«الملخص التنفيذي» في المتابعة هو ما تراه الإدارة؛ راجعه قبل أي اجتماع.</li></ul>`],
    ['flag', 'متى ترفع لمدير القسم', `<ul><li>موضوع جديد يحتاج قراراً (مشروع جديد، ميزانية، تعارض).</li><li>تأخر متكرر عند الشخص نفسه بعد تذكيرين.</li><li>منشأة بلا مدير مرفق، أو مشروع بلا مهندس.</li><li>أي طلب خارج صلاحيتك.</li></ul><p>الطريقة: «اطلب رأي» على عنصر السلة، أو موضوع في السلة له، أو من «اسأل المنصة»: «ارفع لمدير القسم موضوع …».</p>`],
  ];
  root.innerHTML = `<div class="co co-guide"><div class="co-hero"><div><small>منسق المنصة</small><h1>دليل المنسق</h1><p>كل ما تحتاجه لتعرف ماذا تفعل ومتى وأين. ارجع له متى احتجت.</p></div><div class="co-ha"><button class="btn" id="coTour">${ico('target')} الجولة التعريفية</button><a class="btn primary" href="#/coord">${ico('target')} مركز التنسيق</a></div></div>
    <div class="co-gl">${S.map(([i, t, b], n) => `<details class="co-gs" ${n < 2 ? 'open' : ''}><summary><span class="co-si">${ico(i)}</span><b>${t}</b>${ico('chev')}</summary><div>${b}</div></details>`).join('')}</div></div>`;
  $('#coTour', root).onclick = () => startTour();
}
