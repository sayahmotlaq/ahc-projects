// ===== المتابعة — رفع ملف التحديث الشهري (Excel «Hospital Systems Dashboard») ومراجعة الفروقات قبل الاعتماد =====
import { sb, q, session, role } from './api.js';
import { $, $$, esc, toast, err, modal } from './ui.js';
import { loadExcelJS } from './excel.js';

const SYS = { 'chillers and main hvac system': 'HVAC', 'boilers & heaters': 'BOIL', 'morgue': 'MORG', 'medical gas system': 'MGAS', 'diesel emergency power generators': 'GEN', 'electrical ups': 'UPS',
  'power system ( transformer , switch gears , etc. )': 'PWR', 'power system (transformer, switch gears, etc.)': 'PWR', 'nurse call system': 'NCS', 'telephone system': 'TEL', 'cctv': 'CCTV', 'fire fighting system': 'FFS', 'fire alarm system': 'FAS',
  'operating room': 'OR', 'main radiology medical devices': 'RAD', 'emergency department': 'ER', 'icu rooms': 'ICU', 'cbahi compliance': 'CBAHI', 'civil defense compliance': 'CD', 'ada compliance': 'ADA',
  'water system': 'WATR', 'water & drainage': 'WATR', 'elevators': 'LIFT', 'lifts': 'LIFT' };
const HOSP = { 'king fahad hospital': 'مستشفى الملك فهد', 'kidney center': 'مركز الكلى', 'cardiac center': 'مركز الأمير سلطان لمعالجة أمراض وجراحة القلب', 'ibn jalawi hospital': 'مستشفى سعود بن جلوي',
  'oyuon hospital': 'مستشفى العيون', 'al omran hospital': 'مستشفى العمران', 'al jafar hospital': 'مستشفى الجفر العام', 'mental hospital': 'مستشفى الصحة النفسية', 'ent hospital': 'مستشفى الجبر للعيون والانف والاذن والحنجرة',
  'blood disorder center': 'مركز أمراض الدم الوراثية', 'al afaleq hospital': 'مستشفى الشيخ حسن (العفالق)', 'maternity hospital': 'مستشفى الولادة', 'king faisal hospital': 'مستشفى الملك فيصل',
  'health centers': 'المراكز الصحية', 'health centres': 'المراكز الصحية', 'phc': 'المراكز الصحية', 'phcs': 'المراكز الصحية', 'primary health care centers': 'المراكز الصحية', 'primary health centers': 'المراكز الصحية', 'primary healthcare centers': 'المراكز الصحية', 'المراكز الصحية': 'المراكز الصحية' };
const STM = { 'running good': 'good', 'good': 'good', 'running - attention': 'attention', 'attention': 'attention', 'partial down': 'partial', 'partially down': 'partial', 'partial': 'partial', 'down': 'down', 'n/a': 'na', 'na': 'na' };
const MON = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
const MAR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const RANK = { down: 4, partial: 3, attention: 2, good: 1, na: 0 };
const key = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const cv = v => v == null ? '' : v instanceof Date ? v : typeof v === 'object' ? (v.result ?? (v.richText ? v.richText.map(x => x.text).join('') : v.text ?? '')) : v;
const monthOf = m => { const n = MON[key(m)]; if (!n) return null; const now = new Date(); const y = n > now.getMonth() + 1 ? now.getFullYear() - 1 : now.getFullYear(); return `${y}-${String(n).padStart(2, '0')}-01`; };
const dateOf = v => { v = cv(v); if (!v) return null; if (v instanceof Date) return v.toISOString().slice(0, 10); if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + v * 864e5).toISOString().slice(0, 10); const m = String(v).match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
const mAr = p => p ? `${MAR[+p.slice(5, 7) - 1]} ${p.slice(0, 4)}` : '—';

// قراءة الملف: ورقة NotesData إن وُجدت، وإلا أوراق المنشآت
async function parse(file) {
  await loadExcelJS(); const wb = new window.ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
  const out = [], nd = wb.worksheets.find(w => key(w.name) === 'notesdata');
  if (nd) {
    const hdr = {}; nd.getRow(1).eachCell((c, i) => hdr[key(cv(c.value))] = i);
    const g = (r, k) => hdr[k] ? cv(r.getCell(hdr[k]).value) : '';
    nd.eachRow((r, i) => { if (i === 1) return; const h = String(g(r, 'hospital') || '').trim(), s = String(g(r, 'system') || '').trim(); if (!h || !s) return;
      out.push({ h, s, st: g(r, 'status'), m: g(r, 'last checked'), note: String(g(r, 'note') || '').trim(), act: String(g(r, 'required action') || '').trim(), tgt: dateOf(r.getCell(hdr['target date'] || 99).value), who: String(g(r, 'person in charge') || '').trim() }); });
  } else {
    wb.worksheets.filter(w => /hospital|cent(er|re)|phc/i.test(w.name)).forEach(w => w.eachRow((r, i) => { if (i < 8) return; const s = String(cv(r.getCell(3).value) || '').trim(); if (!s || /system name/i.test(s)) return;
      out.push({ h: w.name, s, st: cv(r.getCell(4).value), m: cv(r.getCell(6).value), note: String(cv(r.getCell(7).value) || '').trim(), act: String(cv(r.getCell(17).value) || '').trim(), tgt: dateOf(r.getCell(18).value), who: String(cv(r.getCell(19).value) || '').trim() }); }));
  }
  return out.map(x => ({ ...x, code: SYS[key(x.s)] || null, status: STM[key(x.st)] || null, period: monthOf(x.m) })).filter(x => x.status);
}

export async function importExcel(X) {
  const { D, stLabel, suggestProc, lastStep, reload } = X;
  const pick = document.createElement('input'); pick.type = 'file'; pick.accept = '.xlsx';
  const file = await new Promise(res => { pick.onchange = () => res(pick.files[0]); pick.click(); }); if (!file) return;
  toast('جارٍ قراءة الملف…');
  let rows; try { rows = await parse(file); } catch (e) { return err('تعذّرت قراءة الملف: ' + (e.message || e)); }
  if (!rows.length) return err('لم أجد في الملف حالات أنظمة بالصيغة المعتادة (ورقة NotesData أو أوراق المنشآت)');
  const unknownSys = [...new Set(rows.filter(r => !r.code).map(r => r.s))];
  const myF = (session.profile?.fac_ids || []).map(Number), fac = role() === 'facility' && myF.length;
  const byName = n => D.fac.find(f => f.name === n);
  const groups = {}; rows.filter(r => r.code && D.S[r.code]).forEach(r => (groups[r.h] ||= []).push(r));
  const plan = Object.entries(groups).map(([h, L]) => {
    const f = byName(HOSP[key(h)]) || D.fac.find(x => key(x.name) === key(h)) || null;
    const period = L.map(r => r.period).filter(Boolean).sort().pop() || null;
    return { h, L, f, period };
  });
  const build = p => { if (!p.f) return null; const cur = D.L[p.f.id] || {}, lastR = D.rounds.filter(r => r.facility_id === p.f.id).map(r => r.period).sort().pop();
    const ch = p.L.map(r => ({ r, s: D.S[r.code], a: cur[r.code]?.status, b: r.status })).filter(x => x.a !== x.b);
    const open = D.obs.filter(o => o.facility_id === p.f.id && o.status !== 'closed');
    const newObs = p.L.filter(r => !['good', 'na'].includes(r.status) && r.note && !open.some(o => o.system_code === r.code));
    const bareObs = p.L.filter(r => !['good', 'na'].includes(r.status) && !r.note && !open.some(o => o.system_code === r.code));
    const follow = p.L.filter(r => !['good', 'na'].includes(r.status) && r.note).map(r => ({ r, o: open.find(o => o.system_code === r.code) })).filter(x => x.o && !(x.o.last_action || '').includes(x.r.note));
    const close = open.filter(o => p.L.some(r => r.code === o.system_code && r.status === 'good'));
    const newer = p.period && (!lastR || p.period > lastR);
    return { ch, newObs, bareObs, follow, close, lastR, newer, mine: !fac || myF.includes(p.f.id) };
  };
  const draw = w => {
    $('#imL', w).innerHTML = plan.map((p, i) => { const b = p.b = build(p);
      const head = `<div class="im-h"><label class="chk"><input type="checkbox" data-inc="${i}" ${p.f && b?.mine && (b.newer || b.ch.length) ? 'checked' : ''} ${!p.f || !b?.mine ? 'disabled' : ''}></label><div><b>${esc(p.f?.name || p.h)}</b><small>${esc(p.h)} · ${p.L.length} بنداً${p.period ? ` · آخر فحص في الملف: ${mAr(p.period)}` : ''}${b?.lastR ? ` · في المنصة: ${mAr(b.lastR)}` : ''}</small></div>
        ${!p.f ? `<select data-map="${i}"><option value="">— حدّد المنشأة —</option>${D.fac.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select>` : !b.mine ? '<span class="badge off">ليست من منشآتك</span>' : b.newer ? `<span class="badge info">جولة ${mAr(p.period)}</span>` : b.ch.length ? '<span class="badge ovr">تعديل على الجولة الحالية</span>' : '<span class="badge off">لا جديد</span>'}</div>`;
      if (!b) return `<div class="im-f off">${head}</div>`;
      return `<div class="im-f">${head}<div class="im-b">
        ${b.ch.length ? `<div class="im-ch">${b.ch.map(x => `<span class="${!x.a ? '' : RANK[x.b] < RANK[x.a] ? 'up' : 'dn'}">${!x.a ? '＋' : RANK[x.b] < RANK[x.a] ? '↑' : '↓'} ${esc(x.s.name)}: ${x.a ? esc(stLabel(x.a, x.s)) + ' ← ' : ''}<b>${esc(stLabel(x.b, x.s))}</b></span>`).join('')}</div>` : '<p class="muted small m0">لا تغيّر في الحالات.</p>'}
        ${b.newObs.length ? `<div class="im-a"><b>ملاحظات جديدة (${b.newObs.length})</b>${b.newObs.map(r => `<span>${esc(D.S[r.code].name)}: ${esc(r.note)}${r.act ? ` — الإجراء: ${esc(r.act)}` : ''}${r.tgt ? ` — الموعد ${r.tgt}` : ''}</span>`).join('')}</div>` : ''}
        ${b.follow.length ? `<div class="im-a"><b>متابعة على ملاحظات قائمة (${b.follow.length})</b>${b.follow.map(x => `<span>#${x.o.id} ${esc(D.S[x.r.code].name)}: ${esc(x.r.note)}</span>`).join('')}</div>` : ''}
        ${b.close.length ? `<div class="im-a ok"><b>تُغلق لأن النظام صار سليماً (${b.close.length})</b>${b.close.map(o => `<span>#${o.id} ${esc(o.title)}</span>`).join('')}</div>` : ''}
        ${b.bareObs.length ? `<div class="im-a warn"><b>غير سليم بلا وصف في الملف (${b.bareObs.length})</b><span>${b.bareObs.map(r => esc(D.S[r.code].name)).join('، ')}</span></div>` : ''}</div></div>`; }).join('');
    $$('[data-map]', w).forEach(s => s.onchange = () => { const p = plan[+s.dataset.map]; p.f = D.F[+s.value] || null; draw(w); });
    $$('[data-inc]', w).forEach(c => c.onchange = () => draw2(w)); draw2(w);
  };
  const nF = n => n === 1 ? 'لمنشأة واحدة' : n === 2 ? 'لمنشأتين' : n < 11 ? `لـ${n} منشآت` : `لـ${n} منشأة`;
  const draw2 = w => { const n = $$('[data-inc]:checked', w).length; $('#imGo', w).textContent = n ? `اعتماد التحديث ${nF(n)}` : 'اختر منشأة واحدة على الأقل'; $('#imGo', w).disabled = !n; };
  // ما فيه جديد أولاً، ثم غير المطابَقة، ثم «لا جديد»
  const wt = p => { if (!p.f) return 1; const b = build(p); return b.mine && (b.newer || b.ch.length) ? 0 : 2; };
  plan.sort((a, b) => wt(a) - wt(b));
  await modal(`<p class="muted small m0">${esc(file.name)} — راجع ما سيتغير لكل منشأة ثم اعتمد. الجولة تُسجَّل بشهر آخر فحص في الملف، وتاريخ كل فحص كما ورد.${fac ? ' تظهر منشآتك فقط للاعتماد.' : ''}</p>
    ${unknownSys.length ? `<p class="alert warn small">بنود في الملف لا تقابل أنظمة المنصة وستُتجاهل: ${unknownSys.map(esc).join('، ')}</p>` : ''}
    <div class="im-opt"><label class="chk"><input type="checkbox" id="oNew" checked> إنشاء ملاحظات للحالات غير السليمة الموصوفة في الملف</label><label class="chk"><input type="checkbox" id="oFol" checked> تسجيل وصف الملف متابعةً على الملاحظات القائمة</label><label class="chk"><input type="checkbox" id="oCls" checked> إغلاق الملاحظات المفتوحة لأنظمة صارت سليمة</label><label class="chk"><input type="checkbox" id="oBare"> إنشاء ملاحظات للحالات غير السليمة بلا وصف أيضاً</label></div>
    <div id="imL" class="im-l"></div>
    <div class="btnrow end"><button class="btn" data-x>إلغاء</button><button class="btn primary" id="imGo">اعتماد</button></div>`,
  { title: 'رفع ملف التحديث الشهري', wide: true, onOpen: (w, close) => { draw(w);
    $('#imGo', w).onclick = async () => { const btn = $('#imGo', w); btn.disabled = true; const opt = { n: $('#oNew', w).checked, f: $('#oFol', w).checked, c: $('#oCls', w).checked, bare: $('#oBare', w).checked };
      const sel = $$('[data-inc]:checked', w).map(c => plan[+c.dataset.inc]); let nR = 0, nO = 0, nF = 0, nC = 0;
      try { for (const p of sel) { const b = p.b, period = p.period || new Date().toISOString().slice(0, 7) + '-01', mo = mAr(period);
          btn.textContent = `جارٍ اعتماد ${p.f.name}…`;
          const r = await q(sb.from('fm_rounds').upsert({ facility_id: p.f.id, period, track: 'SYS', status: 'submitted', submitted_at: new Date().toISOString(), by_user: session.user.id, note: 'من ملف التحديث الشهري: ' + file.name }, { onConflict: 'facility_id,period,track' }).select('id').single()); nR++;
          await q(sb.from('fm_checks').upsert(p.L.map(x => ({ round_id: r.id, system_code: x.code, status: x.status, note: x.note, checked_on: x.period || null })), { onConflict: 'round_id,system_code' }));
          const mk = x => { const s = D.S[x.code]; return { facility_id: p.f.id, system_code: x.code, track: 'SYS', title: `${s.name}: ${stLabel(x.status, s)}`, details: [x.note && `الوصف في الملف: ${x.note}`, x.act && `الإجراء المطلوب: ${x.act}`].filter(Boolean).join('\n'), severity: x.status, proc: suggestProc(s, x.status), step: 1, owner: s.owner, assignee_name: x.who || '', due_date: x.tgt || new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10), source: 'import', round_id: r.id, created_by: session.user.id, last_action: `سُجّلت من ملف التحديث الشهري (${mo}).` }; };
          const ins = [...(opt.n ? b.newObs : []), ...(opt.bare ? b.bareObs : [])]; if (ins.length) { await q(sb.from('fm_obs').insert(ins.map(mk))); nO += ins.length; }
          if (opt.f) for (const x of b.follow) { await q(sb.from('fm_obs').update({ last_action: `تحديث ${mo}: ${x.r.note}${x.r.act ? ` — الإجراء: ${x.r.act}` : ''}`, ...(x.r.tgt && !x.o.due_date ? { due_date: x.r.tgt } : {}), ...(x.r.who && !x.o.assignee_name && !x.o.assignee_id ? { assignee_name: x.r.who } : {}) }).eq('id', x.o.id)); nF++; }
          if (opt.c) for (const o of b.close) { const a = `حسب ملف التحديث الشهري (${mo}): النظام يعمل جيداً — أُغلقت.`; await q(sb.from('fm_obs').update({ status: 'closed', last_action: a, close_note: a, step: lastStep(o) }).eq('id', o.id)); nC++; }
        }
        toast(`اعتُمد: ${nR} جولة${nO ? ` · ${nO} ملاحظة جديدة` : ''}${nF ? ` · ${nF} متابعة` : ''}${nC ? ` · أُغلقت ${nC}` : ''}`); close(); await reload();
      } catch (e) { err(e); btn.disabled = false; btn.textContent = 'إعادة المحاولة'; } };
  } });
}
