// ===== مستخلصات المقاول: يرفع المقاول الكميات المنفذة على بنود الجدول المعتمد (بلا أسعار) ومرفقاتها،
// ويراجعها مهندس المشروع ويعتمدها (كلها أو بعضها) أو يعيدها، ثم يُنشأ المستخلص في مسار الصرف القائم =====
import { sb, q, session, isAdmin, today, role } from './api.js';
import { $, $$, esc, ico, toast, err, modal, field, inp, confirm, dateAr, money } from './ui.js';
import { uploadOne, BUCKET } from './docs.js';

const ST = { submitted: ['بانتظار مراجعة المهندس', 'ovr'], returned: ['أُعيد للتعديل', 'bad'], approved: ['اعتُمدت الكميات', 'full'], rejected: ['مرفوض', 'bad'], withdrawn: ['مسحوب', 'skel'] };
const stB = s => `<span class="badge ${ST[s]?.[1] || ''}">${ST[s]?.[0] || s}</span>`;
const n = v => { const x = Number(String(v ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/,/g, '')); return isFinite(x) ? x : 0; };
const fq = v => { const x = Math.round(n(v) * 1000) / 1000; return x.toLocaleString('en-US', { maximumFractionDigits: 3 }); };
const isMgr = p => isAdmin() || p.engineer_id === session.user.id;
const period = c => c.period_from || c.period_to ? `${c.period_from ? dateAr(c.period_from) : '—'} ← ${c.period_to ? dateAr(c.period_to) : '—'}` : '';
async function fileLinks(files) { const ps = (files || []).map(f => f.path).filter(Boolean); if (!ps.length) return ''; const { data } = await sb.storage.from(BUCKET).createSignedUrls(ps, 3600);
  return `<div class="cc-files">${(files || []).map((f, i) => `<a href="${esc(data?.[i]?.signedUrl || '#')}" target="_blank" rel="noopener">${ico(/pdf/.test(f.mime || f.file_name || '') ? 'file' : 'clip')} ${esc(f.file_name || 'ملف')}</a>`).join('')}</div>`; }

// =============== المقاول (البوابة)
export async function cClaimsPage(t, p, params) {
  const [rows, lines] = await Promise.all([q(sb.from('c_claims').select('*').eq('project_id', p.id).order('no', { ascending: false })), q(sb.rpc('c_boq_lines', { p: p.id })).catch(() => [])]);
  const open = rows.find(r => ['submitted', 'returned'].includes(r.status));
  t.innerHTML = `<div class="pcard"><div class="toolbar m0"><h2 class="m0">${ico('coins')} المستخلصات</h2><span class="sp"></span>${lines.length ? `<button class="btn primary" id="ccNew" ${open?.status === 'submitted' ? 'disabled title="لديكم مستخلص بانتظار المراجعة"' : ''}>${ico('plus')} مستخلص جديد</button>` : ''}</div>
    <p class="muted small m0">ارفعوا الكميات المنفذة خلال الفترة على بنود جدول الكميات المعتمد، مع المرفقات (صور، حصر، فاتورة). يراجعها مهندس المشروع ويعتمدها أو يعيدها بملاحظة.</p>
    ${!lines.length ? '<div class="alert warn small mt8">لا يوجد جدول كميات معتمد لهذا المشروع في البوابة بعد — تواصلوا مع مهندس المشروع.</div>' : ''}
    ${open?.status === 'returned' ? `<div class="alert bad small mt8">المستخلص رقم ${open.no} أُعيد للتعديل: ${esc(open.review_note || '')} <button class="btn sm" data-edit="${open.id}">تعديل وإعادة التقديم</button></div>` : ''}</div>
    <div class="cc-list mt12">${rows.length ? rows.map(c => `<button type="button" class="cc-card ${c.status}" data-c="${c.id}"><div><b>مستخلص رقم ${c.no}</b>${stB(c.status)}</div><small>${period(c) || dateAr(c.created_at)} · ${(c.lines || []).length} بنداً${c.files?.length ? ` · ${c.files.length} مرفق` : ''}</small>${c.status === 'approved' && c.value != null ? `<small>قيمة الأعمال المعتمدة: <b>${money(c.value)}</b> ر.س (قبل الضريبة)</small>` : ''}${c.review_note && c.status !== 'submitted' ? `<small class="muted">ملاحظة المهندس: ${esc(c.review_note)}</small>` : ''}</button>`).join('') : '<div class="empty-boq">لم تُرفع مستخلصات بعد.</div>'}</div>`;
  const re = () => cClaimsPage(t, p, new URLSearchParams());
  const nb = $('#ccNew', t); if (nb) nb.onclick = () => claimForm(p, lines, open?.status === 'returned' ? open : null, re);
  $$('[data-edit]', t).forEach(b => b.onclick = () => claimForm(p, lines, rows.find(r => r.id === +b.dataset.edit), re));
  $$('[data-c]', t).forEach(b => b.onclick = () => cView(p, rows.find(r => r.id === +b.dataset.c), lines, re));
  const cid = +(params?.get?.('c') || 0); if (cid && rows.find(r => r.id === cid)) cView(p, rows.find(r => r.id === cid), lines, re);
}
async function cView(p, c, lines, re) {
  const fl = await fileLinks(c.files);
  await modal(`<div class="cc-v"><div class="cc-vh">${stB(c.status)}<span class="muted small">${period(c)}${c.invoice_no ? ' · فاتورة ' + esc(c.invoice_no) : ''}</span></div>
    ${claimTable(c.lines, { approved: ['approved', 'rejected'].includes(c.status) })}
    ${c.notes ? `<p class="pre small">${esc(c.notes)}</p>` : ''}${fl}
    ${c.review_note ? `<div class="alert ${c.status === 'approved' ? 'ok' : 'bad'} small">ملاحظة المهندس: ${esc(c.review_note)}</div>` : ''}
    ${c.status === 'approved' && c.value != null ? `<p class="m0">قيمة الأعمال المعتمدة: <b>${money(c.value)}</b> ر.س قبل الضريبة — يُستكمل الصرف من التجمع.</p>` : ''}
    <div class="btnrow end">${['submitted', 'returned'].includes(c.status) ? `<button class="btn ghost" data-w>سحب المستخلص</button><button class="btn" data-e>تعديل</button>` : ''}<button class="btn primary" data-x>إغلاق</button></div></div>`,
    { title: `مستخلص رقم ${c.no}`, wide: true, onOpen: (w, close) => {
      const e = $('[data-e]', w); if (e) e.onclick = () => { close(); claimForm(p, lines, c, re); };
      const wd = $('[data-w]', w); if (wd) wd.onclick = async () => { if (!await confirm('سحب هذا المستخلص؟ يمكنكم رفع مستخلص جديد بعده.', 'سحب', true)) return; try { await q(sb.from('c_claims').update({ status: 'withdrawn' }).eq('id', c.id)); close(); re(); } catch (x) { err(x); } };
    } });
}
// جدول الكميات: العقد، السابق المعتمد، الحالي، التراكمي (وللمعتمد: المعتمد من المهندس)
function claimTable(L, { approved = false, prices = null, edit = false } = {}) {
  if (!(L || []).length) return '<p class="muted">لا بنود.</p>';
  return `<div class="tblwrap"><table class="cc-tb"><thead><tr><th>البند</th><th>الوصف</th><th>الوحدة</th><th>كمية العقد</th><th>السابق المعتمد</th><th>هذه الفترة</th>${approved || edit ? '<th>المعتمد</th>' : ''}<th>التراكمي</th>${prices ? '<th>سعر الوحدة</th><th>القيمة</th>' : ''}</tr></thead><tbody>${L.map((l, i) => { const ok = l.ok ?? l.this, cum = n(l.prev) + n(approved || edit ? ok : l.this), over = n(l.qty) && cum > n(l.qty);
    return `<tr class="${over ? 'over' : ''}"><td>${esc(l.code || '—')}</td><td>${esc(l.title || '')}</td><td>${esc(l.unit || '')}</td><td class="n">${l.qty != null && l.qty !== '' ? fq(l.qty) : '—'}</td><td class="n">${fq(l.prev)}</td><td class="n">${fq(l.this)}</td>${edit ? `<td><input class="cc-ok" data-ok="${i}" value="${esc(String(ok ?? ''))}" inputmode="decimal"></td>` : approved ? `<td class="n"><b>${fq(ok)}</b></td>` : ''}<td class="n ${over ? 'bad' : ''}" data-cum="${i}">${fq(cum)}${over ? ' ⚠' : ''}</td>${prices ? `<td class="n">${prices[l.id] != null ? money(prices[l.id]) : '—'}</td><td class="n" data-val="${i}">${prices[l.id] != null ? money(n(ok) * prices[l.id]) : '—'}</td>` : ''}</tr>`; }).join('')}</tbody></table></div>`;
}
async function claimForm(p, lines, c, re) {
  const prev = await q(sb.rpc('c_claim_prev', { p: p.id })).catch(() => ({}));
  const cur = Object.fromEntries((c?.lines || []).filter(l => l.id).map(l => [String(l.id), l.this]));
  const free = (c?.lines || []).filter(l => !l.id);
  const files = [...(c?.files || [])], pend = [];
  await modal(`<form id="ccF" class="pgrid">
      ${field('الفترة من', inp('from', c?.period_from || '', 'type="date"'))}${field('إلى', inp('to', c?.period_to || today(), 'type="date"'))}${field('رقم فاتورة المقاول (اختياري)', inp('inv', c?.invoice_no || ''))}
      <div class="wide"><div class="toolbar m0"><b>الكميات المنفذة خلال الفترة</b><span class="sp"></span><input id="ccQ" placeholder="بحث في البنود…" style="max-width:220px"></div>
        <p class="muted small m0">اكتبوا الكمية المنفذة <b>في هذه الفترة فقط</b>؛ يُحسب التراكمي تلقائياً من المعتمد سابقاً.</p>
        <div class="tblwrap cc-in"><table class="cc-tb"><thead><tr><th>البند</th><th>الوصف</th><th>الوحدة</th><th>العقد</th><th>السابق</th><th>هذه الفترة</th><th>التراكمي</th></tr></thead><tbody>
        ${lines.map(l => `<tr data-row="${l.id}" data-s="${esc(((l.code || '') + ' ' + (l.title || '')).toLowerCase())}"><td>${esc(l.code || '—')}</td><td>${esc(l.title || '')}${l.loc ? `<small class="muted"> — ${esc(l.loc)}</small>` : ''}</td><td>${esc(l.unit || '')}</td><td class="n">${l.qty != null ? fq(l.qty) : '—'}</td><td class="n">${fq(prev[String(l.id)] || 0)}</td><td><input class="cc-q" data-l="${l.id}" value="${esc(cur[String(l.id)] ?? '')}" inputmode="decimal" placeholder="0"></td><td class="n" data-cum="${l.id}">${fq(n(prev[String(l.id)]) + n(cur[String(l.id)]))}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="wide"><b class="small">أعمال خارج الجدول (تُراجع كأمر تغيير)</b><div id="ccFree">${free.map((f, i) => freeRow(f, i)).join('')}</div><button type="button" class="btn sm" id="ccAddF">＋ بند خارج الجدول</button></div>
      ${field('ملاحظات للمهندس', `<textarea name="notes" rows="2">${esc(c?.notes || '')}</textarea>`, 'wide')}
      <div class="wide"><label class="btn sm">${ico('clip')} إرفاق (صور، حصر، فاتورة)<input type="file" id="ccFile" multiple accept="image/*,application/pdf,.xlsx,.xls,.docx" hidden></label><div id="ccFl" class="cc-files"></div></div>
      <div class="wide cc-sum" id="ccSum"></div>
      <div class="btnrow end wide"><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">${ico('send')} ${c ? 'إعادة التقديم' : 'تقديم المستخلص'}</button></div></form>`,
    { title: c ? `تعديل المستخلص رقم ${c.no}` : 'مستخلص جديد', wide: true, onOpen: (w, close) => {
      const f = $('#ccF', w);
      const sum = () => { const k = $$('.cc-q', w).filter(i => n(i.value) > 0).length + $$('[data-fr]', w).filter(r => n($('[name=fq]', r).value) > 0).length; $('#ccSum', w).innerHTML = `<b>${k}</b> بنداً بكميات في هذه الفترة`; };
      $$('.cc-q', w).forEach(i => i.oninput = () => { const id = i.dataset.l; $(`[data-cum="${id}"]`, w).textContent = fq(n(prev[id]) + n(i.value)); sum(); });
      $('#ccQ', w).oninput = e => { const v = e.target.value.trim().toLowerCase(); $$('[data-row]', w).forEach(r => r.hidden = v && !r.dataset.s.includes(v)); };
      const drawF = () => { $('#ccFl', w).innerHTML = [...files.map((x, i) => `<span class="ib-chip">${esc(x.file_name)}<button type="button" data-rf="${i}">✕</button></span>`), ...pend.map((x, i) => `<span class="ib-chip new">${esc(x.name)}<button type="button" data-rp="${i}">✕</button></span>`)].join('');
        $$('[data-rf]', w).forEach(b => b.onclick = () => { files.splice(+b.dataset.rf, 1); drawF(); }); $$('[data-rp]', w).forEach(b => b.onclick = () => { pend.splice(+b.dataset.rp, 1); drawF(); }); };
      drawF(); $('#ccFile', w).onchange = e => { pend.push(...[...e.target.files].slice(0, 10 - files.length - pend.length)); drawF(); };
      $('#ccAddF', w).onclick = () => { $('#ccFree', w).insertAdjacentHTML('beforeend', freeRow({}, $$('[data-fr]', w).length)); bindFree(); };
      const bindFree = () => { $$('[data-rmf]', w).forEach(b => b.onclick = () => { b.closest('[data-fr]').remove(); sum(); }); $$('[data-fr] input', w).forEach(i => i.oninput = sum); }; bindFree(); sum();
      f.onsubmit = async e => { e.preventDefault(); const btn = $('button.primary', f);
        const L = lines.map(l => ({ l, v: n($(`[data-l="${l.id}"]`, w)?.value) })).filter(x => x.v > 0).map(({ l, v }) => ({ id: l.id, code: l.code || '', title: l.title || '', unit: l.unit || '', qty: l.qty ?? null, prev: n(prev[String(l.id)]), this: v }));
        const F = $$('[data-fr]', w).map(r => ({ id: null, code: 'خارج الجدول', title: $('[name=ft]', r).value.trim(), unit: $('[name=fu]', r).value.trim(), qty: null, prev: 0, this: n($('[name=fq]', r).value) })).filter(x => x.title && x.this > 0);
        if (!L.length && !F.length) return toast('اكتبوا كمية بند واحد على الأقل', 'bad');
        btn.disabled = true;
        try { for (const x of pend) { const u = await uploadOne(x, `c/${p.id}/claim`); files.push({ path: u.path, file_name: u.file_name, file_size: u.file_size, mime: x.type || '' }); }
          const row = { project_id: p.id, period_from: f.from.value || null, period_to: f.to.value || null, invoice_no: f.inv.value.trim(), lines: [...L, ...F], notes: f.notes.value.trim(), files, status: 'submitted' };
          if (c) await q(sb.from('c_claims').update(row).eq('id', c.id)); else await q(sb.from('c_claims').insert({ ...row, created_by: session.user.id }));
          toast(c ? 'أُعيد تقديم المستخلص' : 'قُدّم المستخلص — يصل لمهندس المشروع للمراجعة'); close(); re();
        } catch (x) { btn.disabled = false; err(x); } };
    } });
}
const freeRow = (f, i) => `<div class="cc-fr" data-fr="${i}"><input name="ft" placeholder="وصف العمل" value="${esc(f.title || '')}"><input name="fu" placeholder="الوحدة" value="${esc(f.unit || '')}" style="max-width:90px"><input name="fq" placeholder="الكمية" value="${esc(f.this ?? '')}" inputmode="decimal" style="max-width:100px"><button type="button" class="mn-x" data-rmf>✕</button></div>`;

// =============== المهندس (تبويب «مستخلصات المقاول» في المشروع)
export async function projectCClaims(t, p, params) {
  const [rows, team] = await Promise.all([q(sb.from('c_claims').select('*').eq('project_id', p.id).order('no', { ascending: false })), q(sb.rpc('c_project_team', { p: p.id })).catch(() => [])]);
  const cn = id => team.find(c => c.id === id)?.name || '';
  const pend = rows.filter(r => r.status === 'submitted');
  t.innerHTML = `<div class="pcard"><div class="toolbar m0"><h2 class="m0">${ico('coins')} مستخلصات المقاول <span class="muted">(${rows.length}${pend.length ? ` · ${pend.length} بانتظار مراجعتك` : ''})</span></h2><span class="sp"></span><a class="btn sm ghost" href="#/project/${p.id}/payments">مسار الصرف ‹</a></div>
    <p class="muted small m0">يرفعها المقاول من بوابته بالكميات المنفذة على بنود الجدول. راجع الكميات واعتمدها (كلها أو بعضها) أو أعدها بملاحظة؛ وبعد الاعتماد يُنشأ المستخلص في «المستخلصات» بقيمة الأعمال المحسوبة من أسعار الجدول.</p></div>
    <div class="cc-list mt12">${rows.length ? rows.map(c => `<button type="button" class="cc-card ${c.status}" data-c="${c.id}"><div><b>مستخلص رقم ${c.no}</b> <span class="muted small">${esc(cn(c.contractor_id))}</span>${stB(c.status)}</div><small>${period(c) || dateAr(c.created_at)} · ${(c.lines || []).length} بنداً${c.files?.length ? ` · ${c.files.length} مرفق` : ''}</small>${c.value != null ? `<small>القيمة المعتمدة: <b>${money(c.value)}</b> ر.س${c.payment_id ? ' · أُنشئ المستخلص في مسار الصرف ✓' : ''}</small>` : ''}</button>`).join('') : '<div class="empty-boq">لم يرفع المقاول مستخلصات بعد.</div>'}</div>`;
  const re = () => projectCClaims(t, p, new URLSearchParams());
  $$('[data-c]', t).forEach(b => b.onclick = () => review(p, rows.find(r => r.id === +b.dataset.c), rows, re));
  const cid = +(params?.get?.('c') || 0); if (cid && rows.find(r => r.id === cid)) review(p, rows.find(r => r.id === cid), rows, re);
}
async function review(p, c, rows, re) {
  const mgr = isMgr(p) && c.status === 'submitted';
  const ids = (c.lines || []).map(l => l.id).filter(Boolean);
  const pr = ids.length ? await q(sb.from('boq_lines').select('id,unit_price').in('id', ids)).catch(() => []) : [];
  const prices = Object.fromEntries(pr.map(x => [x.id, x.unit_price != null ? Number(x.unit_price) : null]));
  const L = (c.lines || []).map(l => ({ ...l, ok: l.ok ?? l.this }));
  const fl = await fileLinks(c.files);
  const total = () => L.reduce((a, l) => a + (prices[l.id] != null ? n(l.ok) * prices[l.id] : 0), 0);
  await modal(`<div class="cc-v"><div class="cc-vh">${stB(c.status)}<span class="muted small">${period(c)}${c.invoice_no ? ' · فاتورة المقاول ' + esc(c.invoice_no) : ''} · قُدّم ${dateAr(c.created_at)}</span></div>
      ${claimTable(L, { edit: mgr, approved: !mgr && c.status === 'approved', prices })}
      ${L.some(l => !l.id) ? '<p class="small bad m0">فيه أعمال خارج الجدول — لا سعر لها هنا؛ تُعالج بأمر تغيير.</p>' : ''}
      ${c.notes ? `<p class="pre small">ملاحظات المقاول: ${esc(c.notes)}</p>` : ''}${fl}
      <div class="cc-tot">قيمة الأعمال ${mgr ? 'بعد مراجعتك' : 'المعتمدة'}: <b id="ccT">${money(mgr ? total() : (c.value ?? total()))}</b> ر.س قبل الضريبة</div>
      ${c.review_note ? `<div class="alert small">ملاحظة المراجعة: ${esc(c.review_note)}</div>` : ''}
      ${mgr ? `<label class="fld"><span>ملاحظة للمقاول (إلزامية عند الإعادة أو الرفض أو تعديل الكميات)</span><textarea id="ccN" rows="2"></textarea></label>
        <div class="btnrow end"><button class="btn ghost" data-k="rejected">رفض</button><button class="btn" data-k="returned">إعادة للتعديل</button><button class="btn primary" data-k="approved">${ico('check')} اعتماد الكميات</button></div>`
      : `<div class="btnrow end">${c.status === 'approved' && !c.payment_id && isMgr(p) ? `<button class="btn primary" data-pay>${ico('coins')} إنشاء المستخلص في مسار الصرف</button>` : ''}${c.payment_id ? `<a class="btn" href="#/project/${p.id}/payments">فتح المستخلص ‹</a>` : ''}<button class="btn" data-x>إغلاق</button></div>`}</div>`,
    { title: `مستخلص المقاول رقم ${c.no}`, wide: true, onOpen: (w, close) => {
      $$('[data-ok]', w).forEach(i => i.oninput = () => { const k = +i.dataset.ok, l = L[k]; l.ok = n(i.value); $(`[data-cum="${k}"]`, w).textContent = fq(n(l.prev) + n(l.ok)); const v = $(`[data-val="${k}"]`, w); if (v && prices[l.id] != null) v.textContent = money(n(l.ok) * prices[l.id]); $('#ccT', w).textContent = money(total()); });
      $$('[data-k]', w).forEach(b => b.onclick = async () => { const k = b.dataset.k, note = $('#ccN', w).value.trim(), changed = L.some(l => n(l.ok) !== n(l.this));
        if ((k !== 'approved' || changed) && note.length < 4) return toast(k === 'approved' ? 'عدّلت الكميات — اكتب ملاحظة توضح للمقاول' : 'اكتب الملاحظة للمقاول', 'bad');
        if (k === 'rejected' && !await confirm('رفض المستخلص نهائياً؟ يستطيع المقاول رفع مستخلص جديد.', 'رفض', true)) return;
        b.disabled = true;
        try { const upd = { status: k, review_note: note, ...(k === 'approved' ? { lines: L.map(l => ({ ...l, ok: n(l.ok) })), value: Math.round(total() * 100) / 100 } : {}) };
          await q(sb.from('c_claims').update(upd).eq('id', c.id)); toast(k === 'approved' ? 'اعتُمدت الكميات' : k === 'returned' ? 'أُعيد للمقاول' : 'رُفض');
          close(); if (k === 'approved') await toPayment(p, { ...c, ...upd }, re); else re(); } catch (x) { b.disabled = false; err(x); } });
      const pb = $('[data-pay]', w); if (pb) pb.onclick = async () => { close(); await toPayment(p, c, re, true); };
    } });
}
// بعد الاعتماد: المستخلص في مسار الصرف القائم معبأً بالقيمة والفترة
async function toPayment(p, c, re, direct = false) {
  if (!direct && !await confirm(`اعتُمدت كميات المستخلص رقم ${c.no} بقيمة ${money(c.value || 0)} ر.س. إنشاء المستخلص في مسار الصرف الآن؟`, 'إنشاء المستخلص')) return re();
  const [full, existing] = await Promise.all([q(sb.from('projects').select('*').eq('id', p.id).single()), q(sb.from('payments').select('*').eq('project_id', p.id).order('no'))]);
  const prevCum = existing.filter(x => x.status !== 'rejected' && x.kind !== 'advance' && x.kind !== 'retention_release').reduce((a, x) => a + Number(x.work_amount || 0), 0);
  const { payForm } = await import('./payments.js');
  await payForm(null, full, existing, async id => { if (id) { try { await q(sb.from('c_claims').update({ payment_id: id }).eq('id', c.id)); } catch (e) { } } re(); },
    { period_from: c.period_from, period_to: c.period_to, contractor_invoice_no: c.invoice_no || '', work_amount: c.value || 0, cumulative_work: prevCum + Number(c.value || 0), notes: `من مستخلص المقاول رقم ${c.no} عبر البوابة (كميات معتمدة).` });
}
