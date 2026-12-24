// ===== طبقة البيانات — Supabase =====
import { createClient } from '../vendor/supabase-2.120.0.js';

const cfg = window.AHC_CONFIG || {};
// ذاكرة مؤقتة لقراءات الجداول المرجعية (الأسماء، المنشآت، الحوكمة، الإعدادات…): طلب واحد يُشارك بين الصفحات لدقائق،
// وأي كتابة على الجدول نفسه تُسقط ذاكرته فوراً. القراءات المتزامنة للرابط نفسه تُدمج في طلب واحد.
const RC_TTL = { profiles: 3e5, settings: 6e5, facilities: 18e5, fac_locations: 6e5, ops_kinds: 18e5, gov_units: 18e5, gov_handoffs: 18e5, gov_rules: 18e5, gov_activities: 18e5, gov_processes: 18e5, gov_router: 18e5, gov_faq: 18e5, gov_frame: 18e5, standards: 18e5, materials: 18e5, std_links: 18e5, services: 18e5, ls_items: 6e5, handover_reqs: 6e5, manual_templates: 6e5, departments: 18e5, units: 18e5, projects: 15e3, v_project_activity: 15e3 };
const RC = new Map(); const NB = [101, 204, 205, 304]; const mk = r => new Response(NB.includes(r.status) ? null : r.body, { status: r.status, statusText: r.statusText, headers: r.headers });
export const clearCache = t => { for (const k of [...RC.keys()]) if (!t || k.startsWith(t + '|')) RC.delete(k); };
async function cachedFetch(input, init = {}) {
  const url = typeof input === 'string' ? input : input.url, method = (init.method || (typeof input === 'string' ? 'GET' : input.method) || 'GET').toUpperCase();
  const m = url.match(/\/rest\/v1\/([a-z_0-9]+)(\?|$)/); const t = m && m[1];
  if (method !== 'GET' && method !== 'HEAD') {
    if (!/\/(rest|functions)\/v1\//.test(url)) return fetch(input, init);
    // الكتابة تُسقط الذاكرة قبلها وبعدها (قراءة متزامنة مع الحفظ لا تبقي القيمة القديمة)
    const drop = () => { clearCache('projects'); clearCache('v_project_activity'); if (t) clearCache(t); if (t === 'profiles' || t === 'facilities') clearCache('v_'); };
    drop(); return fetch(input, init).finally(drop);
  }
  if (!t) return fetch(input, init);
  const ttl = RC_TTL[t]; if (!ttl) return fetch(input, init);
  const h = init.headers, hd = n => (h && (h.get ? h.get(n) : h[n] || h[n.toLowerCase()])) || '';
  const key = t + '|' + hd('Authorization').slice(-24) + '|' + method + '|' + hd('Accept') + '|' + hd('Prefer') + '|' + url; const hit = RC.get(key);
  if (hit && Date.now() - hit.at < ttl) return mk(await hit.p);
  const p = fetch(input, init).then(async res => ({ ok: res.ok, status: res.status, statusText: res.statusText, headers: [...res.headers.entries()], body: await res.text() }));
  RC.set(key, { at: Date.now(), p }); let r;
  try { r = await p; } catch (e) { RC.delete(key); throw e; }
  if (!r.ok) RC.delete(key);
  return mk(r);
}
export const sb = createClient(cfg.url, cfg.anon, { auth: { persistSession: true, autoRefreshToken: true }, global: { fetch: cachedFetch } });
// أسماء المستخدمين (مخزّنة): لعرض الأسماء في البطاقات والسجلات
export const people = () => q(sb.from('profiles').select('id,full_name'));

export const STAGES = [
  { key: 'request',   ar: 'طلب / فكرة',        color: '#8A8A8A' },
  { key: 'study',     ar: 'دراسة وتقدير',       color: '#A98736' },
  { key: 'approval',  ar: 'اعتماد',             color: '#B07A2A' },
  { key: 'design',    ar: 'تصميم ومخططات',      color: '#5F7A5B' },
  { key: 'tender',    ar: 'طرح',                color: '#27506B' },
  { key: 'award',     ar: 'ترسية وتعاقد',       color: '#1B6CA8' },
  { key: 'execution', ar: 'تنفيذ',              color: '#27A8DF' },
  { key: 'handover',  ar: 'استلام ابتدائي',     color: '#3C8D5A' },
  { key: 'warranty',  ar: 'فترة الضمان',        color: '#6F7F52' },
  { key: 'closed',    ar: 'مقفل',               color: '#153E5C' },
  { key: 'onhold',    ar: 'موقوف',              color: '#A6503B' },
  { key: 'cancelled', ar: 'ملغى',               color: '#7A2E22' },
];
export const stageOf = k => STAGES.find(s => s.key === k) || { key: k, ar: k, color: '#999' };
export const ROLES = { admin: 'مدير النظام', head: 'رئيس قسم', engineer: 'مهندس مشاريع', viewer: 'القيادة والاطلاع (قراءة فقط)', finance: 'مالية (تسجيل الصرف فقط)', clerk: 'إداري (اطلاع ورفع مستندات)', facility: 'مدير مرفق (منشآته)', tech: 'موظف قسم فني', requester: 'مُبلّغ من المنشأة (رفع البلاغات ومتابعتها)', contractor: 'مقاول (بوابة المقاولين)', coordinator: 'منسق المنصة (التنسيق والمتابعة)', pending: 'بانتظار الاعتماد', disabled: 'موقوف' };
export const PROJECT_TYPES = ['إنشاء جديد', 'تجديد وتأهيل', 'توسعة', 'صيانة وإصلاح', 'توريد وتركيب', 'أعمال خارجية', 'دراسة'];
export const UPDATE_KINDS = { note: 'ملاحظة', visit: 'زيارة ميدانية', issue: 'معوّق / مشكلة', letter: 'خطاب', payment: 'مستخلص / دفعة', milestone: 'إنجاز' };

// ---------- الجلسة
export const session = { user: null, profile: null };
export const SETTINGS = { org: { name: 'تجمع الأحساء الصحي', dept: 'إدارة الخدمات الفنية' }, stale_days: 14, submittal_sla_days: 7, warranty_alert_days: 60, doc_expiry_alert_days: 30, perf_leaderboard: false };
export async function loadSession() {
  const { data } = await sb.auth.getSession();
  session.user = data.session?.user || null;
  session.profile = null;
  if (session.user) {
    const [{ data: p }, stR] = await Promise.all([sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle(), sb.from('settings').select('key,value').in('key', ['org', 'stale_days', 'submittal_sla_days', 'warranty_alert_days', 'doc_expiry_alert_days', 'perf_leaderboard']).then(r => r, () => ({}))]);
    session.profile = p;
    try { const st = stR?.data; (st || []).forEach(r => { if (r.value !== null && r.value !== undefined) SETTINGS[r.key] = r.key === 'org' ? { ...SETTINGS.org, ...r.value } : r.value; }); } catch (e) { }
  }
  return session;
}
export const role = () => session.profile?.role || 'anon';
export const isAdmin = () => role() === 'admin';
export const canEdit = () => ['admin', 'engineer'].includes(role());
export const canRead = () => ['admin', 'engineer', 'viewer', 'finance', 'clerk', 'coordinator', 'head'].includes(role());
export const canDocs = () => ['admin', 'engineer', 'clerk', 'coordinator'].includes(role());
export const isCoord = () => ['admin', 'coordinator'].includes(role());

// ---------- المرجع الفني (مخزّن محلياً)
export const REF = { loaded: false, divisions: [], sections: [], items: [], variants: [], byDiv: {}, bySec: {}, byItem: {}, byVar: {}, version: null };
const CACHE_KEY = 'ahc_ref_cache_v1';

async function fetchAll(table, select, order) {
  const step = 1000, page = (from, opt) => { let q = sb.from(table).select(select, opt).range(from, from + step - 1); return order ? q.order(order) : q; };
  const { data, error, count } = await page(0, { count: 'exact' }); if (error) throw error;
  const rest = []; for (let f = step; f < count; f += step) rest.push(page(f)); // بقية الصفحات معاً لا واحدة بعد أخرى
  const out = [...data]; for (const r of await Promise.all(rest)) { if (r.error) throw r.error; out.push(...r.data); }
  return out;
}
export async function refVersion() {
  const { data } = await sb.from('settings').select('value,updated_at').eq('key', 'ref_version').maybeSingle();
  return data ? (data.updated_at + '|' + JSON.stringify(data.value)) : 'none';
}
// التخزين في Cache Storage لا localStorage: حجم المرجع يتجاوز حد localStorage في آيفون فكان يُحمَّل كاملاً في كل جلسة
const REF_URL = 'ref-cache/v2.json';
async function refCached() { try { const r = await (await caches.open('ahc-ref')).match(REF_URL); return r ? await r.json() : null; } catch (e) { return null; } }
async function refStore(o) { try { const body = JSON.stringify(o); /* قبل أي انتظار: index() يضيف روابط دائرية للبيانات نفسها */ localStorage.removeItem(CACHE_KEY); await (await caches.open('ahc-ref')).put(REF_URL, new Response(body, { headers: { 'content-type': 'application/json' } })); } catch (e) { console.warn('ref cache', e?.message); } }
async function refFetch(ver, onProgress) {
  onProgress && onProgress('تحميل المرجع الفني (أول مرة على هذا الجهاز)…');
  const [divisions, sections, items, variants] = await Promise.all([fetchAll('divisions', 'code,ar,en,sort,active', 'sort'), fetchAll('sections', 'code,division_code,ar,en,active', 'code'),
    fetchAll('items', 'code,section_code,ar,en,unit,status,keywords,active', 'code'), fetchAll('variants', 'code,item_code,ar,en,unit,price,spec,active', 'code')]);
  const data = { divisions, sections, items, variants }; refStore({ ver, at: Date.now(), data }); return data;
}
let refP = null;
// طلب واحد يُشارك بين الصفحات، والفشل لا يعلق: المحاولة التالية تبدأ من جديد
export function loadRef(force = false, onProgress) { if (REF.loaded && !force) return Promise.resolve(REF); if (refP && !force) return refP; const p = refP = loadRef0(force, onProgress).finally(() => { if (refP === p) refP = null; }); return p; }
async function loadRef0(force, onProgress) {
  const [ver, c] = await Promise.all([refVersion(), force ? null : refCached()]);
  if (c && c.ver === ver && c.data?.items?.length) {
    index(c.data); REF.version = ver;
    if (Date.now() - c.at > 24 * 3600e3) setTimeout(() => refFetch(ver).catch(() => { }), 6000); // تجديد صامت مرة في اليوم، يظهر في الفتح التالي
    return REF;
  }
  index(await refFetch(ver, onProgress)); REF.version = ver; return REF;
}
function index(d) {
  Object.assign(REF, d);
  REF.byDiv = {}; REF.bySec = {}; REF.byItem = {}; REF.byVar = {};
  REF.divisions.forEach(x => { x.sections = []; REF.byDiv[x.code] = x; });
  REF.sections.forEach(s => { s.items = []; REF.bySec[s.code] = s; const d = REF.byDiv[s.division_code]; if (d) { s.div = d; d.sections.push(s); } });
  REF.items.forEach(it => { it.variants = []; it.keywords = it.keywords || []; REF.byItem[it.code] = it; const s = REF.bySec[it.section_code]; if (s) { it.sec = s; it.div = s.div; s.items.push(it); } });
  REF.variants.forEach(v => { REF.byVar[v.code] = v; const it = REF.byItem[v.item_code]; if (it) { v.item = it; it.variants.push(v); } });
  REF.divisions.forEach(d => d.sections.sort((a, b) => a.code.localeCompare(b.code)));
  REF.sections.forEach(s => s.items.sort((a, b) => a.code.localeCompare(b.code)));
  REF.items.forEach(i => i.variants.sort((a, b) => a.code.localeCompare(b.code)));
  REF.loaded = true;
}
export function invalidateRef() { try { localStorage.removeItem(CACHE_KEY); caches.delete('ahc-ref'); } catch (e) { } }
export async function itemDetail(code) {
  const { data, error } = await sb.from('items').select('*').eq('code', code).maybeSingle();
  if (error) throw error; return data;
}

// ---------- CRUD عام
export async function q(promise) { const { data, error } = await promise; if (error) throw error; return data; }
export const nowIso = () => new Date().toISOString();
// تاريخ اليوم بتوقيت الجهاز لا بتوقيت غرينتش (بعد منتصف الليل في السعودية كان يظهر تاريخ أمس حتى الثالثة فجراً)
export const dISO = d => { const x = new Date(d), z = n => String(n).padStart(2, '0'); return `${x.getFullYear()}-${z(x.getMonth() + 1)}-${z(x.getDate())}`; };
export const today = () => dISO(new Date());
// الانتهاء الساري: المعدّل بأوامر التمديد المعتمدة إن وُجد، وإلا التعاقدي
export const endOf = p => p?.revised_end_date || p?.end_date || null;
