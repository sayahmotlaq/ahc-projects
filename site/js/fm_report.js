// ===== تقرير حالة الأنظمة الحرجة: بناء البيانات (داخل المنصة) وعرضها (في المنصة وفي الرابط العام بلا حساب) =====
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const RST = {
  good: { ar: 'يعمل جيداً', cmp: 'مستوفٍ', i: '✓', c: '#2E8B57' }, attention: { ar: 'يحتاج متابعة', cmp: 'ملاحظات بسيطة', i: '!', c: '#C99A1E' },
  partial: { ar: 'معطل جزئياً', cmp: 'ملاحظات جوهرية', i: '◐', c: '#D9772B' }, down: { ar: 'معطل', cmp: 'غير مستوفٍ', i: '✕', c: '#C0392B' }, na: { ar: 'لا ينطبق', cmp: 'لا ينطبق', i: '–', c: '#B5C0CB' },
};
const ROST = { open: 'مفتوحة', in_progress: 'قيد المعالجة', verify: 'بانتظار التحقق', closed: 'مغلقة' };
const RANK = { down: 4, partial: 3, attention: 2, good: 1, na: 0 };
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const monthAr = d => d ? `${MONTHS[+String(d).slice(5, 7) - 1]} ${String(d).slice(0, 4)}` : '—';
const dAr = d => d ? new Date(d).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }) : '—';
const lbl = (s, grp) => (grp === 'compliance' ? RST[s]?.cmp : RST[s]?.ar) || '—';
const rpill = (s, grp) => s ? `<span class="fmpill" style="--c:${RST[s].c}"><i>${RST[s].i}</i>${esc(lbl(s, grp))}</span>` : '';
export const STALE_DAYS = 7;
export const daysSince = d => d ? Math.floor((Date.now() - new Date(d).getTime()) / 864e5) : null;

const W = { down: 10, partial: 6, attention: 2 };
const nAr = (n, one, two, few, many = one) => n === 1 ? `${one} واحدة` : n === 2 ? two : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`;
// يبني صورة التقرير لشهر محدد: كل منشأة بآخر حالة معروفة حتى ذلك الشهر (مع شهرها)، الجاهزية ومنحناها، المخاطر، وقائمة القرار
export function buildReport(period, D, G, checks) {
  const RB = {}; D.rounds.forEach(r => RB[r.id] = r);
  const codes = new Set(D.sys.map(s => s.code));
  const hist = (D.hist && D.hist.length ? D.hist : checks).filter(c => RB[c.round_id] && codes.has(c.system_code));
  const byFac = {}; hist.forEach(c => { const r = RB[c.round_id]; (byFac[r.facility_id] ||= []).push({ p: r.period, c: c.system_code, s: c.status }); });
  const stateAsOf = (fid, p) => { const m = {}; let at = null; (byFac[fid] || []).filter(x => x.p <= p).sort((x, y) => x.p.localeCompare(y.p)).forEach(x => { m[x.c] = x.s; at = x.p; }); return { m, at }; };
  const today = new Date().toLocaleDateString('sv-SE'), un = c => G?.U?.[c]?.short || c || '';
  const S = {}; D.fac.forEach(f => { const st = stateAsOf(f.id, period); if (st.at) S[f.id] = st; });
  let good = 0, base = 0; const issues = [];
  D.fac.forEach(f => S[f.id] && D.sys.forEach(s => { const v = S[f.id].m[s.code]; if (!v || v === 'na') return; base++; if (v === 'good') good++; else issues.push({ f, s, c: { status: v } }); }));
  issues.sort((x, y) => RANK[y.c.status] - RANK[x.c.status]);
  const openObs = D.obs.filter(o => o.status !== 'closed');
  const oInfo = o => ({ id: o.id, title: o.title, proc: o.proc || '', step: o.step || null, steps: G?.P?.[o.proc]?.steps?.length || 0, status: o.status, owner: un(o.owner), assignee: D.P?.[o.assignee_id]?.full_name || o.assignee_name || '', due: o.due_date, late: !!(o.due_date && o.due_date < today), action: o.last_action || '', action_at: o.last_action_at, stale: (daysSince(o.last_action_at) ?? 0) > STALE_DAYS });
  const active = [], undocG = {};
  issues.forEach(({ f, s, c }) => { const oo = openObs.filter(o => o.facility_id === f.id && o.system_code === s.code);
    if (oo.length) active.push({ fac: f.name, sys: s.name, grp: s.grp, status: c.status, obs: oo.map(oInfo) });
    else (undocG[s.code] ||= { sys: s.name, grp: s.grp, owner: un(s.owner), proc: s.proc || '', facs: [] }).facs.push({ name: f.name, status: c.status }); });
  // المخاطر لكل منشأة (نفس معيار الملخص التنفيذي): معطل 10، جزئي 6، متابعة 2، ×2 للنظام الحرج، +3 لكل ملاحظة متأخرة، ×1.3 للمستشفى
  const riskOf = f => { let r = 0; D.sys.forEach(s => { const v = S[f.id]?.m[s.code]; if (W[v]) r += W[v] * (s.critical ? 2 : 1); }); r += openObs.filter(o => o.facility_id === f.id && o.due_date && o.due_date < today).length * 3; return f.kind === 'hospital' ? Math.round(r * 1.3) : r; };
  const lvl = r => r >= 14 ? 'high' : r >= 5 ? 'mid' : 'low';
  const facs = D.fac.filter(f => S[f.id]).map(f => ({ f, risk: riskOf(f) })).sort((x, y) => y.risk - x.risk);
  // منحنى الجاهزية لآخر ستة أشهر حتى الشهر المختار
  const periods = [...new Set(D.rounds.map(r => r.period))].filter(p => p <= period).sort().slice(-6);
  const trend = periods.map(p => { let g = 0, b = 0; D.fac.forEach(f => { const st = stateAsOf(f.id, p); Object.values(st.m).forEach(v => { if (v === 'na') return; b++; if (v === 'good') g++; }); }); return { p, r: b ? Math.round(g / b * 1000) / 10 : null }; }).filter(x => x.r !== null);
  // قائمة القرار: أعطال الأنظمة الحرجة، وما طلبت الفرق فيه قرار الإدارة، والمتأخر والمزمن
  const dec = [], seen = new Set();
  issues.filter(i => ['down', 'partial'].includes(i.c.status)).forEach(({ f, s, c }) => { const o = openObs.find(x => x.facility_id === f.id && x.system_code === s.code); if (o) seen.add(o.id);
    dec.push({ k: c.status, fac: f.name, sys: s.name, title: o?.title || `${s.name}: ${lbl(c.status, s.grp)}`, why: s.critical ? 'نظام حرج — تعطله يمس سلامة المرضى أو استمرار الخدمة' : 'نظام متعطل', ask: o?.exec_ask || '', since: o ? daysSince(o.created_at) : null, w: (c.status === 'down' ? 100 : 80) + (s.critical ? 20 : 0) }); });
  openObs.filter(o => !seen.has(o.id)).forEach(o => { const f = D.F?.[o.facility_id] || D.fac.find(x => x.id === o.facility_id), s = D.S?.[o.system_code], age = daysSince(o.created_at) || 0, lt = !!(o.due_date && o.due_date < today);
    const k = o.exec_flag ? 'ask' : lt ? 'late' : age > 60 ? 'chronic' : null; if (!k) return;
    dec.push({ k, fac: f?.name || '', sys: s?.name || '', title: o.title, why: k === 'ask' ? 'طلب الفريق قرار الإدارة' : k === 'late' ? `تجاوزت موعدها ${daysSince(o.due_date)} يوماً` : `مفتوحة منذ ${age} يوماً`, ask: o.exec_ask || '', since: k === 'chronic' ? null : age, w: k === 'ask' ? 70 : k === 'late' ? 50 : 30 }); });
  dec.sort((x, y) => y.w - x.w);
  const ready = base ? Math.round(good / base * 100) : 0, prev = trend.length > 1 ? trend[trend.length - 2].r : null, delta = prev !== null && trend.length ? Math.round((trend[trend.length - 1].r - prev) * 10) / 10 : null;
  const bad = issues.filter(i => ['down', 'partial'].includes(i.c.status)), done = new Set(D.rounds.filter(r => r.period === period && r.status === 'submitted').map(r => r.facility_id));
  const hi = facs.filter(x => lvl(x.risk) === 'high');
  const verdict = `جاهزية الأنظمة الحرجة ${ready}٪ في ${facs.length} منشأة${delta !== null ? ` (${delta > 0 ? '↑ ' + delta : delta < 0 ? '↓ ' + -delta : 'دون تغيّر'}${delta ? ' نقطة' : ''} عن الشهر السابق)` : ''}. `
    + (bad.length ? `${nAr(bad.length, 'حالة', 'حالتا', 'حالات')} تعطل كلي أو جزئي، ` : 'لا أعطال كلية أو جزئية، ')
    + (hi.length ? `ومستوى المخاطر مرتفع في ${hi.map(x => x.f.name).slice(0, 3).join('، ')}${hi.length > 3 ? ' وغيرها' : ''}. ` : 'ولا منشأة بمستوى مخاطر مرتفع. ')
    + (dec.length ? (dec.length === 1 ? 'بند واحد يحتاج' : dec.length === 2 ? 'بندان يحتاجان' : dec.length <= 10 ? `${dec.length} بنود تحتاج` : `${dec.length} بنداً يحتاج`) + ' قرار الإدارة أو متابعتها.' : 'لا بنود تحتاج قرار الإدارة.');
  return {
    v: 2, period, issued: new Date().toISOString(), verdict, trend, decisions: dec.slice(0, 10),
    kpi: { ready, good, base, facDone: done.size, facTotal: D.fac.length, facData: facs.length, bad: bad.length, att: issues.filter(i => i.c.status === 'attention').length,
      open: openObs.length, late: openObs.filter(o => o.due_date && o.due_date < today).length, stale: openObs.filter(o => (daysSince(o.last_action_at) ?? 0) > STALE_DAYS).length, noDue: openObs.filter(o => !o.due_date).length, closedM: D.obs.filter(o => o.closed_at && o.closed_at.slice(0, 7) === period.slice(0, 7)).length },
    systems: D.sys.map(s => ({ code: s.code, name: s.name, grp: s.grp })),
    matrix: facs.map(({ f, risk }) => { const cells = {}; let g = 0, b = 0; D.sys.forEach(s => { const v = S[f.id].m[s.code]; if (v) { cells[s.code] = v; if (v !== 'na') { b++; if (v === 'good') g++; } } }); return { name: f.name, ready: b ? Math.round(g / b * 100) : null, cells, asOf: S[f.id].at, stale: S[f.id].at < period, risk, level: lvl(risk) }; }),
    active, undoc: Object.values(undocG).sort((x, y) => y.facs.length - x.facs.length),
    missing: D.fac.filter(f => !S[f.id]).map(f => f.name),
    notUpdated: facs.filter(x => !done.has(x.f.id)).map(x => ({ name: x.f.name, asOf: S[x.f.id].at })),
  };
}

// يعرض التقرير (HTML) من صورته — يُستخدم كما هو في المنصة وفي الرابط العام
// منحنى صغير للجاهزية الشهرية
const spark = T => { if (!T || T.length < 2) return ''; const W0 = 220, H0 = 64, P = 8, mn = Math.min(...T.map(x => x.r)) - 2, mx = Math.max(...T.map(x => x.r)) + 2, xs = i => W0 - P - i * (W0 - 2 * P) / (T.length - 1), ys = v => H0 - 18 - (v - mn) / Math.max(1, mx - mn) * (H0 - 30);
  return `<svg class="fmr-sp" viewBox="0 0 ${W0} ${H0}" role="img" aria-label="منحنى الجاهزية"><path d="${T.map((x, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(x.r).toFixed(1)}`).join('')}"/>${T.map((x, i) => `<circle cx="${xs(i).toFixed(1)}" cy="${ys(x.r).toFixed(1)}" r="3"/><text x="${xs(i).toFixed(1)}" y="${H0 - 3}">${MONTHS[+x.p.slice(5, 7) - 1]}</text><text class="v" x="${xs(i).toFixed(1)}" y="${(ys(x.r) - 6).toFixed(1)}">${Math.round(x.r)}٪</text>`).join('')}</svg>`; };
export function renderReport(R, { logo = 'assets/logo.png', notes = false } = {}) {
  const k = R.kpi;
  const obsLine = o => `<div class="fmr-o"><b>#${o.id}</b> ${esc(o.title)} <span class="muted">(${esc(o.proc)}${o.step ? ` · الخطوة ${o.step}${o.steps ? '/' + o.steps : ''}` : ''} · ${ROST[o.status] || ''})</span>${o.action ? `<div class="fmr-act ${o.stale ? 'stale' : ''}">↻ ${esc(o.action)} <small>— ${dAr(o.action_at)}${o.stale ? ` · بلا تحديث منذ ${daysSince(o.action_at)} يوماً` : ''}</small></div>` : '<div class="fmr-act stale">لم يُسجَّل أي إجراء بعد</div>'}</div>`;
  return `<header class="fmrep-h"><img src="${logo}" alt=""><div><h1>تقرير حالة الأنظمة الحرجة في المنشآت</h1><p>تجمع الأحساء الصحي — إدارة الخدمات الفنية · ${monthAr(R.period)}</p></div><div class="fmrep-d">تاريخ الإصدار<br><b>${dAr(R.issued)}</b></div></header>
    ${R.verdict ? `<div class="fmr-v"><div><small>الخلاصة</small><p>${esc(R.verdict)}</p></div>${spark(R.trend)}</div>` : ''}
    <div class="fmrep-k"><div><b>${k.ready}٪</b><span>جاهزية الأنظمة (${k.good} من ${k.base})${R.v ? ' — حسب آخر حالة معروفة' : ''}</span></div><div class="${R.v && k.facDone < k.facTotal ? 'a' : ''}"><b>${k.facDone} / ${k.facTotal}</b><span>منشآت حدّثت هذا الشهر</span></div><div class="r"><b>${k.bad}</b><span>معطل كلياً أو جزئياً</span></div><div class="a"><b>${k.att}</b><span>يحتاج متابعة</span></div><div class="${k.late || k.stale ? 'r' : ''}"><b>${k.open}</b><span>ملاحظات مفتوحة${k.late ? ` · ${k.late} متأخرة` : ''}${k.stale ? ` · ${k.stale} بلا تحديث` : ''}</span></div><div class="g"><b>${k.closedM}</b><span>أُغلقت هذا الشهر</span></div></div>
    ${(R.decisions || []).length ? `<h2>ما يحتاج قرار الإدارة أو متابعتها <small class="muted">(${R.decisions.length})</small></h2><div class="fmr-dl">${R.decisions.map((d, i) => `<div class="fmr-d k-${d.k}"><span class="n">${i + 1}</span><div><b>${esc(d.title)}</b><small>${esc(d.fac)}${d.sys ? ' · ' + esc(d.sys) : ''} — ${esc(d.why)}${d.since ? ` · منذ ${d.since} يوماً` : ''}</small>${d.ask ? `<p>المطلوب: ${esc(d.ask)}</p>` : ''}</div><em>${{ down: 'معطل', partial: 'معطل جزئياً', ask: 'قرار', late: 'متأخرة', chronic: 'مزمنة' }[d.k] || ''}</em></div>`).join('')}</div>` : ''}
    <h2>المصفوفة${R.v ? ' <small class="muted">(كل منشأة بآخر حالة معروفة؛ الشهر يظهر إن لم تُحدَّث هذا الشهر)</small>' : ''}</h2><div class="fmscroll"><table class="fmtab rep"><thead><tr><th class="fh">المنشأة</th>${R.systems.map(s => `<th class="sh"><span>${esc(s.name)}</span></th>`).join('')}</tr></thead><tbody>${R.matrix.map(m => `<tr class="${m.stale ? 'fmr-old' : ''}"><th class="fh">${esc(m.name)}${m.ready != null ? ` <small class="muted">${m.ready}٪</small>` : ''}${m.level ? ` <span class="fmr-rk ${m.level}">${{ high: 'مخاطر مرتفعة', mid: 'متوسطة', low: 'منخفضة' }[m.level]}</span>` : ''}${m.stale ? `<div class="fmr-as">آخر تحديث ${monthAr(m.asOf)}</div>` : ''}</th>${R.systems.map(s => { const st = m.cells[s.code]; return `<td><span class="fmc ${st ? 's-' + st : 's-none'}" title="${esc(s.name)}: ${esc(st ? lbl(st, s.grp) : 'لم يُفحص')}">${st ? RST[st].i : ''}</span></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="fmlegend">${Object.keys(RST).map(s => `<span><i style="--c:${RST[s].c}">${RST[s].i}</i>${RST[s].ar}</span>`).join('')}</div>
    <h2>الحالات قيد المعالجة <small class="muted">(${R.active.length})</small></h2>${R.active.length ? `<div class="tblwrap"><table class="rt2"><thead><tr><th>المنشأة</th><th>النظام</th><th>الحالة</th><th>الملاحظة، الإجراء الحاكم، وآخر إجراء متخذ</th><th>المسؤول</th><th>الموعد</th>${notes ? '<th class="noprint"></th>' : ''}</tr></thead><tbody>${R.active.map((a, i) => `<tr><td>${esc(a.fac)}</td><td>${esc(a.sys)}</td><td>${rpill(a.status, a.grp)}</td><td>${a.obs.map(obsLine).join('')}</td><td>${a.obs.map(o => esc(o.owner) + (o.assignee ? `<div class="muted small">${esc(o.assignee)}</div>` : '')).join('<br>')}</td><td>${a.obs.map(o => o.due ? `<span class="${o.late ? 'bad' : ''}">${dAr(o.due)}</span>` : '<span class="muted">بلا موعد</span>').join('<br>')}</td>${notes ? `<td class="noprint"><button class="btn sm" data-note="${i}">ملاحظة</button></td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">لا حالات قيد المعالجة.</p>'}
    <h2>حالات تحتاج توثيقاً <small class="muted">(${R.undoc.reduce((a, g) => a + g.facs.length, 0)} حالة في ${R.undoc.length} أنظمة — غير سليمة بلا ملاحظة لها مسؤول وإجراء)</small></h2>${R.undoc.length ? `<div class="tblwrap"><table class="rt2"><thead><tr><th>النظام</th><th class="c">العدد</th><th>المنشآت</th><th>القسم المالك</th><th>الإجراء الحاكم</th></tr></thead><tbody>${R.undoc.map(g => `<tr><td><b>${esc(g.sys)}</b></td><td class="c">${g.facs.length}</td><td>${g.facs.map(f => `${esc(f.name)}${f.status !== 'attention' ? ` <span class="bad">(${esc(lbl(f.status, g.grp))})</span>` : ''}`).join('، ')}</td><td>${esc(g.owner)}</td><td>${esc(g.proc || '—')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">كل الحالات غير السليمة موثقة.</p>'}
    ${(R.notUpdated || []).length ? `<p class="muted small">لم تحدّث جولة ${monthAr(R.period)} (تظهر بآخر حالة معروفة): ${R.notUpdated.map(x => `${esc(x.name)} (${monthAr(x.asOf)})`).join('، ')}</p>` : ''}
    ${R.missing.length ? `<p class="muted small">${R.v ? 'منشآت لم تبدأ المتابعة بعد' : 'منشآت بلا جولة لهذا الشهر'}: ${R.missing.map(esc).join('، ')}</p>` : ''}`;
}
