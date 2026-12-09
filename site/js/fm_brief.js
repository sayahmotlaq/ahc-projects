// ===== المتابعة — «الملخص التنفيذي» للجهة التنفيذية: الحكم في جملة، قائمة القرار، خريطة المخاطر المختصرة، الاتجاه الشهري، وحداثة البيانات =====
import { $, $$, esc, ico, modal, dateAr } from './ui.js';

// مجموعات العرض التنفيذي للأنظمة الحرجة (أبسط من 21 عموداً)
const EXG = [
  ['pwr', 'الطاقة والكهرباء', 'bolt', ['GEN', 'UPS', 'PWR'], 'الطاقة'],
  ['mgas', 'الغازات الطبية', 'steth', ['MGAS'], 'الغازات'],
  ['mech', 'التكييف والميكانيكا', 'wrench', ['HVAC', 'BOIL', 'WATR', 'LIFT', 'MORG'], 'الميكانيكا'],
  ['fire', 'الحريق', 'flame', ['FFS', 'FAS'], 'الحريق'],
  ['low', 'التيار الخفيف', 'monitor', ['NCS', 'TEL', 'CCTV'], 'التيار'],
  ['area', 'المناطق الحرجة', 'hospital', ['OR', 'ER', 'ICU', 'RAD'], 'الحرجة'],
  ['cmp', 'الامتثال', 'shieldok', ['CBAHI', 'CD', 'ADA'], 'الامتثال']];
const RANK = { down: 4, partial: 3, attention: 2, good: 1, na: 0 };
const W = { down: 10, partial: 6, attention: 2 };
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const mShort = p => MONTHS[+p.slice(5, 7) - 1];
const monthsAgo = p => { const n = new Date(); return (n.getFullYear() - +p.slice(0, 4)) * 12 + (n.getMonth() + 1 - +p.slice(5, 7)); };
// العدد مع المعدود بالعربية: 1 حالة واحدة، 2 حالتان، 3–10 حالات، 11+ حالة
const nAr = (n, one, two, few) => n === 1 ? `${one} واحدة` : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${one}`;
const daysAgo = d => d ? Math.floor((Date.now() - new Date(d)) / 864e5) : null;

export function viewBrief(t, X) {
  const { D, ST, late, cellDetail, obsDetail, uchip, pname, stLabel } = X;
  const sys = D.sys, codes = new Set(sys.map(s => s.code));
  const groups = EXG.map(g => [...g.slice(0, 3), g[3].filter(c => codes.has(c)), g[4]]).filter(g => g[3].length);
  const other = sys.filter(s => !groups.some(g => g[3].includes(s.code)));
  if (other.length) groups.push(['etc', 'أخرى', 'dash', other.map(s => s.code), 'أخرى']);
  // ---------- التاريخ: حالة كل منشأة في نهاية كل شهر (آخر فحص حتى ذلك الشهر)
  const RB = {}; D.rounds.forEach(r => RB[r.id] = r);
  const byFac = {}; (D.hist || []).forEach(c => { const r = RB[c.round_id]; if (!r || !codes.has(c.system_code)) return; (byFac[r.facility_id] ||= []).push({ p: r.period, c: c.system_code, s: c.status }); });
  const periods = [...new Set(D.rounds.map(r => r.period))].sort().slice(-6);
  const stateAsOf = (fid, p) => { const m = {}; (byFac[fid] || []).filter(x => x.p <= p).sort((a, b) => a.p.localeCompare(b.p)).forEach(x => m[x.c] = x.s); return m; };
  const readyOf = m => { let g = 0, b = 0; Object.values(m).forEach(s => { if (s === 'na') return; b++; if (s === 'good') g++; }); return { g, b, r: b ? Math.round(g / b * 100) : null }; };
  const facs = D.fac.filter(f => sys.some(s => D.L[f.id]?.[s.code]));
  const noData = D.fac.filter(f => !facs.includes(f));
  const trend = periods.map(p => { let g = 0, b = 0; facs.forEach(f => { const x = readyOf(stateAsOf(f.id, p)); g += x.g; b += x.b; }); return { p, r: b ? Math.round(g / b * 1000) / 10 : null }; }).filter(x => x.r !== null);
  // ---------- لكل منشأة: الجاهزية والمخاطر والحداثة وما تغيّر في آخر تحديث
  const openObs = D.obs.filter(o => o.status !== 'closed');
  const rows = facs.map(f => {
    const L = D.L[f.id] || {}, rs = D.rounds.filter(r => r.facility_id === f.id).sort((a, b) => b.period.localeCompare(a.period));
    const last = rs[0]?.period, prevState = last ? stateAsOf(f.id, rs[1]?.period || '0000') : {};
    const cur = {}; sys.forEach(s => { if (L[s.code]) cur[s.code] = L[s.code].status; });
    const rd = readyOf(cur), pr = rs[1] ? readyOf(prevState) : null;
    const better = [], worse = [];
    if (rs[1]) sys.forEach(s => { const a = prevState[s.code], b = cur[s.code]; if (!a || !b || a === 'na' || b === 'na' || a === b) return; (RANK[b] < RANK[a] ? better : worse).push(s); });
    const fo = openObs.filter(o => o.facility_id === f.id);
    let risk = 0; sys.forEach(s => { const st = cur[s.code]; if (W[st]) risk += W[st] * (s.critical ? 2 : 1); }); risk += fo.filter(late).length * 3; if (f.kind === 'hospital') risk = Math.round(risk * 1.3);
    const ma = last ? monthsAgo(last) : 99;
    return { f, cur, rd, pr, last, ma, better, worse, fo, risk, nBad: sys.filter(s => ['down', 'partial'].includes(cur[s.code])).length };
  }).sort((a, b) => b.risk - a.risk || (a.rd.r ?? 101) - (b.rd.r ?? 101));
  const lvl = r => r >= 14 ? ['r', 'مرتفع'] : r >= 5 ? ['a', 'متوسط'] : ['g', 'منخفض'];
  // ---------- الأرقام العامة
  let G = 0, B = 0, down = [], att = 0; rows.forEach(x => { G += x.rd.g; B += x.rd.b; sys.forEach(s => { const st = x.cur[s.code]; if (['down', 'partial'].includes(st)) down.push([x.f, s, st]); else if (st === 'attention') att++; }); });
  const ready = B ? Math.round(G / B * 100) : 0, prevR = trend.length > 1 ? trend[trend.length - 2].r : null, dR = prevR !== null ? Math.round((trend[trend.length - 1].r - prevR) * 10) / 10 : null;
  const lateObs = openObs.filter(late), nBetter = rows.reduce((a, x) => a + x.better.length, 0), nWorse = rows.reduce((a, x) => a + x.worse.length, 0);
  const fresh = rows.filter(x => x.ma <= 0).length, mid = rows.filter(x => x.ma === 1 || x.ma === 2).length, old = rows.filter(x => x.ma >= 3);
  // ---------- قائمة القرار
  const seen = new Set(), dec = [];
  const obsFor = (fid, code) => openObs.filter(o => o.facility_id === fid && o.system_code === code).sort((a, b) => RANK[b.severity] - RANK[a.severity])[0];
  down.forEach(([f, s, st]) => { const o = obsFor(f.id, s.code); if (o) seen.add(o.id); dec.push({ k: 'down', w: st === 'down' ? 100 : 80, f, s, st, o, why: s.critical ? 'نظام حرج — تعطله يمس سلامة المرضى أو استمرار الخدمة' : 'نظام متعطل' }); });
  openObs.filter(o => o.exec_flag && !seen.has(o.id)).forEach(o => { seen.add(o.id); dec.push({ k: 'ask', w: 70, f: D.F[o.facility_id], s: D.S[o.system_code], o }); });
  lateObs.filter(o => !seen.has(o.id)).forEach(o => { seen.add(o.id); dec.push({ k: 'late', w: 60, f: D.F[o.facility_id], s: D.S[o.system_code], o, why: `تجاوزت موعدها ${dateAr(o.due_date)} بـ${daysAgo(o.due_date)} يوماً` }); });
  openObs.filter(o => !seen.has(o.id) && (D.S[o.system_code]?.critical || o.severity !== 'attention') && daysAgo(o.created_at) > 60).forEach(o => { seen.add(o.id); dec.push({ k: 'chronic', w: 40, f: D.F[o.facility_id], s: D.S[o.system_code], o, why: `مفتوحة منذ ${daysAgo(o.created_at)} يوماً على نظام ${D.S[o.system_code]?.critical ? 'حرج' : ''}` }); });
  dec.sort((a, b) => b.w - a.w);
  const DK = { down: ['متعطل', 'r'], ask: ['يحتاج قرار الإدارة', 'p'], late: ['تجاوز موعده', 'a'], chronic: ['مزمن', 'a'] };
  const card = d => `<button class="fb-dc k-${d.k}" ${d.o ? `data-o="${d.o.id}"` : `data-f="${d.f?.id}" data-s="${d.s?.code}"`}>
    <span class="fb-dk ${DK[d.k][1]}">${DK[d.k][0]}</span>
    <b>${esc(d.o?.title || (d.s?.name + ' — ' + stLabel(d.st, d.s)))}</b>
    <span class="fb-dm">${ico('hospital')} ${esc(d.f?.name || '')}${d.s ? ' · ' + esc(d.s.name) : ''}</span>
    ${d.k === 'ask' && d.o.exec_ask ? `<span class="fb-ask">${ico('flag')} المطلوب: ${esc(d.o.exec_ask)}</span>` : d.why ? `<span class="fb-why">${esc(d.why)}</span>` : ''}
    ${d.o?.last_action ? `<span class="fb-la">↻ ${esc(d.o.last_action.slice(0, 120))}${d.o.last_action.length > 120 ? '…' : ''}</span>` : d.k === 'down' ? '<span class="fb-la bad">لم تُفتح ملاحظة ولم يُسجَّل إجراء</span>' : ''}
    <span class="fb-df">${d.o?.owner ? uchip(d.o.owner) : ''}${d.o?.assignee_name || d.o?.assignee_id ? `<span>${ico('user')} ${esc(pname(d.o.assignee_id) || d.o.assignee_name)}</span>` : ''}${d.o?.due_date ? `<span class="${late(d.o) ? 'bad' : ''}">${ico('clock')} ${dateAr(d.o.due_date)}</span>` : ''}</span></button>`;
  // ---------- جملة الحكم
  const lst = a => a.length <= 2 ? a.join(' و') : a.slice(0, 2).join('، ') + ` و${a.length - 2} أخرى`;
  const verdict = `${ready >= 85 ? 'الأنظمة الحرجة في وضع جيد' : ready >= 70 ? 'الأنظمة الحرجة تعمل مع ملاحظات تحتاج متابعة' : 'الأنظمة الحرجة تحتاج تدخلاً'}: <b>${ready}٪</b> جاهزية في ${rows.length} منشأة${dR ? ` (${dR > 0 ? '↑' : '↓'} ${Math.abs(dR)} عن ${mShort(trend[trend.length - 2].p)})` : ''}. `
    + (down.length ? `<b class="bad">${down.length === 1 ? 'نظام متعطل' : down.length + ' أنظمة متعطلة'}</b>: ${esc(lst(down.map(([f, s]) => s.name + ' في ' + f.name)))}. ` : 'لا أنظمة متعطلة. ')
    + `${nAr(att, 'حالة', 'حالتان', 'حالات')} تحتاج متابعة، و${nAr(openObs.length, 'ملاحظة', 'ملاحظتان', 'ملاحظات')} قيد المعالجة${lateObs.length ? ` منها <b class="bad">${lateObs.length} تجاوزت موعدها</b>` : ''}. `
    + (nBetter || nWorse ? `في آخر تحديث: تحسّنت ${nAr(nBetter, 'حالة', 'حالتان', 'حالات')}${nWorse ? ` وساءت ${nAr(nWorse, 'حالة', 'حالتان', 'حالات')}` : ''}.` : '');
  // ---------- الرسم: الجاهزية الشهرية
  const spark = (() => { if (trend.length < 2) return ''; const w = 300, h = 74, pad = 20, mn = Math.max(0, Math.min(...trend.map(x => x.r)) - 8), mx = Math.min(100, Math.max(...trend.map(x => x.r)) + 4);
    const X = i => pad + i * (w - 2 * pad) / (trend.length - 1), Y = v => h - 18 - (v - mn) / (mx - mn || 1) * (h - 30);
    return `<svg class="fb-sp" viewBox="0 0 ${w} ${h}" role="img" aria-label="الجاهزية شهرياً"><polyline points="${trend.map((x, i) => X(i) + ',' + Y(x.r)).join(' ')}"/>${trend.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x.r)}" r="3.5"/><text x="${X(i)}" y="${Y(x.r) - 8}">${x.r}٪</text><text class="m" x="${X(i)}" y="${h - 3}">${mShort(x.p)}</text>`).join('')}</svg>`; })();
  const cellOf = (x, g) => { const st = g[3].map(c => x.cur[c]).filter(Boolean), bad = st.filter(s => !['good', 'na'].includes(s)); if (!st.length) return `<td class="k-g" data-l="${g[4]}"><span class="fb-c none" title="لم يُفحص">·</span></td>`;
    const wst = st.reduce((a, s) => RANK[s] > RANK[a] ? s : a, 'na'); const all = st.every(s => s === 'na');
    return `<td class="k-g" data-l="${g[4]}"><button class="fb-c s-${all ? 'na' : wst}" data-hf="${x.f.id}" data-hg="${g[0]}" title="${esc(x.f.name)} — ${esc(g[1])}">${all ? '–' : bad.length ? `${ST[wst].i}${bad.length > 1 ? `<small>${bad.length}</small>` : ''}` : '✓'}</button></td>`; };
  const tr = d => d === null ? '' : d > 0 ? `<span class="fb-tr up">↑${d}</span>` : d < 0 ? `<span class="fb-tr dn">↓${-d}</span>` : '<span class="fb-tr">=</span>';
  t.innerHTML = `<div class="fb-v"><div class="fb-vt"><small>الملخص التنفيذي — الأنظمة الحرجة</small><p>${verdict}</p></div>
      <div class="fb-k"><div class="fb-ring" style="--p:${ready}"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.9" class="bgc"/><circle cx="18" cy="18" r="15.9" class="fgc" stroke-dasharray="${ready} 100"/></svg><div class="fb-rv"><b>${ready}<small>٪</small></b><span>الجاهزية</span></div></div>${spark}</div></div>
    <div class="fb-strip"><div class="${down.length ? 'r' : 'g'}"><b>${down.length}</b><span>متعطل</span></div><div class="${att ? 'a' : 'g'}"><b>${att}</b><span>يحتاج متابعة</span></div><div class="${lateObs.length ? 'r' : ''}"><b>${openObs.length}</b><span>قيد المعالجة${lateObs.length ? ` · <em>${lateObs.length} متأخرة</em>` : ''}</span></div><div class="g"><b>${nBetter}</b><span>تحسّنت في آخر تحديث</span></div><div class="${nWorse ? 'r' : ''}"><b>${nWorse}</b><span>ساءت</span></div></div>
    <div class="pcard"><div class="toolbar m0"><h2 class="m0">${ico('flag')} قائمة القرار</h2><span class="muted small">ما يحتاج تدخل الإدارة أو دعمها، الأهم أولاً</span></div>
      ${dec.length ? `<div class="fb-dl">${dec.slice(0, 8).map(card).join('')}</div>${dec.length > 8 ? `<details class="fb-more"><summary>عرض ${dec.length - 8} أخرى</summary><div class="fb-dl">${dec.slice(8).map(card).join('')}</div></details>` : ''}` : `<p class="fb-none">${ico('check')} لا شيء يحتاج قرار الإدارة الآن.</p>`}</div>
    <div class="pcard"><div class="toolbar m0"><h2 class="m0">خريطة المنشآت</h2><span class="muted small">مرتبة بمستوى المخاطر · كل خانة أسوأ حالة في مجموعتها · اضغطها للتفاصيل</span></div>
      <div class="fb-lg">${['good', 'attention', 'partial', 'down', 'na'].map(s => `<span><i class="fb-c lg s-${s}">${ST[s].i}</i>${ST[s].ar}</span>`).join('')}<span><i class="fb-c lg none">·</i>لم يُفحص</span></div>
      <div class="fmscroll"><table class="fb-map"><thead><tr><th class="fh">المنشأة</th><th>المخاطر</th><th>الجاهزية</th>${groups.map(g => `<th><span>${ico(g[2])}${esc(g[1])}</span></th>`).join('')}<th>آخر تحديث</th></tr></thead>
      <tbody>${rows.map(x => { const [lc, ll] = lvl(x.risk); return `<tr class="${x.ma >= 3 ? 'old' : ''}"><th class="fh"><a href="#/fm/fac?f=${x.f.id}">${esc(x.f.name)}</a>${x.fo.length ? `<small>${x.fo.length} ملاحظة مفتوحة${x.fo.filter(late).length ? ` · <b class="bad">${x.fo.filter(late).length} متأخرة</b>` : ''}</small>` : ''}</th>
        <td class="k-rk"><span class="fb-rk ${lc}">${ll}</span></td><td class="k-rd"><b>${x.rd.r ?? '—'}٪</b> ${tr(x.pr && x.pr.r !== null && x.rd.r !== null ? x.rd.r - x.pr.r : null)}</td>${groups.map(g => cellOf(x, g)).join('')}
        <td class="fb-fr ${x.ma >= 3 ? 'old' : x.ma >= 1 ? 'mid' : ''}">${x.last ? `${mShort(x.last)}${x.ma >= 3 ? '<small>بيانات قديمة</small>' : ''}` : '—'}</td></tr>`; }).join('')}</tbody></table></div>
      ${noData.length ? `<p class="muted small m0">لا بيانات بعد: ${noData.map(f => esc(f.name)).join('، ')}.</p>` : ''}</div>
    <div class="fm2col">
      <div class="pcard"><h2>ما تغيّر في آخر تحديث</h2>${nBetter || nWorse ? `<div class="fb-ch">${rows.filter(x => x.better.length || x.worse.length).map(x => `<div><b>${esc(x.f.name)}</b> <small class="muted">${mShort(x.last)}</small><span>${x.better.map(s => `<i class="up">↑ ${esc(s.name)}</i>`).join('')}${x.worse.map(s => `<i class="dn">↓ ${esc(s.name)}</i>`).join('')}</span></div>`).join('')}</div>` : '<p class="muted">لا تغيّر في الحالات عن التحديث السابق.</p>'}</div>
      <div class="pcard"><h2>حداثة البيانات</h2><div class="fb-fresh"><div class="g"><b>${fresh}</b><span>محدّثة هذا الشهر</span></div><div class="a"><b>${mid}</b><span>خلال شهرين</span></div><div class="${old.length ? 'r' : ''}"><b>${old.length}</b><span>أقدم من ذلك</span></div></div>
        ${old.length ? `<p class="small">${ico('alert')} لا يُبنى عليها قرار قبل تحديثها: ${old.map(x => `<b>${esc(x.f.name)}</b> (${mShort(x.last)})`).join('، ')}.</p>` : ''}<p class="muted small m0">يحدّث مدراء المرافق منشآتهم شهرياً من «الجولة الشهرية».</p></div>
    </div>`;
  $$('[data-o]', t).forEach(b => b.onclick = () => obsDetail(+b.dataset.o, X.re));
  $$('.fb-dc[data-f]', t).forEach(b => b.onclick = () => cellDetail(+b.dataset.f, b.dataset.s, X.re));
  $$('[data-hf]', t).forEach(b => b.onclick = () => { const x = rows.find(r => r.f.id === +b.dataset.hf), g = groups.find(g => g[0] === b.dataset.hg);
    modal(`<div class="fb-gl">${g[3].map(c => { const s = D.S[c], st = x.cur[c], oo = openObs.filter(o => o.facility_id === x.f.id && o.system_code === c); return `<button data-gs="${c}"><span>${esc(s?.name || c)}</span>${st ? `<span class="fmpill" style="--c:${ST[st].c}"><i>${ST[st].i}</i>${esc(stLabel(st, s))}</span>` : '<span class="fmpill none">لم يُفحص</span>'}${oo.length ? `<em>${oo.length} ملاحظة</em>` : ''}</button>`; }).join('')}</div>`,
      { title: `${x.f.name} — ${g[1]}`, onOpen: (w, close) => $$('[data-gs]', w).forEach(bb => bb.onclick = () => { close(); cellDetail(x.f.id, bb.dataset.gs, X.re); }) }); });
}
