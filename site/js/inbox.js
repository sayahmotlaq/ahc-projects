// ===== «السلة»: ارمِ أي شيء بلا خانات (نص، صوت، صور، ملفات، أرشيف كامل)، والمساعد يقترح وجهته، والإداري قد يجهّز الفرز،
// لكن التنفيذ لا يكون إلا باعتماد المهندس المسؤول عن المشروع (تفرضه قاعدة البيانات) =====
import { sb, q, session, role, isAdmin, today } from './api.js';
import { $, $$, esc, ico, toast, err, modal, field, inp, sel, formData, confirm } from './ui.js';
import { bindMic } from './smart.js';

const ME = () => session.user.id;
// منسقة تقنية المعلومات (coordinator + IT): ترمي مقترحاتها وتتابعها فقط؛ الفرز والقرار عند مدير النظام
const itc = () => role() === 'coordinator' && (session.profile?.unit || '') === 'IT';
const canSort = () => !itc() && ['admin', 'engineer', 'clerk', 'coordinator'].includes(role());
const isClerk = () => !itc() && ['admin', 'clerk', 'coordinator'].includes(role());
// الوجهات: [الاسم، الأيقونة، وصف قصير يظهر في «قرار سريع»]
const TGT = { update: ['تحديث على مشروع', 'edit', 'ما تم في مشروع قائم'], project: ['مشروع جديد', 'folder', 'يُنشأ مشروع من هذا الموضوع'], task: ['مهمة لشخص', 'check', 'عمل محدد بموعد'],
  document: ['مستند رسمي', 'doc', 'محضر، خطاب، عقد…'], challenge: ['تحدٍّ يحتاج متابعة', 'alert', 'عائق على مشروع'], decision: ['قرار يُسجَّل', 'flag', 'في سجل القرارات'], discard: ['لا يخص عملاً', 'x', 'يُستبعد'] };
const PRIO = [['normal', 'عادية'], ['high', 'عالية'], ['urgent', 'عاجلة'], ['low', 'منخفضة']];
const ST = { new: ['جديد', ''], suggested: ['مقترح من المساعد', 'sky'], presorted: ['جاهز لاعتمادك', 'warn'], done: ['اعتُمد', 'ok'], discarded: ['مُستبعد', ''] };
const SRC = { bulk: 'أرشيف', email: 'بريد', share: 'مشاركة' };
const ago = d => { const m = Math.round((Date.now() - new Date(d)) / 6e4); return m < 60 ? `قبل ${Math.max(1, m)} د` : m < 1440 ? `قبل ${Math.round(m / 60)} س` : `قبل ${Math.round(m / 1440)} يوم`; };
const call = async body => { const { data, error } = await sb.functions.invoke('ask', { body }); if (error) { let m = ''; try { m = (await error.context?.json?.())?.message; } catch (e) { } throw new Error(m || 'تعذّر الوصول إلى المساعد'); } if (data?.error) throw new Error(data.message || data.error); return data; };
export const sortItem = id => call({ mode: 'sort', id });

async function upload(file) {
  const { uploadOne } = await import('./docs.js');
  const u = await uploadOne(file, `attach/inbox_${ME()}`);
  const mime = /\.jpe?g$/i.test(u.file_name) ? 'image/jpeg' : (file.type || '');
  return { path: u.path, name: u.file_name, size: u.file_size, mime };
}
export async function throwIn(body, files = [], source = 'app') {
  const F = []; for (const f of files) F.push(await upload(f));
  return q(sb.from('inbox_items').insert({ body: body.trim(), files: F, source }).select('*').single());
}
export async function pendingCount() {
  try { const { count } = await sb.from('inbox_items').select('id', { count: 'exact', head: true }).eq('owner_id', ME()).in('status', ['suggested', 'presorted']); return count || 0; } catch (e) { return 0; }
}

// ---------- شريط «وضع الميدان» في «يومي»: ثلاثة أفعال كبيرة
export async function fieldBar() {
  if (!['engineer', 'admin', 'clerk'].includes(role())) return '';
  const n = await pendingCount();
  return `<div class="fld-bar"><a href="#/inbox" class="fld-b main">${ico('inbox')}<b>ارمِ في السلة</b><small>نص، صوت، صورة، ملف</small>${n ? `<em>${n} بانتظار اعتمادك</em>` : ''}</a>
    ${role() !== 'clerk' ? `<a href="#/myupdate" class="fld-b">${ico('mic')}<b>حدّث مشاريعي</b><small>بالكلام</small></a>` : ''}<a href="#/work" class="fld-b">${ico('check')}<b>مهامي</b><small>والطلبات</small></a></div>`;
}

export async function mountInbox(root, params) {
  const MGR = isClerk();
  let tab = params.get('t') || (MGR ? 'all' : 'mine'), items = [], urls = {}, busy = new Set(), picked = new Set();
  const F = { st: params.get('st') || 'open', by: '', owner: '', prj: '', tgt: '', src: '', days: '30', q: '' };
  const files = []; let text = '', capOpen = !MGR;
  let N = {}, PJ = [], ENG = [], PPL = [], FAC = [];
  const open = i => ['new', 'suggested', 'presorted'].includes(i.status);
  const load = async () => {
    let qq = sb.from('inbox_items').select('*').order('created_at', { ascending: false }).limit(tab === 'all' ? 1000 : 200);
    if (tab === 'mine') qq = qq.eq('owner_id', ME()).in('status', ['new', 'suggested', 'presorted']);
    else if (tab === 'sent') qq = qq.eq('created_by', ME());
    else if (tab === 'done') qq = qq.in('status', ['done', 'discarded']);
    else if (tab === 'all' && F.days) qq = qq.gte('created_at', new Date(Date.now() - +F.days * 864e5).toISOString());
    items = await q(qq);
    const imgs = items.flatMap(i => (i.files || []).filter(f => /^image\//.test(f.mime || '')).map(f => f.path)).filter(p => !urls[p]).slice(0, 300);
    if (imgs.length) { const { data } = await sb.storage.from('project-files').createSignedUrls(imgs, 3600); (data || []).forEach((d, k) => urls[imgs[k]] = d.signedUrl); }
    const [{ data: pr }, { data: ps }, { data: fc }] = await Promise.all([sb.from('profiles').select('id,full_name,role'), sb.from('projects').select('id,name,engineer_id').eq('archived', false).order('name'), FAC.length ? { data: FAC } : sb.from('facilities').select('id,name').eq('active', true).order('sort').order('name')]);
    const byName = (a, b) => (a.full_name || '').localeCompare(b.full_name || '', 'ar');
    N = Object.fromEntries((pr || []).map(x => [x.id, x.full_name])); PJ = ps || []; FAC = fc || []; ENG = (pr || []).filter(x => ['admin', 'engineer'].includes(x.role)).sort(byName);
    PPL = (pr || []).filter(x => ['admin', 'engineer', 'clerk', 'coordinator', 'head', 'finance', 'facility', 'tech', 'viewer'].includes(x.role) && x.id !== ME()).sort(byName);
  };
  const tabs = MGR ? [['all', 'لوحة السلة'], ['mine', 'بانتظار اعتمادي'], ['sent', 'ما رميته']] : [['mine', 'بانتظار اعتمادي'], ['sent', 'ما رميته'], ['done', 'المنتهي']];
  const stOf = i => i.consult && open(i) ? [i.consult.to === ME() ? 'مطلوب رأيك' : 'بانتظار رأي ' + (N[i.consult.to] || ''), 'info'] : i.needs_info && open(i) ? ['ينتظر توضيحاً', 'bad'] : i.status === 'presorted' ? ['بانتظار اعتماد المهندس', 'warn'] : ST[i.status];
  const thumbsOf = i => (i.files || []).map(f => /^image\//.test(f.mime || '') && urls[f.path] ? `<a href="${esc(urls[f.path])}" target="_blank" rel="noopener"><img src="${esc(urls[f.path])}" alt=""></a>` : `<button type="button" class="ib-f" data-open="${esc(f.path)}">${ico(/pdf/.test(f.mime || '') ? 'file' : 'clip')}<span>${esc(f.name || 'ملف')}</span></button>`).join('');
  const sugHtml = i => { const s = i.suggestion || {}, t = TGT[s.target];
    return busy.has(i.id) ? `<div class="ib-s"><span class="ak-typing sm"><i></i><i></i><i></i></span> المساعد يقرأ ويقترح…</div>`
      : t ? `<div class="ib-s">${ico(t[1])}<b>${t[0]}</b>${s.project_name ? ` ← <a href="#/project/${s.project_id}/overview">${esc(s.project_name)}</a>` : ['update', 'challenge', 'document'].includes(s.target) ? ' <span class="badge warn">بلا مشروع</span>' : s.target === 'task' && s.task?.assignee_name ? ' ← ' + esc(s.task.assignee_name) : ''}${s.summary ? `<small>${esc(s.summary)}</small>` : ''}${s.by && s.by !== 'ai' ? `<small class="muted">جهّزه: ${esc(N[s.by] || '')}</small>` : ''}</div>` : ''; };
  const threadHtml = i => (i.thread || []).length ? `<div class="ib-thr">${i.thread.map(m => `<div class="ib-m ${m.k}"><b>${esc(N[m.by] || '')}</b> <small class="muted">${({ ask: 'طلب توضيح', reply: 'توضيح', remind: 'تذكير', consult: 'طلب رأي' + (m.to ? ' من ' + esc(N[m.to] || '') : ''), answer: 'الرأي' })[m.k] || ''} · ${ago(m.at)}</small>${m.t ? `<p>${esc(m.t)}</p>` : ''}</div>`).join('')}</div>` : '';
  // بطاقة الموظف (بانتظار اعتمادي / ما رميته / المنتهي)
  const card = i => { const own = i.owner_id === ME() || isAdmin(), thumbs = thumbsOf(i), [sl, sc] = stOf(i);
    return `<div class="ib-card ${i.status}" data-id="${i.id}">
      <div class="ib-h"><span class="badge ${sc}">${sl}</span><span class="muted small">${esc(N[i.created_by] || '')} · ${ago(i.created_at)}${i.source !== 'app' ? ' · ' + SRC[i.source] : ''}</span><span class="sp"></span>${i.owner_id && i.owner_id !== i.created_by ? `<span class="muted small">المسؤول: ${esc(N[i.owner_id] || '')}</span>` : ''}</div>
      ${i.body ? `<p class="ib-b">${esc(i.body)}</p>` : ''}${i.note ? `<small class="muted">${esc(i.note)}</small>` : ''}${thumbs ? `<div class="ib-th">${thumbs}</div>` : ''}
      ${sugHtml(i)}${threadHtml(i)}
      ${i.result?.link ? `<div class="ib-s ok">${ico('check')} <a href="${esc(i.result.link)}">${esc(i.result.label || 'فتح')}</a></div>` : ''}
      ${i.consult && open(i) ? `<div class="ib-cq">${ico('chat')}<div><b>${i.consult.to === ME() ? 'مطلوب رأيك' : 'بانتظار رأي ' + esc(N[i.consult.to] || '')}</b> <small class="muted">سأل ${esc(N[i.consult.by] || '')} · ${ago(i.consult.at)}</small><p>${esc(i.consult.t)}</p></div>${i.consult.to === ME() ? `<button class="btn sm primary" data-ans="${i.id}">${ico('send')} ردّ برأيك</button>` : ''}</div>` : ''}
      ${['done', 'discarded'].includes(i.status) ? '' : `<div class="ib-a">${i.needs_info && i.created_by === ME() ? `<button class="btn sm primary" data-reply="${i.id}">${ico('edit')} أضف التوضيح</button>` : ''}${own && !(i.consult && i.consult.to === ME()) ? `<button class="btn sm primary" data-go="${i.id}">${ico('check')} راجع واعتمد</button>` : ''}
        ${canSort() ? `<button class="btn sm" data-ai="${i.id}">${ico('sparkle')} ${i.suggestion ? 'أعد الاقتراح' : 'اقترح'}</button>` : ''}${i.created_by === ME() || isAdmin() ? `<button class="btn sm ghost" data-del="${i.id}">حذف</button>` : ''}</div>`}</div>`; };
  // ===== لوحة السلة (للمدير والإداري)
  const filtered = () => items.filter(i => (F.st === 'open' ? open(i) : F.st === 'info' ? i.needs_info && open(i) : F.st === 'done' ? !open(i) : F.st === 'all' ? true : i.status === F.st && !(i.needs_info && F.st !== 'presorted'))
    && (!F.by || i.created_by === F.by) && (!F.owner || i.owner_id === F.owner) && (!F.prj || i.suggestion?.project_id === F.prj) && (!F.tgt || (F.tgt === '-' ? !i.suggestion?.target : i.suggestion?.target === F.tgt))
    && (!F.src || i.source === F.src) && (!F.q || `${i.body} ${i.suggestion?.summary || ''} ${i.suggestion?.project_name || ''} ${(i.files || []).map(f => f.name).join(' ')}`.includes(F.q)));
  const board = () => {
    const now = Date.now(), wk = now - 7 * 864e5, td = new Date(); td.setHours(0, 0, 0, 0);
    const O = items.filter(open), oldest = O.length ? Math.floor((now - Math.min(...O.map(i => +new Date(i.created_at)))) / 864e5) : 0;
    const kp = [['وصل اليوم', items.filter(i => new Date(i.created_at) >= td).length, ''], ['هذا الأسبوع', items.filter(i => +new Date(i.created_at) >= wk).length, ''], ['مفتوح الآن', O.length, O.length ? 'warn' : 'ok'],
      ['أقدم مفتوح', O.length ? (oldest ? oldest + ' يوم' : 'اليوم') : '—', oldest > 3 ? 'bad' : ''], ['ينتظر توضيحاً', O.filter(i => i.needs_info).length, O.some(i => i.needs_info) ? 'bad' : ''], ['اعتُمد هذا الأسبوع', items.filter(i => i.status === 'done' && +new Date(i.approved_at || i.updated_at) >= wk).length, 'ok']];
    const byOwner = {}; O.forEach(i => { const k = i.owner_id || '-'; (byOwner[k] ||= []).push(i); });
    const own = Object.entries(byOwner).sort((a, b) => b[1].length - a[1].length);
    const cnt = k => k === 'open' ? O.length : k === 'info' ? O.filter(i => i.needs_info).length : k === 'done' ? items.length - O.length : k === 'all' ? items.length : items.filter(i => i.status === k && !i.needs_info).length;
    const L = filtered(), creators = [...new Set(items.map(i => i.created_by))], prjs = [...new Set(items.map(i => i.suggestion?.project_id).filter(Boolean))];
    const opt = (k, list, lab) => `<select data-f="${k}"><option value="">${lab}</option>${list.map(([v, t]) => `<option value="${v}" ${F[k] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    return `<div class="ib-kpis">${kp.map(([l, v, c]) => `<div class="${c}"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
      ${own.length ? `<div class="ib-own"><b>عند من؟</b>${own.map(([o, L2]) => { const d = Math.floor((now - Math.min(...L2.map(i => +new Date(i.created_at)))) / 864e5);
        return `<span class="ib-oc ${F.owner === o ? 'on' : ''}" data-own="${o}">${esc(N[o] || 'بلا مسؤول')} <b>${L2.length}</b>${d ? `<small>أقدمها ${d} يوم</small>` : ''}${o !== '-' ? `<button type="button" data-remind="${L2[0].id}" title="ذكّره">${ico('bell')}</button>` : ''}</span>`; }).join('')}</div>` : ''}
      <div class="ib-stg">${[['open', 'المفتوح'], ['new', 'وصل'], ['suggested', 'مقترح'], ['presorted', 'بانتظار اعتماد المهندس'], ['info', 'ينتظر توضيحاً'], ['done', 'منتهي'], ['all', 'الكل']].map(([k, l]) => `<button type="button" data-st="${k}" class="${F.st === k ? 'on' : ''}">${l} <b>${cnt(k)}</b></button>`).join('')}</div>
      <div class="filters ib-flt"><input data-f="q" placeholder="بحث في النص والملفات…" value="${esc(F.q)}">${opt('by', creators.map(v => [v, N[v] || '—']), 'من رماه')}${opt('owner', ENG.map(e => [e.id, e.full_name]), 'المسؤول')}${opt('prj', prjs.map(v => [v, PJ.find(p => p.id === v)?.name || '—']), 'المشروع')}
        ${opt('tgt', [...Object.entries(TGT).map(([k, v]) => [k, v[0]]), ['-', 'بلا اقتراح']], 'النوع')}${opt('src', [['app', 'التطبيق'], ['email', 'البريد'], ['bulk', 'الأرشيف']], 'المصدر')}<select data-f="days">${[['7', 'آخر 7 أيام'], ['30', 'آخر 30 يوماً'], ['90', 'آخر 90 يوماً'], ['', 'كل الفترات']].map(([v, t]) => `<option value="${v}" ${F.days === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      ${L.length ? `<div class="ib-tbl"><div class="ib-tr ib-th2"><label><input type="checkbox" id="ibAll" ${L.every(i => picked.has(i.id)) ? 'checked' : ''}></label><span>العنصر</span><span>من</span><span>المشروع والنوع</span><span>المسؤول</span><span>الحالة</span></div>
        ${L.map(i => { const s = i.suggestion || {}, t = TGT[s.target], [sl, sc] = stOf(i), f0 = (i.files || [])[0], img = f0 && /^image\//.test(f0.mime || '') && urls[f0.path];
          return `<div class="ib-tr ${picked.has(i.id) ? 'sel' : ''}" data-row="${i.id}"><label data-stop><input type="checkbox" data-sel="${i.id}" ${picked.has(i.id) ? 'checked' : ''}></label>
            <span class="ib-it">${img ? `<img src="${esc(img)}" alt="">` : `<i class="ib-ic">${ico(f0 ? (/pdf/.test(f0.mime || '') ? 'file' : 'clip') : 'edit')}</i>`}<span><b>${esc((s.summary || i.body || f0?.name || '—').slice(0, 110))}</b><small class="muted">${ago(i.created_at)}${i.source !== 'app' ? ' · ' + SRC[i.source] : ''}${(i.files || []).length ? ` · ${i.files.length} ملف` : ''}</small></span></span>
            <span>${esc(N[i.created_by] || '')}</span>
            <span>${busy.has(i.id) ? '<span class="ak-typing sm"><i></i><i></i><i></i></span>' : t ? `<b>${esc(s.project_name || (s.target === 'project' ? s.project?.name || 'مشروع جديد' : s.target === 'task' ? s.task?.assignee_name || 'مهمة' : ['discard', 'decision'].includes(s.target) ? '—' : 'بلا مشروع'))}</b><small class="muted">${t[0]}</small>` : '<small class="muted">بلا اقتراح</small>'}</span>
            <span>${esc(N[i.owner_id] || '')}</span><span><span class="badge ${sc}">${sl}</span></span></div>`; }).join('')}</div>` : '<div class="empty-boq">لا عناصر مطابقة 👌</div>'}
      ${picked.size ? `<div class="ib-bulk"><b>${picked.size} محدد</b><select id="bkOwner"><option value="">حوّل لـ…</option>${ENG.map(e => `<option value="${e.id}">${esc(e.full_name)}</option>`).join('')}</select><button class="btn sm" id="bkAi">${ico('sparkle')} أعد الفرز</button>${isAdmin() ? `<button class="btn sm primary" id="bkOk">${ico('check')} اعتمد المحدد</button><button class="btn sm ghost" id="bkX">استبعد</button>` : ''}<button class="btn sm ghost" id="bkClr">إلغاء التحديد</button></div>` : ''}`;
  };
  const draw = () => {
    const cap = `<div class="ib-cap" ${capOpen ? '' : 'hidden'}><p class="muted small m0">ارمِ أي شيء الآن ورتّبه بعدين: سطر عن مشروع، صورة من الموقع، خطاب، محضر، ملف. ما فيه خانات.</p>
        <div class="sm-in"><textarea id="ibT" rows="2" placeholder="اكتب أو تكلّم… مثال: مدخل العمران وصل الرخام والمقاول بدأ التركيب، وهذي صور">${esc(text)}</textarea><button type="button" class="sm-mic" id="ibMic" aria-label="تحدّث">${ico('mic')}</button></div>
        <div class="ib-fl">${files.map((f, k) => `<span class="ib-chip">${esc(f.name.slice(0, 26))}<button type="button" data-rm="${k}">✕</button></span>`).join('')}</div>
        <div class="sm-f"><label class="btn">${ico('camera')} صورة / ملف<input type="file" id="ibF" multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx" hidden></label><span class="sp"></span><small class="muted" id="ibHint"></small><button type="button" class="btn primary" id="ibGo">${ico('inbox')} ارمِ في السلة</button></div></div>`;
    root.innerHTML = `<div class="toolbar"><h1 class="pagetitle">${ico('inbox')} السلة</h1><span class="sp"></span>${MGR ? `<button class="btn ${capOpen ? '' : 'primary'}" id="ibCapT">${ico('inbox')} ${capOpen ? 'إخفاء الرمي' : 'ارمِ في السلة'}</button>` : ''}${canSort() ? `<label class="btn ${MGR ? '' : 'sm ghost'}">${ico('upload')} ${MGR ? 'رفع دفعة من الأرشيف' : 'أرشيف'}<input type="file" id="ibBulk" multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx" hidden></label>` : ''}</div>
      ${cap}${mailCard()}<nav class="fmtabs">${tabs.map(([k, v]) => `<a href="#/inbox?t=${k}" class="${tab === k ? 'on' : ''}">${v}</a>`).join('')}</nav>
      ${tab === 'all' ? board() : `<div class="ib-list">${items.length ? items.map(card).join('') : `<div class="empty-boq">${tab === 'mine' ? 'لا شيء بانتظار اعتمادك 👌' : 'لا عناصر'}</div>`}</div>`}`;
    bind();
  };
  let MAIL = null;
  const mailCard = () => { if (!isAdmin() || !MAIL || tab !== 'all') return ''; const m = MAIL, op = m.pair_until && new Date(m.pair_until) > new Date();
    return `<div class="ib-mail">${ico('mail')}<div><b>استقبال البريد: <span dir="ltr">${esc(m.address || 'in@ahc-tsd.com')}</span></b><small>${m.hash ? `مربوط منذ ${new Date(m.paired_at).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn')} — أي بريد من عنوان مسجّل في المنصة يصل لسلة صاحبه` : op ? 'نافذة الربط مفتوحة: أرسل الآن أي رسالة تجريبية إلى العنوان لإتمام الربط' : 'غير مربوط بعد'}</small></div><span class="sp"></span>
      <button class="btn sm" id="mlAl">${ico('users')} عناوين إضافية</button>${m.hash ? `<button class="btn sm" id="mlRe">إعادة الربط</button>` : `<button class="btn sm primary" id="mlPair">${op ? 'تمديد نافذة الربط' : 'افتح نافذة الربط (15 د)'}</button>`}<button class="btn sm" id="mlOn">${m.enabled === false ? 'تشغيل' : 'إيقاف مؤقت'}</button></div>`; };
  const saveMail = async v => { await q(sb.from('settings').update({ value: v }).eq('key', 'mail_in')); MAIL = v; draw(); };
  const refresh = async () => { await load(); if (isAdmin() && !MAIL) { try { MAIL = (await q(sb.from('settings').select('value').eq('key', 'mail_in').maybeSingle()))?.value || null; } catch (e) { } } picked.forEach(id => { if (!items.some(i => i.id === id)) picked.delete(id); }); draw(); autoNew(); };
  let autoRan = false;
  const autoNew = async () => { if (autoRan || !canSort()) return; autoRan = true; const L = items.filter(i => i.status === 'new' && i.source !== 'app' && !i.suggestion).slice(0, 5);
    for (const i of L) { busy.add(i.id); draw(); try { await sortItem(i.id); } catch (e) { } busy.delete(i.id); } if (L.length) { await load(); draw(); } };
  const autoSort = async id => { if (!canSort()) return; busy.add(id); draw(); try { await sortItem(id); } catch (e) { toast(e.message, 'bad'); } busy.delete(id); await refresh(); };
  const ping = async (id, kind, t = '') => { const r = await q(sb.rpc('inbox_ping', { p_id: id, p_kind: kind, p_text: t })); if (r?.error) throw new Error(r.error === 'forbidden' ? 'غير مصرح' : r.error); };
  const askText = (title, ph) => modal(`<form id="aT"><textarea name="t" rows="3" required placeholder="${esc(ph)}" style="width:100%"></textarea><div class="btnrow end mt10"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">إرسال</button></div></form>`,
    { title, onOpen: (w, c) => { const f = $('#aT', w); f.t.focus(); f.onsubmit = e => { e.preventDefault(); c(f.t.value.trim()); }; } });
  // لوحة التفاصيل: كل ما في العنصر وأوامره
  async function drawer(it) {
    if (!it) return; const own = it.owner_id === ME() || isAdmin(), [sl, sc] = stOf(it), op = open(it);
    await modal(`<div class="ib-dr"><div class="ib-h"><span class="badge ${sc}">${sl}</span><span class="muted small">رماه ${esc(N[it.created_by] || '')} · ${ago(it.created_at)}${it.source !== 'app' ? ' · ' + SRC[it.source] : ''}</span><span class="sp"></span><span class="small">المسؤول: <b>${esc(N[it.owner_id] || '—')}</b></span></div>
      ${it.body ? `<p class="ib-b">${esc(it.body)}</p>` : ''}${it.note ? `<small class="muted">${esc(it.note)}</small>` : ''}${thumbsOf(it) ? `<div class="ib-th">${thumbsOf(it)}</div>` : ''}${sugHtml(it)}${threadHtml(it)}
      ${it.result?.link ? `<div class="ib-s ok">${ico('check')} <a href="${esc(it.result.link)}">${esc(it.result.label || 'فتح')}</a></div>` : ''}
      ${it.consult && op ? `<div class="ib-cq">${ico('chat')}<div><b>${it.consult.to === ME() ? 'مطلوب رأيك' : 'بانتظار رأي ' + esc(N[it.consult.to] || '')}</b> <small class="muted">سأل ${esc(N[it.consult.by] || '')} · ${ago(it.consult.at)}</small><p>${esc(it.consult.t)}</p></div>${it.consult.to === ME() ? `<button class="btn sm primary" data-d="ans">${ico('send')} ردّ برأيك</button>` : ''}</div>` : ''}
      ${op && (own || MGR) ? `<div class="ib-qd"><b>${own ? 'قرار سريع' : 'جهّز الفرز كـ'}</b><div>${Object.entries(TGT).map(([k, v]) => `<button type="button" data-q="${k}" class="${it.suggestion?.target === k ? 'sug' : ''}" title="${esc(v[2])}">${ico(v[1])}<span>${v[0]}</span>${it.suggestion?.target === k ? '<em>مقترح</em>' : ''}</button>`).join('')}</div></div>` : ''}
      ${op ? `<div class="ib-a">${own ? `<button class="btn primary" data-d="go">${ico('check')} راجع واعتمد</button>` : ''}${own || MGR ? `<button class="btn" data-d="consult">${ico('users')} اطلب رأي</button>` : ''}${MGR ? `<button class="btn${own ? '' : ' primary'}" data-d="pre">${ico('edit')} جهّز الفرز</button>` : ''}
        ${MGR ? `<select data-d="fwd"><option value="">حوّل لمهندس…</option>${ENG.map(e => `<option value="${e.id}">${esc(e.full_name)}</option>`).join('')}</select>` : ''}
        ${MGR || own ? `<button class="btn" data-d="ask">${ico('chat')} اطلب توضيحاً</button>` : ''}${MGR && it.owner_id !== ME() ? `<button class="btn" data-d="remind">${ico('bell')} ذكّر المسؤول</button>` : ''}
        ${canSort() ? `<button class="btn" data-d="ai">${ico('sparkle')} أعد الفرز</button>` : ''}${it.needs_info && it.created_by === ME() ? `<button class="btn primary" data-d="reply">${ico('edit')} أضف التوضيح</button>` : ''}${it.created_by === ME() || isAdmin() ? `<button class="btn ghost" data-d="del">حذف</button>` : ''}</div>` : ''}</div>`,
      { title: 'تفاصيل العنصر', wide: true, onOpen: (w, close) => {
        $$('[data-open]', w).forEach(b => b.onclick = async () => { const { data } = await sb.storage.from('project-files').createSignedUrl(b.dataset.open, 3600); if (data?.signedUrl) window.open(data.signedUrl, '_blank'); });
        const act = async (k, v) => { try {
          if (k === 'go' || k === 'pre') { close(); return decide(it, k === 'pre'); }
          if (k === 'q') { close(); return decide(it, !own, v); }
          if (k === 'consult') { close(); return consult(it); }
          if (k === 'ans') { close(); return answer(it); }
          if (k === 'fwd') { if (!v) return; await q(sb.from('inbox_items').update({ owner_id: v, status: 'presorted', suggestion: { ...(it.suggestion || {}), by: ME() } }).eq('id', it.id)); toast('حُوّل إلى ' + (N[v] || '')); }
          else if (k === 'ask') { const t = await askText('طلب توضيح من ' + (N[it.created_by] || 'صاحب العنصر'), 'مثال: أي مشروع تقصد؟ وهل هذه الصور قبل أو بعد التركيب؟'); if (!t) return; await ping(it.id, 'ask', t); toast('أُرسل طلب التوضيح'); }
          else if (k === 'remind') { await ping(it.id, 'remind'); toast('أُرسل التذكير'); }
          else if (k === 'reply') { const t = await askText('التوضيح', 'اكتب التوضيح المطلوب'); if (!t) return; await ping(it.id, 'reply', t); toast('أُرسل التوضيح'); }
          else if (k === 'ai') { close(); return autoSort(it.id); }
          else if (k === 'del') { if (!await confirm('حذف هذا العنصر من السلة؟', 'حذف', true)) return; await q(sb.from('inbox_items').delete().eq('id', it.id)); }
          close(); await refresh(); } catch (x) { err(x); } };
        $$('[data-d]', w).forEach(b => { if (b.tagName === 'SELECT') b.onchange = () => act('fwd', b.value); else b.onclick = () => act(b.dataset.d); });
        $$('[data-q]', w).forEach(b => b.onclick = () => act('q', b.dataset.q));
      } });
  }
  // تنفيذ اقتراح جاهز دون فتح نموذج (للاعتماد الجماعي): تحديث، تحدٍّ، استبعاد
  async function execSug(it) {
    const s = it.suggestion || {}, pid = s.project_id; let result = null;
    if (s.target === 'discard') { await q(sb.from('inbox_items').update({ status: 'discarded' }).eq('id', it.id)); return true; }
    if (!pid || !['update', 'challenge'].includes(s.target)) return false;
    if (s.target === 'update') { const u = s.update || {}, upd = {};
      if (u.progress_actual !== null && u.progress_actual !== undefined && u.progress_actual !== '') upd.progress_actual = Math.max(0, Math.min(100, Math.round(Number(u.progress_actual))));
      if (u.status && u.status !== 'unchanged') upd.status_note = u.status === 'منتظم' ? null : u.status;
      if (Object.keys(upd).length) await q(sb.from('projects').update(upd).eq('id', pid));
      const body = (u.note || s.summary || it.body || 'تحديث من السلة').trim() + (upd.progress_actual !== undefined ? ` · الإنجاز الفعلي ${upd.progress_actual}%` : '') + ((it.files || []).length ? ' · مرفقات من الموقع' : '');
      const r = await q(sb.from('project_updates').insert({ project_id: pid, kind: 'note', body, happened_on: today(), created_by: ME() }).select('id').single());
      if ((it.files || []).length) await q(sb.from('attachments').insert(it.files.map(f => ({ ref: 'pupd:' + r.id, project_id: pid, name: f.name, path: f.path, size: f.size || 0, mime: f.mime || '', by_user: ME() }))));
      result = { target: 'update', id: r.id, link: `#/project/${pid}/updates`, label: 'فتح التحديث في المشروع' };
    } else { const c = s.challenge || {};
      const r = await q(sb.from('challenges').insert({ project_id: pid, title: (c.title || s.summary || it.body || '').trim().slice(0, 500), category: c.category || 'فني', severity: c.severity || 'متوسطة', likelihood: 'متوسطة', action: (c.action || '').trim(), detected_on: today(), created_by: ME() }).select('id').single());
      result = { target: 'challenge', id: r.id, link: `#/project/${pid}/challenges`, label: 'فتح التحدي' }; }
    await q(sb.from('inbox_items').update({ status: 'done', result }).eq('id', it.id)); return true;
  }
  const bind = () => {
    const ta = $('#ibT', root); if (ta) { ta.oninput = () => { text = ta.value; }; bindMic($('#ibMic', root), ta, $('#ibHint', root));
      $('#ibF', root).onchange = e => { files.push(...e.target.files); text = ta.value; draw(); };
      $$('[data-rm]', root).forEach(b => b.onclick = () => { files.splice(+b.dataset.rm, 1); text = ta.value; draw(); });
      $('#ibGo', root).onclick = async e => { const t = ta.value.trim(); if (!t && !files.length) return ta.focus(); e.target.disabled = true;
        try { const it = await throwIn(t, files.splice(0)); text = ''; toast('رُمي في السلة ✓'); if (!MGR) { tab = 'sent'; history.replaceState(null, '', '#/inbox?t=sent'); } await refresh(); autoSort(it.id); } catch (x) { e.target.disabled = false; err(x); } }; }
    const ct = $('#ibCapT', root); if (ct) ct.onclick = () => { capOpen = !capOpen; draw(); if (capOpen) $('#ibT', root)?.focus(); };
    const mp = $('#mlPair', root); if (mp) mp.onclick = () => saveMail({ ...MAIL, pair_until: new Date(Date.now() + 15 * 6e4).toISOString() }).then(() => toast('نافذة الربط مفتوحة 15 دقيقة'));
    const mr = $('#mlRe', root); if (mr) mr.onclick = async () => { if (!await confirm('إلغاء الربط الحالي وفتح نافذة ربط جديدة؟ يلزم بعدها إرسال رسالة تجريبية، ومسح المفتاح المحفوظ في Cloudflare (KV).', 'إعادة الربط', true)) return; const v = { ...MAIL }; delete v.hash; delete v.paired_at; v.pair_until = new Date(Date.now() + 15 * 6e4).toISOString(); saveMail(v); };
    const ma = $('#mlAl', root); if (ma) ma.onclick = aliases;
    const mo = $('#mlOn', root); if (mo) mo.onclick = () => saveMail({ ...MAIL, enabled: MAIL.enabled === false });
    const bk = $('#ibBulk', root); if (bk) bk.onchange = e => bulk([...e.target.files]);
    $$('[data-open]', root).forEach(b => b.onclick = async () => { const { data } = await sb.storage.from('project-files').createSignedUrl(b.dataset.open, 3600); if (data?.signedUrl) window.open(data.signedUrl, '_blank'); });
    $$('[data-ai]', root).forEach(b => b.onclick = () => autoSort(+b.dataset.ai));
    $$('[data-del]', root).forEach(b => b.onclick = async () => { if (!await confirm('حذف هذا العنصر من السلة؟', 'حذف', true)) return; try { await q(sb.from('inbox_items').delete().eq('id', +b.dataset.del)); await refresh(); } catch (x) { err(x); } });
    $$('[data-go]', root).forEach(b => b.onclick = () => decide(items.find(i => i.id === +b.dataset.go), false));
    $$('[data-ans]', root).forEach(b => b.onclick = () => answer(items.find(i => i.id === +b.dataset.ans)));
    $$('[data-reply]', root).forEach(b => b.onclick = async () => { const t = await askText('التوضيح', 'اكتب التوضيح المطلوب'); if (!t) return; try { await ping(+b.dataset.reply, 'reply', t); toast('أُرسل التوضيح'); await refresh(); } catch (x) { err(x); } });
    // لوحة السلة
    $$('[data-st]', root).forEach(b => b.onclick = () => { F.st = b.dataset.st; picked.clear(); draw(); });
    $$('[data-f]', root).forEach(c => { const ev = c.tagName === 'INPUT' ? 'oninput' : 'onchange'; c[ev] = async () => { F[c.dataset.f] = c.value; if (c.dataset.f === 'days') { await refresh(); return; } const pos = c.tagName === 'INPUT' ? c.selectionStart : null; draw(); if (pos !== null) { const n = $('[data-f="q"]', root); n.focus(); n.setSelectionRange(pos, pos); } }; });
    $$('[data-own]', root).forEach(b => b.onclick = e => { if (e.target.closest('[data-remind]')) return; F.owner = F.owner === b.dataset.own ? '' : b.dataset.own; draw(); });
    $$('[data-remind]', root).forEach(b => b.onclick = async e => { e.stopPropagation(); try { await ping(+b.dataset.remind, 'remind'); toast('أُرسل التذكير'); } catch (x) { err(x); } });
    $$('[data-row]', root).forEach(r => r.onclick = e => { if (e.target.closest('[data-stop]')) return; drawer(items.find(i => i.id === +r.dataset.row)); });
    $$('[data-sel]', root).forEach(c => c.onchange = () => { c.checked ? picked.add(+c.dataset.sel) : picked.delete(+c.dataset.sel); draw(); });
    const all = $('#ibAll', root); if (all) all.onchange = () => { filtered().forEach(i => all.checked ? picked.add(i.id) : picked.delete(i.id)); draw(); };
    const S = () => items.filter(i => picked.has(i.id));
    const bo = $('#bkOwner', root); if (bo) bo.onchange = async () => { if (!bo.value) return; try { for (const i of S().filter(open)) await q(sb.from('inbox_items').update({ owner_id: bo.value, status: 'presorted', suggestion: { ...(i.suggestion || {}), by: ME() } }).eq('id', i.id)); toast(`حُوّل ${picked.size} عنصراً إلى ${N[bo.value] || ''}`); picked.clear(); await refresh(); } catch (x) { err(x); } };
    const ba = $('#bkAi', root); if (ba) ba.onclick = async () => { const L = S().filter(open); picked.clear(); for (const i of L) { busy.add(i.id); draw(); try { await sortItem(i.id); } catch (e) { toast(e.message, 'bad'); break; } busy.delete(i.id); } busy.clear(); await refresh(); };
    const bok = $('#bkOk', root); if (bok) bok.onclick = async () => { const L = S().filter(open), ok = L.filter(i => i.suggestion?.target === 'discard' || (['update', 'challenge'].includes(i.suggestion?.target) && i.suggestion?.project_id));
      if (!ok.length) return toast('لا يوجد في المحدد ما يُعتمد مباشرة (المستندات تُراجع واحداً واحداً)', 'bad');
      if (!await confirm(`اعتماد وتنفيذ ${ok.length} من ${L.length} عنصراً كما اقترحها المساعد/الإداري (تحديثات، تحديات، استبعاد)؟${L.length > ok.length ? ' المستندات وما بلا مشروع تبقى للمراجعة الفردية.' : ''}`, 'اعتمد ونفّذ')) return;
      let n = 0; for (const i of ok) { try { if (await execSug(i)) n++; } catch (x) { err(x); } } toast(`اعتُمد ${n} عنصراً`); picked.clear(); await refresh(); };
    const bx = $('#bkX', root); if (bx) bx.onclick = async () => { if (!await confirm(`استبعاد ${picked.size} عنصراً؟`, 'استبعد', true)) return; try { for (const i of S().filter(open)) await q(sb.from('inbox_items').update({ status: 'discarded' }).eq('id', i.id)); picked.clear(); await refresh(); } catch (x) { err(x); } };
    const bc = $('#bkClr', root); if (bc) bc.onclick = () => { picked.clear(); draw(); };
  };
  // ---------- عناوين بريد إضافية (لمدير النظام): بريد العمل إلى جانب بريد الحساب
  async function aliases() {
    const [L, U] = await Promise.all([q(sb.from('mail_aliases').select('*').order('created_at')), q(sb.from('profiles').select('id,full_name,role').in('role', ['admin', 'engineer', 'viewer', 'finance', 'clerk']).order('full_name'))]);
    await modal(`<p class="muted small m0">أي بريد يصل من هذه العناوين إلى <b dir="ltr">in@ahc-tsd.com</b> يدخل سلة صاحبه، إضافة إلى بريد حسابه في المنصة.</p>
      <div class="fm-list">${L.length ? L.map(a => `<div class="fm-row" style="grid-template-columns:1fr 1fr auto"><b dir="ltr">${esc(a.email)}</b><span>${esc(U.find(u => u.id === a.user_id)?.full_name || '')}</span><button type="button" class="btn sm ghost" data-ald="${esc(a.email)}">حذف</button></div>`).join('') : '<p class="muted">لا عناوين إضافية بعد.</p>'}</div>
      <form id="alF" class="pgrid mt10">${field('البريد', inp('email', '', 'type="email" dir="ltr" required placeholder="name@moh.gov.sa"'))}${field('المستخدم', sel('user_id', [['', '— اختر —'], ...U.map(u => [u.id, u.full_name])], ''))}<div class="btnrow end wide"><button type="button" class="btn" data-x>إغلاق</button><button class="btn primary">إضافة</button></div></form>`,
      { title: 'عناوين البريد الإضافية', wide: true, onOpen: (w, close) => {
        $$('[data-ald]', w).forEach(b => b.onclick = async () => { try { await q(sb.from('mail_aliases').delete().eq('email', b.dataset.ald)); close(); aliases(); } catch (x) { err(x); } });
        $('#alF', w).onsubmit = async e => { e.preventDefault(); const v = formData(e.target); if (!v.user_id) return toast('اختر المستخدم', 'bad');
          try { await q(sb.from('mail_aliases').insert({ email: v.email.trim().toLowerCase(), user_id: v.user_id })); toast('أُضيف العنوان'); close(); aliases(); } catch (x) { err(x); } };
      } });
  }
  // ---------- رفع أرشيف دفعة: عنصر لكل ملف، ثم الفرز بالمساعد واحداً واحداً
  async function bulk(list) {
    if (!list.length) return; const n = list.length;
    if (!await confirm(`رفع ${n} ملفاً إلى السلة، ثم يقرأها المساعد ويقترح وجهة كل ملف (التكلفة التقريبية ${(n * 0.02).toFixed(2)}$). لا يُنفَّذ شيء إلا باعتماد المهندس المسؤول.`, 'ابدأ')) return;
    let w; modal(`<div class="ib-prog"><b id="bpT">رفع 0 من ${n}</b><div class="wb-rng"><div class="ib-bar"><i id="bpI"></i></div></div><small class="muted">لا تغلق الصفحة حتى ينتهي.</small></div>`, { title: 'رفع الأرشيف', onOpen: x => { w = x; } });
    const set = (t, p) => { const T = $('#bpT', w), I = $('#bpI', w); if (T) T.textContent = t; if (I) I.style.width = p + '%'; };
    const ids = []; for (let k = 0; k < n; k++) { set(`رفع ${k + 1} من ${n}: ${list[k].name}`, (k / n) * 50); try { ids.push((await throwIn('', [list[k]], 'bulk')).id); } catch (e) { toast(list[k].name + ': ' + e.message, 'bad'); } }
    for (let k = 0; k < ids.length; k++) { set(`المساعد يقرأ ${k + 1} من ${ids.length}`, 50 + (k / ids.length) * 50); try { await sortItem(ids[k]); } catch (e) { if (/سقف|حد/.test(e.message)) { toast(e.message, 'bad'); break; } } }
    w?.close?.(); toast(`رُفع ${ids.length} ملفاً وفُرز`); tab = MGR ? 'all' : 'sent'; history.replaceState(null, '', '#/inbox?t=' + tab); await refresh();
  }
  // ---------- الفرز والاعتماد: presort=false ينفّذ (للمسؤول)، presort=true يحفظ الاقتراح فقط ويرسله للمسؤول (للإداري والمنسق)
  async function decide(it, presort, preset) {
    if (!it) return;
    const s = it.suggestion || {}; let target = preset || s.target || 'update';
    const myP = PJ.filter(p => p.engineer_id === ME()), others = PJ.filter(p => p.engineer_id !== ME());
    const pOpts = (cur, none = '— اختر المشروع —') => `<option value="">${none}</option>${myP.length ? `<optgroup label="مشاريعي">${myP.map(p => `<option value="${p.id}" ${p.id === cur ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>` : ''}<optgroup label="كل المشاريع">${others.map(p => `<option value="${p.id}" ${p.id === cur ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>`;
    const u = s.update || {}, c = s.challenge || {}, pj = s.project || {}, tk = s.task || {}, dc = s.decision || {};
    const body1 = (it.body || '').split('\n— توضيح')[0].trim();
    const facGuess = pj.facility_id || FAC.find(f => pj.facility && (f.name.includes(pj.facility) || pj.facility.includes(f.name)))?.id || '';
    const pplGuess = tk.assignee_id || PPL.find(x => tk.assignee_name && (x.full_name || '').includes(tk.assignee_name))?.id || '';
    const in7 = new Date(Date.now() + 7 * 864e5).toLocaleDateString('sv-SE');
    const html = `<form id="dF" class="pgrid">
      ${it.body ? `<p class="ib-b wide">${esc(it.body)}</p>` : ''}
      ${field('الوجهة', `<div class="wb-seg ib-seg" id="dT">${Object.entries(TGT).map(([k, v]) => `<button type="button" data-t="${k}" class="${k === target ? 'on' : ''}">${ico(v[1])} ${v[0]}</button>`).join('')}</div>`, 'wide')}
      ${field('المشروع', `<select name="project_id">${pOpts(s.project_id)}</select>`, 'wide dP')}
      <div class="wide pgrid dX" data-for="update">${field('نص التحديث', `<textarea name="u_note" rows="3">${esc(u.note || body1)}</textarea>`, 'wide')}${field('الإنجاز الفعلي % (اختياري)', inp('u_prog', u.progress_actual ?? '', 'type="number" min="0" max="100"'))}${field('الحالة', sel('u_status', [['unchanged', 'بلا تغيير'], ['منتظم', 'منتظم'], ['متأخر', 'متأخر'], ['متعثر', 'متعثر']], u.status || 'unchanged'))}</div>
      <div class="wide pgrid dX" data-for="project">${field('اسم المشروع *', inp('p_name', pj.name || (s.summary || body1).slice(0, 120)), 'wide')}${field('المنشأة', sel('p_fac', [['', '— غير محددة —'], ...FAC.map(f => [f.id, f.name])], facGuess))}${field('نوع المشروع', sel('p_type', ['إنشاء جديد', 'تجديد وتأهيل', 'توسعة', 'صيانة وإصلاح', 'توريد وتركيب', 'أعمال خارجية', 'دراسة'], pj.type || 'تجديد وتأهيل'))}${field('المهندس المسؤول', sel('p_eng', [['', '— يُحدَّد لاحقاً —'], ...ENG.map(e => [e.id, e.full_name])], pj.engineer_id || ''))}${field('نطاق العمل / ملاحظات', `<textarea name="p_notes" rows="3">${esc(pj.notes || body1)}</textarea>`, 'wide')}<p class="muted small wide m0">يُفتح بعدها نموذج المشروع كاملاً معبّأً لتراجعه وتحفظه، وتنتقل مرفقات العنصر إلى المشروع.</p></div>
      <div class="wide pgrid dX" data-for="task">${field('المهمة *', inp('t_title', tk.title || (s.summary || body1).slice(0, 160)), 'wide')}${field('إلى', sel('t_to', [['', '— اختر الشخص —'], [ME(), 'أنا'], ...PPL.map(x => [x.id, x.full_name])], pplGuess))}${field('الموعد', inp('t_due', tk.due_date || in7, 'type="date"'))}${field('الأولوية', sel('t_prio', PRIO, tk.priority || 'normal'))}${field('مشروع مرتبط (اختياري)', `<select name="t_pid">${pOpts(s.project_id, '— بلا مشروع —')}</select>`)}${field('التفاصيل', `<textarea name="t_det" rows="2">${esc(tk.details || body1)}</textarea>`, 'wide')}</div>
      <div class="wide pgrid dX" data-for="challenge">${field('التحدي', `<textarea name="c_title" rows="2">${esc(c.title || body1)}</textarea>`, 'wide')}${field('التصنيف', sel('c_cat', ['فني', 'تعاقدي', 'مالي', 'تنظيمي', 'إداري', 'أخرى'], c.category || 'فني'))}${field('الأثر', sel('c_sev', ['منخفضة', 'متوسطة', 'عالية', 'حرجة'], c.severity || 'متوسطة'))}${field('الإجراء المقترح', inp('c_action', c.action || ''), 'wide')}</div>
      <div class="wide pgrid dX" data-for="decision">${field('نص القرار *', `<textarea name="d_text" rows="3" placeholder="مثال: اعتماد طرح مشروع … على ميزانية …، والمسؤول …">${esc(dc.text || '')}</textarea>`, 'wide')}${field('مشروع مرتبط (اختياري)', `<select name="d_pid">${pOpts(s.project_id, '— بلا مشروع —')}</select>`, 'wide')}<p class="muted small wide m0">يُسجَّل في «سجل القرارات» ويظهر في محادثة القسم${presort ? '' : ' باسمك'}.</p></div>
      <div class="wide dX muted small" data-for="document">${(it.files || []).some(f => /pdf|image/.test(f.mime || '')) ? 'تُفتح بعد «متابعة» شاشة مراجعة المستند بكل حقوله (النوع، الرقم، التاريخ، الجهة…) لتعتمدها.' : '<span class="badge warn">لا يوجد ملف صورة أو PDF في العنصر</span>'}</div>
      <div class="wide dX muted small" data-for="discard">يُستبعد العنصر ولا يُضاف لأي عمل (يبقى في «المنتهي»).</div>
      <div class="btnrow end wide"><span class="muted small">${presort ? 'يُحفظ كفرز جاهز، ويُرسل للمسؤول ليعتمده.' : 'التنفيذ باعتمادك بصفتك المسؤول.'}</span><span class="sp"></span><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">${presort ? 'حفظ الفرز' : ico('check') + ' اعتمد ونفّذ'}</button></div></form>`;
    await modal(html, { title: presort ? 'تجهيز الفرز' : 'راجع واعتمد', wide: true, onOpen: (w, close) => {
      const tog = () => { $$('.dX', w).forEach(x => x.hidden = x.dataset.for !== target); $('.dP', w).hidden = !['update', 'challenge', 'document'].includes(target); $$('#dT [data-t]', w).forEach(b => b.classList.toggle('on', b.dataset.t === target)); };
      $$('#dT [data-t]', w).forEach(b => b.onclick = () => { target = b.dataset.t; tog(); }); tog();
      $('#dF', w).onsubmit = async e => { e.preventDefault(); const v = formData(e.target), btn = $('button.primary', w), pid = v.project_id || null;
        if (['update', 'challenge'].includes(target) && !pid) return toast('اختر المشروع', 'bad');
        if (target === 'project' && !v.p_name.trim()) return toast('اكتب اسم المشروع', 'bad');
        if (target === 'task' && (!v.t_title.trim() || !v.t_to)) return toast('اكتب المهمة واختر الشخص', 'bad');
        if (target === 'decision' && v.d_text.trim().length < 6) return toast('اكتب نص القرار', 'bad');
        const linked = target === 'task' ? v.t_pid : target === 'decision' ? v.d_pid : ['update', 'challenge', 'document'].includes(target) ? pid : null;
        const sug = { ...s, target, project_id: linked || null, project_name: PJ.find(p => p.id === linked)?.name || null,
          update: { note: v.u_note, progress_actual: v.u_prog === '' ? null : Number(v.u_prog), status: v.u_status }, challenge: { title: v.c_title, category: v.c_cat, severity: v.c_sev, action: v.c_action },
          project: { name: v.p_name.trim(), facility_id: v.p_fac ? +v.p_fac : null, type: v.p_type, engineer_id: v.p_eng || null, notes: v.p_notes }, task: { title: v.t_title.trim(), assignee_id: v.t_to || null, due_date: v.t_due || null, priority: v.t_prio, details: v.t_det },
          decision: { text: v.d_text.trim() } };
        btn.disabled = true;
        try {
          if (presort) { if (!s.by || s.by === 'ai') sug.by = ME(); await q(sb.from('inbox_items').update({ suggestion: sug, status: 'presorted' }).eq('id', it.id)); toast('حُفظ الفرز وأُرسل للمسؤول'); close(); return refresh(); }
          let result = null;
          if (target === 'discard') { await q(sb.from('inbox_items').update({ suggestion: sug, status: 'discarded' }).eq('id', it.id)); close(); return refresh(); }
          const attach = async (ref, project_id) => { const fs = it.files || []; if (fs.length) await q(sb.from('attachments').insert(fs.map(f => ({ ref, project_id, name: f.name, path: f.path, size: f.size || 0, mime: f.mime || '', by_user: ME() })))); };
          if (target === 'update') {
            const upd = {}; if (v.u_prog !== '') upd.progress_actual = Math.max(0, Math.min(100, Math.round(Number(v.u_prog)))); if (v.u_status !== 'unchanged') upd.status_note = v.u_status === 'منتظم' ? null : v.u_status;
            if (Object.keys(upd).length) await q(sb.from('projects').update(upd).eq('id', pid));
            const body = (v.u_note || '').trim() + (upd.progress_actual !== undefined ? ` · الإنجاز الفعلي ${upd.progress_actual}%` : '') + (v.u_status !== 'unchanged' ? ` · الحالة: ${v.u_status}` : '') + ((it.files || []).length ? ' · مرفقات من الموقع' : '');
            const r = await q(sb.from('project_updates').insert({ project_id: pid, kind: 'note', body: body || 'تحديث من السلة', happened_on: today(), created_by: ME() }).select('id').single());
            await attach('pupd:' + r.id, pid);
            result = { target, id: r.id, link: `#/project/${pid}/updates`, label: 'فتح التحديث في المشروع' };
          } else if (target === 'challenge') {
            const r = await q(sb.from('challenges').insert({ project_id: pid, title: v.c_title.trim(), category: v.c_cat, severity: v.c_sev, likelihood: 'متوسطة', action: v.c_action.trim(), detected_on: today(), created_by: ME() }).select('id').single());
            result = { target, id: r.id, link: `#/project/${pid}/challenges`, label: 'فتح التحدي' };
          } else if (target === 'project') {
            close(); const { editProject } = await import('./projects.js'); const P = sug.project;
            const id = await new Promise(res => { editProject({ _new: true, name: P.name, facility_id: P.facility_id, facility: FAC.find(f => f.id === P.facility_id)?.name || '', type: P.type, engineer_id: P.engineer_id || (role() === 'engineer' ? ME() : null), notes: P.notes }, res).then(() => res(null)); });
            if (!id) return toast('لم يُنشأ المشروع — العنصر باقٍ في السلة', 'bad');
            const r = await q(sb.from('project_updates').insert({ project_id: id, kind: 'note', body: 'أُنشئ المشروع من «السلة»' + (body1 ? ': ' + body1.slice(0, 800) : ''), happened_on: today(), created_by: ME() }).select('id').single());
            await attach('pupd:' + r.id, id);
            result = { target, id, link: `#/project/${id}/overview`, label: 'فتح المشروع' }; sug.project_id = id; sug.project_name = P.name;
          } else if (target === 'task') {
            const T = sug.task, r = await q(sb.from('tasks').insert({ title: T.title, details: T.details || null, assignee_id: T.assignee_id, assignee_name: N[T.assignee_id] || '', due_date: T.due_date, priority: T.priority, project_id: linked || null, created_by: ME() }).select('id').single());
            if ((it.files || []).length) await attach('task:' + r.id, linked || null);
            result = { target, id: r.id, link: '#/work', label: 'المهمة عند ' + (T.assignee_id === ME() ? 'ك' : N[T.assignee_id] || '') };
          } else if (target === 'decision') {
            const m = await q(sb.from('chat_messages').insert({ room: 'team', body: 'قرار: ' + sug.decision.text, project_id: linked || null, files: it.files || [] }).select('id').single());
            const r = await q(sb.rpc('chat_mark', { p_id: m.id, p_kind: 'decision', p_payload: {} })); if (r?.error) throw new Error('تعذّر تسجيل القرار: ' + r.error);
            result = { target, id: m.id, link: linked ? `#/project/${linked}/chat` : '#/chat?l=dec', label: 'فتح سجل القرارات' };
          } else if (target === 'document') {
            const f = (it.files || []).find(x => /pdf|image/.test(x.mime || '')); if (!f) { btn.disabled = false; return toast('لا يوجد ملف مستند', 'bad'); }
            close(); const { reviewStored } = await import('./smart.js');
            const r = await reviewStored({ ...(s.document || {}), project_id: pid, project_text: s.document?.project_text || s.project_name, match: pid ? 'high' : 'none', summary: s.summary }, f, { project_id: pid || undefined });
            if (!r?.document_id) return; result = { target, id: r.document_id, link: `#/project/${r.project_id}/docs`, label: 'فتح المستند في المشروع' }; sug.project_id = r.project_id;
            await q(sb.from('inbox_items').update({ suggestion: sug }).eq('id', it.id));
          }
          await q(sb.from('inbox_items').update({ status: 'done', result, ...(target === 'document' ? {} : { suggestion: sug }) }).eq('id', it.id));
          toast('اعتُمد ونُفّذ ✓'); if (!['document', 'project'].includes(target)) close(); await refresh();
        } catch (x) { btn.disabled = false; err(x); }
      };
    } });
  }
  // «اطلب رأي»: يذهب العنصر لشخص بسؤال، ويعود لك مع رأيه
  async function consult(it) {
    await modal(`<form id="cF" class="pgrid">${it.body ? `<p class="ib-b wide">${esc(it.body.slice(0, 400))}</p>` : ''}
      ${field('من؟', sel('to', [['', '— اختر الشخص —'], ...PPL.map(x => [x.id, x.full_name])], ''), 'wide')}
      ${field('السؤال', `<textarea name="t" rows="3" placeholder="مثال: نحوّل هذا لمشروع جديد على ميزانية التشغيل؟ أو نضمه لمشروع المداخل؟"></textarea>`, 'wide')}
      <p class="muted small wide m0">يصله إشعار، ويبقى العنصر عنده حتى يرد، ثم يرجع لك مع رأيه لتقرر.</p>
      <div class="btnrow end wide"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">${ico('send')} أرسل</button></div></form>`,
      { title: 'اطلب رأي', wide: true, onOpen: (w, close) => { $('#cF', w).onsubmit = async e => { e.preventDefault(); const v = formData(e.target); if (!v.to || v.t.trim().length < 3) return toast('اختر الشخص واكتب السؤال', 'bad');
        try { const r = await q(sb.rpc('inbox_consult', { p_id: it.id, p_to: v.to, p_text: v.t.trim() })); if (r?.error) throw new Error({ forbidden: 'غير مصرح', closed: 'العنصر منتهٍ', to: 'اختر شخصاً آخر' }[r.error] || r.error); toast('أُرسل إلى ' + (N[v.to] || '')); close(); await refresh(); } catch (x) { err(x); } }; } });
  }
  async function answer(it) {
    if (!it) return; const t = await askText('رأيك — ' + (N[it.consult?.by] || ''), it.consult?.t || 'اكتب رأيك'); if (!t) return;
    try { const r = await q(sb.rpc('inbox_answer', { p_id: it.id, p_text: t })); if (r?.error) throw new Error(r.error === 'forbidden' ? 'غير مصرح' : r.error); toast('أُرسل رأيك'); await refresh(); } catch (x) { err(x); }
  }
  await refresh();
  const iid = +params.get('i'); if (iid) { let it = items.find(i => i.id === iid); if (!it) { try { it = await q(sb.from('inbox_items').select('*').eq('id', iid).maybeSingle()); } catch (e) { } } if (it) drawer(it); }
}
