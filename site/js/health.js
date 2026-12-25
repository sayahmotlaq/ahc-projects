// ===== صحة المنصة: يسجل أخطاء المتصفح وعدد فتح الصفحات (مجمّعة باليوم والدور، بلا اسم مستخدم)، ويعرضها لمدير النظام =====
import { sb, q, session, ROLES } from './api.js';
import { $, $$, esc, ico } from './ui.js';

const ver = () => (window.AHC_CONFIG || {}).version || '', dev = () => matchMedia('(max-width:900px)').matches ? 'm' : 'd';
const NOISE = /ResizeObserver loop|^Script error|AbortError|The play\(\) request|extension:\/\//i;
let buf = new Map(), sent = 0, timer = null;
const page = () => (location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(x => !/^[0-9a-f-]{12,}$|^\d+$/i.test(x)).slice(0, 2).join('/')) || 'home';
function add(k, p, m) { const key = k + '|' + p + '|' + m, o = buf.get(key); if (o) o.n++; else if (buf.size < 40) buf.set(key, { k, p, m, d: dev(), n: 1, v: ver().slice(0, 12) }); clearTimeout(timer); timer = setTimeout(flush, k === 'error' ? 4000 : 25000); }
function flush() { clearTimeout(timer); if (!buf.size || !session.user || sent > 60) return; const rows = [...buf.values()]; buf = new Map(); sent++; sb.rpc('log_client', { p: rows }).then(() => { }, () => { }); }
// لا تُرسل قيماً يكتبها المستخدم: الأرقام الطويلة والمعرّفات والبريد تُستبدل
const clean = s => String(s || '').replace(/[\w.+-]+@[\w.-]+/g, '‹بريد›').replace(/[0-9a-f]{8}-[0-9a-f-]{20,}/gi, '‹معرّف›').replace(/\d{5,}/g, '‹رقم›').replace(/https?:\/\/[^\s)]+\/(js\/[\w.]+)[^\s):]*/g, '$1').slice(0, 200);
export function report(e, src = '') { try { const m = clean(e?.message || e); if (!m || NOISE.test(m) || NOISE.test(e?.stack || '')) return;
    if (/of null/.test(m) && Date.now() - nav[0] < 9000) return; // صفحة تُركت قبل اكتمالها: لا أثر لها على المستخدم
    const at = (String(e?.stack || '').match(/js\/([\w]+\.js)[^:\s]*:(\d+)/) || []).slice(1).join(':'); add('error', page(), clean((src ? src + ': ' : '') + m + (at ? ' @' + at : ''))); } catch (x) { } }
let nav = [0, 0];
export function seen(p) { nav = [nav[1], Date.now()]; add('page', p || 'home', ''); }
export function watchErrors() {
  addEventListener('error', e => { if (e.error || e.message) report(e.error || e.message); });
  addEventListener('unhandledrejection', e => report(e.reason, 'promise'));
  addEventListener('visibilitychange', () => { if (document.hidden) flush(); }); window.__ahcErr = e => { if (typeof e !== 'string') report(e, 'ui'); };
}

const PN = { today: 'يومي', dashboard: 'لوحة المشاريع', projects: 'المشاريع', project: 'صفحة مشروع', mine: 'مشاريعي', myupdate: 'التحديث الأسبوعي', quality: 'جودة البيانات', inbox: 'السلة', chat: 'المحادثة', ask: 'اسأل المنصة', tasks: 'المهام', requests: 'الطلبات', work: 'المهام والطلبات', challenges: 'التحديات', payments: 'المستخلصات', treports: 'التقارير الفنية', treport: 'تقرير فني', documents: 'المستندات', drawings: 'المخططات', submittals: 'الاعتمادات', records: 'المستندات والاعتمادات', studies: 'الدراسات', ops: 'البلاغات', fm: 'متابعة الأنظمة', dept: 'صفحات الأقسام', tsd: 'لوحة الإدارة', units: 'الأقسام', map: 'الخريطة', gov: 'الحوكمة', manuals: 'الأدلة', services: 'دليل الخدمات', details: 'المرجع المصوّر', deptmanuals: 'أدلة الأقسام', standards: 'المعايير', library: 'المكتبة', ref: 'المرجع الفني', handover: 'التسليم', minutes: 'المحاضر', briefs: 'العروض', leaves: 'الإجازات', achievements: 'تقرير إنجاز 26', insights: 'مؤشرات المحفظة', exec: 'نظرة القيادة', coord: 'مركز التنسيق', performance: 'الأداء', me: 'إنجازاتي', agreements: 'الاتفاقيات', contractors: 'المقاولون', fleet: 'السيارات', settings: 'الإعدادات', admin: 'الإدارة', report: 'التقارير', c: 'بوابة المقاول', spec: 'المواصفات', qr: 'رمز QR', open: 'فتح من إشعار' };
export async function mountHealth(t) {
  let days = 14, mineToo = false;
  const draw = async () => {
    const from = new Date(Date.now() - days * 864e5).toLocaleDateString('sv-SE');
    const all = await q(sb.from('client_log').select('*').gte('day', from).order('last_at', { ascending: false }).limit(3000));
    const errs = Object.values(all.filter(r => r.kind === 'error').reduce((m, r) => { const k = r.page + '|' + r.msg, o = m[k] ||= { ...r, n: 0, roles: new Set(), devs: new Set() }; o.n += r.n; o.roles.add(r.role); o.devs.add(r.device); if (r.last_at > o.last_at) { o.last_at = r.last_at; o.ver = r.ver; } return m; }, {})).sort((a, b) => b.last_at.localeCompare(a.last_at));
    const pv = all.filter(r => r.kind === 'page' && (mineToo || r.role !== 'admin')), tot = pv.reduce((a, r) => a + r.n, 0), mob = pv.filter(r => r.device === 'm').reduce((a, r) => a + r.n, 0);
    const by = {}; pv.forEach(r => { const o = by[r.page] ||= { n: 0, roles: {} }; o.n += r.n; o.roles[r.role] = (o.roles[r.role] || 0) + r.n; });
    const rows = Object.entries(by).sort((a, b) => b[1].n - a[1].n), mx = rows[0]?.[1].n || 1, none = Object.keys(PN).filter(k => !by[k] && !['open', 'qr', 'c', 'spec', 'admin', 'settings', 'project', 'treport'].includes(k));
    const cur = ver().slice(0, 12), now = errs.filter(e => e.ver === cur);
    t.innerHTML = `<div class="toolbar"><div class="wb-chips m0">${[7, 14, 30, 90].map(d => `<button class="wb-chip ${d === days ? 'on' : ''}" data-d="${d}">آخر ${d} ${d < 11 ? 'أيام' : 'يوماً'}</button>`).join('')}</div><span class="sp"></span><label class="wb-tg"><input type="checkbox" id="hlMe" ${mineToo ? 'checked' : ''}> احتساب مديري النظام</label></div>
      <div class="kpis"><div class="kpi"><b class="${now.length ? 'bad' : ''}">${now.length}</b><span>أخطاء في النسخة الحالية</span></div><div class="kpi"><b>${errs.length}</b><span>أخطاء مختلفة في الفترة</span></div><div class="kpi"><b>${tot.toLocaleString('en')}</b><span>فتح صفحة</span></div><div class="kpi"><b>${tot ? Math.round(mob / tot * 100) + '%' : '—'}</b><span>من الجوال</span></div></div>
      <div class="pcard"><h2>أخطاء واجهها المستخدمون</h2>${errs.length ? `<table class="lst"><thead><tr><th>الصفحة</th><th>الخطأ</th><th>المرات</th><th>الدور والجهاز</th><th>آخر مرة</th></tr></thead><tbody>${errs.slice(0, 60).map(e => `<tr><td>${esc(PN[e.page.split('/')[0]] || e.page)}${e.page.includes('/') ? ` <small class="muted ltr">${esc(e.page.split('/')[1])}</small>` : ''}</td><td class="small" dir="auto" style="word-break:break-word">${esc(e.msg)}${e.ver === cur ? ' <span class="badge bad">النسخة الحالية</span>' : ''}</td><td>${e.n}</td><td class="small">${[...e.roles].map(r => esc(ROLES[r]?.split(' (')[0] || r)).join('، ')} · ${[...e.devs].map(d => d === 'm' ? 'جوال' : 'حاسب').join(' و')}</td><td class="small">${new Date(e.last_at).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا أخطاء مسجلة في هذه الفترة.</p>'}</div>
      <div class="pcard"><h2>الصفحات الأكثر استخداماً</h2><p class="muted small" style="margin:-6px 0 10px">مجموع كل دور، دون أسماء. يفيد في معرفة ما يستحق التطوير وما لا يُستخدم.</p>${rows.length ? `<div class="hlu">${rows.map(([k, o]) => `<div class="hlr"><b>${esc(PN[k] || k)}</b><i><u style="width:${Math.max(2, Math.round(o.n / mx * 100))}%"></u></i><span>${o.n}</span><small class="muted">${Object.entries(o.roles).sort((a, b) => b[1] - a[1]).map(([r, n]) => `${esc(ROLES[r]?.split(' (')[0] || r)} ${n}`).join(' · ')}</small></div>`).join('')}</div>` : '<p class="muted">يبدأ العدّ من هذا التحديث. تظهر الأرقام بعد أول استخدام من الفريق.</p>'}
      ${rows.length && none.length ? `<p class="small mt8"><b>لم تُفتح في الفترة:</b> <span class="muted">${none.map(k => esc(PN[k])).join('، ')}</span></p>` : ''}</div>`;
    $$('[data-d]', t).forEach(b => b.onclick = () => { days = +b.dataset.d; draw(); }); $('#hlMe', t).onchange = e => { mineToo = e.target.checked; draw(); };
  };
  await draw();
}
