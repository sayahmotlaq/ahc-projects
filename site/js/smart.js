// ===== أدوات المهندس الذكية: الإملاء الصوتي، قارئ المستندات بالكاميرا، مطابقة المنشآت =====
// كل ما يُقرأ أو يُستخرج يُعرض للمراجعة والتعديل، ولا يُحفظ شيء إلا بضغط «تأكيد».
import { sb, q, session, isAdmin, today, PROJECT_TYPES } from './api.js';
import { $, $$, esc, toast, err, ico, modal, field, inp, sel, money_inp, formData, money } from './ui.js';

export const canSmart = () => ['admin', 'engineer'].includes(session.profile?.role);
const call = async body => { const { data, error } = await sb.functions.invoke('ask', { body }); if (error) { let m = ''; try { m = (await error.context?.json?.())?.message; } catch (e) { } throw new Error(m || 'تعذّر الوصول إلى المساعد'); } if (data?.error) throw new Error(data.message || data.error); return data; };

// ---------- الإملاء الصوتي (التعرف على الكلام في الجهاز نفسه، بلا تكلفة)
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const hasMic = () => !!SR;
export function bindMic(btn, ta, hint) {
  if (!btn) return;
  if (!SR) { btn.hidden = true; if (hint) hint.textContent = 'للإملاء الصوتي: اضغط زر المايك في لوحة مفاتيح الجوال 🎤'; return; }
  let rec = null;
  btn.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'ar-SA'; rec.continuous = true; rec.interimResults = true;
    const base = ta.value ? ta.value.trimEnd() + ' ' : '';
    rec.onresult = e => { let fin = '', mid = ''; for (const r of e.results) (r.isFinal ? (fin += r[0].transcript + ' ') : (mid += r[0].transcript)); ta.value = base + fin + mid; ta.dispatchEvent(new Event('input')); };
    rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('اسمح للمتصفح باستخدام المايك، أو استخدم مايك لوحة المفاتيح', 'bad'); };
    rec.onend = () => { rec = null; btn.classList.remove('rec'); if (hint) hint.textContent = ''; };
    try { rec.start(); btn.classList.add('rec'); if (hint) hint.textContent = 'أستمع… تكلّم بشكل طبيعي، واضغط المايك مرة أخرى للإيقاف'; } catch (e) { rec = null; }
  };
}

// ---------- التحديث بالكلام
export const analyzeUpdate = (text, engineer) => call({ mode: 'update', text, engineer: engineer || undefined });

// ---------- التواريخ: الهجري (أم القرى) إلى الميلادي
const HF = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const hp = dt => { const o = {}; HF.formatToParts(dt).forEach(p => { if (['year', 'month', 'day'].includes(p.type)) o[p.type] = parseInt(p.value, 10); }); return o; };
export function hToG(y, m, d) {
  const jd = Math.floor((11 * y + 3) / 30) + 354 * y + 30 * m - Math.floor((m - 1) / 2) + d + 1948440 - 385;
  const t0 = Math.round((jd - 2440587.5)) * 864e5;
  for (const k of [0, -1, 1, -2, 2, -3, 3, -4, 4]) { const dt = new Date(t0 + k * 864e5); const h = hp(dt); if (h.year === y && h.month === m && h.day === d) return dt.toISOString().slice(0, 10); }
  return '';
}
export function normDate(s) {
  s = String(s || '').trim().replace(/ـ/g, '').replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\//g, '-');
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\s*[Hه]?$/i); if (!m) return '';
  const y = +m[1], mo = +m[2], d = +m[3];
  if (/[Hه]$/i.test(s) || y < 1600) return hToG(y, mo, d);
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
const addDays = (iso, n) => { if (!iso || !n) return ''; const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + Number(n)); return d.toISOString().slice(0, 10); };
const norm = s => String(s || '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/مستفى/g, 'مستشفى').trim();

// ---------- قارئ المستندات
const CAT = { contract: 'العقد', site_handover: 'محضر تسليم الموقع', initial_handover: 'محضر الاستلام الابتدائي', final_handover: 'محضر الاستلام النهائي', bank_guarantee: 'ضمان بنكي', insurance: 'وثيقة تأمين', letter_in: 'خطاب وارد', letter_out: 'خطاب صادر', change_order: 'أمر تغيير', extension: 'تمديد مدة', minutes: 'وثيقة رسمية أخرى', other: 'أخرى' };
const STAGE_ORDER = ['study', 'request', 'approval', 'design', 'tender', 'award', 'execution', 'handover', 'warranty', 'closed'];
const before = (a, b) => STAGE_ORDER.indexOf(a) > -1 && STAGE_ORDER.indexOf(a) < STAGE_ORDER.indexOf(b);
const toB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });

export async function openScan(preset = {}) {
  if (!canSmart()) return toast('قارئ المستندات لمهندسي المشاريع ومدراء النظام', 'bad');
  const file = await modal(`<div class="sc-pick"><label class="sc-drop">${ico('camera')}<b>صوّر المستند أو اختر ملفاً</b><small>محضر تسليم موقع، محضر استلام، عقد، ضمان بنكي، خطاب، تمديد…</small><input type="file" id="scF" accept="image/*,application/pdf" hidden></label>
    <p class="muted small m0">المستند متعدد الصفحات: صوّره PDF من «ماسح المستندات» في الجوال (الملاحظات أو الملفات) ثم اختره هنا. تُقرأ البيانات وتُعرض عليك لتراجعها قبل الحفظ.</p></div>`,
    { title: 'قراءة مستند', onOpen: (w, c) => { $('#scF', w).onchange = e => e.target.files[0] && c(e.target.files[0]); } });
  if (!file) return;
  let blob = file, type = file.type;
  try {
    if (/^image\//.test(type)) { const { compress } = await import('./treports.js'); blob = await compress(file, 2000, 0.85); type = 'image/jpeg'; }
    else if (type !== 'application/pdf') return toast('الصيغ المدعومة: صورة أو PDF', 'bad');
    if (blob.size > 6.5 * 1048576) return toast('الملف أكبر من 6 م.ب — صوّر الصفحات الأساسية فقط', 'bad');
  } catch (e) { return err(e); }
  const preview = type.startsWith('image/') ? URL.createObjectURL(blob) : '';
  // انتظار القراءة
  let closeWait; const wait = modal(`<div class="sc-wait">${preview ? `<img src="${preview}" alt="">` : `<div class="sc-pdf">${ico('file')}<b>${esc(file.name)}</b></div>`}<div class="ak-typing"><i></i><i></i><i></i><span>يقرأ المستند ويطابقه بالمشاريع…</span></div></div>`, { title: 'قراءة مستند', onOpen: (w, c) => { closeWait = c; } });
  let res, P, F;
  try {
    [res, P, F] = await Promise.all([call({ mode: 'scan', file: { type, data: await toB64(blob) } }),
      q(sb.from('projects').select('id,name,stage,facility,facility_id,contractor,contract_base,contract_extra,start_date,end_date,engineer_id,handover_initial_date,handover_final_date').eq('archived', false).order('name')),
      q(sb.from('facilities').select('id,name').eq('active', true).order('sort').order('name'))]);
  } catch (e) { closeWait && closeWait(); await wait; return err(e); }
  closeWait && closeWait(); await wait;
  return review(res.doc || {}, { file, blob, type, preview, P, F, preset, usage: res.usage });
}

// مراجعة مستند محفوظ مسبقاً (من «السلة»): لا يُعاد رفع الملف
export async function reviewStored(d, f, preset = {}) {
  const [P, F] = await Promise.all([q(sb.from('projects').select('id,name,stage,facility,facility_id,contractor,contract_base,contract_extra,start_date,end_date,engineer_id,handover_initial_date,handover_final_date').eq('archived', false).order('name')),
    q(sb.from('facilities').select('id,name').eq('active', true).order('sort').order('name'))]);
  let preview = ''; if (/^image\//.test(f.mime || '')) { const { data } = await sb.storage.from('project-files').createSignedUrl(f.path, 3600); preview = data?.signedUrl || ''; }
  return review(d, { file: { name: f.name || 'مستند' }, path: f.path, size: f.size, type: f.mime, preview, P, F, preset, noNav: true });
}
async function review(d, X) {
  const { P, F } = X;
  const dates = { doc_date: normDate(d.doc_date), start_date: normDate(d.start_date), end_date: normDate(d.end_date), handover_date: normDate(d.handover_date), expiry_date: normDate(d.expiry_date) };
  if (!dates.end_date && dates.start_date && d.duration_days) dates.end_date = addDays(dates.start_date, d.duration_days);
  const facGuess = (() => { const t = norm(d.facility || d.project_text); if (!t) return ''; const f = F.find(x => t.includes(norm(x.name))) || F.find(x => norm(x.name).includes(t)); return f ? f.id : ''; })();
  let pid = X.preset.project_id || d.project_id || (['site_handover', 'contract'].includes(d.category) ? '_new' : '');
  const hijri = ['doc_date', 'start_date', 'end_date', 'handover_date', 'expiry_date'].some(k => /[Hه]$/i.test(String(d[k] || '')));
  const proj = () => P.find(p => p.id === pid);
  const effects = () => { // ما سيتغير في المشروع بعد التأكيد
    const p = proj(), c = $("#scForm #scCat")?.value || d.category, out = []; if (!p && pid !== '_new') return out;
    const v = k => $(`#scForm [name=${k}]`)?.value || '';
    if (c === 'initial_handover') { out.push(['handover_initial_date', `تاريخ الاستلام الابتدائي ← ${v('handover_date') || v('doc_date') || '—'} (ويُحسب الضمان منه)`, true]); if (p && before(p.stage, 'handover')) out.push(['stage:handover', 'المرحلة ← استلام ابتدائي', true]); }
    if (c === 'final_handover') { out.push(['handover_final_date', `تاريخ الاستلام النهائي ← ${v('handover_date') || v('doc_date') || '—'}`, true]); if (p && before(p.stage, 'closed')) out.push(['stage:closed', 'المرحلة ← مقفل', false]); }
    if (c === 'site_handover' && p) { out.push(['start_date', `تاريخ المباشرة ← ${v('start_date') || v('doc_date') || '—'}`, !p.start_date || p.start_date !== (v('start_date') || v('doc_date'))]); if (v('end_date')) out.push(['end_date', `تاريخ الانتهاء التعاقدي ← ${v('end_date')}`, !p.end_date]); if (before(p.stage, 'execution')) out.push(['stage:execution', 'المرحلة ← تنفيذ', true]); }
    if (c === 'contract' && p) { if (v('contractor')) out.push(['contractor', `المقاول ← ${v('contractor')}`, !p.contractor]); if (v('amount')) out.push(['contract_base', `قيمة العقد الأصلية ← ${v('amount')} ر.س`, !Number(p.contract_base)]); if (v('start_date')) out.push(['start_date', `المباشرة ← ${v('start_date')}`, !p.start_date]); if (v('end_date')) out.push(['end_date', `الانتهاء التعاقدي ← ${v('end_date')}`, !p.end_date]); }
    if (c === 'extension' && p && v('days') && p.end_date) out.push(['end_date_ext', `تاريخ الانتهاء ${p.end_date} ← ${addDays(p.end_date, v('days'))} (+${v('days')} يوم)`, false]);
    return out;
  };
  const remarks = (d.remarks || []).filter(Boolean);
  const html = `<form id="scForm" class="sc-rev">
    <div class="sc-side">${X.preview ? `<a href="${X.preview}" target="_blank" rel="noopener"><img src="${X.preview}" alt="المستند"></a>` : `<div class="sc-pdf">${ico('file')}<b>${esc(X.file.name)}</b></div>`}
      ${d.summary ? `<p class="sc-sum">${esc(d.summary)}</p>` : ''}${(d.unclear || []).length ? `<div class="alert warn small">${ico('alert')} غير واضح في القراءة: ${esc(d.unclear.join('، '))}</div>` : ''}
      ${hijri ? '<p class="muted small">حُوّلت التواريخ الهجرية إلى الميلادية (أم القرى) — راجعها.</p>' : ''}</div>
    <div class="sc-main pgrid">
      ${field('المشروع *', `<select name="project_id" id="scP"><option value="">— اختر —</option><option value="_new" ${pid === '_new' ? 'selected' : ''}>＋ مشروع جديد من هذا المستند</option>${P.map(p => `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>${d.project_text ? `<small class="muted">في المستند: «${esc(d.project_text)}»${d.match && d.match !== 'none' && pid && pid !== '_new' ? ` · المطابقة ${({ high: 'عالية', medium: 'متوسطة', low: 'ضعيفة' })[d.match] || ''}` : ''}</small>` : ''}`, 'wide')}
      <div class="sc-new wide pgrid" id="scNew" ${pid === '_new' ? '' : 'hidden'}>
        ${field('اسم المشروع *', inp('n_name', d.project_text || ''), 'wide')}
        ${field('المنشأة', sel('n_facility_id', [['', '— غير محددة —'], ...F.map(f => [f.id, f.name])], facGuess))}
        ${field('نوع المشروع', sel('n_type', PROJECT_TYPES, PROJECT_TYPES.find(t => (d.project_text || d.title || '').includes(t.split(' ')[0])) || (/إنشاء|بناء/.test(d.project_text || '') ? PROJECT_TYPES[0] : PROJECT_TYPES[1])))}
        ${field('الفئة', sel('n_category', ['حكومي', 'شراء مباشر', 'شراكة مجتمعية'], 'حكومي'))}
        ${field('المرحلة', sel('n_stage', [['execution', 'تنفيذ'], ['award', 'ترسية'], ['handover', 'استلام ابتدائي']], d.category === 'initial_handover' ? 'handover' : d.category === 'contract' && !dates.start_date ? 'award' : 'execution'))}
      </div>
      ${field('نوع المستند', sel('category', Object.entries(CAT), d.category || 'other', 'id="scCat"'))}
      ${field('العنوان *', inp('title', d.title || ''), 'wide')}
      ${field('رقم المستند', inp('doc_no', d.doc_no || '', 'dir="ltr"'))}
      ${field('تاريخ المستند', inp('doc_date', dates.doc_date, 'type="date"'))}
      ${field('الجهة', inp('party', d.party || ''))}
      ${field('المقاول', inp('contractor', d.contractor || ''))}
      ${field('المبلغ (ر.س)', money_inp('amount', d.amount ?? ''))}
      ${field('الأيام', inp('days', d.days ?? d.duration_days ?? '', 'type="number" min="0"'))}
      ${field('تاريخ المباشرة', inp('start_date', dates.start_date, 'type="date"'))}
      ${field('تاريخ الانتهاء التعاقدي', inp('end_date', dates.end_date, 'type="date"'))}
      ${field('تاريخ الاستلام', inp('handover_date', dates.handover_date, 'type="date"'))}
      ${field('انتهاء الضمان/التأمين', inp('expiry_date', dates.expiry_date, 'type="date"'))}
      ${field('ملاحظات المستند', `<textarea name="notes" rows="2">${esc([(d.committee || []).length ? 'اللجنة/الموقعون: ' + d.committee.join('، ') : ''].filter(Boolean).join('\n'))}</textarea>`, 'wide')}
      ${field('ملاحظات المحضر — تُضاف بنوداً في قائمة الإغلاق (سطر لكل ملاحظة)', `<textarea name="remarks" rows="${Math.min(8, Math.max(2, remarks.length + 1))}">${esc(remarks.join('\n'))}</textarea>`, 'wide sc-rem')}
      <div class="wide sc-eff" id="scEff"></div>
      <div class="btnrow end wide"><span class="muted small">${X.usage?.cost ? `تكلفة القراءة ${X.usage.cost}$` : ''}</span><span class="sp"></span><button type="button" class="btn" data-x>إلغاء</button><button class="btn primary">${ico('check')} تأكيد وحفظ</button></div>
    </div></form>`;
  return modal(html, { title: 'راجع ما قُرئ من المستند', wide: true, onOpen: (w, close) => {
    const f = $('#scForm', w);
    const drawEff = () => {
      const c = $('#scCat', w).value; $('.sc-rem', w).hidden = !['initial_handover', 'final_handover', 'site_handover', 'minutes'].includes(c);
      const E = effects(); const isNew = pid === '_new';
      $('#scEff', w).innerHTML = isNew ? `<div class="sc-effh">${ico('sparkle')} عند التأكيد</div><label class="sc-e"><input type="checkbox" checked disabled> إنشاء المشروع بمدير المشروع: أنت، ثم إرفاق المستند في مستنداته</label>`
        : E.length ? `<div class="sc-effh">${ico('sparkle')} يُحدَّث في المشروع عند التأكيد</div>${E.map(([k, t, on]) => `<label class="sc-e"><input type="checkbox" data-eff="${k}" ${on ? 'checked' : ''}> ${esc(t)}</label>`).join('')}` : '';
    };
    $('#scP', w).onchange = e => { pid = e.target.value; $('#scNew', w).hidden = pid !== '_new'; drawEff(); };
    $$('input,select', f).forEach(i => i.addEventListener('change', drawEff)); drawEff();
    f.onsubmit = async e => {
      e.preventDefault(); const v = formData(f), btn = $('button.primary', f);
      if (!pid) return toast('اختر المشروع أو «مشروع جديد»', 'bad'); if (!v.title.trim()) return toast('اكتب عنوان المستند', 'bad');
      const effOn = new Set($$('[data-eff]', w).filter(x => x.checked).map(x => x.dataset.eff));
      btn.disabled = true;
      try {
        let p = proj(), id = p?.id;
        if (pid === '_new') {
          if (!v.n_name.trim()) { btn.disabled = false; return toast('اكتب اسم المشروع', 'bad'); }
          const fid = v.n_facility_id ? +v.n_facility_id : null, amt = v.amount !== '' ? Number(v.amount) : null;
          const row = { name: v.n_name.trim(), type: v.n_type, category: v.n_category, stage: v.n_stage, facility_id: fid, facility: fid ? F.find(x => x.id === fid)?.name : '', contractor: v.contractor.trim(),
            contract_base: ['contract', 'site_handover'].includes(v.category) ? amt : null, contract_value: ['contract', 'site_handover'].includes(v.category) ? amt : null,
            start_date: v.start_date || (v.category === 'site_handover' ? v.doc_date || null : null), end_date: v.end_date || null,
            handover_initial_date: v.n_stage === 'handover' ? (v.handover_date || v.doc_date || null) : null,
            engineer_id: session.user.id, engineer_name: session.profile?.full_name || '', created_by: session.user.id };
          const r = await q(sb.from('projects').insert(row).select('id').single()); id = r.id;
          await sb.from('project_stage_log').insert({ project_id: id, from_stage: null, to_stage: v.n_stage, note: 'إنشاء المشروع من مستند: ' + v.title.trim(), by_user: session.user.id });
        }
        let up; if (X.path) up = { path: X.path, file_name: X.file.name, file_size: X.size || null };
        else { const { uploadOne } = await import('./docs.js'); up = await uploadOne(new File([X.blob], X.file.name.replace(/\.[^.]+$/, '') + (X.type === 'application/pdf' ? '.pdf' : '.jpg'), { type: X.type }), `${id}/docs`); }
        const amt = v.amount !== '' ? Number(v.amount) : null;
        const doc = await q(sb.from('documents').insert({ project_id: id, category: v.category, title: v.title.trim(), doc_no: v.doc_no.trim(), doc_date: v.doc_date || null, party: v.party.trim(),
          expiry_date: ['bank_guarantee', 'insurance'].includes(v.category) ? v.expiry_date || null : null, amount: amt, days: v.days !== '' ? Number(v.days) : null, notes: v.notes.trim(), ...up, created_by: session.user.id }).select('id').single());
        // تحديث المشروع حسب ما اختاره المستخدم
        const upd = {}; let stage = null; const hd = v.handover_date || v.doc_date || null;
        if (pid !== '_new') {
          if (effOn.has('handover_initial_date') && hd) upd.handover_initial_date = hd;
          if (effOn.has('handover_final_date') && hd) upd.handover_final_date = hd;
          if (effOn.has('start_date')) upd.start_date = v.start_date || v.doc_date || null;
          if (effOn.has('end_date') && v.end_date) upd.end_date = v.end_date;
          if (effOn.has('end_date_ext') && p.end_date && v.days) upd.end_date = addDays(p.end_date, v.days);
          if (effOn.has('contractor')) upd.contractor = v.contractor.trim();
          if (effOn.has('contract_base') && amt) { upd.contract_base = amt; upd.contract_value = amt + Number(p.contract_extra || 0); }
          ['handover', 'closed', 'execution'].forEach(s => { if (effOn.has('stage:' + s)) { upd.stage = s; stage = s; } });
          if (Object.keys(upd).length) await q(sb.from('projects').update(upd).eq('id', id));
          if (stage) await sb.from('project_stage_log').insert({ project_id: id, from_stage: p.stage, to_stage: stage, note: 'من مستند: ' + v.title.trim(), by_user: session.user.id });
        }
        const rem = String(v.remarks || '').split('\n').map(s => s.replace(/^[\s\-•*\d.)]+/, '').trim()).filter(Boolean);
        if (rem.length && ['initial_handover', 'final_handover', 'site_handover', 'minutes'].includes(v.category)) {
          const ex = await q(sb.from('closeout_items').select('sort').eq('project_id', id).order('sort', { ascending: false }).limit(1)).catch(() => []);
          const s0 = Number(ex[0]?.sort || 0); await q(sb.from('closeout_items').insert(rem.map((label, i) => ({ project_id: id, sort: s0 + i + 1, label: `[ملاحظة ${CAT[v.category]}] ${label}`.slice(0, 300) }))));
        }
        await sb.from('project_updates').insert({ project_id: id, kind: 'note', body: `أُضيف مستند: ${CAT[v.category]} — ${v.title.trim()}${v.doc_no ? ' رقم ' + v.doc_no.trim() : ''}${Object.keys(upd).length ? ' (وحُدّثت بيانات المشروع منه)' : ''}${rem.length ? ` · ${rem.length} ملاحظة أُضيفت لقائمة الإغلاق` : ''}`, happened_on: today(), created_by: session.user.id });
        toast(pid === '_new' ? 'أُنشئ المشروع وأُرفق المستند' : 'حُفظ المستند وحُدّث المشروع');
        if (X.noNav) return close({ project_id: id, document_id: doc.id }); close(id); location.hash = `#/project/${id}/${rem.length && v.category.includes('handover') && v.category !== 'site_handover' ? 'closeout' : 'docs'}`;
      } catch (er) { btn.disabled = false; err(er); }
    };
  } });
}

// ---------- مطابقة المنشآت للمشاريع الناقصة
export async function facMatch(done) {
  let closeWait; const wait = modal(`<div class="sc-wait"><div class="ak-typing"><i></i><i></i><i></i><span>يطابق المشاريع بمنشآتها…</span></div></div>`, { title: 'اقتراح المنشآت', onOpen: (w, c) => { closeWait = c; } });
  let res, F; try { [res, F] = await Promise.all([call({ mode: 'facmatch' }), q(sb.from('facilities').select('id,name').eq('active', true).order('sort').order('name'))]); } catch (e) { closeWait(); await wait; return err(e); }
  closeWait(); await wait;
  const M = res.matches || []; if (!M.length) return toast('لا مشاريع بلا منشأة');
  await modal(`<p class="muted small m0">راجع المقترح لكل مشروع وعدّله إن لزم، ثم «اعتماد المحدد».</p><div class="fm-list">${M.map((m, i) => `<div class="fm-row"><label class="fm-ck"><input type="checkbox" data-i="${i}" ${m.facility_id || m.multi ? 'checked' : ''}></label>
      <div class="fm-n"><b>${esc(m.name)}</b>${m.facility_text ? `<small class="muted">نصاً: ${esc(m.facility_text)}</small>` : ''}<small class="muted">${esc(m.reason || '')}</small></div>
      <select data-f="${i}"><option value="">— لم يتضح —</option><option value="multi" ${m.multi ? 'selected' : ''}>عدة منشآت / جميع المرافق</option>${F.map(f => `<option value="${f.id}" ${f.id === m.facility_id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>`).join('')}</div>
    <div class="btnrow end mt10"><span class="muted small">${res.usage?.cost ? `التكلفة ${res.usage.cost}$` : ''}</span><span class="sp"></span><button type="button" class="btn" data-x>إلغاء</button><button type="button" class="btn primary" id="fmOk">${ico('check')} اعتماد المحدد</button></div>`,
    { title: `اقتراح المنشآت (${M.length} مشروعاً)`, wide: true, onOpen: (w, close) => {
      $$('[data-f]', w).forEach(s => s.onchange = () => { $(`[data-i="${s.dataset.f}"]`, w).checked = !!s.value; });
      $('#fmOk', w).onclick = async e => { e.target.disabled = true; let n = 0;
        try { for (const c of $$('[data-i]', w).filter(x => x.checked)) { const m = M[+c.dataset.i], v = $(`[data-f="${c.dataset.i}"]`, w).value; if (!v) continue;
            const upd = v === 'multi' ? { facility_id: null, facility: /جميع|عدة|مواقع/.test(m.facility_text) ? m.facility_text : 'عدة منشآت' } : { facility_id: +v, facility: F.find(f => f.id === +v)?.name };
            await q(sb.from('projects').update(upd).eq('id', m.project_id)); n++; }
          toast(`رُبط ${n} مشروعاً بمنشآتها`); close(); done && done(); } catch (er) { e.target.disabled = false; err(er); } };
    } });
}
