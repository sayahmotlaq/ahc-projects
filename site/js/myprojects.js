// ===== «مشاريعي»: صفحة المهندس الخاصة — بطاقة غنية لكل مشروع يديره، مرتبة بما يحتاج تدخله، مع أفعال مباشرة،
// وقسم «مشاريع أشارك فيها». المهندس يرى كل المشاريع في «المشاريع»؛ هذه الصفحة للتركيز على شغله =====
import { sb, q, session, isAdmin, today, stageOf, endOf } from './api.js';
import { $, $$, esc, ico, money, dateAr, toast, err } from './ui.js';
import { missingOf } from './workbench.js';
import { bindMic, analyzeUpdate, openScan, canSmart } from './smart.js';

const ACTIVE = ['study', 'request', 'approval', 'design', 'tender', 'award', 'execution', 'handover', 'onhold'];
const days = d => d ? Math.floor((Date.now() - new Date(d)) / 864e5) : null;
const plus = n => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE');

export async function mountMine(root, params) {
  const me = session.user.id;
  const [P, act, tasks, ch, ibx, docs, prof] = await Promise.all([
    q(sb.from('projects').select('id,name,ref,stage,facility,facility_id,engineer_id,engineer_name,contractor,budget,contract_base,contract_value,start_date,end_date,revised_end_date,progress_planned,progress_actual,progress_mode,status_note,updated_at,archived').eq('archived', false)),
    q(sb.from('v_project_activity').select('*')),
    q(sb.from('tasks').select('id,project_id,title,status,assignee_id,due_date').in('status', ['open', 'in_progress'])).catch(() => []),
    q(sb.from('challenges').select('id,project_id,title,status,severity').neq('status', 'مغلق')).catch(() => []),
    q(sb.from('inbox_items').select('id,status,suggestion,owner_id').eq('owner_id', me).in('status', ['new', 'suggested', 'presorted'])).catch(() => []),
    q(sb.from('documents').select('id,project_id,category,title,expiry_date').in('category', ['bank_guarantee', 'insurance']).not('expiry_date', 'is', null).lte('expiry_date', plus(30))).catch(() => []),
    q(sb.from('profiles').select('id,full_name'))]);
  const A = {}; act.forEach(r => A[r.project_id] = r.last_activity);
  const N = Object.fromEntries(prof.map(x => [x.id, x.full_name]));
  const mine = P.filter(p => p.engineer_id === me && ACTIVE.includes(p.stage));
  const shared = P.filter(p => p.engineer_id !== me && ACTIVE.includes(p.stage) && tasks.some(t => t.project_id === p.id && t.assignee_id === me));
  const info = p => {
    const last = A[p.id] || p.updated_at, ago = days(last), ex = p.stage === 'execution';
    const gap = ex ? Math.round(Number(p.progress_planned || 0) - Number(p.progress_actual || 0)) : 0;
    const left = endOf(p) ? Math.floor((new Date(endOf(p)) - new Date(today())) / 864e5) : null;
    const T = tasks.filter(t => t.project_id === p.id), C = ch.filter(c => c.project_id === p.id), I = ibx.filter(i => i.suggestion?.project_id === p.id), D = docs.filter(d => d.project_id === p.id), M = missingOf(p);
    const flags = [];
    if (ex && left !== null && left < 0) flags.push(['bad', `متأخر ${-left} يوماً عن الانتهاء`]);
    if (['متأخر', 'متعثر'].includes(p.status_note)) flags.push(['bad', p.status_note]);
    if (gap >= 10) flags.push(['bad', `متأخر عن المخطط ${gap} نقطة`]);
    if (ago !== null && ago > 7 && ['execution', 'handover', 'award', 'onhold'].includes(p.stage)) flags.push([ago > 14 ? 'bad' : 'warn', `بلا تحديث ${ago} يوماً`]);
    if (I.length) flags.push(['warn', `${I.length} في السلة ينتظر اعتمادك`]);
    if (D.some(d => d.expiry_date < today())) flags.push(['bad', 'ضمان/تأمين منتهٍ']); else if (D.length) flags.push(['warn', 'ضمان/تأمين ينتهي خلال 30 يوماً']);
    if (M.length) flags.push(['muted', `${M.length} حقل ناقص`]);
    const score = flags.reduce((s, f) => s + (f[0] === 'bad' ? 10 : f[0] === 'warn' ? 4 : 1), 0);
    return { p, last, ago, ex, gap, left, T, C, I, D, M, flags, score };
  };
  const rows = mine.map(info).sort((a, b) => b.score - a.score || (endOf(a.p) || '9').localeCompare(endOf(b.p) || '9'));
  const need = rows.filter(r => r.flags.some(f => f[0] !== 'muted'));
  const SM = { text: '', res: null, busy: false };
  const stg = s => { const x = stageOf(s); return `<span class="badge" style="background:${x.color}1f;color:${x.color}">${esc(x.ar)}</span>`; };
  const card = r => { const p = r.p, a = Math.round(Number(p.progress_actual || 0)), pl = Math.round(Number(p.progress_planned || 0));
    return `<div class="mp-card ${r.flags.some(f => f[0] === 'bad') ? 'bad' : r.flags.some(f => f[0] === 'warn') ? 'warn' : 'ok'}" data-pid="${p.id}">
      <div class="mp-h"><a href="#/project/${p.id}/overview"><b>${esc(p.name)}</b></a>${stg(p.stage)}</div>
      <div class="mp-sub muted small">${esc(p.facility || '')}${p.contractor ? ' · ' + esc(p.contractor) : ''}${p.contract_value ? ' · ' + money(p.contract_value) + ' ر.س' : ''}</div>
      ${r.ex ? `<div class="mp-prog"><div class="mp-bar"><i class="${r.gap >= 10 ? 'b' : ''}" style="width:${a}%"></i><em style="right:calc(${pl}% - 1px)"></em></div><span><b>${a}%</b> <small class="muted">فعلي · مخطط ${pl}%</small></span></div>` : ''}
      <div class="mp-facts"><span>${ico('clock')} ${r.ago === 0 ? 'محدّث اليوم' : r.ago === null ? 'بلا تحديث' : 'آخر تحديث قبل ' + r.ago + ' يوم'}</span>${endOf(p) ? `<span>${ico('calendar')} الانتهاء ${dateAr(endOf(p))}${r.left !== null ? (r.left >= 0 ? ` (باقي ${r.left} يوم)` : '') : ''}</span>` : ''}
        ${r.T.length ? `<a href="#/project/${p.id}/tasks">${ico('check')} ${r.T.length} مهمة مفتوحة</a>` : ''}${r.C.length ? `<a href="#/project/${p.id}/challenges">${ico('alert')} ${r.C.length} تحدٍّ مفتوح</a>` : ''}${r.M.length ? `<a href="#/quality">${ico('edit')} ناقص: ${esc(r.M.map(m => m[1]).join('، '))}</a>` : ''}</div>
      ${r.flags.filter(f => f[0] !== 'muted').length ? `<div class="mp-flags">${r.flags.filter(f => f[0] !== 'muted').map(f => `<span class="badge ${f[0]}">${esc(f[1])}</span>`).join('')}</div>` : ''}
      <div class="mp-acts">${canSmart() ? `<button class="btn sm primary" data-talk="${p.id}">${ico('mic')} حدّث</button>` : ''}<a class="btn sm" href="#/inbox">${ico('inbox')} ارمِ${r.I.length ? ` (${r.I.length})` : ''}</a>${canSmart() ? `<button class="btn sm" data-scan="${p.id}">${ico('camera')} مستند</button>` : ''}<a class="btn sm ghost" href="#/project/${p.id}/overview">افتح</a></div></div>`; };
  const draw = () => {
    root.innerHTML = `<div class="toolbar"><h1 class="pagetitle">${ico('folder')} مشاريعي</h1><span class="sp"></span><a class="btn" href="#/myupdate">${ico('edit')} التحديث الأسبوعي</a><a class="btn" href="#/projects">${ico('folder')} كل المشاريع</a></div>
      <div class="mp-sum"><div><b>${mine.length}</b><span>مشروع أديره</span></div><div class="${need.length ? 'warn' : 'ok'}"><b>${need.length}</b><span>يحتاج تدخلاً</span></div><div><b>${rows.filter(r => r.ago !== null && r.ago < 7).length}/${rows.filter(r => ['execution', 'handover', 'award', 'onhold'].includes(r.p.stage)).length}</b><span>محدّث هذا الأسبوع</span></div><div class="${ibx.length ? 'warn' : ''}"><b>${ibx.length}</b><span>في السلة ينتظرني</span></div></div>
      ${canSmart() ? `<div class="sm-box" id="mpTalk"><div class="sm-h"><span class="ak-logo sm">${ico('sparkle')}</span><div><b>حدّث بكلامك</b><small>تكلّم عن مشروع أو أكثر، والمساعد يجهّز التحديث وأنت تراجع وتحفظ في «التحديث الأسبوعي»</small></div></div>
        <div class="sm-in"><textarea id="mpT" rows="2" placeholder="مثال: النعيم صبينا سقف الدور الأول وصرنا تقريباً 45٪ ومتأخرين أسبوع بسبب الحديد">${esc(SM.text)}</textarea><button type="button" class="sm-mic" id="mpMic" aria-label="تحدّث">${ico('mic')}</button></div>
        <div class="sm-f"><button type="button" class="btn primary" id="mpGo" ${SM.busy ? 'disabled' : ''}>${SM.busy ? '<span class="ak-typing sm"><i></i><i></i><i></i></span> يحلّل…' : ico('sparkle') + ' حلّل'}</button><small class="muted" id="mpHint"></small></div></div>` : ''}
      ${rows.length ? `<div class="mp-grid">${rows.map(card).join('')}</div>` : '<div class="empty-boq">لا توجد مشاريع قائمة مسندة إليك. تجدها كلها في «كل المشاريع».</div>'}
      ${shared.length ? `<h2 class="sub-h mt10">مشاريع أشارك فيها</h2><div class="mp-sh">${shared.map(p => `<a href="#/project/${p.id}/tasks" class="mp-shi"><b>${esc(p.name)}</b><small class="muted">مدير المشروع: ${esc(N[p.engineer_id] || p.engineer_name || '—')} · ${tasks.filter(t => t.project_id === p.id && t.assignee_id === me).length} مهمة لي</small></a>`).join('')}</div>` : ''}`;
    bind();
  };
  const bind = () => {
    const ta = $('#mpT', root);
    if (ta) { ta.oninput = () => { SM.text = ta.value; }; bindMic($('#mpMic', root), ta, $('#mpHint', root));
      $('#mpGo', root).onclick = async () => { const t = ta.value.trim(); if (!t) return ta.focus(); SM.text = t; SM.busy = true; draw();
        try { const r = await analyzeUpdate(t); SM.busy = false;
          if (!r.updates?.length) { draw(); return toast('لم أتعرف على مشاريع في الكلام — اذكر اسم المشروع', 'bad'); }
          sessionStorage.setItem('ahc_talk', JSON.stringify(r)); location.hash = '#/myupdate?talk=1';
        } catch (e) { SM.busy = false; draw(); err(e); } }; }
    $$('[data-talk]', root).forEach(b => b.onclick = () => { const p = mine.find(x => x.id === b.dataset.talk); const t = $('#mpT', root); if (!t) return; t.value = (p ? p.name + ': ' : ''); SM.text = t.value; t.focus(); t.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
    $$('[data-scan]', root).forEach(b => b.onclick = () => openScan({ project_id: b.dataset.scan }));
  };
  draw();
  if (params.get('talk')) setTimeout(() => $('#mpT', root)?.focus(), 200);
}
