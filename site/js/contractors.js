// ===== المقاولون (جهة الفريق): مقاول المشروع وبوابته — دعوة وربط ومشاركة، وسجل الشركات =====
import { sb, q, session, isAdmin, canEdit, canRead } from './api.js';
import { $, $$, esc, ico, toast, err, modal, field, inp, sel, formData, confirm, dateAr } from './ui.js';

const KIND = { main: 'المقاول الرئيسي', sub: 'مقاول باطن' };
const IST = { ok: ['بانتظار التفعيل', 'ovr'], expired: ['انتهت صلاحية الرابط', 'bad'] };
export const joinLink = tok => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}c.html?i=${tok}`;
const waNum = ph => { let n = String(ph || '').replace(/\D/g, ''); if (n.startsWith('00')) n = n.slice(2); if (n.startsWith('05')) n = '966' + n.slice(1); else if (n.length === 9 && n.startsWith('5')) n = '966' + n; return n; };
export const waLink = (ph, text) => `https://wa.me/${waNum(ph)}?text=${encodeURIComponent(text)}`;
const inviteMsg = (name, proj, link) => `السلام عليكم ${name}،\nتمت دعوتكم إلى «بوابة المقاولين» في منصة إدارة الخدمات الفنية — تجمع الأحساء الصحي، لمشروع:\n${proj}\n\nمن خلال البوابة ترفعون طلبات الاعتماد بملفاتها، وتطّلعون على المستندات والمخططات المعتمدة، وتصلكم القرارات فوراً.\n\nرابط التفعيل الخاص بكم (صالح 14 يوماً):\n${link}`;
const copy = async (txt, msg = 'نُسخ الرابط') => { try { await navigator.clipboard.writeText(txt); toast(msg); } catch (e) { prompt('انسخ الرابط:', txt); } };

// ---------- تبويب «المقاول وبوابته» في المشروع
export async function mountProjectContractor(t, p) {
  const mgr = isAdmin() || p.engineer_id === session.user.id;
  const [team, { count: nDoc }, { count: nDwg }, { data: sub }] = await Promise.all([
    q(sb.rpc('c_project_team', { p: p.id })),
    sb.from('documents').select('id', { count: 'exact', head: true }).eq('project_id', p.id).eq('c_share', true),
    sb.from('drawings').select('id', { count: 'exact', head: true }).eq('project_id', p.id).eq('c_share', true),
    sb.from('submittals').select('id,status,via').eq('project_id', p.id).eq('via', 'portal')]);
  const portalOpen = (sub || []).filter(s => s.status !== 'decided').length;
  const live = team.filter(c => c.active), off = team.filter(c => !c.active);
  const userRow = u => `<li><i class="av">${esc((u.name || '?').trim().charAt(0))}</i><div><b>${esc(u.name || '')}</b><small>${esc(u.title || '')}${u.disabled ? ' · <span class="bad">موقوف</span>' : ''}</small></div>${u.phone ? `<a class="btn sm ghost" href="tel:${esc(u.phone)}" title="اتصال">${ico('phone')}</a>` : ''}</li>`;
  const invRow = (c, i) => `<li class="inv"><i class="av off">${ico('mail')}</i><div><b>${esc(i.name)}</b><small>${esc(i.title || '')} · <span class="badge ${IST[i.state]?.[1] || ''}">${IST[i.state]?.[0] || i.state}</span> · أُرسلت ${dateAr(i.created_at)}${i.views ? ` · فتح الرابط ${i.views} مرة` : ' · لم يُفتح بعد'}</small></div>
    ${mgr && i.token && i.state === 'ok' ? `<span class="btnrow"><button class="btn sm" data-copy="${i.token}" title="نسخ الرابط">${ico('copy')}</button>${i.phone ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(waLink(i.phone, inviteMsg(i.name, p.name, joinLink(i.token))))}">واتساب</a>` : ''}<button class="btn sm ghost" data-rev="${i.id}" title="إلغاء الدعوة">✕</button></span>` : ''}
    ${mgr && i.state === 'expired' ? `<button class="btn sm" data-again="${c.id}" data-n="${esc(i.name)}" data-t="${esc(i.title || '')}" data-ph="${esc(i.phone || '')}">دعوة جديدة</button>` : ''}</li>`;
  const card = c => `<div class="ccard ${c.active ? '' : 'off'}"><div class="cc-h"><i>${ico('building')}</i><div><b>${esc(c.name)}</b><small>${KIND[c.kind] || ''}${c.cr_no ? ' · س.ت ' + esc(c.cr_no) : ''}${c.phone ? ' · <span class="ltr">' + esc(c.phone) + '</span>' : ''}</small></div><span class="sp"></span>
      ${mgr ? (c.active ? `<button class="btn sm" data-inv="${c.id}">＋ شخص من الشركة</button><button class="btn sm ghost" data-unlink="${c.id}" title="إيقاف وصول الشركة لهذا المشروع">إيقاف</button>` : `<button class="btn sm" data-relink="${c.id}">إعادة الربط</button>`) : ''}</div>
    ${c.active ? `<div class="cc-f"><span>التقرير المطلوب:</span>${mgr ? `<select data-freq="${c.id}">${[['daily', 'يومي'], ['weekly', 'أسبوعي'], ['none', 'غير مطلوب']].map(([k, l]) => `<option value="${k}" ${c.report_freq === k ? 'selected' : ''}>${l}</option>`).join('')}</select>` : `<b>${({ daily: 'يومي', weekly: 'أسبوعي', none: 'غير مطلوب' })[c.report_freq] || ''}</b>`}<span class="muted">· آخر تقرير: ${c.last_report ? `<a href="#/project/${p.id}/creports">${dateAr(c.last_report)}</a>` : 'لا يوجد'}</span></div>` : ''}
    <ul class="cc-u">${c.users.map(userRow).join('')}${c.invites.map(i => invRow(c, i)).join('')}${!c.users.length && !c.invites.length ? '<li class="muted small">لا مستخدمين بعد.</li>' : ''}</ul></div>`;
  t.innerHTML = `<div class="pcard"><div class="toolbar"><h2><span class="ic"></span>المقاول وبوابته</h2><span class="sp"></span>${mgr ? `<button class="btn primary" id="cInv">${ico('plus')} دعوة المقاول</button>` : ''}</div>
    <div class="cstats"><a href="#/project/${p.id}/submittals"><b>${(sub || []).length}</b><span>طلب اعتماد من البوابة${portalOpen ? ` · <em>${portalOpen} قيد الإجراء</em>` : ''}</span></a><a href="#/project/${p.id}/docs"><b>${nDoc || 0}</b><span>مستند مشارك</span></a><a href="#/project/${p.id}/drawings"><b>${nDwg || 0}</b><span>مخطط مشارك</span></a></div>
    ${live.length ? live.map(card).join('') : `<div class="cempty"><i>${ico('hand')}</i><div><b>لم يُربط مقاول بالمشروع بعد</b><p>ادعُ ممثل المقاول برابط شخصي يصله بالواتساب؛ يفعّل حسابه بخطوة واحدة ويدخل مباشرة على هذا المشروع.</p>
      <ol><li>يرفع طلبات الاعتماد بملفاتها، فتصلك للمراجعة.</li><li>يطّلع على المستندات والمخططات التي تختار مشاركتها فقط.</li><li>لا يرى أي مشروع آخر، ولا الميزانيات والتكاليف الداخلية، ولا المحادثة.</li></ol></div></div>`}
    ${off.length ? `<h3 class="sub-h">شركات أوقف وصولها</h3>${off.map(card).join('')}` : ''}
    <p class="muted small mt12">${ico('shield')} لمشاركة مستند أو مخطط مع المقاول: افتحه من «المستندات» أو «المخططات» وفعّل «مشاركة مع المقاول».</p></div>`;
  const re = () => mountProjectContractor(t, p);
  const cI = $('#cInv', t); if (cI) cI.onclick = () => inviteForm(p, null, re, {}, live[0]?.id);
  $$('[data-inv]', t).forEach(b => b.onclick = () => inviteForm(p, team.find(c => c.id === +b.dataset.inv), re));
  $$('[data-again]', t).forEach(b => b.onclick = () => inviteForm(p, team.find(c => c.id === +b.dataset.again), re, { name: b.dataset.n, title: b.dataset.t, phone: b.dataset.ph }));
  $$('[data-copy]', t).forEach(b => b.onclick = () => copy(joinLink(b.dataset.copy)));
  $$('[data-freq]', t).forEach(sl => sl.onchange = async () => { try { await q(sb.rpc('c_set_freq', { p_project: p.id, p_contractor: +sl.dataset.freq, p_freq: sl.value })); toast('حُفظت دورية التقرير'); } catch (e) { err(e); } });
  $$('[data-rev]', t).forEach(b => b.onclick = async () => { if (!await confirm('إلغاء هذه الدعوة؟ لن يعمل الرابط بعدها.', 'إلغاء الدعوة', true)) return; try { await q(sb.rpc('c_revoke_invite', { p_id: +b.dataset.rev })); re(); } catch (e) { err(e); } });
  $$('[data-unlink]', t).forEach(b => b.onclick = async () => { if (!await confirm('إيقاف وصول هذه الشركة إلى المشروع؟ يبقى ما رفعته محفوظاً، ويمكن إعادة الربط لاحقاً.', 'إيقاف', true)) return; try { await q(sb.rpc('c_link', { p_project: p.id, p_contractor: +b.dataset.unlink, p_kind: team.find(c => c.id === +b.dataset.unlink)?.kind || 'main', p_active: false })); re(); } catch (e) { err(e); } });
  $$('[data-relink]', t).forEach(b => b.onclick = async () => { try { await q(sb.rpc('c_link', { p_project: p.id, p_contractor: +b.dataset.relink, p_kind: team.find(c => c.id === +b.dataset.relink)?.kind || 'main', p_active: true })); toast('أُعيد الربط'); re(); } catch (e) { err(e); } });
}

async function inviteForm(p, company, done, pre = {}, linked = null) {
  const all = company ? [] : await q(sb.from('contractors').select('id,name,phone').eq('active', true).order('name'));
  const guess = company ? null : (all.find(c => c.id === linked) || (p.contractor ? all.find(c => c.name.trim() === p.contractor.trim()) : null));
  const res = await modal(`<form id="f" class="pgrid">
    ${company ? `<p class="wide muted">الشركة: <b>${esc(company.name)}</b></p>` : `${field('الشركة *', `<select name="cid" id="cSel"><option value="">＋ شركة جديدة</option>${all.map(c => `<option value="${c.id}" ${guess?.id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`, 'wide')}
      <div class="wide" id="cNew">${field('اسم الشركة كما في السجل التجاري *', inp('company', guess ? '' : (p.contractor || ''), 'placeholder="مثال: شركة البناء الحديث للمقاولات"'))}</div>
      ${field('صفتها في المشروع', sel('kind', Object.entries(KIND), 'main'))}`}
    ${field('اسم ممثل المقاول *', inp('person', pre.name || '', 'required placeholder="الاسم كما سيظهر في المنصة"'))}
    ${field('صفته', inp('title', pre.title || '', 'placeholder="مدير المشروع / مهندس الموقع"'))}
    ${field('جواله (لإرسال الرابط بالواتساب)', inp('phone', pre.phone || '', 'dir="ltr" inputmode="tel" placeholder="05xxxxxxxx"'))}
    <p class="wide muted small">${ico('shield')} الرابط شخصي وصالح 14 يوماً. يرى المقاول هذا المشروع فقط، ولا يرى التكاليف الداخلية ولا المحادثة، وكل ما يرفعه يصلك للمراجعة.</p>
    <div class="btnrow end wide"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">إنشاء رابط الدعوة</button></div></form>`, { title: 'دعوة المقاول إلى البوابة', wide: true, onOpen: (w, close) => {
      const cs = $('#cSel', w), tog = () => { if (cs) $('#cNew', w).hidden = !!cs.value; }; if (cs) { cs.onchange = tog; tog(); }
      $('#f', w).onsubmit = async e => { e.preventDefault(); const f = formData(e.target), btn = e.target.querySelector('button.primary'); btn.disabled = true;
        const cid = company ? company.id : (f.cid ? +f.cid : null); if (!cid && !(f.company || '').trim()) { btn.disabled = false; return err('اختر الشركة أو اكتب اسمها'); }
        try {
          const r = await q(sb.rpc('c_invite', { p_project: p.id, p_contractor: cid, p_company: (f.company || '').trim(), p_person: f.person.trim(), p_title: (f.title || '').trim(), p_phone: (f.phone || '').trim(), p_kind: company ? company.kind : (f.kind || 'main') }));
          close({ ...r, name: f.person.trim(), phone: (f.phone || '').trim() }); } catch (er) { err(er); btn.disabled = false; } };
    } });
  if (!res?.token) return;
  const link = joinLink(res.token), msg = inviteMsg(res.name, p.name, link);
  await modal(`<div class="cinv-ok"><i>${ico('check')}</i><h3>جاهز رابط الدعوة</h3><p class="muted">أرسله لـ<b>${esc(res.name)}</b>. يفعّل حسابه بالبريد وكلمة مرور، ويدخل مباشرة على المشروع.</p>
    <div class="cinv-link ltr">${esc(link)}</div>
    <div class="btnrow center">${res.phone ? `<a class="btn primary" target="_blank" rel="noopener" href="${esc(waLink(res.phone, msg))}">إرسال بالواتساب</a>` : ''}<button class="btn" id="cpL">${ico('copy')} نسخ الرابط</button><button class="btn" id="cpM">نسخ الرسالة كاملة</button></div>
    <details class="mt12"><summary class="small">نص الرسالة</summary><p class="pre small">${esc(msg)}</p></details></div>`, { title: 'دعوة المقاول', onOpen: w => { $('#cpL', w).onclick = () => copy(link); $('#cpM', w).onclick = () => copy(msg, 'نُسخت الرسالة'); } });
  done();
}

// ---------- سجل المقاولين (#/contractors)
export async function mountContractors(root) {
  const [cs, links, users] = await Promise.all([
    q(sb.from('contractors').select('*').order('name')),
    q(sb.from('contractor_projects').select('contractor_id,project_id,kind,active,projects(name,stage)')),
    q(sb.from('profiles').select('id,full_name,title,contractor_id,role').not('contractor_id', 'is', null))]);
  const draw = (flt = '') => {
    const L = cs.filter(c => !flt || c.name.includes(flt) || (c.cr_no || '').includes(flt));
    $('#cl', root).innerHTML = L.length ? `<table class="lst"><thead><tr><th>الشركة</th><th>السجل التجاري</th><th>التواصل</th><th>المشاريع</th><th>مستخدمو البوابة</th><th></th></tr></thead><tbody>${L.map(c => { const pl = links.filter(l => l.contractor_id === c.id && l.active), us = users.filter(u => u.contractor_id === c.id && u.role === 'contractor');
      return `<tr class="${c.active ? '' : 'off'}"><td><b>${esc(c.name)}</b>${c.active ? '' : ' <span class="badge off">موقوفة</span>'}${c.city ? `<br><small class="muted">${esc(c.city)}</small>` : ''}</td><td class="ltr">${esc(c.cr_no || '—')}</td><td>${c.phone ? `<span class="ltr">${esc(c.phone)}</span>` : ''}${c.email ? `<br><small class="ltr muted">${esc(c.email)}</small>` : ''}</td>
        <td>${pl.length ? pl.map(l => `<a class="chipl" href="#/project/${l.project_id}/contractor">${esc(l.projects?.name || '')}${l.kind === 'sub' ? ' <small>(باطن)</small>' : ''}</a>`).join(' ') : '<span class="muted">—</span>'}</td>
        <td>${us.length ? us.map(u => esc(u.full_name)).join('، ') : '<span class="muted">—</span>'}</td><td>${canEdit() ? `<button class="btn sm" data-e="${c.id}">تعديل</button>` : ''}</td></tr>`; }).join('')}</tbody></table>` : '<p class="muted">لا مقاولين مسجلين بعد. يُضاف المقاول تلقائياً عند دعوته من صفحة المشروع ← «المقاول وبوابته».</p>';
    $$('[data-e]', root).forEach(b => b.onclick = () => editCompany(cs.find(c => c.id === +b.dataset.e), () => mountContractors(root)));
  };
  root.innerHTML = `<div class="toolbar"><h1 class="pagetitle">المقاولون</h1><span class="sp"></span>${canEdit() ? `<button class="btn" id="cAdd">${ico('plus')} شركة</button>` : ''}</div>
    <p class="muted">سجل شركات المقاولات ومشاريعها ومستخدمي بوابتها. الدعوة والربط من صفحة كل مشروع ← «المقاول وبوابته».</p>
    <div class="filters"><input id="cq" placeholder="بحث بالاسم أو السجل التجاري…"></div><div class="pcard" id="cl"></div>`;
  draw(); $('#cq', root).oninput = e => draw(e.target.value.trim());
  const a = $('#cAdd', root); if (a) a.onclick = () => editCompany(null, () => mountContractors(root));
}
async function editCompany(c, done) {
  const v = c || { active: true };
  await modal(`<form id="f" class="pgrid">${field('اسم الشركة *', inp('name', v.name || '', 'required'), 'wide')}${field('السجل التجاري', inp('cr_no', v.cr_no || '', 'dir="ltr"'))}${field('الهاتف', inp('phone', v.phone || '', 'dir="ltr"'))}${field('البريد', inp('email', v.email || '', 'dir="ltr" type="email"'))}${field('المدينة', inp('city', v.city || ''))}${field('ملاحظات', `<textarea name="notes" rows="2">${esc(v.notes || '')}</textarea>`, 'wide')}
    ${c ? `<label class="chk wide"><input type="checkbox" name="active" ${v.active ? 'checked' : ''}> الشركة نشطة (إيقافها يوقف دخول كل مستخدميها لكل المشاريع)</label>` : ''}
    <div class="btnrow end wide"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">حفظ</button></div></form>`, { title: c ? 'تعديل بيانات الشركة' : 'شركة مقاولات جديدة', wide: true, onOpen: (w, close) => {
      $('#f', w).onsubmit = async e => { e.preventDefault(); const f = formData(e.target), btn = e.target.querySelector('button.primary'); btn.disabled = true;
        const row = { name: f.name.trim(), cr_no: f.cr_no.trim(), phone: f.phone.trim(), email: f.email.trim(), city: f.city.trim(), notes: f.notes.trim(), ...(c ? { active: !!f.active } : {}) };
        try { if (c) await q(sb.from('contractors').update(row).eq('id', c.id)); else await q(sb.from('contractors').insert(row)); toast('تم الحفظ'); close(); done(); }
        catch (er) { err(/duplicate|unique/i.test(er.message || '') ? 'الشركة مسجلة مسبقاً بهذا الاسم' : er); btn.disabled = false; } };
    } });
}
