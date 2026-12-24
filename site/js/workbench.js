// ===== منضدة العمل: «تحديثي الأسبوعي» (تحديث كل المشاريع من شاشة واحدة) + «جودة البيانات» (إكمال الناقص بتحرير مباشر) =====
import { sb, q, session, isAdmin, canEdit, today, stageOf, endOf } from './api.js';
import { $, $$, esc, money, dateAr, toast, err, ico, parseMoney, modal } from './ui.js';
import { bindMic, analyzeUpdate, openScan, canSmart, facMatch } from './smart.js';

const ACTIVE = ['study', 'request', 'approval', 'tender', 'award', 'execution', 'handover', 'onhold'];
const WEEK = 7 * 864e5;
const days = d => d ? Math.floor((Date.now() - new Date(d)) / 864e5) : null;
const mine = p => isAdmin() || p.engineer_id === session.user.id;
const toNum = v => { const t = parseMoney(v); return t === '' ? null : Number(t); };

async function base() {
  const [projects, act, profiles, facilities] = await Promise.all([
    q(sb.from('projects').select('id,name,ref,stage,facility,facility_id,engineer_id,engineer_name,contractor,budget,contract_base,contract_extra,contract_value,start_date,end_date,revised_end_date,progress_planned,progress_actual,progress_mode,status_note,updated_at,archived').eq('archived', false)),
    q(sb.from('v_project_activity').select('*')),
    q(sb.from('profiles').select('id,full_name,role').order('full_name')),
    q(sb.from('facilities').select('id,name').eq('active', true).order('sort').order('name'))]);
  const A = {}; act.forEach(r => A[r.project_id] = r.last_activity);
  const eng = profiles.filter(p => ['admin', 'engineer'].includes(p.role));
  const pname = p => profiles.find(x => x.id === p.engineer_id)?.full_name || p.engineer_name || '—';
  projects.forEach(p => { p._act = A[p.id] || p.updated_at; p._eng = pname(p); });
  return { projects: projects.filter(p => ACTIVE.includes(p.stage)), eng, facilities };
}
const stg = s => { const x = stageOf(s); return `<span class="badge" style="background:${x.color}1f;color:${x.color}">${esc(x.ar)}</span>`; };
const engChips = (list, cur) => isAdmin() ? `<div class="wb-chips"><button class="wb-chip ${!cur ? 'on' : ''}" data-eng="">الكل</button>${list.map(e => `<button class="wb-chip ${cur === e.id ? 'on' : ''}" data-eng="${e.id}">${esc(e.full_name)}</button>`).join('')}</div>` : '';

// ================= تحديثي الأسبوعي =================
export async function mountMyUpdate(root, params) {
  if (!canEdit()) { root.innerHTML = '<div class="empty-boq">هذه الصفحة لمهندسي المشاريع</div>'; return; }
  const B = await base();
  let who = isAdmin() ? (params.get('e') || '') : session.user.id;
  const draft = {}, photos = {}, SM = { text: '', res: null, busy: false };
  if (params.get('talk')) { try { SM.res = JSON.parse(sessionStorage.getItem('ahc_talk') || 'null'); sessionStorage.removeItem('ahc_talk'); } catch (e) { } }
  const draw = () => {
    const rows = B.projects.filter(p => ['execution', 'handover', 'award', 'onhold'].includes(p.stage) && (!who || p.engineer_id === who) && (isAdmin() || p.engineer_id === session.user.id))
      .sort((a, b) => (a._act || '').localeCompare(b._act || ''));
    const done = rows.filter(p => Date.now() - new Date(p._act) < WEEK).length;
    const pct = rows.length ? Math.round(done / rows.length * 100) : 100;
    root.innerHTML = `<div class="toolbar"><h1 class="pagetitle">${ico('edit')} تحديثي الأسبوعي</h1><span class="sp"></span><a class="btn" href="#/quality">${ico('check')} جودة البيانات</a></div>
      <div class="wb-hero"><div><b>${done} من ${rows.length}</b><span>مشاريع محدّثة خلال آخر 7 أيام</span></div><div class="wb-ring" style="--p:${pct}"><span>${pct}%</span></div>
      <p>حدّث نسبة الإنجاز والحالة واكتب سطراً عمّا تم، ثم «حفظ الكل». وإن لم يتغير شيء اضغط «لا تغيير» ليُحتسب المشروع محدّثاً.</p></div>
      ${canSmart() ? smartBox() : ''}
      ${engChips(B.eng, who)}
      ${rows.length ? `<div class="wb-list">${rows.map(row).join('')}</div>` : '<div class="empty-boq">لا توجد مشاريع تحت التنفيذ مسندة إليك</div>'}
      <div class="wb-bar" id="wbBar" hidden><span id="wbN"></span><button class="btn" id="wbUndo">تراجع</button><button class="btn primary" id="wbSave">${ico('check')} حفظ الكل</button></div>`;
    bind(); refreshBar();
  };
  // ===== حدّث بكلامك (كتابة أو صوت) → المساعد يعبّي الخانات وأنت تراجع وتحفظ
  const smartBox = () => `<div class="sm-box"><div class="sm-h"><span class="ak-logo sm">${ico('sparkle')}</span><div><b>حدّث بكلامك</b><small>اكتب أو تكلّم عن مشاريعك كأنك ترسل رسالة، والمساعد يعبّي الخانات وأنت تراجع ثم «حفظ الكل»</small></div><span class="sp"></span><button type="button" class="btn sm" id="smScan">${ico('camera')} قراءة مستند</button></div>
    <div class="sm-in"><textarea id="smT" rows="2" placeholder="مثال: النعيم خلصنا صبة السقف وصرنا تقريباً 45٪ ومتأخرين أسبوع بسبب توريد الحديد، ومولد العيون ما تغير شي" ${SM.busy ? 'disabled' : ''}>${esc(SM.text)}</textarea><button type="button" class="sm-mic" id="smMic" aria-label="تحدّث">${ico('mic')}</button></div>
    <div class="sm-f"><button type="button" class="btn primary" id="smGo" ${SM.busy ? 'disabled' : ''}>${SM.busy ? '<span class="ak-typing sm"><i></i><i></i><i></i></span> يحلّل…' : ico('sparkle') + ' حلّل وعبّئ'}</button><small class="muted" id="smHint"></small></div>
    ${SM.res ? resHtml(SM.res) : ''}</div>`;
  const chg = (a, b, suf = '%') => a === null || a === undefined || a === b ? '' : `<span class="sm-c">${b}${suf} ← <b>${a}${suf}</b></span>`;
  const resHtml = R => { const U = R.updates || [];
    return `<div class="sm-out">${U.length ? `<div class="sm-oh"><b>فهمت ${U.length} ${U.length === 1 ? 'تحديثاً' : 'تحديثات'}</b><span class="sp"></span><button type="button" class="btn sm primary" id="smApply">${ico('check')} عبّئ المحدد في الخانات</button></div>
      ${U.map((u, i) => `<label class="sm-u ${u.unsure ? 'unsure' : ''}"><input type="checkbox" data-u="${i}" ${u.unsure ? '' : 'checked'}><div><b>${esc(u.name)}</b>${u.unsure ? '<span class="badge warn">تأكد من المشروع</span>' : ''}
        <div class="sm-cs">${chg(u.progress_actual, u.was.actual)}${u.progress_planned !== null ? '<span class="muted small">المخطط</span>' + chg(u.progress_planned, u.was.planned) : ''}${u.status && u.status !== u.was.status ? `<span class="sm-c">الحالة ← <b>${esc(u.status)}</b></span>` : ''}</div>
        ${u.note ? `<p>${esc(u.note)}</p>` : ''}${u.quote ? `<small class="muted">«${esc(u.quote)}»</small>` : ''}</div></label>`).join('')}` : '<p class="muted">لم أتعرف على مشاريع في الكلام — اذكر اسم المشروع أو المنشأة.</p>'}
      ${(R.unmatched || []).length ? `<div class="alert warn small">${ico('alert')} لم أطابق: ${esc(R.unmatched.join(' · '))}</div>` : ''}${R.usage?.cost ? `<small class="muted">التكلفة ${R.usage.cost}$</small>` : ''}</div>`; };
  const bindSmart = () => {
    const ta = $('#smT', root); if (!ta) return;
    ta.oninput = () => { SM.text = ta.value; }; bindMic($('#smMic', root), ta, $('#smHint', root));
    $('#smScan', root).onclick = () => openScan();
    $('#smGo', root).onclick = async () => { const t = ta.value.trim(); if (!t) return ta.focus(); SM.text = t; SM.busy = true; SM.res = null; draw();
      try { SM.res = await analyzeUpdate(t, isAdmin() ? who : ''); } catch (e) { err(e); } SM.busy = false; draw(); };
    const ap = $('#smApply', root); if (ap) ap.onclick = () => { let n = 0;
      $$('[data-u]', root).filter(c => c.checked).forEach(c => { const u = SM.res.updates[+c.dataset.u], p = B.projects.find(x => x.id === u.project_id); if (!p) return; const d = draft[p.id] = draft[p.id] || {};
        if (u.progress_actual !== null && p.progress_mode !== 'schedule' && u.progress_actual !== Number(p.progress_actual || 0)) d.progress_actual = u.progress_actual;
        if (u.progress_planned !== null && p.progress_mode !== 'schedule' && u.progress_planned !== Number(p.progress_planned || 0)) d.progress_planned = u.progress_planned;
        if (u.status) { const sv = u.status === 'منتظم' ? '' : u.status; if (sv !== (p.status_note || '')) d.status_note = sv; }
        if (u.note) d.note = u.note; if (!Object.keys(d).length) d._same = true; n++; });
      if (!n) return toast('اختر تحديثاً واحداً على الأقل', 'bad');
      SM.res = null; SM.text = ''; if (who && isAdmin()) { /* إبقاء التصفية */ } draw();
      toast(`عُبّئت ${n} ${n === 1 ? 'مشروع' : 'مشاريع'} — راجعها ثم «حفظ الكل»`); root.querySelector('.wb-row.dirty')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  };
  const row = p => {
    const d = draft[p.id] || {}, sched = p.progress_mode === 'schedule';
    const pa = d.progress_actual ?? Number(p.progress_actual || 0), pp = d.progress_planned ?? Number(p.progress_planned || 0);
    const ago = days(p._act), fresh = ago !== null && ago < 7, late = endOf(p) && endOf(p) < today() && p.stage === 'execution';
    return `<div class="wb-row ${Object.keys(d).length ? 'dirty' : ''}" data-id="${p.id}">
      <div class="wb-h"><a href="#/project/${p.id}/overview"><b>${esc(p.name)}</b></a>${stg(p.stage)}
        <span class="wb-ago ${fresh ? 'ok' : ago > 14 ? 'bad' : 'warn'}">${ico('clock')} ${ago === 0 ? 'محدّث اليوم' : 'آخر تحديث قبل ' + ago + ' يوم'}</span>
        ${isAdmin() ? `<span class="muted small">${esc(p._eng)}</span>` : ''}${late ? `<span class="badge bad">تجاوز موعد الانتهاء ${dateAr(endOf(p))}</span>` : ''}</div>
      <div class="wb-g">
        <label class="wb-f"><span>الإنجاز الفعلي</span><div class="wb-rng"><input type="range" min="0" max="100" step="1" value="${pa}" data-k="progress_actual" ${sched ? 'disabled' : ''}><input type="number" inputmode="numeric" min="0" max="100" value="${pa}" data-k="progress_actual" ${sched ? 'disabled' : ''}><i>%</i></div></label>
        <label class="wb-f"><span>المخطط</span><div class="wb-rng"><input type="range" min="0" max="100" step="1" value="${pp}" data-k="progress_planned" ${sched ? 'disabled' : ''}><input type="number" inputmode="numeric" min="0" max="100" value="${pp}" data-k="progress_planned" ${sched ? 'disabled' : ''}><i>%</i></div></label>
        <label class="wb-f wb-s"><span>الحالة</span><div class="wb-seg">${[['', 'منتظم'], ['متأخر', 'متأخر'], ['متعثر', 'متعثر']].map(([v, t]) => `<button type="button" data-st="${v}" class="${(d.status_note ?? (p.status_note || '')) === v ? 'on' : ''}">${t}</button>`).join('')}</div></label>
        <label class="wb-f wb-n"><span>ما تم هذا الأسبوع / الخطوة التالية</span><input type="text" data-k="note" value="${esc(d.note || '')}" placeholder="مثال: صب سقف الدور الأول، والأسبوع القادم أعمال البلوك"></label>
        <div class="wb-acts"><label class="btn sm wb-ph" title="صورة من الموقع">${ico('camera')} ${photos[p.id] ? 'تغيير الصورة' : 'صورة'}<input type="file" accept="image/*" hidden data-ph></label>
        <button type="button" class="btn sm wb-same" ${fresh && !Object.keys(d).length ? 'disabled' : ''}>${ico('check')} لا تغيير</button></div>
        ${photos[p.id] ? `<div class="wb-thumb"><img src="${photos[p.id].url}" alt=""><button type="button" class="x" data-phx title="إزالة">✕</button></div>` : ''}
      </div>${sched ? '<div class="muted small">الإنجاز محسوب من الجدول الزمني — حدّثه من صفحة الجدول</div>' : ''}</div>`;
  };
  const refreshBar = () => { const n = Object.keys(draft).length; if (!$('#wbBar')) return; $('#wbBar').hidden = !n; if (n) $('#wbN').textContent = `${n} ${n === 1 ? 'مشروع معدّل' : 'مشاريع معدّلة'} لم تُحفظ`; };
  const set = (id, k, v) => { const p = B.projects.find(x => x.id === id); const orig = k === 'note' ? '' : k === 'status_note' ? (p.status_note || '') : Number(p[k] || 0);
    draft[id] = draft[id] || {}; delete draft[id]._same; if (v === orig) delete draft[id][k]; else draft[id][k] = v; if (!Object.keys(draft[id]).length) delete draft[id];
    root.querySelector(`.wb-row[data-id="${id}"]`).classList.toggle('dirty', !!draft[id]); refreshBar(); };
  const bind = () => {
    $$('.wb-chip', root).forEach(b => b.onclick = () => { if (Object.keys(draft).length && !window.confirm('توجد تعديلات لم تُحفظ، هل تتجاهلها؟')) return; for (const k in draft) delete draft[k]; who = b.dataset.eng; history.replaceState(null, '', '#/myupdate' + (who ? '?e=' + who : '')); draw(); });
    $$('.wb-row', root).forEach(r => { const id = r.dataset.id;
      $$('input[data-k]', r).forEach(i => i.oninput = () => { const k = i.dataset.k; let v = k === 'note' ? i.value.trim() : Math.max(0, Math.min(100, Math.round(toNum(i.value) || 0)));
        if (k !== 'note') $$(`input[data-k="${k}"]`, r).forEach(o => { if (o !== i) o.value = v; }); set(id, k, v); });
      $$('[data-st]', r).forEach(b => b.onclick = () => { $$('[data-st]', r).forEach(x => x.classList.toggle('on', x === b)); set(id, 'status_note', b.dataset.st); });
      $('[data-ph]', r).onchange = e => { const f = e.target.files[0]; if (!f) return; photos[id] = { file: f, url: URL.createObjectURL(f) }; draft[id] = draft[id] || {}; draft[id]._photo = true; draw(); };
      const px = $('[data-phx]', r); if (px) px.onclick = () => { delete photos[id]; if (draft[id]) { delete draft[id]._photo; if (!Object.keys(draft[id]).length) delete draft[id]; } draw(); };
      $('.wb-same', r).onclick = async e => { e.target.disabled = true; try { await save({ [id]: { _same: true } }); } catch (x) { e.target.disabled = false; } };
    });
    bindSmart();
    if ($('#wbSave')) { $('#wbSave').onclick = () => save(draft); $('#wbUndo').onclick = () => { for (const k in draft) delete draft[k]; draw(); }; }
  };
  const save = async set => {
    const ids = Object.keys(set); if (!ids.length) return; const btn = $('#wbSave'); if (btn) btn.disabled = true;
    try {
      for (const id of ids) { const d = set[id], p = B.projects.find(x => x.id === id), upd = {};
        ['progress_actual', 'progress_planned'].forEach(k => { if (d[k] !== undefined) upd[k] = d[k]; });
        if (d.status_note !== undefined) upd.status_note = d.status_note || null;
        if (Object.keys(upd).length) { const { error } = await sb.from('projects').update(upd).eq('id', id); if (error) throw error; Object.assign(p, upd); }
        const parts = []; if (d.note) parts.push(d.note);
        if (upd.progress_actual !== undefined) parts.push(`الإنجاز الفعلي ${upd.progress_actual}%`);
        if (upd.progress_planned !== undefined) parts.push(`المخطط ${upd.progress_planned}%`);
        if (d.status_note !== undefined) parts.push(`الحالة: ${d.status_note || 'منتظم'}`);
        if (d._photo && photos[id]) parts.push('صورة من الموقع مرفقة');
        const body = d._same && !parts.length ? 'تحديث أسبوعي: لا تغيير على حالة المشروع' : 'تحديث أسبوعي — ' + parts.join(' · ');
        const { data: ins, error } = await sb.from('project_updates').insert({ project_id: id, kind: 'note', body, happened_on: today(), created_by: session.user.id }).select('id').single(); if (error) throw error;
        if (d._photo && photos[id]) { try { const { uploadAttachment } = await import('./attach.js'); await uploadAttachment(photos[id].file, 'pupd:' + ins.id, id); delete photos[id]; } catch (x) { err(x); } }
        p._act = new Date().toISOString(); delete draft[id]; }
      toast(ids.length === 1 ? 'تم حفظ التحديث' : `تم حفظ ${ids.length} تحديثات`); draw();
    } catch (e) { err(e); if (btn) btn.disabled = false; }
  };
  window.addEventListener('beforeunload', e => { if (Object.keys(draft).length && location.hash.startsWith('#/myupdate')) { e.preventDefault(); e.returnValue = ''; } });
  draw();
  const fp = params.get('p'); if (fp) setTimeout(() => { const r = root.querySelector(`.wb-row[data-id="${CSS.escape(fp)}"]`); if (r) { r.scrollIntoView({ block: 'center' }); r.classList.add('wb-flash'); setTimeout(() => r.classList.remove('wb-flash'), 1600); } }, 120);
}

// ================= جودة البيانات =================
const RULES = [
  ['facility_id', 'المنشأة', () => true],
  ['engineer_id', 'مدير المشروع', () => true],
  ['budget', 'الميزانية التقديرية', s => ['study', 'request', 'approval', 'tender', 'award'].includes(s)],
  ['contractor', 'المقاول', s => ['award', 'execution', 'handover'].includes(s)],
  ['contract_base', 'قيمة العقد', s => ['award', 'execution', 'handover'].includes(s)],
  ['start_date', 'المباشرة', s => ['execution', 'handover'].includes(s)],
  ['end_date', 'الانتهاء', s => ['execution', 'handover'].includes(s)]];
const empty = v => v === null || v === undefined || v === '' || v === 0;
export const isMulti = t => /جميع|عدة|مواقع|مستشفيات|\+| و(مدخل|مستشفى|الأمير|الامير)/.test(t || '');
const lacks = (p, k) => k === 'facility_id' ? (empty(p.facility_id) && !isMulti(p.facility)) : empty(p[k]);
export const missingOf = p => RULES.filter(([k, , when]) => when(p.stage) && lacks(p, k));
export const requiredOf = p => RULES.filter(([, , when]) => when(p.stage));
export function qualityScore(projects) { let req = 0, ok = 0; projects.forEach(p => { const r = requiredOf(p); req += r.length; ok += r.length - missingOf(p).length; }); return req ? Math.round(ok / req * 100) : 100; }

// خانة الإدخال المناسبة للحقل، والتعديل الذي يُحفظ منها (يستعملهما جدول الجودة ونافذة «أكمل» في «يومي»)
function ctlFor(B, p, k) { const v = p[k]; let ctl;
    if (k === 'facility_id') ctl = `<select data-k="${k}"><option value="">— اختر —</option><option value="multi" ${!v && isMulti(p.facility) ? 'selected' : ''}>عدة منشآت / جميع المرافق</option>${B.facilities.map(f => `<option value="${f.id}" ${f.id === v ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>${!v && p.facility ? `<small class="muted">نصاً: ${esc(p.facility)}</small>` : ''}`;
    else if (k === 'engineer_id') ctl = isAdmin() ? `<select data-k="${k}"><option value="">— اختر —</option>${B.eng.map(e => `<option value="${e.id}" ${e.id === v ? 'selected' : ''}>${esc(e.full_name)}</option>`).join('')}</select>` : esc(p._eng);
    else if (k.endsWith('_date')) ctl = `<input type="date" data-k="${k}" value="${v || ''}">`;
    else if (k === 'budget' || k === 'contract_base') ctl = `<input data-k="${k}" inputmode="decimal" dir="ltr" value="${v ? Number(v).toLocaleString('en') : ''}" placeholder="بالريال">`;
    else ctl = `<input data-k="${k}" value="${esc(v || '')}" placeholder="اسم المقاول">`;
    return ctl;
  }
function patchFor(B, p, k, raw) {
  let v = String(raw || '').trim(); const upd = {};
  if (k === 'facility_id' && v === 'multi') { upd.facility_id = null; upd.facility = isMulti(p.facility) ? p.facility : 'عدة منشآت'; }
  else if (k === 'facility_id') { v = v ? +v : null; upd.facility_id = v; if (v) upd.facility = B.facilities.find(f => f.id === v)?.name || p.facility; }
  else if (k === 'engineer_id') { v = v || null; upd.engineer_id = v; upd.engineer_name = B.eng.find(e => e.id === v)?.full_name || p.engineer_name; }
  else if (k === 'budget') upd.budget = toNum(v);
  else if (k === 'contract_base') { const n = toNum(v); upd.contract_base = n; upd.contract_value = n === null ? null : n + Number(p.contract_extra || 0); }
  else upd[k] = v || null;
  return upd;
}

export async function mountQuality(root, params) {
  let B = await base();
  let who = params.get('e') || (isAdmin() ? '' : session.user.id), onlyMissing = params.get('all') !== '1';
  const draw = () => {
    const pool = B.projects.filter(p => !who || p.engineer_id === who);
    const rows = pool.filter(p => !onlyMissing || missingOf(p).length).sort((a, b) => missingOf(b).length - missingOf(a).length || a.name.localeCompare(b.name, 'ar'));
    const sc = qualityScore(pool), miss = pool.reduce((a, p) => a + missingOf(p).length, 0);
    const byField = RULES.map(([k, n]) => [n, pool.filter(p => missingOf(p).some(m => m[0] === k)).length]).filter(x => x[1]);
    root.innerHTML = `<div class="toolbar"><h1 class="pagetitle">${ico('check')} جودة البيانات</h1><span class="sp"></span>${canSmart() && pool.some(p => missingOf(p).some(m => m[0] === 'facility_id') && mine(p)) ? `<button class="btn primary" id="qFac">${ico('sparkle')} اقتراح المنشآت تلقائياً</button>` : ''}${canEdit() ? `<a class="btn" href="#/myupdate">${ico('edit')} تحديثي الأسبوعي</a>` : ''}</div>
      <div class="wb-hero"><div><b>${miss ? miss + ' حقلاً ناقصاً' : 'البيانات مكتملة'}</b><span>في ${pool.length} مشروعاً نشطاً — المؤشرات والتقارير تُبنى على هذه الحقول</span></div><div class="wb-ring" style="--p:${sc}"><span>${sc}%</span></div>
      <div class="wb-miss">${byField.map(([n, c]) => `<span class="wb-mchip">${esc(n)} <b>${c}</b></span>`).join('')}</div></div>
      ${engChips(B.eng, who)}
      <div class="wb-tools"><label class="wb-tg"><input type="checkbox" id="qOnly" ${onlyMissing ? 'checked' : ''}> الناقص فقط</label><span class="muted small">اضغط على أي خانة حمراء وأدخل القيمة؛ يُحفظ تلقائياً عند الخروج من الخانة</span></div>
      ${rows.length ? `<div class="pcard flat" style="overflow:auto"><table class="lst wb-grid"><thead><tr><th>المشروع</th><th>المرحلة</th>${RULES.map(r => `<th>${r[1]}</th>`).join('')}</tr></thead><tbody>${rows.map(rowQ).join('')}</tbody></table></div>` : '<div class="empty-boq">لا توجد بيانات ناقصة 👌</div>'}`;
    bindQ();
  };
  const cell = (p, k) => {
    const need = RULES.find(r => r[0] === k)[2](p.stage), ed = mine(p) && canEdit(), v = p[k];
    if (!need) return '<td class="wb-na">—</td>';
    const miss = lacks(p, k), cls = miss ? 'wb-miss-c' : 'wb-ok-c';
    if (!ed) return `<td class="${cls}">${miss ? 'ناقص' : esc(show(p, k))}</td>`;
    if (!miss) return `<td class="${cls}"><button type="button" class="wb-val" data-ed="${k}" title="تعديل">${esc(show(p, k))}</button></td>`;
    return `<td class="${cls}">${ctlOf(p, k)}</td>`;
  };
  const ctlOf = (p, k) => ctlFor(B, p, k);
  const show = (p, k) => k === 'facility_id' ? (B.facilities.find(f => f.id === p[k])?.name || p.facility || '') : k === 'engineer_id' ? p._eng : k.endsWith('_date') ? dateAr(p[k]) : (k === 'budget' || k === 'contract_base') ? money(p[k]) : p[k];
  const rowQ = p => `<tr data-id="${p.id}"><td><a href="#/project/${p.id}/overview"><b>${esc(p.name)}</b></a><br><span class="muted small">${esc(p._eng)}</span></td><td>${stg(p.stage)}</td>${RULES.map(r => cell(p, r[0])).join('')}</tr>`;
  const bindQ = () => {
    $$('.wb-chip', root).forEach(b => b.onclick = () => { who = b.dataset.eng; draw(); });
    $('#qOnly').onchange = e => { onlyMissing = e.target.checked; draw(); };
    const qf = $('#qFac', root); if (qf) qf.onclick = () => facMatch(async () => { B = await base(); draw(); });
    $$('.wb-val', root).forEach(btn => btn.onclick = () => { const td = btn.closest('td'), p = B.projects.find(x => x.id === td.closest('tr').dataset.id); td.innerHTML = ctlOf(p, btn.dataset.ed); bindCtl(td); const c = td.querySelector('[data-k]'); c && c.focus(); });
    bindCtl(root);
  };
  const bindCtl = scope => {
    $$('.wb-grid [data-k]', scope).forEach(c => c.onchange = async () => {
      const tr = c.closest('tr'), id = tr.dataset.id, p = B.projects.find(x => x.id === id), k = c.dataset.k; const upd = patchFor(B, p, k, c.value);
      const td = c.closest('td'); td.classList.add('wb-saving');
      const { error } = await sb.from('projects').update(upd).eq('id', id); td.classList.remove('wb-saving');
      if (error) return err(error);
      Object.assign(p, upd); if (upd.engineer_id !== undefined) p._eng = upd.engineer_name || '—';
      td.classList.toggle('wb-miss-c', lacks(p, k)); td.classList.toggle('wb-ok-c', !lacks(p, k)); td.classList.add('wb-flash'); setTimeout(() => td.classList.remove('wb-flash'), 900);
      toast('حُفظ');
    });
  };
  draw();
}

// ================= «نواقص مشاريعي» في «يومي»: كل مهندس يرى ما ينقص مشاريعه هو ليكتمل =================
export async function myGapsCard() {
  try {
    const me = session.user.id, B = await base();
    const mineP = B.projects.filter(p => p.engineer_id === me);
    const rows = mineP.map(p => {
      const miss = missingOf(p).map(([k, n]) => [n, `#/quality?e=${me}`, k]);
      const live = ['execution', 'handover', 'award', 'onhold'].includes(p.stage);
      if (live && Date.now() - new Date(p._act) > WEEK) miss.unshift(['التحديث الأسبوعي', '#/myupdate?p=' + p.id]);
      if (p.stage === 'execution' && empty(p.progress_actual)) miss.push(['نسبة الإنجاز', '#/myupdate?p=' + p.id]);
      return { p, miss };
    }).filter(r => r.miss.length).sort((a, b) => b.miss.length - a.miss.length);
    if (!rows.length) return mineP.length ? `<div class="pcard gaps ok"><h2>${ico('okc')} بيانات مشاريعك مكتملة</h2><p class="muted small m0">${mineP.length} مشروعاً نشطاً، كل حقولها الأساسية مكتملة ومحدّثة هذا الأسبوع.</p></div>` : '';
    const n = rows.reduce((a, r) => a + r.miss.length, 0), sc = qualityScore(mineP);
    return `<div class="pcard gaps"><h2>نواقص مشاريعي <span class="badge bad">${n}</span><span class="sp"></span><a class="small" href="#/quality?e=${me}">أكمل الكل ‹</a></h2>
      <p class="muted small" style="margin:-6px 0 8px">اكتمال بيانات مشاريعك <b>${sc}%</b> — اضغط على الناقص وأدخله هنا مباشرة.</p>
      ${rows.slice(0, 8).map(({ p, miss }) => `<div class="gp"><a class="gpn" href="#/project/${p.id}">${esc(p.name)}</a><div class="gpc">${miss.map(([t, l, k]) => k ? `<button type="button" class="gpm" data-gap="${k}" data-pid="${p.id}">${esc(t)}</button>` : `<a href="${l}" class="gpm">${esc(t)}</a>`).join('')}</div></div>`).join('')}
      ${rows.length > 8 ? `<a class="small" href="#/quality?e=${me}">و${rows.length - 8} مشاريع أخرى ‹</a>` : ''}</div>`;
  } catch (e) { return ''; }
}

// الضغط على الناقص يفتح خانته وحدها، يُحفظ ثم تتحدث البطاقة في مكانها
export function bindGaps(scope) {
  $$('[data-gap]', scope).forEach(b => b.onclick = async () => {
    const B = await base(), p = B.projects.find(x => x.id === b.dataset.pid), k = b.dataset.gap, label = RULES.find(r => r[0] === k)?.[1]; if (!p) return;
    const ok = await modal(`<form id="gpF"><p class="muted small" style="margin:0 0 10px">${esc(p.name)}</p><label class="fld"><span>${esc(label)}</span>${ctlFor(B, p, k)}</label><div class="btnrow end mt10"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">حفظ</button></div></form>`, { title: 'أكمل: ' + label, onOpen: (w, close) => {
      const c = $('[data-k]', w); if (c) setTimeout(() => c.focus(), 60);
      $('#gpF', w).onsubmit = async e => { e.preventDefault(); if (!c || !c.value.trim()) return c?.focus(); const btn = $('button.primary', w); btn.disabled = true;
        const upd = patchFor(B, p, k, c.value); if (k !== 'facility_id' && Object.values(upd).every(v => v === null)) { btn.disabled = false; return err('أدخل قيمة صحيحة'); }
        const { error } = await sb.from('projects').update(upd).eq('id', p.id); if (error) { btn.disabled = false; return err(error); }
        close(true); };
    } });
    if (!ok) return; toast('حُفظ'); const card = b.closest('.gaps'), h = await myGapsCard(); if (!card?.isConnected) return; const d = document.createElement('div'); d.innerHTML = h; if (!d.firstElementChild) return card.remove(); const n = d.firstElementChild; card.replaceWith(n); bindGaps(n);
  });
}

// ================= شريط في لوحة المشاريع =================
export async function dashStrip() {
  try {
    const B = await base(); const pool = B.projects.filter(p => isAdmin() || !canEdit() || p.engineer_id === session.user.id);
    const ex = pool.filter(p => ['execution', 'handover', 'award', 'onhold'].includes(p.stage)); const fresh = ex.filter(p => Date.now() - new Date(p._act) < WEEK).length;
    const sc = qualityScore(pool);
    return `<div class="wb-strip">
      <a href="#/myupdate" class="wb-sc"><div class="wb-ring sm" style="--p:${ex.length ? Math.round(fresh / ex.length * 100) : 100}"><span>${fresh}/${ex.length}</span></div><div><b>التحديث الأسبوعي</b><span>مشاريع تحت التنفيذ محدّثة خلال 7 أيام</span></div>${canEdit() ? '<em>حدّث الآن ←</em>' : ''}</a>
      <a href="#/quality" class="wb-sc"><div class="wb-ring sm" style="--p:${sc}"><span>${sc}%</span></div><div><b>اكتمال البيانات</b><span>الحقول الأساسية للمشاريع النشطة</span></div><em>أكمل الناقص ←</em></a></div>`;
  } catch (e) { return ''; }
}
