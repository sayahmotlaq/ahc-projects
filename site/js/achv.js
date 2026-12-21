// ===== «تقرير إنجاز 26» #/achievements — إنجازات إدارة الخدمات الفنية منذ الانتقال للصحة القابضة بمحاورها الخمسة،
// والأرقام الناقصة يعبّئها مدير الإدارة مباشرة (حفظ تلقائي)، وإنجازات السلة التي لم تُضف بعد للتقرير =====
import { sb, q, session, role, isAdmin } from './api.js';
import { $, $$, esc, ico, toast, err, modal, field, inp, sel, formData, confirm } from './ui.js';

const REP = 'holding-2026';
const AX = {
  ux: ['تجربة المستفيد والهوية البصرية', '#27A8DF', 'target'],
  acc: ['الاعتماد والامتثال', '#2E8B57', 'shieldok'],
  sec: ['الأمن والسلامة والجاهزية للطوارئ', '#D9622B', 'siren'],
  cap: ['الطاقة الاستيعابية والمشاريع', '#123B5C', 'hospital'],
  inf: ['البنية التحتية وجاهزية المرافق', '#5A6B7B', 'building'],
  ops: ['التشغيل والخدمات المساندة', '#C99A1E', 'wrench'],
  med: ['الصيانة الطبية وكفاءة الأصول', '#A0522D', 'steth'],
  dig: ['التحول الرقمي والحوكمة', '#6F58C9', 'sparkle'],
};
const FST = { todo: ['لم يُجمع', ''], doing: ['جارٍ', 'warn'], done: ['جُمع', 'ok'] };
const canFill = () => ['admin', 'head'].includes(role());
const HIDE_KEY = 'ahc_rp_hidden_inbox';
const hidden = () => { try { return JSON.parse(localStorage.getItem(HIDE_KEY) || '[]'); } catch (e) { return []; } };

let S = { ach: [], fig: [], inbox: [], people: {}, f: 'all' };

export async function mountAchievements(root) {
  injectCss();
  root.innerHTML = '<div class="loading"><div class="spin"></div>يجهّز تقرير الإنجاز…</div>';
  try {
    const [ach, fig] = await Promise.all([
      q(sb.from('report_achievements').select('*').eq('report', REP).order('axis').order('sort')),
      q(sb.from('report_figures').select('*').eq('report', REP).order('sort')),
    ]);
    let inbox = [];
    if (isAdmin()) inbox = await q(sb.from('inbox_items').select('id,body,created_at,created_by').or('body.ilike.انجاز%,body.ilike.إنجاز%').order('created_at', { ascending: false }).limit(200)).catch(() => []);
    const ids = [...new Set([...fig.map(f => f.updated_by), ...ach.map(a => a.updated_by), ...inbox.map(i => i.created_by)].filter(Boolean))];
    const ppl = ids.length ? await q(sb.from('profiles').select('id,full_name').in('id', ids)).catch(() => []) : [];
    S = { ...S, ach, fig, inbox, people: Object.fromEntries(ppl.map(p => [p.id, p.full_name])) };
  } catch (e) { root.innerHTML = `<div class="empty-boq">تعذّر التحميل: ${esc(e.message || e)}</div>`; return; }
  render(root);
}

const linked = () => new Set(S.ach.map(a => a.inbox_id).filter(Boolean));
const pendingInbox = () => { const L = linked(), H = hidden(); return S.inbox.filter(i => !L.has(i.id) && !H.includes(i.id)); };
const figDone = () => S.fig.filter(f => f.status === 'done').length;
const first = s => String(s || '').trim().split(' ')[0];

function render(root) {
  const done = S.ach.filter(a => a.status === 'done').length, ong = S.ach.length - done;
  const fd = figDone(), ft = S.fig.length, pct = ft ? Math.round(fd / ft * 100) : 0;
  const contrib = {}; S.fig.forEach(f => { if (f.value && f.updated_by) contrib[f.updated_by] = (contrib[f.updated_by] || 0) + 1; });
  const pend = pendingInbox();
  const axCount = k => S.ach.filter(a => a.axis === k).length;
  const C = 2 * Math.PI * 52;
  root.innerHTML = `<div class="rp">
    <div class="rp-hero">
      <div class="rp-ht"><small>منذ الانتقال إلى الصحة القابضة · يوليو – ديسمبر 2026</small><h1>تقرير إنجاز 26</h1>
        <p>إدارة الخدمات الفنية — تجمع الأحساء الصحي. خمسة محاور، وكل رقم ناقص تعبّئه هنا ينتقل مباشرة إلى التقرير.</p>
        <div class="rp-ha"><button class="btn" id="rpCopy">${ico('copy')} نسخ التقرير كنص</button>${isAdmin() ? `<button class="btn" id="rpAdd">${ico('plus')} إنجاز جديد</button>` : ''}</div></div>
      <div class="rp-ring ${pct === 100 ? 'full' : ''}" title="اكتمال الأرقام"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="bg"/><circle cx="60" cy="60" r="52" class="fg" id="rpArc" style="stroke-dasharray:${C};stroke-dashoffset:${C}"/></svg>
        <div><b id="rpPct">0%</b><span>اكتمال الأرقام</span><small><span id="rpFd">${fd}</span> من ${ft}</small></div></div>
    </div>
    <div class="rp-kpis">
      ${[['منجز', done, 'ok', 'check'], ['جارٍ', ong, 'warn', 'clock'], ['المحاور', Object.keys(AX).length, '', 'dash'], ['أرقام جُمعت', fd, fd === ft ? 'ok' : '', 'chart'], ['المساهمون', Object.keys(contrib).length, '', 'users']]
        .map(([l, v, c, i]) => `<div class="rp-k ${c}"><span class="rp-ki">${ico(i)}</span><b data-cnt="${v}">0</b><span>${l}</span></div>`).join('')}
    </div>
    ${pend.length ? `<section class="rp-inb"><div class="rp-sh"><span class="rp-si" style="--c:#C99A1E">${ico('inbox')}</span><div><h2>في السلة ${pend.length} إنجاز لم يُضف للتقرير</h2><small>كل ما يبدأ بكلمة «إنجاز» في السلة يظهر هنا. أضِفه للمحور المناسب بلمسة.</small></div></div>
      ${pend.slice(0, 12).map(i => `<div class="rp-ir"><div><b>${esc(String(i.body).replace(/^\s*[اإ]نجاز\s*:?\s*/, '').split('\n').filter(Boolean)[0] || i.body)}</b><small>${esc(first(S.people[i.created_by]))} · ${new Date(i.created_at).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short' })}</small></div>
        <button class="btn sm primary" data-addib="${i.id}">${ico('plus')} أضف</button><button class="btn sm ghost" data-hideib="${i.id}" title="ليس إنجازاً">إخفاء</button></div>`).join('')}</section>` : ''}
    <div class="rp-chips"><button data-f="all" class="${S.f === 'all' ? 'on' : ''}">الكل <i>${S.ach.length}</i></button>${Object.entries(AX).map(([k, [n, c]]) => `<button data-f="${k}" class="${S.f === k ? 'on' : ''}" style="--c:${c}"><span class="d"></span>${n} <i>${axCount(k)}</i></button>`).join('')}<button data-f="fig" class="${S.f === 'fig' ? 'on' : ''}" style="--c:#C2453D"><span class="d"></span>الأرقام الناقصة <i>${ft - fd}</i></button></div>
    <div id="rpBody">${body()}</div>
    ${Object.keys(contrib).length ? `<div class="rp-contrib"><b>${ico('star')} شاركوا في التعبئة</b>${Object.entries(contrib).sort((a, b) => b[1] - a[1]).map(([u, n]) => `<span><i>${esc((S.people[u] || '؟').trim()[0])}</i>${esc(first(S.people[u]))} <small>${n}</small></span>`).join('')}</div>` : ''}
  </div>`;
  // حركة الأرقام والحلقة
  requestAnimationFrame(() => { const a = $('#rpArc', root); if (a) a.style.strokeDashoffset = C * (1 - pct / 100); });
  countUp($('#rpPct', root), pct, '%'); $$('[data-cnt]', root).forEach(b => countUp(b, +b.dataset.cnt));
  bind(root);
}

function body() {
  if (S.f === 'fig') return figList(S.fig.filter(f => f.status !== 'done'), true) || '<p class="rp-empty">كل الأرقام جُمعت. التقرير جاهز.</p>';
  const keys = S.f === 'all' ? Object.keys(AX) : [S.f];
  const general = S.fig.filter(f => !f.achievement_key);
  return keys.map(k => { const [n, c, i] = AX[k], L = S.ach.filter(a => a.axis === k);
    const d = L.filter(a => a.status === 'done').length;
    return `<section class="rp-ax" style="--c:${c}"><div class="rp-sh"><span class="rp-si">${ico(i)}</span><div><h2>${n}</h2><small>${d} منجز${L.length - d ? ' · ' + (L.length - d) + ' جارٍ' : ''}</small></div><span class="sp"></span>${isAdmin() ? `<button class="btn sm ghost" data-addax="${k}">${ico('plus')} إنجاز</button>` : ''}</div>
      <div class="rp-cards">${L.map(card).join('') || '<p class="rp-empty">لا إنجازات بعد في هذا المحور.</p>'}</div></section>`; }).join('')
    + (S.f === 'all' && general.length ? `<section class="rp-ax" style="--c:#7B756D"><div class="rp-sh"><span class="rp-si">${ico('flag')}</span><div><h2>بيانات عامة للتقرير</h2></div></div>${figList(general)}</section>` : '');
}

function card(a) {
  const F = S.fig.filter(f => f.achievement_key === a.key), miss = F.filter(f => f.status !== 'done').length;
  return `<article class="rp-c ${a.status}" data-a="${a.id}">
    <div class="rp-ct"><span class="rp-st ${a.status}">${a.status === 'done' ? ico('check') + ' منجز' : ico('clock') + ' جارٍ'}</span>${a.headline ? `<span class="rp-hl">${esc(a.headline)}</span>` : ''}<span class="sp"></span>${isAdmin() ? `<button class="rp-ed" data-ed="${a.id}" title="تعديل">${ico('edit')}</button>` : ''}</div>
    <h3>${esc(a.title)}</h3>${a.scope ? `<p class="rp-sc">${ico('pin')} ${esc(a.scope)}</p>` : ''}${a.detail ? `<p class="rp-dt">${esc(a.detail)}</p>` : ''}
    ${F.length ? `<details class="rp-fd" ${miss ? 'open' : ''}><summary>${miss ? `<span class="bad">${miss} رقم ناقص</span>` : `<span class="ok">${ico('check')} الأرقام مكتملة</span>`}</summary>${figList(F)}</details>` : ''}
  </article>`;
}

function figList(F, withItem) {
  if (!F.length) return '';
  return `<div class="rp-figs">${F.map(f => { const [l, c] = FST[f.status] || FST.todo;
    return `<div class="rp-f ${f.status}" data-f="${f.id}">
      <div class="rp-fq">${withItem ? `<b>${esc(f.item)}</b>` : ''}<span>${esc(f.needed)}</span></div>
      ${canFill() ? `<textarea rows="1" class="rp-fv" placeholder="اكتب الرقم أو المعلومة…">${esc(f.value)}</textarea>` : `<div class="rp-fv ro">${esc(f.value) || '—'}</div>`}
      <div class="rp-fs">${Object.entries(FST).map(([k, [n]]) => `<button data-fs="${k}" class="${f.status === k ? 'on ' + k : ''}" ${canFill() ? '' : 'disabled'}>${n}</button>`).join('')}<span class="rp-sv"></span>
        ${f.updated_by && f.value ? `<small class="muted">${esc(first(S.people[f.updated_by]))}</small>` : ''}</div>
    </div>`; }).join('')}</div>`;
}

function bind(root) {
  $$('.rp-chips button', root).forEach(b => b.onclick = () => { S.f = b.dataset.f; $$('.rp-chips button', root).forEach(x => x.classList.toggle('on', x === b)); $('#rpBody', root).innerHTML = body(); bindBody(root); });
  bindBody(root);
  $('#rpCopy', root).onclick = copyText;
  $('#rpAdd', root) && ($('#rpAdd', root).onclick = () => editAch(null, { axis: S.f in AX ? S.f : 'ux' }, root));
  $$('[data-addib]', root).forEach(b => b.onclick = () => { const i = S.inbox.find(x => x.id == b.dataset.addib); const lines = String(i.body).replace(/^\s*[اإ]نجاز\s*:?\s*/, '').split('\n').map(s => s.trim()).filter(Boolean);
    editAch(null, { axis: 'ux', title: lines[0] || '', scope: '', detail: lines.slice(1).join('، '), inbox_id: i.id }, root); });
  $$('[data-hideib]', root).forEach(b => b.onclick = () => { try { localStorage.setItem(HIDE_KEY, JSON.stringify([...hidden(), +b.dataset.hideib])); } catch (e) { } render(root); });
}

function bindBody(root) {
  $$('[data-ed]', root).forEach(b => b.onclick = () => editAch(S.ach.find(a => a.id == b.dataset.ed), null, root));
  $$('[data-addax]', root).forEach(b => b.onclick = () => editAch(null, { axis: b.dataset.addax }, root));
  $$('.rp-f', root).forEach(el => {
    const f = S.fig.find(x => x.id == el.dataset.f), ta = $('textarea', el), sv = $('.rp-sv', el);
    const grow = () => { if (ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; } }; grow();
    let h;
    const save = async patch => { sv.textContent = 'يحفظ…'; sv.className = 'rp-sv on';
      try { const r = await q(sb.from('report_figures').update(patch).eq('id', f.id).select().single()); Object.assign(f, r); S.people[session.user.id] ||= session.profile?.full_name;
        sv.textContent = 'حُفظ ✓'; el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); el.className = el.className.replace(/\b(todo|doing|done)\b/, f.status);
        $$('[data-fs]', el).forEach(x => x.className = x.dataset.fs === f.status ? 'on ' + f.status : '');
        refreshTop(root); setTimeout(() => { sv.className = 'rp-sv'; }, 1600);
      } catch (e) { sv.textContent = ''; err(e); } };
    if (ta) { ta.oninput = () => { grow(); clearTimeout(h); h = setTimeout(() => { const v = ta.value.trim(); save({ value: v, ...(v && f.status === 'todo' ? { status: 'done' } : {}) }); }, 900); };
      ta.onblur = () => { if (h) { clearTimeout(h); h = null; const v = ta.value.trim(); if (v !== f.value) save({ value: v, ...(v && f.status === 'todo' ? { status: 'done' } : {}) }); } }; }
    $$('[data-fs]', el).forEach(b => b.onclick = () => { if (!canFill() || b.dataset.fs === f.status) return; save({ status: b.dataset.fs }); });
  });
}

let wasFull = null;
function refreshTop(root) {
  const fd = figDone(), ft = S.fig.length, pct = ft ? Math.round(fd / ft * 100) : 0, C = 2 * Math.PI * 52;
  const a = $('#rpArc', root); if (a) a.style.strokeDashoffset = C * (1 - pct / 100);
  $('#rpPct', root).textContent = pct + '%'; $('#rpFd', root).textContent = fd;
  $('.rp-ring', root).classList.toggle('full', pct === 100);
  const k = $$('.rp-k b', root)[3]; if (k) k.textContent = fd;
  const chip = $('.rp-chips [data-f="fig"] i', root); if (chip) chip.textContent = ft - fd;
  $$('.rp-c', root).forEach(c => { const ach = S.ach.find(x => x.id == c.dataset.a); if (!ach) return; const miss = S.fig.filter(f => f.achievement_key === ach.key && f.status !== 'done').length; const s = $('summary', c); if (s) s.innerHTML = miss ? `<span class="bad">${miss} رقم ناقص</span>` : `<span class="ok">${ico('check')} الأرقام مكتملة</span>`; });
  if (pct === 100 && wasFull === false) toast('اكتملت كل الأرقام — التقرير جاهز للتسليم');
  wasFull = pct === 100;
}

async function editAch(a, preset, root) {
  const v = a || { axis: 'ux', status: 'done', title: '', scope: '', detail: '', headline: '', ...preset };
  const res = await modal(`<form class="rp-form">
    ${field('المحور', sel('axis', Object.entries(AX).map(([k, [n]]) => [k, n]), v.axis))}
    ${field('الإنجاز', inp('title', v.title, 'required placeholder="مثال: تطوير مداخل المستشفيات"'))}
    ${field('النطاق أو المنشآت', inp('scope', v.scope, 'placeholder="جميع المرافق، أو أسماء المنشآت"'))}
    ${field('ما نُفّذ', `<textarea name="detail" rows="3">${esc(v.detail)}</textarea>`)}
    <div class="rp-2">${field('رقم بارز (اختياري)', inp('headline', v.headline, 'placeholder="40 عيادة"'))}${field('الحالة', sel('status', [['done', 'منجز'], ['ongoing', 'جارٍ']], v.status))}</div>
    <div class="btnrow end">${a ? `<button type="button" class="btn danger" data-del>حذف</button><span class="sp"></span>` : ''}<button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">حفظ</button></div></form>`,
    { title: a ? 'تعديل إنجاز' : 'إنجاز جديد في التقرير', onOpen: (w, close) => {
      $('form', w).onsubmit = e => { e.preventDefault(); close(formData(e.target)); };
      $('[data-del]', w) && ($('[data-del]', w).onclick = () => close('__del')); } });
  if (!res) return;
  try {
    if (res === '__del') { if (!(await confirm('حذف هذا الإنجاز من التقرير؟', 'حذف', true))) return; await q(sb.from('report_achievements').delete().eq('id', a.id)); S.ach = S.ach.filter(x => x.id !== a.id); toast('حُذف'); }
    else if (a) { const r = await q(sb.from('report_achievements').update(res).eq('id', a.id).select().single()); Object.assign(a, r); toast('حُفظ'); }
    else { const sort = Math.max(0, ...S.ach.filter(x => x.axis === res.axis).map(x => x.sort)) + 1;
      const r = await q(sb.from('report_achievements').insert({ ...res, report: REP, key: 'n' + Date.now().toString(36), sort, inbox_id: v.inbox_id || null }).select().single()); S.ach.push(r); toast('أُضيف للتقرير'); }
    render(root);
  } catch (e) { err(e); }
}

async function copyText() {
  const out = ['تقرير إنجاز 26 — إدارة الخدمات الفنية، تجمع الأحساء الصحي', 'منذ الانتقال إلى الصحة القابضة (يوليو – ديسمبر 2026)', ''];
  Object.entries(AX).forEach(([k, [n]]) => { const L = S.ach.filter(a => a.axis === k); if (!L.length) return; out.push('■ ' + n);
    L.forEach(a => { out.push(`- ${a.title}${a.headline ? ' (' + a.headline + ')' : ''} — ${a.status === 'done' ? 'منجز' : 'جارٍ'}${a.scope ? ' · ' + a.scope : ''}${a.detail ? '. ' + a.detail : ''}`);
      S.fig.filter(f => f.achievement_key === a.key && f.value).forEach(f => out.push(`    • ${f.needed}: ${f.value}`)); }); out.push(''); });
  const g = S.fig.filter(f => !f.achievement_key && f.value); if (g.length) { out.push('■ بيانات عامة'); g.forEach(f => out.push(`- ${f.item}: ${f.value}`)); }
  const t = out.join('\n');
  try { await navigator.clipboard.writeText(t); toast('نُسخ التقرير كنص'); } catch (e) { modal(`<textarea style="width:100%;height:60vh">${esc(t)}</textarea>`, { title: 'انسخ النص', wide: true }); }
}

function countUp(el, to, suf = '') {
  if (!el) return; const t0 = performance.now(), d = 700;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = to + suf; return; }
  const step = t => { const p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(to * e) + suf; if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

function injectCss() {
  if (document.getElementById('rpCss')) return;
  const s = document.createElement('style'); s.id = 'rpCss'; s.textContent = `
.rp{max-width:1180px;margin:0 auto}
.rp-hero{display:flex;gap:22px;align-items:center;background:linear-gradient(135deg,#0E2F4A,#123B5C 55%,#1B6CA8);color:#fff;border-radius:20px;padding:24px 26px;margin-bottom:14px;position:relative;overflow:hidden}
.rp-hero:after{content:'';position:absolute;inset:auto -60px -80px auto;width:260px;height:260px;border-radius:50%;background:radial-gradient(circle,rgba(39,168,223,.35),transparent 70%)}
.rp-ht{flex:1;position:relative;z-index:1}.rp-ht small{opacity:.75;font-size:12px}.rp-ht h1{margin:4px 0 6px;font-size:30px;font-weight:800;letter-spacing:-.3px}.rp-ht p{margin:0 0 14px;opacity:.85;font-size:13.5px;line-height:1.7;max-width:620px}
.rp-ha{display:flex;gap:8px;flex-wrap:wrap}.rp-ha .btn{background:rgba(255,255,255,.12);border-color:rgba(255,255,255,.25);color:#fff}
.rp-ring{position:relative;width:132px;height:132px;flex:none;z-index:1}.rp-ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.rp-ring circle{fill:none;stroke-width:10}.rp-ring .bg{stroke:rgba(255,255,255,.15)}.rp-ring .fg{stroke:#27A8DF;stroke-linecap:round;transition:stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1),stroke .4s}
.rp-ring.full .fg{stroke:#F2C94C}.rp-ring>div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.2}
.rp-ring b{font-size:28px;font-weight:800}.rp-ring span{font-size:11px;opacity:.8}.rp-ring small{font-size:11px;opacity:.65}
.rp-kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:14px}
.rp-k{background:#fff;border:1px solid var(--line,#E3E8EE);border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:2px;position:relative}
.rp-k b{font-size:26px;font-weight:800;color:var(--navy,#123B5C);line-height:1.1}.rp-k>span:last-child{font-size:12px;color:var(--muted,#6B7785)}
.rp-ki{position:absolute;left:12px;top:12px;width:28px;height:28px;border-radius:9px;display:grid;place-items:center;background:#EEF4F9;color:var(--navy,#123B5C)}.rp-ki .i{width:16px;height:16px}
.rp-k.ok b{color:#2E8B57}.rp-k.ok .rp-ki{background:#E6F4EC;color:#2E8B57}.rp-k.warn b{color:#B7791F}.rp-k.warn .rp-ki{background:#FDF3DC;color:#B7791F}
.rp-chips{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 14px}
.rp-chips button{border:1px solid var(--line,#E3E8EE);background:#fff;border-radius:22px;padding:7px 13px;font:inherit;font-size:13px;font-weight:700;color:#334;display:flex;align-items:center;gap:6px;cursor:pointer;transition:all .15s}
.rp-chips button .d{width:9px;height:9px;border-radius:50%;background:var(--c)}.rp-chips button i{font-style:normal;background:#F1F4F7;border-radius:10px;padding:0 7px;font-size:11.5px;color:#556}
.rp-chips button.on{background:var(--c,#123B5C);color:#fff;border-color:var(--c,#123B5C)}.rp-chips button.on .d{background:#fff}.rp-chips button.on i{background:rgba(255,255,255,.22);color:#fff}
.rp-ax,.rp-inb{background:#fff;border:1px solid var(--line,#E3E8EE);border-radius:18px;padding:16px;margin-bottom:14px;border-top:4px solid var(--c,#123B5C)}
.rp-inb{--c:#C99A1E;background:#FFFCF3}
.rp-sh{display:flex;align-items:center;gap:12px;margin-bottom:12px}.rp-sh h2{margin:0;font-size:17px}.rp-sh small{color:var(--muted,#6B7785);font-size:12px}.rp-sh .sp{flex:1}
.rp-si{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,var(--c) 14%,#fff);color:var(--c)}
.rp-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:12px}
.rp-c{border:1px solid var(--line,#E3E8EE);border-radius:14px;padding:13px 14px;background:#FCFDFE;transition:transform .15s,box-shadow .15s;display:flex;flex-direction:column;gap:6px}
.rp-c:hover{transform:translateY(-2px);box-shadow:0 8px 22px rgba(18,59,92,.08)}.rp-c.ongoing{background:#FFFDF6;border-style:dashed}
.rp-ct{display:flex;align-items:center;gap:6px}.rp-ct .sp{flex:1}
.rp-st{font-size:11.5px;font-weight:700;border-radius:8px;padding:2px 8px;display:inline-flex;align-items:center;gap:4px}.rp-st .i{width:13px;height:13px}
.rp-st.done{background:#E6F4EC;color:#2E8B57}.rp-st.ongoing{background:#FDF3DC;color:#B7791F}
.rp-hl{font-size:12.5px;font-weight:800;color:var(--c);background:color-mix(in srgb,var(--c) 10%,#fff);border-radius:8px;padding:2px 9px}
.rp-ed{border:0;background:transparent;color:#8A96A3;cursor:pointer;padding:4px;border-radius:8px}.rp-ed:hover{background:#F1F4F7;color:#123B5C}.rp-ed .i{width:16px;height:16px}
.rp-c h3{margin:2px 0 0;font-size:15px;line-height:1.5}.rp-sc{margin:0;font-size:12.5px;color:#4A5866;display:flex;gap:4px;align-items:flex-start}.rp-sc .i{width:14px;height:14px;flex:none;margin-top:3px;color:var(--c)}
.rp-dt{margin:0;font-size:12.5px;color:#6B7785;line-height:1.7}
.rp-fd{margin-top:4px;border-top:1px dashed var(--line,#E3E8EE);padding-top:6px}.rp-fd summary{cursor:pointer;font-size:12.5px;font-weight:700;list-style:none}.rp-fd summary::-webkit-details-marker{display:none}
.rp-fd .bad{color:#C2453D}.rp-fd .ok{color:#2E8B57;display:inline-flex;gap:4px;align-items:center}.rp-fd .ok .i{width:14px;height:14px}
.rp-figs{display:flex;flex-direction:column;gap:8px;margin-top:8px}
.rp-f{border:1px solid var(--line,#E3E8EE);border-right:4px solid #C2453D;border-radius:11px;padding:9px 10px;background:#fff;transition:border-color .3s}
.rp-f.doing{border-right-color:#C99A1E}.rp-f.done{border-right-color:#2E8B57;background:#F7FCF9}
.rp-f.pulse{animation:rpPulse .7s}@keyframes rpPulse{0%{box-shadow:0 0 0 0 rgba(46,139,87,.45)}100%{box-shadow:0 0 0 10px rgba(46,139,87,0)}}
.rp-fq{font-size:12.5px;color:#4A5866;line-height:1.6}.rp-fq b{display:block;color:#1B2733;font-size:13.5px}
.rp-fv{width:100%;margin-top:6px;border:1px solid var(--line,#E3E8EE);border-radius:9px;padding:8px 10px;font:inherit;font-size:14px;resize:none;background:#FFFEF8;min-height:38px;box-sizing:border-box}
.rp-fv:focus{outline:none;border-color:#27A8DF;box-shadow:0 0 0 3px rgba(39,168,223,.15);background:#fff}.rp-fv.ro{background:#F7F9FB}
.rp-fs{display:flex;gap:5px;align-items:center;margin-top:6px;flex-wrap:wrap}.rp-fs button{border:1px solid var(--line,#E3E8EE);background:#fff;border-radius:8px;padding:3px 9px;font:inherit;font-size:11.5px;font-weight:700;color:#6B7785;cursor:pointer}
.rp-fs button.on.todo{background:#FDECEC;border-color:#F3C3C0;color:#C2453D}.rp-fs button.on.doing{background:#FDF3DC;border-color:#F0D9A0;color:#B7791F}.rp-fs button.on.done{background:#E6F4EC;border-color:#B6DEC6;color:#2E8B57}
.rp-sv{font-size:11.5px;color:#2E8B57;opacity:0;transition:opacity .2s;margin-inline-start:auto}.rp-sv.on{opacity:1}.rp-fs small{font-size:11px}
.rp-ir{display:flex;align-items:center;gap:8px;padding:9px 0;border-top:1px solid #F1E7C8}.rp-ir>div{flex:1}.rp-ir b{display:block;font-size:13.5px}.rp-ir small{color:#8A7A4A;font-size:11.5px}
.rp-contrib{display:flex;gap:8px;flex-wrap:wrap;align-items:center;background:#fff;border:1px solid var(--line,#E3E8EE);border-radius:14px;padding:12px 14px;margin-bottom:24px}
.rp-contrib b{display:inline-flex;gap:5px;align-items:center;font-size:13px;color:#B7791F}.rp-contrib b .i{width:15px;height:15px}
.rp-contrib span{display:inline-flex;align-items:center;gap:6px;background:#F7F9FB;border-radius:20px;padding:3px 10px 3px 4px;font-size:12.5px;font-weight:600}.rp-contrib span i{font-style:normal;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:#123B5C;color:#fff;font-size:11px}.rp-contrib small{color:#2E8B57;font-weight:800}
.rp-empty{color:#8A96A3;font-size:13px;margin:6px 0}
.rp-form textarea{width:100%;font:inherit}.rp-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
@media (max-width:900px){.rp-hero{flex-direction:column-reverse;align-items:stretch;padding:18px}.rp-ring{width:112px;height:112px;margin:0 auto}.rp-ht h1{font-size:25px}
 .rp-kpis{grid-template-columns:repeat(3,1fr)}.rp-k:nth-child(n+4){grid-column:span 1}.rp-k b{font-size:22px}.rp-cards{grid-template-columns:1fr}.rp-chips{flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px}.rp-chips button{white-space:nowrap}}
@media (prefers-reduced-motion: reduce){.rp-ring .fg{transition:none}.rp-c{transition:none}.rp-f.pulse{animation:none}}`;
  document.head.appendChild(s);
}
