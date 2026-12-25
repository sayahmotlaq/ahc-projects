// ===== التطبيق: الدخول، التوجيه، الهيكل =====
import { sb, session, loadSession, loadRef, REF, role, isAdmin, canRead, ROLES, q } from './api.js';
import { $, $$, esc, toast, err, modal, field, inp, formData, ico } from './ui.js';
import { skeleton, markRoute, watch } from './fx.js';
import './govlink.js';
import { seen, watchErrors } from './health.js';
watchErrors();

window.__ahcBootOk?.(); // وصلت الوحدات كاملة: أوقف مؤقّت «تعذّر التحميل»
const ASK_ROLES = ['admin', 'viewer', 'engineer', 'coordinator'];
const app = $('#app');
const DEPTS = [['PRJ', 'المشاريع', '27A8DF'], ['FAC', 'المرافق', '2E8B57'], ['MNT', 'الصيانة', 'B8860B'], ['SAF', 'الأمن والسلامة', 'B03A48'], ['BME', 'الصيانة الطبية', 'A0522D'], ['MED', 'التجهيزات الطبية', '6B4C9A'], ['GEN', 'الخدمات العامة', '5F7A5B'], ['IT', 'تقنية المعلومات', '1B6CA8'], ['TRN', 'الحركة', '0E7C86']];
// القائمة: الإدارة ← الأقسام (كل قسم يتفتح على صفحاته مثل المشاريع) ← النظام
const TOP = [['today', 'يومي', 'sun', 'read'], ['tsd', 'لوحة الإدارة', 'dash', 'ops'], ['ops', 'البلاغات والطلبات', 'inbox', 'any'], ['services', 'دليل الخدمات', 'book', 'any'], ['fm', 'المتابعة', 'pulse', 'ops'], ['map', 'الخريطة', 'map', 'read'], ['library', 'المكتبة الفنية', 'book', 'any'], ['fleet', 'سيارات المقر', 'car', 'any']];
const SYS = [['leaves', 'الإجازات والتغطية', 'clock', 'read'], ['report', 'التقارير', 'chart', 'read'], ['briefs', 'العروض التنفيذية', 'print', 'read'], ['performance', 'الأداء والإنجازات', 'users', 'admin'], ['me', 'إنجازاتي', 'users', ['engineer', 'clerk']], ['settings', 'الإعدادات والإشعارات', 'bell', 'any'], ['admin', 'الإدارة', 'cog', 'admin']];
const ASSET_U = ['MNT', 'BME', 'IT', 'MED', 'SAF', 'GEN'], PLAN_U = ['MNT', 'BME', 'SAF', 'IT', 'GEN', 'FAC', 'TRN'];
const SUBS = c => c === 'PRJ' ? [['dashboard', 'لوحة المشاريع', 'chart', 'read'], ['projects', 'المشاريع', 'folder', 'read'], ['studies', 'الدراسات', 'ruler', 'read'], ['work', 'المهام والطلبات', 'check', 'read'], ['records', 'المستندات والاعتمادات', 'doc', 'read'], ['payments', 'المستخلصات', 'coins', 'read'], ['agreements', 'الاتفاقيات', 'hand', 'read'], ['contractors', 'المقاولون', 'building', 'read'], ['dept/PRJ/work', 'طلبات القسم', 'inbox', 'ops'], ['dept/PRJ/team', 'الفريق', 'users', 'ops']]
  : [...(c === 'TRN' ? [['dept/TRN/fleet', 'لوحة الحركة', 'car', 'ops'], ['dept/TRN/trips', 'سجل الحركة', 'clip2', 'ops'], ['dept/TRN/vehicles', 'الأسطول', 'key', 'ops']] : []), ['dept/' + c + '/work', 'الأعمال والبلاغات', 'inbox', 'ops'], ...(c === 'FAC' ? [['dept/FAC/locations', 'المواقع والغرف', 'map', 'ops']] : []), ...(['FAC', 'MNT'].includes(c) ? [['fm', 'المتابعة', 'pulse', 'ops']] : []), ...(ASSET_U.includes(c) ? [['dept/' + c + '/assets', 'الأصول', 'stamp', 'ops']] : []), ...(PLAN_U.includes(c) ? [['dept/' + c + '/plans', 'الأعمال المخططة', 'clock', 'ops']] : []), ['dept/' + c + '/team', 'الفريق', 'users', 'ops']];
// قائمة مسطحة للبحث ⌘K
const NAV = [['chat', 'المحادثة', 'chat', ['admin', 'engineer', 'clerk', 'finance', 'coordinator']], ['mine', 'مشاريعي', 'folder', ['admin', 'engineer']], ['inbox', 'السلة', 'inbox', ['admin', 'engineer', 'clerk', 'coordinator']], ['ask', 'اسأل المنصة', 'chat', ['admin', 'viewer', 'engineer', 'coordinator']], ['exec', 'نظرة القيادة', 'sparkle', 'read'], ['myupdate', 'تحديثي الأسبوعي', 'edit', ['admin', 'engineer']], ['quality', 'جودة البيانات', 'check', 'read'], ['insights', 'مؤشرات المحفظة', 'chart', 'read'], ['units', 'كل الأقسام', 'building', 'ops'], ...TOP, ...DEPTS.flatMap(([c, n]) => [['dept/' + c, 'قسم ' + n, 'dash', 'ops'], ...SUBS(c).filter(x => x[0].startsWith('dept/') || c === 'PRJ').map(x => [x[0], x[0].startsWith('dept/') ? `${x[1]} — ${n}` : x[1], x[2], x[3]])]), ...SYS];
const ALIAS = { treport: 'records', treports: 'records', submittals: 'records', documents: 'records', drawings: 'records', tasks: 'work', requests: 'work', challenges: 'work', project: 'projects', ref: 'library', handover: 'library', gov: 'library', manuals: 'library', details: 'library', deptmanuals: 'library', spec: 'studies' };
// الصفحات المجمّعة بتبويبات (الروابط القديمة تفتح داخلها)
const HUBR = { work: 'work', tasks: 'work', requests: 'work', challenges: 'work', records: 'records', treports: 'records', submittals: 'records', documents: 'records', drawings: 'records' };
// الوصول: read = من يقرأ المنصة كاملة، ops = هم + موظفو الأقسام الفنية، any = الجميع (ومنهم المبلّغ)، أو دور/أدوار محددة
const OPS_ROLES = ['facility', 'tech'];
const allow = a => { const r = role(); if (r === 'contractor') return a === 'con' || (Array.isArray(a) && a.includes(r)); if (!a || a === 'any') return true; if (a === 'read') return canRead(); if (a === 'ops') return canRead() || OPS_ROLES.includes(r); return Array.isArray(a) ? a.includes(r) : r === a; };
const ROUTE_ACCESS = { achievements: ['admin', 'engineer', 'viewer', 'finance', 'clerk', 'coordinator', 'head'], minutes: 'read', exec: 'read', units: 'ops', services: 'any', details: 'any', deptmanuals: 'ops', standards: 'any', library: 'any', manuals: 'any', tsd: 'ops', dept: 'ops', ops: 'any', fleet: 'any', fm: 'ops', gov: 'ops', settings: 'any', open: 'read', qr: 'any', inbox: ['admin', 'engineer', 'clerk', 'coordinator'], coord: ['admin', 'coordinator'], mine: ['admin', 'engineer'], chat: ['admin', 'engineer', 'clerk', 'finance', 'coordinator'], c: ['contractor'], contractors: 'read' };
const home = () => { const r = role(); if (r === 'contractor') return 'c'; if (r === 'requester') return 'ops'; if (r === 'viewer') return 'exec'; if (r === 'coordinator') return 'coord'; if (r === 'facility') return 'fm/mine'; if (r === 'head' && session.profile?.unit) return 'dept/' + session.profile.unit; if (OPS_ROLES.includes(r)) return session.profile?.unit ? 'dept/' + session.profile.unit : 'fm'; return 'today'; };
const bottomFor = () => { const r = role(), u = session.profile?.unit;
  if (r === 'viewer') return [['exec', 'نظرة عامة', 'sparkle'], ['dashboard', 'المشاريع', 'folder'], ['ask', 'اسأل', 'chat'], ['insights', 'المؤشرات', 'chart'], ['more', 'المزيد', 'menu']];
  if (r === 'contractor') return [['c', 'مشاريعي', 'folder'], ['c/sub', 'الاعتمادات', 'stamp'], FAB, ['c/docs', 'المستندات', 'doc'], ['more', 'المزيد', 'menu']];
  if (r === 'requester') return [['ops/mine', 'طلباتي', 'inbox'], ['ops/new', 'طلب جديد', 'plus'], ['settings', 'الإعدادات', 'cog'], ['more', 'المزيد', 'menu']];
  if (u === 'TRN' && OPS_ROLES.concat('head').includes(r)) return [['dept/TRN/fleet', 'الحركة', 'car'], ['dept/TRN/trips', 'السجل', 'clip2'], ['ops', 'البلاغات', 'inbox'], ['more', 'المزيد', 'menu']];
  if (r === 'facility') return [['fm/mine', 'جولتي', 'pulse'], ['ops', 'البلاغات', 'inbox'], FAB, [u ? 'dept/' + u : 'tsd', 'قسمي', 'dash'], ['more', 'المزيد', 'menu']];
  if (OPS_ROLES.includes(r)) return [[u ? 'dept/' + u : 'tsd', 'قسمي', 'dash'], ['ops', 'البلاغات', 'inbox'], FAB, ['fm', 'المتابعة', 'pulse'], ['more', 'المزيد', 'menu']];
  if (r === 'coordinator' && u === 'IT') return [['coord', 'التنسيق', 'target'], ['dept/IT', 'التقنية', 'dash'], FAB, ['ask', 'اسأل', 'sparkle'], ['more', 'المزيد', 'menu']];
  if (r === 'coordinator') return [['coord', 'التنسيق', 'target'], ['inbox', 'السلة', 'inbox'], FAB, ['ask', 'اسأل', 'sparkle'], ['more', 'المزيد', 'menu']];
  if (r === 'engineer') return [['today', 'يومي', 'sun'], ['mine', 'مشاريعي', 'folder'], FAB, ['inbox', 'السلة', 'inbox'], ['more', 'المزيد', 'menu']];
  if (r === 'admin') return [['today', 'يومي', 'sun'], ['projects', 'المشاريع', 'folder'], FAB, ['inbox', 'السلة', 'inbox'], ['more', 'المزيد', 'menu']];
  if (r === 'finance') return [['payments', 'المستخلصات', 'coins'], ['projects', 'المشاريع', 'folder'], ['today', 'يومي', 'sun'], ['more', 'المزيد', 'menu']];
  return [['today', 'يومي', 'sun'], ['projects', 'المشاريع', 'folder'], FAB, ['work', 'المهام', 'check'], ['more', 'المزيد', 'menu']]; };
const FAB = ['+', 'جديد', 'plus'];
// زر الشريط السفلي: «＋» في المنتصف، و«المزيد» يفتح اللوحة، والبقية روابط
const bItem = b => b[0] === '+' ? `<span class="bfab"><button type="button" class="fab" id="fabBtn" aria-label="إنشاء جديد">${ico('plus')}</button></span>`
  : `<a href="${b[0] === 'more' ? '#' : '#/' + b[0]}" data-nav="${b[0]}" ${b[0] === 'more' ? 'id="moreBtn"' : ''}><i class="bi">${ico(b[2])}</i><span class="bl">${b[1]}</span><span class="cnt" data-cnt="${b[0] === 'more' ? 'more' : b[0]}"></span></a>`;

// ---------- مساحة كل مستخدم بحسب منصبه
const UNAME = c => (DEPTS.find(d => d[0] === c) || [])[1] || '';
export function persona() {
  const r = role(), u = session.profile?.unit || null, t = session.profile?.title || '';
  const L = (k, n, i, a = 'any') => [k, n, i, a];
  if (r === 'viewer') return { key: 'exec', label: 'مساحة القيادة', sub: t || 'القيادة والاطلاع', icon: 'star', unit: null,
    main: [L('exec', 'نظرة عامة', 'sparkle', 'read'), L('ask', 'اسأل المنصة', 'chat', ['admin', 'viewer', 'engineer', 'coordinator']), L('tsd', 'الإدارة الحية', 'dash', 'ops'), L('dashboard', 'المشاريع', 'folder', 'read'), L('insights', 'مؤشرات المحفظة', 'chart', 'read'), L('units', 'الأقسام الثمانية', 'building', 'ops'), L('gov', 'الحوكمة والإجراءات', 'shieldok', 'ops'), L('standards', 'المعايير والمواد المعتمدة', 'stamp'), L('library', 'المكتبة والأدلة', 'book'), L('report', 'التقارير والتحليلات', 'chart', 'read'), L('briefs', 'العروض التنفيذية', 'print', 'read'), L('map', 'الخريطة', 'map', 'read')] };
  if (r === 'admin') return { key: 'admin', label: 'مساحة مدير النظام', sub: t || 'إدارة المنصة', icon: 'cog', unit: u || 'PRJ',
    main: [L('today', 'يومي', 'sun', 'read'), L('chat', 'المحادثة', 'chat', ['admin', 'engineer', 'clerk', 'finance', 'coordinator']), L('inbox', 'السلة', 'inbox', ['admin', 'engineer', 'clerk', 'coordinator']), L('coord', 'مركز التنسيق', 'target', ['admin', 'coordinator']), L('mine', 'مشاريعي', 'folder', ['admin', 'engineer']), L('ask', 'اسأل المنصة', 'chat', ['admin', 'viewer', 'engineer', 'coordinator']), L('exec', 'نظرة القيادة', 'sparkle', 'read'), L('tsd', 'لوحة الإدارة', 'dash', 'ops'), L('insights', 'مؤشرات المحفظة', 'chart', 'read'), L('myupdate', 'التحديث الأسبوعي', 'edit', ['admin', 'engineer']), L('quality', 'جودة البيانات', 'check', 'read'), L('ops', 'البلاغات والطلبات', 'inbox'), L('fm', 'المتابعة', 'pulse', 'ops')] };
  if (r === 'engineer') return { key: 'eng', label: 'مساحة مهندس المشاريع', sub: t || 'قسم المشاريع', icon: 'prj', unit: 'PRJ',
    main: [L('today', 'يومي', 'sun', 'read'), L('mine', 'مشاريعي', 'folder', ['admin', 'engineer']), L('chat', 'المحادثة', 'chat', ['admin', 'engineer', 'clerk', 'finance', 'coordinator']), L('inbox', 'السلة', 'inbox', ['admin', 'engineer', 'clerk', 'coordinator']), L('myupdate', 'تحديثي الأسبوعي', 'edit', ['admin', 'engineer']), L('ask', 'اسأل المنصة', 'chat', ['admin', 'viewer', 'engineer', 'coordinator']), L('quality', 'جودة البيانات', 'check', 'read'), L('insights', 'مؤشرات المحفظة', 'chart', 'read'), L('ops', 'البلاغات والطلبات', 'inbox'), L('me', 'إنجازاتي', 'users', ['engineer', 'clerk'])] };
  if (r === 'coordinator' && u === 'IT') return { key: 'coord', label: 'مساحة منسقة تقنية المعلومات', sub: t || 'التنسيق بين الأقسام والأنظمة', icon: 'target', unit: 'IT',
    main: [L('coord', 'مركز التنسيق', 'target', ['admin', 'coordinator']), L('dept/IT', 'قسم تقنية المعلومات', 'dash', 'ops'), L('ops', 'البلاغات والطلبات', 'inbox', 'any'), L('tsd', 'الإدارة الحية', 'dash', 'ops'), L('inbox', 'السلة ومقترحاتي', 'inbox', ['admin', 'engineer', 'clerk', 'coordinator']), L('ask', 'اسأل المنصة', 'chat', ['admin', 'viewer', 'engineer', 'coordinator']), L('chat', 'المحادثة', 'chat', ['admin', 'engineer', 'clerk', 'finance', 'coordinator']), L('work', 'المهام', 'check', 'read'), L('gov', 'الحوكمة والإجراءات', 'book', 'ops')] };
  if (r === 'coordinator') return { key: 'coord', label: 'مساحة منسق المنصة', sub: t || 'التنسيق والمتابعة', icon: 'target', unit: 'PRJ',
    main: [L('coord', 'مركز التنسيق', 'target', ['admin', 'coordinator']), L('inbox', 'السلة', 'inbox', ['admin', 'engineer', 'clerk', 'coordinator']), L('ask', 'اسأل المنصة', 'chat', ['admin', 'viewer', 'engineer', 'coordinator']), L('chat', 'المحادثة', 'chat', ['admin', 'engineer', 'clerk', 'finance', 'coordinator']), L('quality', 'جودة البيانات', 'check', 'read'), L('work', 'المهام والطلبات', 'check', 'read'), L('fm', 'المتابعة', 'pulse', 'ops'), L('insights', 'مؤشرات المحفظة', 'chart', 'read'), L('coord/guide', 'دليل المنسق', 'book', ['admin', 'coordinator'])] };
  if (r === 'finance') return { key: 'fin', label: 'مساحة المالية', sub: t || 'المستخلصات والصرف', icon: 'coins', unit: null,
    main: [L('payments', 'المستخلصات', 'coins', 'read'), L('projects', 'المشاريع', 'folder', 'read'), L('today', 'يومي', 'sun', 'read')] };
  if (r === 'clerk') return { key: 'clerk', label: 'المساحة الإدارية', sub: t || 'المستندات والمتابعة', icon: 'doc', unit: null,
    main: [L('today', 'يومي', 'sun', 'read'), L('chat', 'المحادثة', 'chat', ['admin', 'engineer', 'clerk', 'finance', 'coordinator']), L('inbox', 'السلة', 'inbox', ['admin', 'engineer', 'clerk', 'coordinator']), L('records', 'المستندات والاعتمادات', 'doc', 'read'), L('projects', 'المشاريع', 'folder', 'read'), L('work', 'المهام والطلبات', 'check', 'read'), L('me', 'إنجازاتي', 'users', ['engineer', 'clerk'])] };
  if (r === 'head') return { key: 'head', label: 'مساحة رئيس القسم', sub: t || ('قسم ' + UNAME(u)), icon: 'shield', unit: u,
    main: [L('tsd', 'لوحة الإدارة', 'dash', 'ops'), L('ops', 'البلاغات والطلبات', 'inbox'), L('fm', 'المتابعة', 'pulse', 'ops')] };
  if (r === 'facility') return { key: 'fac', label: 'مساحة مدير المرفق', sub: t || 'منشآتي', icon: 'hospital', unit: u,
    main: [L('fm/mine', 'جولتي', 'pulse', 'ops'), L('fm', 'المتابعة', 'pulse', 'ops'), L('ops', 'البلاغات والطلبات', 'inbox'), L('map', 'الخريطة', 'map', 'read')] };
  if (r === 'tech') return { key: 'tech', label: 'مساحة القسم', sub: t || ('قسم ' + UNAME(u)), icon: 'wrench', unit: u,
    main: [L('ops', 'البلاغات والطلبات', 'inbox'), L('fm', 'المتابعة', 'pulse', 'ops')] };
  if (r === 'contractor') return { key: 'con', label: 'بوابة المقاولين', sub: t || 'مشاريعي', icon: 'building', unit: null,
    main: [L('c', 'مشاريعي', 'folder', 'con'), L('c/sub', 'طلبات الاعتماد', 'stamp', 'con'), L('c/docs', 'المستندات والمخططات', 'doc', 'con')] };
  if (r === 'requester') return { key: 'req', label: 'مساحة المنشأة', sub: t || 'بلاغاتي وطلباتي', icon: 'hospital', unit: null,
    main: [L('ops/mine', 'طلباتي', 'inbox'), L('ops/new', 'طلب جديد', 'plus'), L('services', 'دليل الخدمات', 'book')] };
  return { key: 'x', label: 'المنصة', sub: '', icon: 'dash', unit: null, main: [] };
}

let projIndex = null;
function shell(inner) {
  const p = session.profile;
  const icon = n => n.startsWith('dot:') ? `<i class="ndot" style="--c:#${n.slice(4)}"></i>` : ico(n);
  const link = n => `<a href="#/${n[0]}" data-nav="${n[0]}">${icon(n[2])}<span>${n[1]}</span><span class="cnt" data-cnt="${n[0]}"></span></a>`;
  let opened = []; try { opened = JSON.parse(localStorage.getItem('ahc_open') || '[]'); } catch (e) { }
  // القائمة تتشكل بحسب منصب المستخدم: مساحته أولاً، ثم قسمه، ثم «الأقسام» و«المزيد» مطويّاً
  const P = persona(), shown = new Set();
  const pick = arr => arr.filter(n => n && allow(n[3])).filter(n => !shown.has(n[0]) && shown.add(n[0]));
  const links = () => { shown.clear();
    const main = pick(P.main), unitSubs = P.unit ? pick([['dept/' + P.unit, 'لوحة القسم', 'dash', 'ops'], ...SUBS(P.unit)]) : [];
    const D = DEPTS.find(d => d[0] === P.unit);
    const pool = [...TOP, ...(allow('ops') ? [['units', 'كل الأقسام', 'building', 'ops']] : []), ...(P.unit !== 'PRJ' && canRead() ? SUBS('PRJ').filter(x => !x[0].startsWith('dept/')) : []), ...SYS.filter(n => !['settings', 'admin'].includes(n[0]))];
    const more = pick(pool);
    return `<div class="pspace"><i>${ico(P.icon)}</i><div><small>${esc(P.label)}</small><b>${esc(P.sub)}</b></div></div>`
      + main.map(link).join('')
      + (unitSubs.length ? `<div class="sec">${P.unit === 'PRJ' && role() !== 'admin' ? 'عملي' : 'قسمي'} — ${esc(D ? D[1] : '')}</div><div class="nunit" style="--c:#${D ? D[2] : '27A8DF'}">${unitSubs.map(link).join('')}</div>` : '')
      + (more.length ? `<div class="nmore ${openMore ? 'open' : ''}"><button class="sec smore" data-more>المزيد <span>${more.length}</span>${ico('chev')}</button><div class="nsub">${more.map(link).join('')}</div></div>` : ''); };
  const r0 = () => role();
  const tiles = () => { const inBar = new Set(bottomFor().map(b => b[0])), seen = new Set();
    const T = [...P.main, ['work', 'المهام والطلبات', 'check', 'read'], ['insights', 'مؤشرات المحفظة', 'chart', 'read'], ['report', 'التقارير', 'doc', 'read'], ['map', 'الخريطة', 'map', 'read'], ['library', 'المكتبة الفنية', 'book', 'any'], ['services', 'دليل الخدمات', 'book', 'any'], ['settings', 'الإعدادات', 'bell', 'any']]
      .filter(n => n && allow(n[3]) && !inBar.has(n[0]) && !seen.has(n[0]) && !seen.has(n[1]) && seen.add(n[0]) && seen.add(n[1])).slice(0, r0() === 'engineer' ? 6 : 8);
    return T.length ? `<div class="shgrid">${T.map(n => `<a href="#/${n[0]}" data-nav="${n[0]}"><i>${icon(n[2])}</i><span>${n[1]}</span><span class="cnt" data-cnt="${n[0]}"></span></a>`).join('')}</div>` : ''; };
  let openMore = false; try { openMore = localStorage.getItem('ahc_more') === '1'; } catch (e) { }
  const mini = (() => { try { return localStorage.getItem('ahc_mini') === '1'; } catch (e) { return false; } })();
  app.innerHTML = `<div class="app2 ${mini ? 'mini' : ''}" id="app2">
    <aside class="side"><a class="brand" href="#/${home()}"><img src="assets/logo-sm.png" alt="" width="96" height="34"><div><b>إدارة الخدمات الفنية</b><small>تجمع الأحساء الصحي</small></div></a>
      <nav class="snav">${links()}</nav>
      <button class="fold" id="fold" title="طيّ القائمة">${ico('fold')}</button></aside>
    <div class="mainwrap">
      <div class="topbar"><button type="button" class="tback" id="tback" aria-label="رجوع" hidden>${ico('back')}</button><div class="gsearch" id="gsearch" ${role() === 'contractor' ? 'hidden' : ''}>${ico('search')}<span>ابحث عن صفحة أو مشروع أو قسم…</span><kbd>⌘K</kbd></div><span class="sp"></span>${['admin', 'viewer', 'head'].includes(role()) ? `<a class="askbtn rpbtn" href="#/achievements" title="تقرير إنجاز 26">${ico('chart')}<span>تقرير إنجاز 26</span></a>` : ''}${ASK_ROLES.includes(role()) ? `<a class="askbtn" href="#/ask" title="اسأل المنصة">${ico('sparkle')}<span>اسأل المنصة</span></a>` : ''}${['admin', 'engineer', 'clerk', 'finance', 'coordinator'].includes(role()) ? `<a class="chatbtn" href="#/chat" title="المحادثة">${ico('chat')}<span class="cnt" data-cnt="chat"></span></a>` : ''}<button class="btn primary newbtn" id="newBtn" title="إنشاء جديد من أي مكان (N)">＋ <span>جديد</span></button><span id="bellhost"></span>
        <div class="user" id="userBtn" tabindex="0" role="button" aria-haspopup="menu"><div><b>${esc(p?.full_name || '')}</b><small>${esc(p?.title || ROLES[role()] || '')}</small></div><div class="av">${esc((p?.full_name || '?').trim().charAt(0))}</div>
          <div class="umenu" id="umenu" role="menu"><div class="umh"><b>${esc(p?.full_name || '')}</b><small>${esc(P.label)}</small></div>${[['settings', 'الإعدادات والإشعارات', 'bell', 'any'], ['admin', 'إدارة النظام', 'cog', 'admin']].filter(n => allow(n[3])).map(n => `<a href="#/${n[0]}" role="menuitem">${ico(n[2])}<span>${n[1]}</span></a>`).join('')}<a href="#" id="logout" role="menuitem">${ico('logout')}<span>خروج</span></a></div></div></div>
      <main id="main">${inner || ''}</main></div></div>
    <nav class="bottom" id="bnav" style="--n:${bottomFor().length}">${bottomFor().map(bItem).join('')}</nav>
    <div class="sheet" id="sheet"><div class="sh"><div class="grip" data-grip></div><div class="shhead"><div class="av">${esc((p?.full_name || '?').trim().charAt(0))}</div><div><b>${esc(p?.full_name || '')}</b><small>${esc(P.label)}${P.sub ? ' · ' + esc(P.sub) : ''}</small></div><button type="button" class="x" data-shx aria-label="إغلاق">✕</button></div>${tiles()}${links()}<div class="sec">الحساب</div>${standalone ? '' : `<a href="#" id="instApp">${ico('phone')}<span>ثبّت المنصة على جوالك</span></a>`}${[['settings', 'الإعدادات والإشعارات', 'bell', 'any'], ['admin', 'إدارة النظام', 'cog', 'admin']].filter(n => allow(n[3])).map(link).join('')}<a href="#" id="logout2">${ico('logout')}<span>خروج</span></a></div></div>`;
  const out = async () => { snapClear(); await sb.auth.signOut(); location.hash = ''; boot(); };
  const NEW = async () => role() === 'contractor' ? (await import('./cportal.js')).cNew() : role() === 'coordinator' ? (await import('./coord.js')).coordNew() : (await import('./create.js')).openCreate();
  $('#newBtn').onclick = NEW;
  $('#logout').onclick = e => { e.preventDefault(); out(); }; $('#logout2').onclick = e => { e.preventDefault(); out(); };
  const ub = $('#userBtn'); ub.onclick = e => { if (e.target.closest('#umenu a')) return ub.classList.remove('open'); ub.classList.toggle('open'); }; ub.onkeydown = e => { if (e.key === 'Enter') ub.classList.toggle('open'); if (e.key === 'Escape') ub.classList.remove('open'); };
  document.addEventListener('click', e => { if (!e.target.closest('#userBtn')) ub.classList.remove('open'); });
  $$('[data-more]').forEach(b => b.onclick = e => { e.preventDefault(); const g = b.closest('.nmore'); const o = !g.classList.contains('open'); $$('.nmore').forEach(x => x.classList.toggle('open', o)); try { localStorage.setItem('ahc_more', o ? '1' : '0'); } catch (er) { } });
  $('#fold').onclick = () => { const a = $('#app2'); a.classList.toggle('mini'); try { localStorage.setItem('ahc_mini', a.classList.contains('mini') ? '1' : '0'); } catch (e) { } };
  // لوحة «المزيد»: تُفتح بخطوة في السجل فيغلقها زر الرجوع، وروابطها تحل محل تلك الخطوة
  const sheet = $('#sheet'), shOpen = () => { if (sheet.classList.contains('show')) return; sheet.classList.add('show'); if (isTouch.matches) history.pushState({ ahcSheet: 1 }, ''); };
  const shClose = (nav) => { if (!sheet.classList.contains('show')) return; sheet.classList.remove('show'); if (history.state?.ahcSheet) { if (nav) { history.replaceState(null, '', nav); dispatchEvent(new HashChangeEvent('hashchange')); } else history.back(); } else if (nav) location.hash = nav; };
  addEventListener('popstate', () => { if (!history.state?.ahcSheet) sheet.classList.remove('show'); });
  $('#moreBtn').onclick = e => { e.preventDefault(); sheet.classList.contains('show') ? shClose() : shOpen(); };
  sheet.addEventListener('click', e => { if (e.target.closest('[data-tg]')) return; const a = e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href') !== '#') { e.preventDefault(); shClose(a.getAttribute('href')); return; }
    if (e.target === sheet || a || e.target.closest('[data-shx]')) shClose(); });
  // إزالة تكرار الروابط بين شبكة الاختصارات والقائمة في اللوحة
  { const tk = new Set($$('.shgrid a').map(a => a.dataset.nav)); $$('.sheet .sh > a[data-nav]').forEach(a => { if (tk.has(a.dataset.nav)) a.remove(); }); }
  const fab = $('#fabBtn'); if (fab) fab.onclick = async () => { try { navigator.vibrate?.(8); } catch (e) { } NEW(); };
  const ia = $('#instApp'); if (ia) ia.onclick = e => { e.preventDefault(); e.stopPropagation(); installApp(); };
  $('#tback').onclick = () => { if (navDepth > 0) history.back(); else location.hash = '#/' + home(); };
  // النقر على تبويب الشريط السفلي النشط يعيد الصفحة إلى أعلاها
  $$('#bnav a[data-nav]').forEach(a => a.addEventListener('click', e => { if (a.classList.contains('on') && a.id !== 'moreBtn') { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); } }));
  // فتح وإغلاق صفحات القسم في القائمة دون الانتقال
  document.querySelectorAll('[data-tg]').forEach(t => t.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); const c = t.dataset.tg;
    $$(`.ngrp[data-grp="${c}"]`).forEach(g => g.classList.toggle('open')); const isOpen = $(`.snav .ngrp[data-grp="${c}"]`)?.classList.contains('open');
    try { let o = JSON.parse(localStorage.getItem('ahc_open') || '[]'); o = isOpen ? [...new Set([...o, c])] : o.filter(x => x !== c); localStorage.setItem('ahc_open', JSON.stringify(o)); } catch (er) { } }));
  $('#gsearch').onclick = openPalette;
  document.addEventListener('keydown', e => { if (role() === 'contractor') return; if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); } if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey && !/input|textarea|select/i.test(document.activeElement?.tagName || '') && !document.querySelector('.mwrap')) { e.preventDefault(); import('./create.js').then(m => m.openCreate()); } });
  opsCounts();
  import('./chat.js').then(c => c.startChatBadge()).catch(() => { });
  if (canRead() || ['facility', 'tech', 'requester', 'contractor'].includes(role())) import('./notif.js').then(n => { n.mountBell($('#bellhost')); n.registerSW(); });
}
// عدّادات القائمة: الجديد غير المستلم في كل قسم (يظهر بجانب القسم)، وطلباتي المنتظرة لتأكيدي
async function opsCounts() {
  try { if (!(canRead() || OPS_ROLES.includes(role()) || role() === 'requester')) return;
    const { data } = await sb.from('ops_items').select('unit,status,requester_id,created_by').in('status', ['new', 'verify']).limit(2000);
    const c = {}; (data || []).forEach(i => { if (i.status === 'new') c['dept/' + i.unit] = (c['dept/' + i.unit] || 0) + 1; if (i.status === 'verify' && (i.requester_id === session.user.id || i.created_by === session.user.id)) { c.ops = (c.ops || 0) + 1; c['ops/mine'] = (c['ops/mine'] || 0) + 1; } });
    setCounts(c); } catch (e) { }
}
function setNav(k) {
  let key = ALIAS[k] || k;
  if (!$$(`[data-nav="${key}"]`).length && key.startsWith('dept/')) key = key.split('/').slice(0, 2).join('/');
  if (!$$(`[data-nav="${key}"]`).length && key.startsWith('dept/')) key = 'tsd';
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.getAttribute('data-nav') === key));
  // القسم الذي فيه الصفحة الحالية يتفتح تلقائياً (المشروع داخل قسم المشاريع)
  $$('.ngrp').forEach(g => { if (g.querySelector('a.on')) g.classList.add('open', 'cur'); else g.classList.remove('cur'); });
  $('#sheet')?.classList.remove('show');
}
export function setCounts(map) { Object.entries(map).forEach(([k, v]) => $$(`[data-cnt="${k}"]`).forEach(el => { el.textContent = v || ''; el.classList.toggle('show', !!v); })); }
// فهرس المحتوى للبحث الموحد: المعايير والمواد والقواعد والإجراءات والأدلة وتعليمات العمل وبنود المقطوعية واشتراطات التسليم والمرجع الفني
let contentIdx = null;
async function buildContentIdx() {
  const safe = p => Promise.resolve(p).then(r => r || []).catch(() => []), Q = x => safe(q(x));
  const [stds, mats, rules, procs, mans, ls, ho] = await Promise.all([Q(sb.from('standards').select('code,title,en,tokens,kind').eq('active', true)), Q(sb.from('materials').select('code,name,makers,category,spec').eq('active', true)),
    Q(sb.from('gov_rules').select('code,title,statement').eq('active', true)), Q(sb.from('gov_processes').select('code,title,goal')), Q(sb.from('manual_templates').select('code,title,scope,cat')),
    Q(sb.from('ls_items').select('code,title,descr').eq('active', true)), Q(sb.from('handover_reqs').select('code,title,descr').eq('active', true))]);
  const svcs = await Q(sb.from('services').select('code,title,summary,keywords,status').eq('active', true));
  const dts = await safe(import('./details.js').then(m => m.detailIndex));
  const out = [
    ...svcs.map(s => ({ r: 0, code: s.code, name: s.title, kind: s.status === 'planned' ? 'دليل الخدمات (قيد الإعداد)' : 'دليل الخدمات', icon: 'book', link: '#/services/' + s.code, s: [s.code, s.title, s.summary, ...(s.keywords || [])].join(' ') })),
    ...dts.map(d => ({ r: 0, code: d.code, name: d.title, kind: 'المرجع المصوّر', icon: 'ruler', link: '#/details/' + d.code, s: [d.code, d.title, d.sum, d.kw].join(' ') })),
    ...stds.map(s => ({ r: 1, code: s.code, name: s.title, kind: s.kind === 'internal' ? 'معيار التجمع' : 'كود / مواصفة', icon: s.kind === 'internal' ? 'shield' : 'book', link: 'std:' + s.code, s: [s.code, s.title, s.en, ...(s.tokens || [])].join(' ') })),
    ...mats.map(m => ({ r: 2, code: m.code, name: `${m.name} — ${(m.makers || []).join('، ')}`, kind: 'مادة معتمدة', icon: 'stamp', link: 'mat:' + m.code, s: [m.code, m.name, m.category, m.spec, ...(m.makers || [])].join(' ') })),
    ...rules.map(r => ({ r: 3, code: r.code, name: r.title, kind: 'قاعدة حوكمة', icon: 'shieldok', link: 'rule:' + r.code, s: [r.code, r.title, r.statement].join(' ') })),
    ...procs.map(p => ({ r: 3, code: p.code, name: p.title, kind: 'إجراء', icon: 'book', link: '#/gov/sop/' + p.code, s: [p.code, p.title, p.goal].join(' ') })),
    ...mans.map(m => ({ r: 4, code: m.scope === 'wi' ? m.code : '', name: m.title, kind: m.scope === 'wi' ? 'تعليمات عمل' : m.scope === 'facility' ? 'قالب دليل منشأة' : 'دليل عام', icon: 'file', link: m.scope === 'facility' ? '#/manuals' : '#/manuals/g/' + m.code, s: [m.code, m.title, m.cat].join(' ') })),
    ...ls.map(i => ({ r: 5, code: i.code, name: i.title, kind: 'بند مقطوعية', icon: 'coins', link: isAdmin() ? '#/admin/lumpsum' : '#/library', s: [i.code, i.title, i.descr].join(' ') })),
    ...ho.map(h => ({ r: 5, code: h.code, name: h.title, kind: 'اشتراط تسليم', icon: 'clipok', link: '#/handover', s: [h.code, h.title, h.descr].join(' ') })),
  ];
  try { if (REF.loaded) Object.values(REF.byItem || {}).forEach(it => out.push({ r: 6, code: it.code, name: it.ar, kind: 'المرجع الفني', icon: 'ruler', link: '#/ref/' + String(it.code).replace(/\s+/g, '-'), s: [it.code, it.ar, it.en].join(' ') })); } catch (e) { }
  return out;
}
async function openPalette() {
  if ($('.pal')) return;
  if (!projIndex) { try { projIndex = canRead() ? await q(sb.from('projects').select('id,name,ref,stage,category').eq('archived', false).order('name')) : []; } catch (e) { projIndex = []; } }
  let opsIdx = []; try { if (canRead() || OPS_ROLES.includes(role())) { const { data } = await sb.from('ops_items').select('id,ref,title,unit,status').order('id', { ascending: false }).limit(400); opsIdx = data || []; } } catch (e) { }
  if (!contentIdx) contentIdx = buildContentIdx();
  const pages = NAV.filter(n => n[0] !== 'sec' && allow(n[3])).map(n => ({ id: null, name: (n[0].startsWith('dept/') ? 'قسم ' : '') + n[1], link: '#/' + n[0], kind: n[0].startsWith('dept/') ? 'قسم' : 'صفحة' }));
  const w = document.createElement('div'); w.className = 'pal'; w.innerHTML = `<div class="box"><input id="palq" placeholder="ابحث في المشاريع والصفحات والأعمال، والمعايير والمواد والقواعد والإجراءات والأدلة والبنود…" autocomplete="off"><div class="list" id="pall"></div></div>`;
  document.body.appendChild(w); const inp = $('#palq', w), list = $('#pall', w); let sel = 0, items = [];
  const norm = s => (s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  let CI = []; contentIdx.then(x => { CI = x; if (inp.value.trim()) render(); }).catch(() => { });
  const render = () => { const qs = norm(inp.value.trim()); const words = qs.split(/\s+/).filter(Boolean); const hit = t => { const n = norm(t); return words.every(w => n.includes(w)); };
    const wb = t => { const n = ' ' + norm(t).replace(/[^\p{L}\p{N}]+/gu, ' '); return words.every(w => n.includes(' ' + w) || n.includes(' ال' + w) || n.includes(' وال' + w)); };
    const ci = qs ? CI.filter(c => hit(c.s)).map(c => ({ c, k: (wb(c.name) ? 0 : wb(c.s) ? 1 : 2) })).sort((a, b) => a.k - b.k || a.c.r - b.c.r).slice(0, 14).map(x => x.c) : [];
    items = qs ? [...projIndex.filter(p => norm(p.name + ' ' + (p.ref || '')).includes(qs)).slice(0, 6).map(p => ({ name: p.name, link: '#/project/' + p.id, kind: p.category || 'مشروع' })), ...opsIdx.filter(o => norm(o.ref + ' ' + o.title).includes(qs)).slice(0, 5).map(o => ({ name: o.title, link: '#/ops/list?id=' + o.id, kind: o.ref })), ...pages.filter(p => norm(p.name).includes(qs)).slice(0, 4), ...ci] : pages.slice(0, 8);
    sel = 0; list.innerHTML = items.map((it, i) => `<a class="res ${i === sel ? 'sel' : ''}" href="${it.link.includes(':') && !it.link.startsWith('#') ? '#' : it.link}" data-i="${i}">${ico(it.icon || (it.id === null && it.kind === 'صفحة' ? 'dash' : 'folder'))}<span>${it.code ? `<b class="ltr cd">${esc(it.code)}</b> ` : ''}${esc(it.name)}</span><small>${esc(it.kind)}</small></a>`).join('') || '<p class="muted" style="padding:14px">لا نتائج</p>'; };
  const close = () => w.remove();
  inp.oninput = render; render(); inp.focus();
  const go = it => { if (/^(std|mat):/.test(it.link)) import('./standards.js').then(m => it.link.startsWith('std:') ? m.openStd(it.link.slice(4)) : m.openMat(it.link.slice(4))); else if (it.link.startsWith('rule:')) import('./gov.js').then(m => m.openPeek(it.link.slice(5))); else location.hash = it.link; close(); };
  list.addEventListener('click', e => { const a = e.target.closest('.res'); if (!a) return; const it = items[+a.dataset.i]; if (it && /^(std|mat|rule):/.test(it.link)) { e.preventDefault(); go(it); } });
  inp.onkeydown = e => { if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, items.length - 1); } else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); } else if (e.key === 'Enter') { if (items[sel]) go(items[sel]); return; } else if (e.key === 'Escape') { close(); return; } else return; $$('.res', list).forEach((a, i) => a.classList.toggle('sel', i === sel)); };
  w.addEventListener('click', e => { if (e.target === w) close(); if (e.target.closest('.res')) close(); });
}

// ---------- شاشات الدخول
function authScreen(mode = 'login') {
  const isLogin = mode === 'login', isReset = mode === 'reset';
  app.innerHTML = `<div class="auth"><div class="authbox">
    <img src="assets/logo.png" alt="" class="alogo">
    <h1>إدارة الخدمات الفنية</h1><p class="muted">تجمع الأحساء الصحي — الأقسام والمشاريع والتشغيل في منصة واحدة</p>
    <form id="af">
      ${!isLogin && !isReset ? field('الاسم الكامل', inp('full_name', '', 'required autocomplete="name"')) : ''}
      ${!isLogin && !isReset ? field('قسمك', `<select name="unit" required><option value="">اختر قسمك…</option>${DEPTS.map(([c, n]) => `<option value="${c}">${n}</option>`).join('')}<option value="-">أخرى أو منشأة صحية</option></select>`) : ''}
      ${field('البريد الإلكتروني', inp('email', '', 'type="email" required autocomplete="email" dir="ltr"'))}
      ${!isReset ? field('كلمة المرور', inp('password', '', 'type="password" required minlength="8" autocomplete="current-password" dir="ltr"')) : ''}
      <button class="btn primary wide" id="asub">${isLogin ? 'دخول' : isReset ? 'إرسال رابط إعادة التعيين' : 'إنشاء حساب'}</button>
    </form>
    <div class="alinks">${isLogin ? `<a href="#" data-m="signup">إنشاء حساب جديد</a> · <a href="#" data-m="reset">نسيت كلمة المرور</a>` : `<a href="#" data-m="login">العودة لتسجيل الدخول</a>`}</div>
    <p class="muted small">الحسابات الجديدة تحتاج اعتماد مدير النظام قبل الوصول للبيانات.</p></div></div>`;
  $$('[data-m]').forEach(a => a.onclick = e => { e.preventDefault(); authScreen(a.getAttribute('data-m')); });
  $('#af').onsubmit = async e => {
    e.preventDefault(); const f = formData(e.target); const btn = $('#asub'); btn.disabled = true;
    try {
      if (isLogin) { const { error } = await sb.auth.signInWithPassword({ email: f.email.trim(), password: f.password }); if (error) throw new Error(error.message.includes('Invalid') ? 'البريد أو كلمة المرور غير صحيحة' : error.message); await boot(); }
      else if (isReset) { const { error } = await sb.auth.resetPasswordForEmail(f.email.trim(), { redirectTo: location.origin + location.pathname }); if (error) throw error; toast('أُرسل رابط إعادة التعيين إلى بريدك'); authScreen('login'); }
      else { const { data, error } = await sb.auth.signUp({ email: f.email.trim(), password: f.password, options: { data: { full_name: f.full_name.trim(), unit: f.unit && f.unit !== '-' ? f.unit : '' } } }); if (error) throw new Error(error.message.includes('already') ? 'هذا البريد مسجل مسبقاً' : error.message); if (data.session) await boot(); else { toast('تم إنشاء الحساب — تحقق من بريدك لتأكيده ثم سجّل الدخول'); authScreen('login'); } }
    } catch (er) { err(er); } finally { btn.disabled = false; }
  };
}
function pendingScreen() {
  shell(`<div class="auth"><div class="authbox"><h1>بانتظار الاعتماد</h1><p>تم إنشاء حسابك (${esc(session.profile?.email || '')}) وهو بانتظار اعتماد مدير النظام وتحديد صلاحياتك. تواصل مع إدارة الخدمات الفنية لتفعيل حسابك (موظفو المنشآت يُفعَّلون كمُبلّغين لرفع البلاغات ومتابعتها)، ثم أعد تحميل الصفحة.</p><button class="btn primary" onclick="location.reload()">إعادة التحميل</button></div></div>`);
}
async function newPasswordScreen() {
  shell(`<div class="auth"><div class="authbox"><h1>كلمة مرور جديدة</h1><form id="pf">${field('كلمة المرور الجديدة', inp('password', '', 'type="password" required minlength="8" dir="ltr"'))}<button class="btn primary wide">حفظ</button></form></div></div>`);
  $('#pf').onsubmit = async e => { e.preventDefault(); const f = formData(e.target); const { error } = await sb.auth.updateUser({ password: f.password }); if (error) return err(error); toast('تم تغيير كلمة المرور'); location.hash = '#/' + home(); route(); };
}

// ---------- التوجيه
async function ensureRef(m) { if (REF.loaded) return; await loadRef(false, msg => { if (m && m.isConnected) m.innerHTML = `<div class="loading"><div class="spin"></div>${esc(msg)}</div>`; }); }
// كل انتقال يأخذ حاوية جديدة: لو ضغط المستخدم صفحة أخرى قبل اكتمال الأولى، تكمل الأولى في حاويتها المنفصلة ولا تكتب فوق الثانية
let mounting = 0, lastPath = null;
function freshMain(path) {
  const old = $('#main'); if (!old) return old; const moved = lastPath !== path; lastPath = path;
  if (!moved && !mounting) return old; if (path.split('/')[0] === 'ref' && old.querySelector('.refwrap')) return old;
  snapHide(); const m = old.cloneNode(false); m._rkey = old._rkey; m.classList.remove('pagein', 'snapwait'); m.append(...old.childNodes); old.replaceWith(m); return m;
}
async function route() {
  if (!session.user) return authScreen('login');
  const r0 = role();
  if (!canRead() && !OPS_ROLES.includes(r0) && !['requester', 'contractor'].includes(r0)) return pendingScreen();
  let h = location.hash.replace(/^#\/?/, '') || home();
  // المقاول: روابط الإشعارات إلى صفحة المشروع تُحوَّل لبوابته، وأي صفحة أخرى إلى «مشاريعي»
  if (r0 === 'contractor') { const pm = h.match(/^project\/([^/?]+)(?:\/(\w+))?/); if (pm) { location.replace('#/c/p/' + pm[1] + (pm[2] === 'submittals' ? '/sub' : pm[2] === 'docs' || pm[2] === 'drawings' ? '/docs' : '')); return; } if (!/^c(\/|\?|$)/.test(h)) { location.replace('#/c'); return; } }
  const top = h.split(/[/?]/)[0];
  if (!canRead() && !allow(ROUTE_ACCESS[top] || 'read')) { location.hash = '#/' + home(); return; }
  if (Array.isArray(ROUTE_ACCESS[top]) && !allow(ROUTE_ACCESS[top])) { location.hash = '#/' + home(); return; }
  const [path, query] = h.split('?'); const params = new URLSearchParams(query || '');
  const parts = path.split('/'); const main = $('#main'); if (!main) shell('');
  trackDepth(parts); const m = freshMain(path); setNav(parts[0] === 'dept' ? parts.slice(0, parts[2] && parts[2] !== 'overview' ? 3 : 2).join('/') : (parts[0] === 'ops' && ['mine', 'new'].includes(parts[1]) && role() === 'requester') ? parts[0] + '/' + parts[1] : parts[0] === 'c' && ['sub', 'docs'].includes(parts[1]) ? 'c/' + parts[1] : parts[0] === 'coord' && parts[1] === 'guide' ? 'coord/guide' : parts[0] === 'fm' && parts[1] === 'mine' && role() === 'facility' ? 'fm/mine' : parts[0]); watch(m);
  const rkey = parts.slice(0, 2).join('/'); if (m._rkey !== rkey && parts[0] !== 'ref') { m._rkey = rkey; markRoute(); m.innerHTML = skeleton(parts[0] === 'project' ? 'page' : ['dashboard', 'today', 'performance', 'me', 'tsd', 'dept', 'exec', 'units'].includes(parts[0]) ? 'page' : 'list'); m.classList.remove('pagein'); void m.offsetWidth; m.classList.add('pagein'); snapShow(m, rkey, parts[0]); }
  mounting++; seen(parts[0]);
  try {
    if (HUBR[parts[0]]) { const H = await import('./hub.js'); const hub = HUBR[parts[0]]; await H.mountHub(m, hub, parts[0] === hub ? (params.get('t') || '') : parts[0], params); }
    else if (parts[0] === 'library') { const { mountLibrary } = await import('./library.js'); mountLibrary(m); }
    else if (parts[0] === 'agreements') { const { mountAgreements } = await import('./agreements.js'); await mountAgreements(m, parts[1] || null); }
    else if (parts[0] === 'deptmanuals') { const { mountDeptManuals } = await import('./deptmanual.js'); await mountDeptManuals(m); }
    else if (parts[0] === 'details') { const { mountDetails } = await import('./details.js'); await mountDetails(m, parts[1] || null, params); }
    else if (parts[0] === 'services') { const { mountServices } = await import('./services.js'); await mountServices(m, parts[1] || null, params); }
    else if (parts[0] === 'standards') { const { mountStandards } = await import('./standards.js'); await mountStandards(m, params); }
    else if (parts[0] === 'minutes') { const { mountMinutes } = await import('./minutes.js'); await mountMinutes(m, parts[1] || '', params); }
    else if (parts[0] === 'coord') { const { mountCoord } = await import('./coord.js'); await mountCoord(m, parts[1] || '', params); }
    else if (parts[0] === 'today') { const { mountToday } = await import('./today.js'); await mountToday(m, params); }
    else if (parts[0] === 'dashboard') { const { mountDashboard } = await import('./projects.js'); await mountDashboard(m); }
    else if (parts[0] === 'projects') { const { mountProjects } = await import('./projects.js'); await mountProjects(m, params); }
    else if (parts[0] === 'project') { if (['boq', 'specs'].includes(parts[2])) await ensureRef(m); const { mountProject } = await import('./projects.js'); await mountProject(m, parts[1], parts[2] || 'overview', parts[3]); }
    else if (parts[0] === 'studies') { if (parts[1]) await ensureRef(m); const st = await import('./studies.js'); if (parts[1]) await st.mountStudy(m, parts[1], parts[2], parts[3]); else await st.mountStudies(m, params); }
    else if (parts[0] === 'handover') { const { mountHandover } = await import('./handover.js'); await mountHandover(m); }
    else if (parts[0] === 'spec') { await ensureRef(m); const { mountSpec } = await import('./studies.js'); await mountSpec(m, parts[1], params); }
    else if (parts[0] === 'tasks') { const { mountTasks } = await import('./tasks.js'); await mountTasks(m, params); }
    else if (parts[0] === 'requests') { const { mountRequests } = await import('./tasks.js'); await mountRequests(m, params); }
    else if (parts[0] === 'challenges') { const { mountChallenges } = await import('./challenges.js'); await mountChallenges(m, params); }
    else if (parts[0] === 'payments') { const { mountPayments } = await import('./payments.js'); await mountPayments(m, params); }
    else if (parts[0] === 'treports') { const { mountTReports } = await import('./treports.js'); await mountTReports(m, params); }
    else if (parts[0] === 'treport') { const t = await import('./treports.js'); if (parts[1] === 'new') await t.mountTReportEditor(m, null, params); else if (parts[2] === 'edit') await t.mountTReportEditor(m, parts[1], params); else await t.mountTReport(m, parts[1]); }
    else if (parts[0] === 'documents') { const { mountDocsAll } = await import('./docs.js'); await mountDocsAll(m, params); }
    else if (parts[0] === 'drawings') { const { mountDrawingsAll } = await import('./docs.js'); await mountDrawingsAll(m, params); }
    else if (parts[0] === 'performance') { const pf = await import('./perf.js'); if (parts[1]) await pf.mountPerson(m, parts[1], params); else await pf.mountPerformance(m, params); }
    else if (parts[0] === 'myupdate') { const { mountMyUpdate } = await import('./workbench.js'); await mountMyUpdate(m, params); }
    else if (parts[0] === 'c') { const { mountCPortal } = await import('./cportal.js'); await mountCPortal(m, parts, params); }
    else if (parts[0] === 'contractors') { const { mountContractors } = await import('./contractors.js'); await mountContractors(m); }
    else if (parts[0] === 'chat') { const { mountChat } = await import('./chat.js'); await mountChat(m, params); }
    else if (parts[0] === 'mine') { const { mountMine } = await import('./myprojects.js'); await mountMine(m, params); }
    else if (parts[0] === 'inbox') { const { mountInbox } = await import('./inbox.js'); await mountInbox(m, params); }
    else if (parts[0] === 'achievements') { const { mountAchievements } = await import('./achv.js'); await mountAchievements(m); }
    else if (parts[0] === 'qr') { const { mountQR } = await import('./qr.js'); await mountQR(m, params); }
    else if (parts[0] === 'ask') { const { mountAsk } = await import('./ask.js'); await mountAsk(m, params); }
    else if (parts[0] === 'insights') { const { mountInsights } = await import('./insights.js'); await mountInsights(m, params); }
    else if (parts[0] === 'quality') { const { mountQuality } = await import('./workbench.js'); await mountQuality(m, params); }
    else if (parts[0] === 'me') { const { mountMyWork } = await import('./perf.js'); await mountMyWork(m, params); }
    else if (parts[0] === 'open') { const k = parts[1], id = parts[2]; history.replaceState(null, '', location.pathname + location.search + '#/today'); setNav('today'); const { mountToday } = await import('./today.js'); await mountToday(m, new URLSearchParams()); const { openQuick } = await import('./quick.js'); openQuick({ q: { k, id: /^\d+$/.test(id) ? +id : id }, link: '#/today' }, () => route()); }
    else if (parts[0] === 'exec') { const { mountExec } = await import('./exec.js'); await mountExec(m); }
    else if (parts[0] === 'units') { const { mountUnits } = await import('./depts.js'); await mountUnits(m); }
    else if (parts[0] === 'tsd') { const d = await import('./depts.js'); if (parts[1] === 'report') await d.mountTSDReport(m, params); else await d.mountTSD(m); }
    else if (parts[0] === 'dept') { const { mountDept } = await import('./depts.js'); await mountDept(m, parts[1], parts[2] || 'overview', params); }
    else if (parts[0] === 'fleet') { const { mountMyFleet } = await import('./fleet.js'); await mountMyFleet(m); }
    else if (parts[0] === 'ops') { const { mountOps } = await import('./ops.js'); await mountOps(m, parts[1] || '', params); }
    else if (parts[0] === 'fm') { const { mountFM } = await import('./fm.js'); await mountFM(m, parts[1] || 'home', params); }
    else if (parts[0] === 'manuals') { const { mountManuals } = await import('./manuals.js'); await mountManuals(m, parts[1] || null, params, parts[2]); }
    else if (parts[0] === 'gov') { const { mountGov } = await import('./gov.js'); await mountGov(m, parts[1] || 'start', parts[2] || null, params); }
    else if (parts[0] === 'map') { const { mountMap } = await import('./map.js'); await mountMap(m, params); }
    else if (parts[0] === 'briefs') { const br = await import('./briefs.js'); if (parts[1]) await br.mountBrief(m, +parts[1], params); else await br.mountBriefs(m, params); }
    else if (parts[0] === 'leaves') { const { mountLeaves } = await import('./leaves.js'); await mountLeaves(m, params); }
    else if (parts[0] === 'settings') { const { mountSettings } = await import('./notif.js'); await mountSettings(m); }
    else if (parts[0] === 'submittals') { const { mountSubmittals } = await import('./docs.js'); await mountSubmittals(m, params); }
    else if (parts[0] === 'report') { const { mountReport } = await import('./report.js'); await mountReport(m, parts[1] || 'general', params); }
    else if (parts[0] === 'ref') { await ensureRef(m); const { mountRef } = await import('./ref.js'); const code = parts[1] ? parts[1].replace(/-/g, ' ') : null; if (!m.querySelector('.refwrap')) mountRef(m, code); else if (code) { const { go } = await import('./ref.js'); go(code); } }
    else if (parts[0] === 'admin') { if (!isAdmin()) return location.hash = '#/dashboard'; const { mountAdmin } = await import('./admin.js'); await mountAdmin(m, parts[1] || 'users'); }
    else location.hash = '#/' + home();
    if (!m.isConnected) return;
    if (m.querySelector('[data-lnew]')) import('./create.js').then(c => c.bindListNew(m));
    snapSave(rkey, parts[0]);
  } catch (e) { if (!m.isConnected) return; snapHide(); err(e); m.innerHTML = `<div class="empty-boq">تعذّر التحميل: ${esc(e.message || e)}<br><button class="btn mt8" data-retry>إعادة المحاولة</button></div>`; $('[data-retry]', m).onclick = () => { m._rkey = ''; route(); }; }
  finally { mounting--; }
}
// ===== فتح فوري: آخر صورة محفوظة للصفحة (على هذا الجهاز ولهذا المستخدم) تظهر فوراً، والصفحة الحقيقية تُبنى خلفها ثم تحل محلها
const SNAPK = 'ahc_snap1:', SNAP_MAX = 400000, SNAP_N = 16, SNAP_SKIP = ['ask', 'chat', 'new', 'settings', 'ref', 'c', 'qr'];
const snapKey = k => SNAPK + (session.user?.id || '') + ':' + k;
let snapObs = null, snapSaveT = null, snapT = null;
function snapHide() { snapObs?.disconnect(); snapObs = null; clearTimeout(snapT); $('#snapov')?.remove(); $('#main')?.classList.remove('snapwait'); }
function snapShow(m, rkey, top) {
  snapHide(); if (SNAP_SKIP.includes(top)) return;
  let html = null; try { html = localStorage.getItem(snapKey(rkey)); } catch (e) { } if (!html) return;
  const cs = getComputedStyle(m), ov = document.createElement('div');
  ov.id = 'snapov'; ov.className = 'snapov'; ov.setAttribute('aria-hidden', 'true'); ov.innerHTML = html;
  ov.querySelectorAll('*').forEach(e => { for (const at of [...e.attributes]) if (at.name === 'id' || at.name === 'name' || at.name === 'for' || at.name.startsWith('data-')) e.removeAttribute(at.name); if (e.matches('input,textarea,select,button')) e.disabled = true; });
  ['flex', 'padding', 'maxWidth', 'width', 'margin', 'boxSizing'].forEach(k => ov.style[k] = cs[k]);
  m.after(ov); m.classList.add('snapwait');
  const ready = () => m.children.length && !m.querySelector(':scope > .skw, :scope > .loading');
  let qt; snapObs = new MutationObserver(() => { clearTimeout(qt); if (ready()) qt = setTimeout(snapHide, 150); });
  snapObs.observe(m, { childList: true, subtree: true }); snapT = setTimeout(snapHide, 8000);
}
function snapSave(rkey, top) {
  if (SNAP_SKIP.includes(top)) return; clearTimeout(snapSaveT);
  snapSaveT = setTimeout(() => {
    const m = $('#main'); if (!m || m._rkey !== rkey || m.classList.contains('snapwait') || m.querySelector(':scope > .skw, :scope > .loading, :scope > .empty-boq')) return;
    const h = m.innerHTML; if (h.length > SNAP_MAX) return; const k = snapKey(rkey);
    try { let ix = JSON.parse(localStorage.getItem('ahc_snapidx') || '[]').filter(x => x !== k); ix.unshift(k); ix.slice(SNAP_N).forEach(x => localStorage.removeItem(x)); ix = ix.slice(0, SNAP_N);
      localStorage.setItem(k, h); localStorage.setItem('ahc_snapidx', JSON.stringify(ix)); }
    catch (e) { try { Object.keys(localStorage).filter(x => x.startsWith(SNAPK)).forEach(x => localStorage.removeItem(x)); localStorage.removeItem('ahc_snapidx'); } catch (e2) { } }
  }, 1800);
}
export function snapClear() { try { Object.keys(localStorage).filter(x => x.startsWith(SNAPK)).forEach(x => localStorage.removeItem(x)); localStorage.removeItem('ahc_snapidx'); } catch (e) { } }
window.addEventListener('hashchange', route);
// ===== سلوك تطبيق الجوال: الرجوع، لوحة المفاتيح، ظل الشريط العلوي، السحب لإغلاق اللوحات، طيّ التصفية
let navDepth = -1, lastHash = '';
function trackDepth(parts) {
  const roots = new Set([...bottomFor().map(b => b[0]), home()]), key = parts.join('/') || home();
  if (location.hash !== lastHash) { navDepth = roots.has(key) || roots.has(parts[0]) && parts.length === 1 ? 0 : navDepth + 1; lastHash = location.hash; }
  const b = $('#tback'); if (b) b.hidden = navDepth <= 0 && (roots.has(key) || roots.has(parts[0]));
  document.body.classList.toggle('has-back', !!b && !b.hidden);
}
const isTouch = matchMedia('(max-width:900px)');
// إخفاء الشريط السفلي فقط والكيبورد ظاهر فعلاً (iOS يُبقي الحقل مركّزاً بعد إخفاء الكيبورد، فلا يُعتمد على التركيز وحده)
const EDIT = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=button]):not([type=submit]),textarea,[contenteditable]';
let maxH = innerHeight;
function updKb() { if (!isTouch.matches) return document.body.classList.remove('kb'); const h = window.visualViewport ? visualViewport.height : innerHeight; if (h > maxH) maxH = h; maxH = Math.max(maxH, innerHeight);
  const ed = document.activeElement?.matches?.(EDIT); document.body.classList.toggle('kb', !!ed && maxH - h > 140); }
document.addEventListener('focusin', () => setTimeout(updKb, 350));
document.addEventListener('focusout', () => setTimeout(updKb, 120));
window.visualViewport?.addEventListener('resize', updKb); addEventListener('hashchange', () => setTimeout(updKb, 60));
addEventListener('orientationchange', () => setTimeout(() => { maxH = innerHeight; updKb(); }, 400));
let scT = 0; addEventListener('scroll', () => { if (scT) return; scT = requestAnimationFrame(() => { scT = 0; document.body.classList.toggle('scrolled', scrollY > 6); }); }, { passive: true });
// السحب للأسفل لإغلاق اللوحة السفلية أو النافذة (من المقبض أو رأس النافذة)
(() => { let el = null, y0 = 0, dy = 0, t0 = 0;
  document.addEventListener('touchstart', e => { if (!isTouch.matches) return; const h = e.target.closest('[data-grip],.shhead,.mhead'); if (!h || e.target.closest('button,a,input,select')) return; el = h.closest('.sh,.modal'); if (!el) return; y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); el.style.transition = 'none'; }, { passive: true });
  document.addEventListener('touchmove', e => { if (!el) return; dy = Math.max(0, e.touches[0].clientY - y0); el.style.transform = `translateY(${dy}px)`; }, { passive: true });
  document.addEventListener('touchend', () => { if (!el) return; const t = el, fast = dy > 40 && Date.now() - t0 < 250; el = null; t.style.transition = 'transform .2s ease';
    if (dy > 110 || fast) { t.style.transform = 'translateY(100%)'; setTimeout(() => { t.style.transform = ''; t.style.transition = ''; if (t.classList.contains('sh')) $('#sheet')?.classList.remove('show'); else t.closest('.mwrap')?.close?.(null); }, 190); }
    else { t.style.transform = ''; setTimeout(() => t.style.transition = '', 220); } });
})();
// تثبيت المنصة تطبيقاً على الجوال
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let instEvt = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEvt = e; });
async function installApp() {
  if (instEvt) { instEvt.prompt(); try { await instEvt.userChoice; } catch (e) { } instEvt = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  modal(`<div class="inst"><img src="assets/icon-192.png" alt=""><p>${ios ? 'افتح المنصة في <b>Safari</b> ثم:' : 'من قائمة المتصفح (⋮) اختر:'}</p><ol>${ios ? '<li>اضغط زر <b>المشاركة</b> أسفل الشاشة</li><li>اختر <b>«إضافة إلى الشاشة الرئيسية»</b></li><li>اضغط <b>«إضافة»</b></li>' : '<li><b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b></li><li>أكّد التثبيت</li>'}</ol><p class="muted small">تفتح المنصة بعدها من أيقونتها مثل أي تطبيق، بشاشة كاملة وإشعارات.</p></div>`, { title: 'ثبّت المنصة على جوالك' });
}
// السحب للتحديث في التطبيق المثبّت (لا يوجد زر تحديث في وضع التطبيق)
if (standalone) { let y0 = null, d = 0; const ind = document.createElement('div'); ind.className = 'ptr'; ind.innerHTML = ico('refresh'); document.body.appendChild(ind);
  document.addEventListener('touchstart', e => { y0 = scrollY <= 0 && !document.querySelector('.mwrap,.sheet.show') && !e.target.closest('.bottom,.topbar,input,textarea,select,.in-db,.lmap,.leaflet-container') ? e.touches[0].clientY : null; d = 0; }, { passive: true });
  document.addEventListener('touchmove', e => { if (y0 === null) return; d = Math.max(0, e.touches[0].clientY - y0); const k = Math.min(d, 110); ind.style.transform = `translateY(${k * .7}px) rotate(${k * 3}deg)`; ind.style.opacity = Math.min(1, k / 70); ind.classList.toggle('go', d > 80); }, { passive: true });
  document.addEventListener('touchend', () => { if (y0 === null) return; y0 = null; if (d > 80) { ind.classList.add('spin'); const m = $('#main'); if (m) m._rkey = ''; Promise.resolve(route()).finally(() => setTimeout(() => { ind.classList.remove('spin', 'go'); ind.style.transform = ''; ind.style.opacity = 0; }, 300)); } else { ind.style.transform = ''; ind.style.opacity = 0; ind.classList.remove('go'); } d = 0; });
}
// التصفية على الجوال: البحث ظاهر، وبقية الحقول خلف زر «تصفية» يذكر عدد المفعّل منها
const fOpen = {};
function foldFilters() { if (!isTouch.matches) return;
  $$('#main .filters').forEach(f => { if (f.dataset.fold) return; const ctl = [...f.children].filter(c => !c.classList.contains('ftg'));
    const inputs = ctl.filter(c => c.matches('select,label,.chk,.fld') || c.querySelector?.('select,input[type=checkbox],input[type=date]'));
    if (inputs.length < 3) return; f.dataset.fold = '1'; const key = location.hash.split('?')[0] + '|' + [...$$('#main .filters')].indexOf(f);
    inputs.forEach(c => c.classList.add('fx'));
    const n = () => inputs.reduce((a, c) => a + [...(c.matches('select') ? [c] : c.querySelectorAll('select'))].filter(s => s.selectedIndex > 0).length + [...(c.matches('input') ? [c] : c.querySelectorAll('input[type=checkbox]'))].filter(x => x.checked).length, 0);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ftg'; const lab = () => { const k = n(); b.innerHTML = `${ico('menu')}<span>تصفية</span>${k ? `<em>${k}</em>` : ''}`; }; lab();
    b.onclick = () => { f.classList.toggle('fopen'); fOpen[key] = f.classList.contains('fopen'); };
    if (fOpen[key]) f.classList.add('fopen'); f.appendChild(b); f.addEventListener('change', lab); });
}
let fT = null; new MutationObserver(() => { clearTimeout(fT); fT = setTimeout(foldFilters, 60); }).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
// شارات «المصدر»: كلما ظهرت خانة مصدر في الصفحة تُملأ بالمعايير والمواد المرتبطة بها
let srcT = null; new MutationObserver(() => { clearTimeout(srcT); srcT = setTimeout(() => { if (document.querySelector('.srcslot[data-src]:not([data-done])')) import('./standards.js').then(m => m.decorate(document)).catch(() => { }); }, 120); }).observe(document.body, { childList: true, subtree: true });
// مراقبة صدور نسخة جديدة من المنصة
let verNotified = false;
async function checkVersion() { if (verNotified || !window.AHC_CONFIG?.version) return; try { const t = await (await fetch('config.js?t=' + Date.now(), { cache: 'no-store' })).text(); const m = t.match(/version:\s*"([^"]+)"/); if (m && m[1] !== window.AHC_CONFIG.version) { verNotified = true; let tried = ''; try { tried = sessionStorage.getItem('ahc_ver_try') || ''; } catch (e) { } if (tried === m[1]) return; const b = document.createElement('div'); b.className = 'verbar'; b.innerHTML = '⬆ صدرت نسخة جديدة من المنصة — <b>اضغط هنا للتحديث</b>'; b.onclick = () => { try { sessionStorage.setItem('ahc_ver_try', m[1]); } catch (e) { } location.replace(location.pathname + '?r=' + Date.now() + location.hash); }; document.body.appendChild(b); } } catch (e) { } }
// تغيّر دور المستخدم أثناء جلسته (مثل إسناد دور جديد من «المستخدمون»): يُنبَّه ليحدّث الصفحة فتظهر واجهته الجديدة
let roleT = 0, roleNotified = false;
async function checkRole() { if (roleNotified || !session.user || Date.now() - roleT < 60000) return; roleT = Date.now();
  try { const { data } = await sb.from('profiles').select('role').eq('id', session.user.id).maybeSingle(); if (!data?.role || data.role === session.profile?.role) return; roleNotified = true;
    const b = document.createElement('div'); b.className = 'verbar'; b.innerHTML = '⬆ تغيّرت صلاحياتك في المنصة — <b>اضغط هنا لفتح واجهتك الجديدة</b>'; b.onclick = () => { location.hash = '#/'; location.reload(); }; document.body.appendChild(b); } catch (e) { } }
window.addEventListener('hashchange', checkVersion); document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); }); setTimeout(checkVersion, 4000);
window.addEventListener('hashchange', checkRole); document.addEventListener('visibilitychange', () => { if (!document.hidden) checkRole(); }); setInterval(checkRole, 120000);

async function boot() {
  app.innerHTML = '<div class="loading"><div class="spin"></div>جارٍ التحميل…</div>';
  await loadSession();
  if (!session.user) return authScreen('login');
  shell(''); route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  setTimeout(installHint, 3500); setTimeout(pushHint, 7000);
  // تحميل مسبق للصفحات الأكثر استخداماً في وقت الفراغ، فيصير التنقل بينها فورياً
  const idle = window.requestIdleCallback || (f => setTimeout(f, 2500));
  idle(() => { [() => import('./today.js'), () => import('./projects.js'), () => import('./inbox.js'), () => import('./depts.js'), () => import('./ops.js'), () => import('./fm.js')].forEach((f, i) => setTimeout(() => f().catch(() => { }), i * 400)); });
}
// تنبيه التثبيت: مرة لكل 30 يوماً لمن يفتح المنصة من متصفح الجوال دون تثبيتها
function installHint() {
  if (standalone || !isTouch.matches || !session.user || document.querySelector('.ihint')) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);
  if (!ios && !instEvt) return;
  try { if (Date.now() - Number(localStorage.getItem('ahc_ihint') || 0) < 30 * 864e5) return; } catch (e) { }
  const b = document.createElement('div'); b.className = 'ihint'; b.innerHTML = `<img src="assets/icon-192.png" alt=""><div><b>ثبّت المنصة على جوالك</b><small>تفتح من أيقونتها بشاشة كاملة دون شريط المتصفح، وأسرع.</small></div><button type="button" class="btn primary sm" data-i>${ios ? 'كيف؟' : 'تثبيت'}</button><button type="button" class="x" data-x aria-label="إغلاق">✕</button>`;
  const done = () => { try { localStorage.setItem('ahc_ihint', String(Date.now())); } catch (e) { } b.classList.add('out'); setTimeout(() => b.remove(), 250); };
  b.querySelector('[data-i]').onclick = () => { done(); installApp(); }; b.querySelector('[data-x]').onclick = done;
  document.body.appendChild(b);
}
// تنبيه تفعيل الإشعارات: لمن لم يفعّلها على هذا الجهاز (مرة كل 14 يوماً). في آيفون لا تعمل إلا من المنصة المثبّتة
async function pushHint() {
  try {
    if (!session.user || ['pending', 'disabled'].includes(role()) || document.querySelector('.ihint') || !('Notification' in window) || Notification.permission === 'denied') return;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent); if (ios && !standalone) return;
    if (Date.now() - Number(localStorage.getItem('ahc_phint') || 0) < 14 * 864e5) return;
    const n = await import('./notif.js'); if (!n.pushSupport().ok) return; if (await n.currentSub().catch(() => null)) return;
    const b = document.createElement('div'); b.className = 'ihint'; b.innerHTML = `<img src="assets/icon-192.png" alt=""><div><b>فعّل التنبيهات على هذا الجهاز</b><small>يصلك البلاغ والمهمة والتذكير الأسبوعي فوراً، حتى والمنصة مغلقة.</small></div><button type="button" class="btn primary sm" data-i>تفعيل</button><button type="button" class="x" data-x aria-label="إغلاق">✕</button>`;
    const done = () => { try { localStorage.setItem('ahc_phint', String(Date.now())); } catch (e) { } b.classList.add('out'); setTimeout(() => b.remove(), 250); };
    b.querySelector('[data-i]').onclick = async () => { done(); try { await n.enablePush(); toast('تم تفعيل التنبيهات على هذا الجهاز'); } catch (e) { err(e); } };
    b.querySelector('[data-x]').onclick = done;
    document.body.appendChild(b);
  } catch (e) { }
}
sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') { loadSession().then(newPasswordScreen); } });
document.addEventListener('DOMContentLoaded', () => { if (!window.AHC_CONFIG?.url) { app.innerHTML = '<div class="auth"><div class="authbox"><h1>الإعداد غير مكتمل</h1><p>لم تُضبط بيانات الاتصال بقاعدة البيانات.</p></div></div>'; return; } boot(); });
