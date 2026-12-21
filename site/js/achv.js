// ===== «تقرير إنجاز 26» #/achievements — مساحة تحرير التقرير بشكله النهائي: غلاف، ومحاور بعناوين خلاصة،
// وأبرز 3 إنجازات لكل محور، وخانات صور تُرفع هنا، والأرقام الناقصة تُعبّأ في مكانها (حفظ تلقائي)،
// وتصدير PDF بصفحات A4 من المتصفح (rprint.js) =====
import { sb, q, session, role, isAdmin } from './api.js';
import { $, $$, esc, ico, toast, err, modal, field, inp, sel, formData, confirm } from './ui.js';

const REP = 'holding-2026', BUCKET = 'report-photos';
// اسم المحور، لونه، لون نصّه الداكن، أيقونته
export const AX = {
  med: ['الصيانة الطبية وكفاءة الأصول', '#B5582C', '#93431D', 'steth'],
  ux: ['تجربة المستفيد والهوية البصرية', '#27A8DF', '#14709D', 'target'],
  sec: ['الأمن والسلامة والجاهزية للطوارئ', '#D9622B', '#B24A17', 'siren'],
  acc: ['الاعتماد والامتثال', '#2E8B57', '#1F6B42', 'shieldok'],
  cap: ['الطاقة الاستيعابية والمشاريع', '#4F82C9', '#2D5FA3', 'hospital'],
  inf: ['البنية التحتية وجاهزية المرافق', '#7D8D9E', '#526273', 'building'],
  ops: ['التشغيل والخدمات المساندة', '#C99A1E', '#8A6609', 'wrench'],
  dig: ['التحول الرقمي والحوكمة', '#6F58C9', '#523CA8', 'sparkle'],
};
const FST = { todo: ['لم يُجمع', ''], doing: ['جارٍ', 'warn'], done: ['جُمع', 'ok'] };
const canFill = () => ['admin', 'head'].includes(role());
const HIDE_KEY = 'ahc_rp_hidden_inbox';
const hidden = () => { try { return JSON.parse(localStorage.getItem(HIDE_KEY) || '[]'); } catch (e) { return []; } };

let S = { ach: [], fig: [], axes: [], slots: [], urls: {}, inbox: [], people: {}, f: 'all' };

export async function mountAchievements(root) {
  injectCss();
  root.innerHTML = '<div class="loading"><div class="spin"></div>يجهّز تقرير الإنجاز…</div>';
  try {
    const [ach, fig, axes, slots] = await Promise.all([
      q(sb.from('report_achievements').select('*').eq('report', REP).order('axis').order('sort')),
      q(sb.from('report_figures').select('*').eq('report', REP).order('sort')),
      q(sb.from('report_axes').select('*').eq('report', REP).order('sort')).catch(() => []),
      q(sb.from('report_slots').select('*').eq('report', REP).order('sort')).catch(() => []),
    ]);
    let inbox = [];
    if (isAdmin()) inbox = await q(sb.from('inbox_items').select('id,body,created_at,created_by').or('body.ilike.انجاز%,body.ilike.إنجاز%').order('created_at', { ascending: false }).limit(200)).catch(() => []);
    const ids = [...new Set([...fig.map(f => f.updated_by), ...ach.map(a => a.updated_by), ...inbox.map(i => i.created_by)].filter(Boolean))];
    const ppl = ids.length ? await q(sb.from('profiles').select('id,full_name').in('id', ids)).catch(() => []) : [];
    S = { ...S, ach, fig, axes, slots, inbox, people: Object.fromEntries(ppl.map(p => [p.id, p.full_name])) };
    await signSlots();
  } catch (e) { root.innerHTML = `<div class="empty-boq">تعذّر التحميل: ${esc(e.message || e)}</div>`; return; }
  render(root);
}

async function signSlots() {
  const ps = S.slots.map(s => s.path).filter(Boolean);
  if (!ps.length) return;
  const { data } = await sb.storage.from(BUCKET).createSignedUrls(ps, 3600);
  (data || []).forEach((d, i) => { if (d.signedUrl) S.urls[ps[i]] = d.signedUrl; });
}

// ترتيب المحاور كما في report_axes، وما لم يُذكر فيها يأتي بعدها
const order = () => { const o = S.axes.filter(a => AX[a.axis]).map(a => a.axis); return [...o, ...Object.keys(AX).filter(k => !o.includes(k))]; };
const axRow = k => S.axes.find(a => a.axis === k) || { axis: k, title: AX[k]?.[0] || '', intro: '', featured: [] };
const cover = () => axRow('_cover');
const featOf = k => (axRow(k).featured || []).filter(key => S.ach.some(a => a.key === key && a.axis === k));
const linked = () => new Set(S.ach.map(a => a.inbox_id).filter(Boolean));
const pendingInbox = () => { const L = linked(), H = hidden(); return S.inbox.filter(i => !L.has(i.id) && !H.includes(i.id)); };
const figDone = () => S.fig.filter(f => f.status === 'done').length;
const first = s => String(s || '').trim().split(' ')[0];
const sc1 = s => String(s || '').split('؛')[0];

function render(root) {
  const done = S.ach.filter(a => a.status === 'done').length, ong = S.ach.length - done, O = order();
  const fd = figDone(), ft = S.fig.length, ph = S.slots.filter(s => s.path).length, pt = S.slots.length;
  const pend = pendingInbox(), cv = cover();
  root.innerHTML = `<div class="rp rx">
    <header class="rx-hero">
      <div class="rx-top"><span><b>تجمع الأحساء الصحي</b> · إدارة الخدمات الفنية</span><span class="rx-tag">درافت · ديسمبر 2026</span></div>
      <div class="rx-hg">
        <div class="rx-ht"><div class="rx-kick">تقرير الإنجازات السنوي</div>
          <h1>${S.ach.length} ${esc(cv.title)}${canFill() ? ` <button class="rx-pen" data-axed="_cover" title="تعديل الغلاف">${ico('edit')}</button>` : ''}</h1>
          <p>${esc(cv.intro)}</p>
          <div class="rx-hs"><div><b data-cnt="${done}">0</b>مكتمل</div><div><b data-cnt="${ong}">0</b>قيد التنفيذ</div><div><b>${O.length}</b>محاور</div></div>
          <div class="rx-act"><button class="btn primary" id="rpPdf">${ico('download')} تصدير PDF</button><button class="btn" id="rpCopy">${ico('copy')} نسخ كنص</button>${isAdmin() ? `<button class="btn" id="rpAdd">${ico('plus')} إنجاز جديد</button>` : ''}</div></div>
        <div class="rx-hr"><div class="rx-mat">${O.map(k => `<div style="--c:${AX[k][1]}"><div class="rx-pips">${S.ach.filter(a => a.axis === k).map(a => `<i class="${a.status === 'done' ? '' : 'o'}" title="${esc(a.title)}"></i>`).join('')}</div><span><b>${S.ach.filter(a => a.axis === k).length}</b>${AX[k][0]}</span></div>`).join('')}</div>
          ${slotHtml(S.slots.find(s => s.slot === 'cover'), true)}</div>
      </div>
    </header>
    <div class="rx-prog">
      ${meter('الأرقام', fd, ft, 'chart', 'fig')}${meter('الصور', ph, pt, 'camera', 'photos')}
      <div class="rx-pm"><span class="rp-ki">${ico('check')}</span><div><b>${done}</b><small>إنجاز مكتمل</small></div></div>
      <div class="rx-pm"><span class="rp-ki">${ico('clock')}</span><div><b>${ong}</b><small>ينتقل إلى 2027</small></div></div>
    </div>
    ${pend.length ? `<section class="rp-inb"><div class="rp-sh"><span class="rp-si" style="--c:#C99A1E">${ico('inbox')}</span><div><h2>في السلة ${pend.length} إنجاز لم يُضف للتقرير</h2><small>كل ما يبدأ بكلمة «إنجاز» في السلة يظهر هنا. أضِفه للمحور المناسب بلمسة.</small></div></div>
      ${pend.slice(0, 12).map(i => `<div class="rp-ir"><div><b>${esc(String(i.body).replace(/^\s*[اإ]نجاز\s*:?\s*/, '').split('\n').filter(Boolean)[0] || i.body)}</b><small>${esc(first(S.people[i.created_by]))} · ${new Date(i.created_at).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short' })}</small></div>
        <button class="btn sm primary" data-addib="${i.id}">${ico('plus')} أضف</button><button class="btn sm ghost" data-hideib="${i.id}" title="ليس إنجازاً">إخفاء</button></div>`).join('')}</section>` : ''}
    <nav class="rp-chips"><button data-f="all" class="${S.f === 'all' ? 'on' : ''}">التقرير كاملاً</button>${O.map((k, i) => `<button data-f="${k}" class="${S.f === k ? 'on' : ''}" style="--c:${AX[k][1]}"><span class="d"></span>${i + 1}. ${AX[k][0]} <i>${S.ach.filter(a => a.axis === k).length}</i></button>`).join('')}<button data-f="fig" class="${S.f === 'fig' ? 'on' : ''}" style="--c:#C2453D"><span class="d"></span>الأرقام الناقصة <i>${ft - fd}</i></button><button data-f="photos" class="${S.f === 'photos' ? 'on' : ''}" style="--c:#14709D"><span class="d"></span>الصور <i>${ph}/${pt}</i></button></nav>
    <div id="rpBody">${body()}</div>
  </div>`;
  $$('[data-cnt]', root).forEach(b => countUp(b, +b.dataset.cnt));
  bind(root);
}

const meter = (l, n, t, i, f) => { const p = t ? Math.round(n / t * 100) : 0; return `<button class="rx-pm rx-meter ${p === 100 ? 'full' : ''}" data-go="${f}"><span class="rp-ki">${ico(i)}</span><div><b>${n} <small>من ${t}</small></b><small>${l} ${p === 100 ? 'مكتملة' : 'مكتملة ' + p + '%'}</small><span class="rx-bar"><i style="width:${p}%"></i></span></div></button>`; };

function body() {
  if (S.f === 'fig') return `<section class="rx-sec"><h2 class="rx-h">الأرقام الناقصة</h2><p class="rx-sub">كل رقم يُكتب هنا ينتقل إلى بطاقته في التقرير.</p>${figList(S.fig.filter(f => f.status !== 'done'), true) || '<p class="rp-empty">كل الأرقام جُمعت. التقرير جاهز.</p>'}</section>`;
  if (S.f === 'photos') return `<section class="rx-sec"><h2 class="rx-h">صور التقرير</h2><p class="rx-sub">صورة للغلاف، وصورة أو صورتان لكل محور. الأفضل صور أفقية واضحة بإضاءة النهار.</p><div class="rx-pg">${S.slots.map(s => `<div><small class="rx-pl" style="--ci:${AX[s.axis]?.[2] || '#14709D'}">${s.axis === '_cover' ? 'الغلاف' : AX[s.axis]?.[0] || ''}</small>${slotHtml(s)}</div>`).join('')}</div></section>`;
  const keys = S.f === 'all' ? order() : [S.f];
  const general = S.fig.filter(f => !f.achievement_key);
  return keys.map(axSection).join('')
    + (S.f === 'all' ? nextYear() : '')
    + (S.f === 'all' && general.length ? `<section class="rx-sec"><h2 class="rx-h">بيانات عامة للتقرير</h2>${figList(general)}</section>` : '');
}

function axSection(k) {
  const [nm, c, ci] = AX[k], L = S.ach.filter(a => a.axis === k), d = L.filter(a => a.status === 'done').length, r = axRow(k), F = featOf(k);
  const feat = F.map(key => L.find(a => a.key === key)), rest = L.filter(a => !F.includes(a.key)), SL = S.slots.filter(s => s.axis === k);
  return `<section class="rx-ax" id="ax-${k}" style="--c:${c};--ci:${ci}">
    <div class="rx-band"><div><div class="rx-no">المحور ${order().indexOf(k) + 1} من ${order().length} · ${nm}</div>
      <h2>${esc(r.title || nm)}${canFill() ? ` <button class="rx-pen" data-axed="${k}" title="تعديل عنوان المحور ومقدمته">${ico('edit')}</button>` : ''}</h2><p>${esc(r.intro)}</p></div>
      <div class="rx-st"><div><b>${L.length}</b>إنجازاً</div><div><b>${d}</b>مكتملاً</div><div><b>${L.length - d}</b>قيد التنفيذ</div>${isAdmin() ? `<button class="btn sm" data-addax="${k}">${ico('plus')} إنجاز</button>` : ''}</div></div>
    ${SL.length ? `<div class="rx-phs n${SL.length}">${SL.map(s => slotHtml(s)).join('')}</div>` : ''}
    ${feat.length ? `<div class="rx-lbl">أبرز الإنجازات${canFill() ? '<small> · النجمة تحدد ما يظهر هنا (ثلاثة كحد أقصى)</small>' : ''}</div><div class="rx-feat">${feat.map(a => card(a, true)).join('')}</div>` : ''}
    ${rest.length ? `<div class="rx-lbl">${feat.length ? 'وأيضاً' : 'الإنجازات'}</div><div class="rx-more">${rest.map(a => card(a, false)).join('')}</div>` : ''}
    ${!L.length ? '<p class="rp-empty">لا إنجازات بعد في هذا المحور.</p>' : ''}
  </section>`;
}

function card(a, big) {
  const F = S.fig.filter(f => f.achievement_key === a.key), miss = F.filter(f => f.status !== 'done').length;
  const hp = String(a.headline || '').split(' · '), isF = featOf(a.axis).includes(a.key);
  return `<article class="rx-c ${big ? 'big' : ''} ${a.status}" data-a="${a.id}">
    <div class="rx-ct">${a.status === 'done' ? '' : '<span class="rx-on">قيد التنفيذ</span>'}<span class="sp"></span>
      ${canFill() ? `<button class="rx-star ${isF ? 'on' : ''}" data-star="${a.id}" title="${isF ? 'إزالة من أبرز الإنجازات' : 'إضافة إلى أبرز الإنجازات'}">${isF ? '★' : '☆'}</button>` : ''}
      ${isAdmin() ? `<button class="rp-ed" data-ed="${a.id}" title="تعديل">${ico('edit')}</button>` : ''}</div>
    ${hp[0] ? `<div class="rx-n">${esc(hp[0])}</div>${hp.length > 1 ? `<div class="rx-n2">${esc(hp.slice(1).join(' · '))}</div>` : ''}` : ''}
    <h3>${esc(a.title)}</h3>${a.scope ? `<p class="rx-sc">${esc(big ? sc1(a.scope) : a.scope)}</p>` : ''}${a.detail ? `<p class="rx-dt">${esc(a.detail)}</p>` : ''}
    ${F.length ? `<details class="rp-fd" ${miss ? 'open' : ''}><summary>${miss ? `<span class="bad">${miss} رقم ناقص</span>` : `<span class="ok">${ico('check')} الأرقام مكتملة</span>`}</summary>${figList(F)}</details>` : ''}
  </article>`;
}

function slotHtml(s, dark) {
  if (!s) return '';
  const url = s.path && S.urls[s.path];
  return `<figure class="rx-slot ${url ? 'has' : ''} ${dark ? 'dark' : ''}" data-slot="${s.id}">
    ${url ? `<img src="${esc(url)}" alt="${esc(s.caption || s.hint)}" loading="lazy">` : `<div class="rx-ph">${ico('camera')}<b>${esc(s.hint)}</b><small>${esc(s.sub)}</small>${canFill() ? '<span class="btn sm">إضافة صورة</span>' : ''}</div>`}
    ${canFill() ? `<input type="file" accept="image/*" hidden>${url ? `<div class="rx-sa"><button class="btn sm" data-rep>${ico('camera')} استبدال</button><button class="btn sm ghost" data-rm>إزالة</button></div>` : ''}` : ''}
    ${url ? (canFill() ? `<input class="rx-cap" value="${esc(s.caption)}" placeholder="تعليق الصورة (اختياري)…">` : (s.caption ? `<figcaption>${esc(s.caption)}</figcaption>` : '')) : ''}
  </figure>`;
}

function nextYear() {
  const O = order().filter(k => S.ach.some(a => a.axis === k && a.status !== 'done'));
  if (!O.length) return '';
  return `<section class="rx-sec rx-next"><div class="rx-no" style="--ci:#14709D">التطلعات</div><h2 class="rx-h">ما نحمله إلى 2027</h2><p class="rx-sub">${S.ach.filter(a => a.status !== 'done').length} عملاً بدأ في 2026 ويكتمل في العام القادم.</p>
    <div class="rx-ny">${O.map(k => `<div style="--c:${AX[k][1]};--ci:${AX[k][2]}"><h4>${AX[k][0]}</h4>${S.ach.filter(a => a.axis === k && a.status !== 'done').map(a => `<p><b>${esc(a.title)}</b><span>${esc(sc1(a.scope))}</span></p>`).join('')}</div>`).join('')}</div></section>`;
}

function figList(F, withItem) {
  if (!F.length) return '';
  return `<div class="rp-figs">${F.map(f => {
    return `<div class="rp-f ${f.status}" data-f="${f.id}">
      <div class="rp-fq">${withItem ? `<b>${esc(f.item)}</b>` : ''}<span>${esc(f.needed)}</span></div>
      ${canFill() ? `<textarea rows="1" class="rp-fv" placeholder="اكتب الرقم أو المعلومة…">${esc(f.value)}</textarea>` : `<div class="rp-fv ro">${esc(f.value) || '—'}</div>`}
      <div class="rp-fs">${Object.entries(FST).map(([k, [n]]) => `<button data-fs="${k}" class="${f.status === k ? 'on ' + k : ''}" ${canFill() ? '' : 'disabled'}>${n}</button>`).join('')}<span class="rp-sv"></span>
        ${f.updated_by && f.value ? `<small class="muted">${esc(first(S.people[f.updated_by]))}</small>` : ''}</div>
    </div>`; }).join('')}</div>`;
}

function bind(root) {
  $$('.rp-chips button', root).forEach(b => b.onclick = () => { S.f = b.dataset.f; $$('.rp-chips button', root).forEach(x => x.classList.toggle('on', x === b)); $('#rpBody', root).innerHTML = body(); bindBody(root); });
  $$('[data-go]', root).forEach(b => b.onclick = () => $(`.rp-chips [data-f="${b.dataset.go}"]`, root)?.click());
  bindBody(root);
  bindSlots(root, $('.rx-hero', root));
  $('#rpCopy', root).onclick = copyText;
  $('#rpPdf', root).onclick = async () => { try { const { printReport } = await import('./rprint.js'); printReport({ ach: S.ach, axes: S.axes, slots: S.slots, urls: S.urls, order: order(), AX }); } catch (e) { err(e); } };
  $('#rpAdd', root) && ($('#rpAdd', root).onclick = () => editAch(null, { axis: S.f in AX ? S.f : order()[0] }, root));
  $$('[data-addib]', root).forEach(b => b.onclick = () => { const i = S.inbox.find(x => x.id == b.dataset.addib); const lines = String(i.body).replace(/^\s*[اإ]نجاز\s*:?\s*/, '').split('\n').map(s => s.trim()).filter(Boolean);
    editAch(null, { axis: order()[0], title: lines[0] || '', scope: '', detail: lines.slice(1).join('، '), inbox_id: i.id }, root); });
  $$('[data-hideib]', root).forEach(b => b.onclick = () => { try { localStorage.setItem(HIDE_KEY, JSON.stringify([...hidden(), +b.dataset.hideib])); } catch (e) { } render(root); });
  $$('.rx-hero [data-axed]', root).forEach(b => b.onclick = () => editAxis('_cover', root));
}

function bindBody(root) {
  const B = $('#rpBody', root);
  $$('[data-ed]', B).forEach(b => b.onclick = () => editAch(S.ach.find(a => a.id == b.dataset.ed), null, root));
  $$('[data-addax]', B).forEach(b => b.onclick = () => editAch(null, { axis: b.dataset.addax }, root));
  $$('[data-axed]', B).forEach(b => b.onclick = () => editAxis(b.dataset.axed, root));
  $$('[data-star]', B).forEach(b => b.onclick = () => toggleStar(S.ach.find(a => a.id == b.dataset.star), root));
  bindSlots(root, B);
  $$('.rp-f', B).forEach(el => {
    const f = S.fig.find(x => x.id == el.dataset.f), ta = $('textarea', el), sv = $('.rp-sv', el);
    const grow = () => { if (ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; } }; grow();
    let h;
    const save = async patch => { sv.textContent = 'يحفظ…'; sv.className = 'rp-sv on';
      try { const r = await q(sb.from('report_figures').update(patch).eq('id', f.id).select().single()); Object.assign(f, r); S.people[session.user.id] ||= session.profile?.full_name;
        sv.textContent = 'حُفظ ✓'; el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); el.className = el.className.replace(/\b(todo|doing|done)\b/, f.status);
        $$('[data-fs]', el).forEach(x => x.className = x.dataset.fs === f.status ? 'on ' + f.status : '');
        refreshTop(root); setTimeout(() => { sv.className = 'rp-sv'; }, 1600);
      } catch (e) { sv.textContent = ''; err(e); } };
    if (ta) { ta.oninput = () => { grow(); clearTimeout(h); h = setTimeout(() => { h = null; const v = ta.value.trim(); save({ value: v, ...(v && f.status === 'todo' ? { status: 'done' } : {}) }); }, 900); };
      ta.onblur = () => { if (h) { clearTimeout(h); h = null; const v = ta.value.trim(); if (v !== f.value) save({ value: v, ...(v && f.status === 'todo' ? { status: 'done' } : {}) }); } }; }
    $$('[data-fs]', el).forEach(b => b.onclick = () => { if (!canFill() || b.dataset.fs === f.status) return; save({ status: b.dataset.fs }); });
  });
}

// خانات الصور: رفع (مضغوط) واستبدال وإزالة وتعليق
function bindSlots(root, scope) {
  if (!scope || !canFill()) return;
  $$('.rx-slot', scope).forEach(fig => {
    const s = S.slots.find(x => x.id == fig.dataset.slot), fi = $('input[type=file]', fig);
    if (!s || !fi) return;
    const pick = () => fi.click();
    if (!s.path) $('.rx-ph', fig).onclick = pick;
    $('[data-rep]', fig) && ($('[data-rep]', fig).onclick = pick);
    fi.onchange = async () => { const file = fi.files?.[0]; if (!file) return; fig.classList.add('busy');
      try {
        const { compress } = await import('./treports.js'); const blob = await compress(file, 2400, 0.86);
        const path = `achv/${s.slot}-${Date.now()}.jpg`;
        const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false }); if (error) throw error;
        const old = s.path; const r = await q(sb.from('report_slots').update({ path }).eq('id', s.id).select().single()); Object.assign(s, r);
        if (old) { try { await sb.storage.from(BUCKET).remove([old]); } catch (e) { } }
        const { data } = await sb.storage.from(BUCKET).createSignedUrl(path, 3600); if (data?.signedUrl) S.urls[path] = data.signedUrl;
        toast('أُضيفت الصورة للتقرير'); render(root);
      } catch (e) { fig.classList.remove('busy'); err(e); } };
    $('[data-rm]', fig) && ($('[data-rm]', fig).onclick = async () => { if (!(await confirm('إزالة هذه الصورة من التقرير؟', 'إزالة', true))) return;
      try { const old = s.path; const r = await q(sb.from('report_slots').update({ path: null, caption: '' }).eq('id', s.id).select().single()); Object.assign(s, r); if (old) { try { await sb.storage.from(BUCKET).remove([old]); } catch (e) { } } render(root); } catch (e) { err(e); } });
    const cap = $('.rx-cap', fig);
    if (cap) cap.onchange = async () => { try { const r = await q(sb.from('report_slots').update({ caption: cap.value.trim() }).eq('id', s.id).select().single()); Object.assign(s, r); toast('حُفظ التعليق'); } catch (e) { err(e); } };
  });
}

async function toggleStar(a, root) {
  const r = axRow(a.axis), F = featOf(a.axis);
  let next = F.includes(a.key) ? F.filter(k => k !== a.key) : [...F, a.key];
  if (next.length > 3) return toast('ثلاثة إنجازات بارزة لكل محور — أزل نجمة أولاً');
  try {
    if (!r.id) return toast('أعد تحميل الصفحة ثم حاول');
    const x = await q(sb.from('report_axes').update({ featured: next }).eq('id', r.id).select().single()); Object.assign(r, x); render(root);
  } catch (e) { err(e); }
}

async function editAxis(k, root) {
  const r = axRow(k), isC = k === '_cover';
  if (!r.id) return toast('أعد تحميل الصفحة ثم حاول');
  const res = await modal(`<form class="rp-form">
    ${field(isC ? 'عنوان الغلاف (يسبقه عدد الإنجازات تلقائياً)' : 'عنوان المحور: خلاصته في سطر', inp('title', r.title, 'required'))}
    ${field(isC ? 'المقدمة تحت العنوان' : 'مقدمة المحور', `<textarea name="intro" rows="3">${esc(r.intro)}</textarea>`)}
    <div class="btnrow end"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">حفظ</button></div></form>`,
    { title: isC ? 'تعديل الغلاف' : 'تعديل المحور: ' + AX[k][0], onOpen: (w, close) => { $('form', w).onsubmit = e => { e.preventDefault(); close(formData(e.target)); }; } });
  if (!res) return;
  try { const x = await q(sb.from('report_axes').update(res).eq('id', r.id).select().single()); Object.assign(r, x); toast('حُفظ'); render(root); } catch (e) { err(e); }
}

let wasFull = null;
function refreshTop(root) {
  const fd = figDone(), ft = S.fig.length, pct = ft ? Math.round(fd / ft * 100) : 0;
  const m = $('.rx-meter[data-go="fig"]', root);
  if (m) m.outerHTML = meter('الأرقام', fd, ft, 'chart', 'fig');
  $$('[data-go]', root).forEach(b => b.onclick = () => $(`.rp-chips [data-f="${b.dataset.go}"]`, root)?.click());
  const chip = $('.rp-chips [data-f="fig"] i', root); if (chip) chip.textContent = ft - fd;
  $$('.rx-c', root).forEach(c => { const ach = S.ach.find(x => x.id == c.dataset.a); if (!ach) return; const miss = S.fig.filter(f => f.achievement_key === ach.key && f.status !== 'done').length; const s = $('summary', c); if (s) s.innerHTML = miss ? `<span class="bad">${miss} رقم ناقص</span>` : `<span class="ok">${ico('check')} الأرقام مكتملة</span>`; });
  if (pct === 100 && wasFull === false) toast('اكتملت كل الأرقام — التقرير جاهز للتصدير');
  wasFull = pct === 100;
}

async function editAch(a, preset, root) {
  const v = a || { axis: order()[0], status: 'done', title: '', scope: '', detail: '', headline: '', ...preset };
  const res = await modal(`<form class="rp-form">
    ${field('المحور', sel('axis', order().map(k => [k, AX[k][0]]), v.axis))}
    ${field('الإنجاز', inp('title', v.title, 'required placeholder="مثال: تطوير مداخل المستشفيات"'))}
    ${field('النطاق أو المنشآت', inp('scope', v.scope, 'placeholder="جميع المرافق، أو أسماء المنشآت"'))}
    ${field('ما نُفّذ', `<textarea name="detail" rows="3">${esc(v.detail)}</textarea>`)}
    <div class="rp-2">${field('الرقم البارز (افصل بين رقمين بـ « · »)', inp('headline', v.headline, 'placeholder="40 عيادة"'))}${field('الحالة', sel('status', [['done', 'منجز'], ['ongoing', 'قيد التنفيذ']], v.status))}</div>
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
  const cv = cover(), out = [`تقرير إنجاز 2026 — إدارة الخدمات الفنية، تجمع الأحساء الصحي`, `${S.ach.length} ${cv.title}`, cv.intro, ''];
  order().forEach(k => { const L = S.ach.filter(a => a.axis === k); if (!L.length) return; const r = axRow(k); out.push(`■ ${AX[k][0]}: ${r.title}`);
    L.forEach(a => { out.push(`- ${a.title}${a.headline ? ' (' + a.headline + ')' : ''} — ${a.status === 'done' ? 'منجز' : 'قيد التنفيذ'}${a.scope ? ' · ' + a.scope : ''}${a.detail ? '. ' + a.detail : ''}`);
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
.rx{max-width:1180px;margin:0 auto;padding-bottom:30px}
.rx-hero{background:radial-gradient(120% 90% at 0% 0%,#15527F 0%,#0C2E4A 45%,#071B2C 100%);color:#fff;border-radius:22px;padding:22px 26px 26px;margin-bottom:14px}
.rx-top{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12.5px;color:#B9D3E6}.rx-top b{color:#fff}
.rx-tag{border:1px solid #ffffff4d;border-radius:99px;padding:1px 11px;font-size:11.5px}
.rx-hg{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:28px;margin-top:20px;align-items:start}
.rx-kick{color:#27A8DF;font-weight:700;font-size:13px}
.rx-ht h1{font-size:34px;line-height:1.5;margin:6px 0 10px;font-weight:800}
.rx-ht p{color:#D4E4F0;font-size:14.5px;line-height:1.85;margin:0 0 16px}
.rx-hs{display:flex;gap:26px;margin-bottom:18px}.rx-hs div{font-size:12px;color:#B9D3E6}.rx-hs b{display:block;font-size:28px;line-height:1.2;color:#fff;font-weight:800}
.rx-act{display:flex;gap:8px;flex-wrap:wrap}.rx-act .btn:not(.primary){background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.25);color:#fff}
.rx-pen{border:0;background:rgba(255,255,255,.12);color:inherit;border-radius:9px;padding:5px;cursor:pointer;vertical-align:middle}.rx-pen .i{width:16px;height:16px}
.rx-band .rx-pen{background:rgba(0,0,0,.05)}
.rx-mat{display:grid;grid-template-columns:repeat(4,1fr);gap:12px 10px;margin-bottom:14px}
.rx-pips{display:flex;flex-wrap:wrap;gap:4px;min-height:24px;align-content:flex-start}.rx-pips i{width:11px;height:11px;border-radius:50%;background:var(--c)}.rx-pips i.o{background:none;box-shadow:inset 0 0 0 1.8px var(--c)}
.rx-mat span{display:block;font-size:11px;line-height:1.4;color:#A9C4D8;margin-top:4px}.rx-mat b{display:block;color:#fff;font-size:16px}
.rx-slot{position:relative;margin:0;border-radius:16px;overflow:hidden;min-height:170px;display:flex;flex-direction:column;background:#F4F7FA}
.rx-slot img{width:100%;height:100%;min-height:170px;object-fit:cover;display:block;flex:1}
.rx-ph{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:16px;border:1.6px dashed color-mix(in srgb,var(--c,#7D8D9E) 55%,#fff);border-radius:16px;color:#5D6B7A;font-size:12.5px;background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--c,#7D8D9E) 4%,#fff) 0 8px,color-mix(in srgb,var(--c,#7D8D9E) 9%,#fff) 8px 16px);cursor:default}
.rx-ph .i{width:28px;height:28px;color:var(--ci,#526273)}.rx-ph b{color:#1B2733;font-size:13.5px}.rx-ph .btn{margin-top:4px}
${'' /* قابلة للنقر لمن يملك التعديل */}
.rx-slot .rx-ph:has(.btn){cursor:pointer}.rx-slot .rx-ph:has(.btn):hover{filter:brightness(.98)}
.rx-slot.dark{background:transparent}.rx-slot.dark .rx-ph{border-color:#ffffff55;color:#A9C4D8;background:repeating-linear-gradient(135deg,#ffffff06 0 8px,#ffffff10 8px 16px)}.rx-slot.dark .rx-ph b{color:#fff}.rx-slot.dark .rx-ph .i{color:#B9D3E6}
.rx-sa{position:absolute;top:10px;left:10px;display:flex;gap:6px;opacity:0;transition:opacity .2s}.rx-slot:hover .rx-sa,.rx-slot:focus-within .rx-sa{opacity:1}.rx-sa .btn{background:rgba(255,255,255,.92)}
.rx-cap,.rx-slot figcaption{position:absolute;bottom:0;left:0;right:0;border:0;background:linear-gradient(transparent,rgba(0,0,0,.6));color:#fff;font:inherit;font-size:13px;padding:22px 12px 9px}.rx-cap::placeholder{color:#ffffffaa}.rx-cap:focus{outline:none;background:rgba(0,0,0,.7)}
.rx-slot.busy{opacity:.55;pointer-events:none}.rx-slot.busy:after{content:'يرفع الصورة…';position:absolute;inset:0;display:grid;place-items:center;font-weight:700;color:#123B5C}
.rx-prog{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px}
.rx-pm{background:#fff;border:1px solid var(--line,#E3E8EE);border-radius:14px;padding:12px 14px;display:flex;gap:10px;align-items:center;text-align:start;font:inherit;color:inherit}
.rx-pm b{font-size:22px;font-weight:800;color:#123B5C;line-height:1.2}.rx-pm b small{font-size:12px;color:#8A96A3;font-weight:600}.rx-pm>div{flex:1;display:flex;flex-direction:column}.rx-pm>div>small{font-size:12px;color:#6B7785}
.rx-meter{cursor:pointer}.rx-meter:hover{border-color:#27A8DF}.rx-bar{display:block;height:6px;border-radius:99px;background:#EEF2F6;margin-top:6px;overflow:hidden}.rx-bar i{display:block;height:100%;background:#27A8DF;border-radius:99px;transition:width .6s}.rx-meter.full .rx-bar i{background:#2E8B57}
.rp-ki{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:#EEF4F9;color:#123B5C;flex:none}.rp-ki .i{width:17px;height:17px}
.rp-chips{display:flex;gap:7px;flex-wrap:wrap;margin:4px 0 14px;position:sticky;top:0;z-index:4;background:var(--bg,#F5F7FA);padding:8px 0}
.rp-chips button{border:1px solid var(--line,#E3E8EE);background:#fff;border-radius:22px;padding:7px 13px;font:inherit;font-size:13px;font-weight:700;color:#334;display:flex;align-items:center;gap:6px;cursor:pointer;transition:all .15s;white-space:nowrap}
.rp-chips button .d{width:9px;height:9px;border-radius:50%;background:var(--c)}.rp-chips button i{font-style:normal;background:#F1F4F7;border-radius:10px;padding:0 7px;font-size:11.5px;color:#556}
.rp-chips button.on{background:var(--c,#123B5C);color:#fff;border-color:var(--c,#123B5C)}.rp-chips button.on .d{background:#fff}.rp-chips button.on i{background:rgba(255,255,255,.22);color:#fff}
.rx-ax{background:#fff;border:1px solid var(--line,#E3E8EE);border-radius:20px;overflow:hidden;margin-bottom:16px;padding-bottom:18px}
.rx-band{background:color-mix(in srgb,var(--c) 11%,#fff);padding:22px 24px 18px;display:grid;grid-template-columns:1fr auto;gap:22px;align-items:end}
.rx-no{font-size:12.5px;font-weight:700;color:var(--ci)}
.rx-band h2{font-size:25px;line-height:1.5;margin:4px 0 6px;font-weight:800;color:#0F1D2B}.rx-band p{margin:0;color:#2A3D50;font-size:14px;line-height:1.85;max-width:720px}
.rx-st{display:flex;flex-direction:column;gap:6px;padding-inline-start:18px;border-inline-start:1px solid color-mix(in srgb,var(--c) 40%,#fff);font-size:11.5px;color:#5D6B7A;min-width:96px}.rx-st b{display:block;font-size:22px;line-height:1.15;color:#0F1D2B}
.rx-phs{display:grid;gap:12px;padding:16px 24px 0}.rx-phs.n2{grid-template-columns:1fr 1fr}.rx-phs .rx-slot{min-height:220px}.rx-phs .rx-slot img{min-height:220px;max-height:340px}
.rx-lbl{padding:18px 24px 8px;font-size:13px;font-weight:800;color:#5D6B7A}.rx-lbl small{font-weight:500}
.rx-feat{display:grid;grid-template-columns:repeat(3,1fr);margin:0 24px;border-top:2.5px solid var(--ci)}
.rx-feat .rx-c{border:0;border-radius:0;border-inline-start:1px solid var(--line,#E3E8EE);padding:14px 16px;background:transparent}.rx-feat .rx-c:first-child{border-inline-start:0;padding-inline-start:0}
.rx-more{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px;margin:0 24px}
.rx-c{border:1px solid var(--line,#E3E8EE);border-radius:14px;padding:12px 14px;background:#FAFBFD;display:flex;flex-direction:column;gap:3px}
.rx-c.ongoing{background:#FFFDF6}
.rx-ct{display:flex;align-items:center;gap:6px;min-height:22px}.rx-ct .sp{flex:1}
.rx-on{font-size:11px;font-weight:700;color:var(--ci);border:1px solid var(--ci);border-radius:99px;padding:0 8px}
.rx-star{border:0;background:transparent;font-size:18px;line-height:1;color:#C3CBD3;cursor:pointer;padding:2px 4px;border-radius:8px}.rx-star.on{color:#E0A100}.rx-star:hover{background:#F1F4F7}
.rp-ed{border:0;background:transparent;color:#8A96A3;cursor:pointer;padding:4px;border-radius:8px}.rp-ed:hover{background:#F1F4F7;color:#123B5C}.rp-ed .i{width:16px;height:16px}
.rx-n{font-size:17px;font-weight:800;color:var(--ci);line-height:1.4}.rx-c.big .rx-n{font-size:27px;line-height:1.35}.rx-n2{font-size:12px;font-weight:700;color:var(--ci)}
.rx-c h3{margin:2px 0 0;font-size:14.5px;line-height:1.6}.rx-c.big h3{font-size:15.5px}
.rx-sc{margin:0;font-size:12.5px;color:#6B7785;line-height:1.6}.rx-dt{margin:2px 0 0;font-size:13px;color:#2A3D50;line-height:1.75}
.rx-sec{background:#fff;border:1px solid var(--line,#E3E8EE);border-radius:20px;padding:20px 24px;margin-bottom:16px}
.rx-h{font-size:22px;line-height:1.5;margin:2px 0 4px}.rx-sub{color:#6B7785;margin:0 0 14px;font-size:13.5px}
.rx-pg{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}.rx-pl{display:block;font-size:12px;font-weight:700;color:var(--ci);margin-bottom:5px}
.rx-ny{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:4px 28px}
.rx-ny h4{margin:12px 0 4px;font-size:13.5px;color:var(--ci);padding-bottom:5px;border-bottom:2px solid var(--c)}.rx-ny p{margin:0;padding:7px 0;border-bottom:1px solid var(--line,#E3E8EE)}.rx-ny b{display:block;font-size:13.5px}.rx-ny span{font-size:12px;color:#6B7785}
.rp-inb{background:#FFFCF3;border:1px solid #F1E7C8;border-radius:18px;padding:16px;margin-bottom:14px}
.rp-sh{display:flex;align-items:center;gap:12px;margin-bottom:12px}.rp-sh h2{margin:0;font-size:17px}.rp-sh small{color:var(--muted,#6B7785);font-size:12px}
.rp-si{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,var(--c) 14%,#fff);color:var(--c)}
.rp-ir{display:flex;align-items:center;gap:8px;padding:9px 0;border-top:1px solid #F1E7C8}.rp-ir>div{flex:1}.rp-ir b{display:block;font-size:13.5px}.rp-ir small{color:#8A7A4A;font-size:11.5px}
.rp-fd{margin-top:6px;border-top:1px dashed var(--line,#E3E8EE);padding-top:6px}.rp-fd summary{cursor:pointer;font-size:12.5px;font-weight:700;list-style:none}.rp-fd summary::-webkit-details-marker{display:none}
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
.rp-empty{color:#8A96A3;font-size:13px;margin:6px 24px}
.rp-form textarea{width:100%;font:inherit}.rp-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
@media (max-width:900px){.rx-hero{padding:18px}.rx-hg{grid-template-columns:1fr}.rx-ht h1{font-size:26px}.rx-prog{grid-template-columns:1fr 1fr}
 .rx-band{grid-template-columns:1fr;padding:18px}.rx-st{flex-direction:row;border:0;padding:0;gap:22px}.rx-band h2{font-size:21px}
 .rx-phs{padding:14px 16px 0}.rx-phs.n2{grid-template-columns:1fr}.rx-lbl{padding:16px 16px 8px}.rx-feat{grid-template-columns:1fr;margin:0 16px}.rx-feat .rx-c{border-inline-start:0;border-top:1px solid var(--line,#E3E8EE);padding-inline-start:0}.rx-feat .rx-c:first-child{border-top:0}
 .rx-more{grid-template-columns:1fr;margin:0 16px}.rp-chips{flex-wrap:nowrap;overflow-x:auto}.rx-sec{padding:16px}}
@media (prefers-reduced-motion: reduce){.rx-bar i,.rx-sa{transition:none}.rp-f.pulse{animation:none}}`;
  document.head.appendChild(s);
}
