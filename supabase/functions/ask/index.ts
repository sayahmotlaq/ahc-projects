// «اسأل المنصة» — مساعد يجيب من بيانات المنصة نفسها (قراءة فقط)
// - يُستدعى من الواجهة بجلسة المستخدم؛ كل قراءة بصلاحيات المستخدم نفسه (RLS)
// - الأرقام تُحسب هنا من قاعدة البيانات، والنموذج يختار الأدوات ويكتب الشرح فقط
// - الرسوم: النموذج يطلب عرض مجموعة بيانات (dataset) بنوع رسم، والخادم يبني الرسم من البيانات الأصلية
// - المفتاح ANTHROPIC_API_KEY سرّ في Supabase (لا يُكتب في الكود)، وسقف شهري للتكلفة من settings.ai
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const AKEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const J = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" } });
// الأسعار لكل مليون رمز (دولار): مدخل، مخرج، كتابة ذاكرة، قراءة ذاكرة
const PRICE: Record<string, number[]> = { "claude-haiku-5-5": [0.1, 0.5, 0.125, 0.01], "claude-sonnet-5-5": [2, 10, 2.5, 0.1], "claude-opus-5-5": [4, 20, 5, 0.2] };

type Row = Record<string, unknown>;
const STAGE: Record<string, string> = { study: "دراسة", request: "طلب", approval: "اعتماد", design: "تصميم", tender: "طرح", award: "ترسية", execution: "تنفيذ", handover: "استلام ابتدائي", warranty: "ضمان", closed: "مقفل", onhold: "موقوف", cancelled: "ملغى" };
const CLOSED = ["closed", "cancelled"], FINISHED = ["handover", "warranty", "closed", "cancelled"];
const num = (v: unknown) => Number(v ?? 0) || 0;
const days = (d: unknown) => d ? Math.floor((Date.now() - new Date(String(d)).getTime()) / 864e5) : null;
const todayISO = () => new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);
const norm = (s: unknown) => String(s ?? "").replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/^م\.\s*/, "").trim().toLowerCase();

class Ctx {
  sb: SupabaseClient; ds: Record<string, { label: string; rows: Row[]; cols: string[] }> = {}; n = 0; views: unknown[] = []; actions: Row[] = []; docs: Row[] = []; actSeq = 0; role = ""; me = ""; private U?: Row[];
  async people() { if (!this.U) this.U = (await this.sb.from("profiles").select("id,full_name,role")).data ?? []; return this.U; }
  findUser(n: unknown) { const q = norm(n); if (!q) return null; return (this.U ?? []).find(u => norm(u.full_name) === q) ?? (this.U ?? []).find(u => norm(u.full_name).includes(q) || q.includes(norm(u.full_name))) ?? null; }
  findProject(P: Row[], v: unknown) { const q = norm(v); if (!q) return null; return P.find(x => String(x.id) === String(v)) ?? P.find(x => norm(x.ref) === q) ?? P.find(x => norm(x.name) === q) ?? P.find(x => norm(x.name).includes(q)) ?? P.find(x => q.split(/\s+/).filter(w => w.length > 1).every(w => norm(x.name).includes(w))) ?? null; }
  private P?: Row[]; private names?: Record<string, string>; private fac?: Record<string, string>;
  constructor(sb: SupabaseClient) { this.sb = sb; }
  put(label: string, rows: Row[], cols: string[]) { const id = "d" + (++this.n); this.ds[id] = { label, rows, cols }; return id; }
  async projects() {
    if (this.P) return this.P;
    const [p, a, pr, f] = await Promise.all([
      this.sb.from("projects").select("id,name,ref,stage,category,facility,facility_id,engineer_id,engineer_name,contractor,budget,contract_value,paid_amount,start_date,end_date,progress_planned,progress_actual,status_note,updated_at").eq("archived", false),
      this.sb.from("v_project_activity").select("project_id,last_activity"),
      this.sb.from("profiles").select("id,full_name"),
      this.sb.from("facilities").select("id,name")]);
    this.names = Object.fromEntries((pr.data ?? []).map((x: Row) => [x.id, x.full_name]));
    this.fac = Object.fromEntries((f.data ?? []).map((x: Row) => [String(x.id), x.name]));
    const act = Object.fromEntries((a.data ?? []).map((x: Row) => [x.project_id, x.last_activity]));
    const today = todayISO();
    this.P = (p.data ?? []).map((x: Row) => {
      const stage = String(x.stage), last = act[String(x.id)] ?? x.updated_at, gap = Math.round(num(x.progress_planned) - num(x.progress_actual));
      const late = !FINISHED.includes(stage) && ((!!x.end_date && String(x.end_date) < today) || ["متأخر", "متعثر"].includes(String(x.status_note ?? "")));
      return { ...x, _eng: this.names![String(x.engineer_id)] ?? x.engineer_name ?? "—", _fac: this.fac![String(x.facility_id)] ?? x.facility ?? "غير محددة",
        _value: num(x.contract_value) || num(x.budget), _gap: stage === "execution" ? gap : null, _late: late, _behind: stage === "execution" && gap >= 10,
        _stale: !FINISHED.includes(stage) && (days(last) ?? 999) > 14, _last: last, _lastDays: days(last) };
    });
    return this.P;
  }
  pick(P: Row[], a: Row) {
    const e = norm(a.engineer), f = norm(a.facility), s = norm(a.search);
    return P.filter(p => (!e || norm(p._eng).includes(e)) && (!f || norm(p._fac).includes(f)) && (!a.category || p.category === a.category)
      && (!s || norm(p.name).includes(s) || norm(p.ref).includes(s))
      && (a.stage ? p.stage === a.stage : a.scope === "all" ? true : a.scope === "exec" ? p.stage === "execution" : !CLOSED.includes(String(p.stage))));
  }
}
const row = (p: Row) => ({ id: p.id, name: p.name, stage: STAGE[String(p.stage)] ?? p.stage, facility: p._fac, engineer: p._eng, contractor: p.contractor ?? "", value: Math.round(num(p._value)),
  planned: p.stage === "execution" ? num(p.progress_planned) : null, actual: p.stage === "execution" ? num(p.progress_actual) : null, gap: p._gap, end: p.end_date ?? null,
  status: p._late ? (p.status_note || "متأخر") : (p.status_note || "منتظم"), last_update_days: p._lastDays, link: `#/project/${p.id}/overview` });

// ===== الأدوات =====
const TOOLS = [
  { name: "portfolio_summary", description: "ملخص أرقام المحفظة (عدد المشاريع، القيم، متوسط الإنجاز الفعلي والمخطط، المتأخر، بلا تحديث، الصرف، التوزيع حسب المرحلة والمنشأة والمهندس). استخدمها لأي سؤال عام عن الوضع.",
    input_schema: { type: "object", properties: { engineer: { type: "string", description: "اسم مدير المشروع (جزء من الاسم يكفي)" }, facility: { type: "string" }, category: { type: "string", enum: ["حكومي", "شراء مباشر", "شراكة مجتمعية"] }, scope: { type: "string", enum: ["active", "exec", "all"], description: "active (الافتراضي) القائمة غير المقفلة، exec تحت التنفيذ، all الكل" } } } },
  { name: "list_projects", description: "قائمة مشاريع بتصفية وترتيب. filter: behind متأخرة عن المخطط 10 نقاط فأكثر، late متأخرة/متعثرة (تجاوزت الموعد أو موسومة)، stale بلا تحديث منذ 14 يوماً، exec تحت التنفيذ.",
    input_schema: { type: "object", properties: { filter: { type: "string", enum: ["all", "exec", "behind", "late", "stale"] }, engineer: { type: "string" }, facility: { type: "string" }, category: { type: "string" }, stage: { type: "string", enum: Object.keys(STAGE) }, search: { type: "string" }, scope: { type: "string", enum: ["active", "exec", "all"] }, sort: { type: "string", enum: ["gap", "value", "end", "stale", "name"] }, limit: { type: "integer" } } } },
  { name: "project_details", description: "تفاصيل مشروع واحد بالاسم أو الرقم: البيانات، آخر التحديثات، المهام والتحديات المفتوحة، المستخلصات.",
    input_schema: { type: "object", properties: { project: { type: "string" } }, required: ["project"] } },
  { name: "progress_trend", description: "تقدّم الإنجاز عبر الزمن من اللقطات الأسبوعية: متوسط الفعلي والمخطط لكل أسبوع، وتغيّر كل مشروع بين بداية الفترة ونهايتها. لسؤال «آخر شهر/خلال الفترة».",
    input_schema: { type: "object", properties: { weeks: { type: "integer", description: "عدد الأسابيع للخلف (الافتراضي 5 ≈ شهر)" }, engineer: { type: "string" }, facility: { type: "string" } } } },
  { name: "team_compliance", description: "مديرو المشاريع: عدد مشاريعهم، المحدّثة خلال 7 أيام، المتأخرة، متوسط الفجوة، البيانات الناقصة.", input_schema: { type: "object", properties: {} } },
  { name: "search_reference", description: "البحث في مرجع المنصة: إجراءات الحوكمة وقواعدها، دليل الخدمات (كيف أطلب…)، المعايير والمواد والمصنّعون المعتمدون، اشتراطات التسليم.",
    input_schema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } },
  { name: "search_ls_items", description: "البحث في بنود المقطوعية المعتمدة (المرجع الفني لجداول الكميات) وقوالبها. بلا query تُعاد القوالب الجاهزة. استخدمها قبل اقتراح جدول كميات.",
    input_schema: { type: "object", properties: { query: { type: "string" } } } },
  { name: "propose_action", description: "جهّز إجراءً لينفّذه المستخدم بزر «تأكيد» (لا يُنفَّذ شيء دون تأكيده). الأنواع: create_task مهمة (project, title, details, assignee اسم المكلّف — الافتراضي مدير المشروع، due_date YYYY-MM-DD، priority low|normal|high|urgent)؛ send_message رسالة داخلية (recipients أسماء، أو engineers_of_projects أسماء مشاريع لإرسالها لمديريها، message، link اختياري)؛ add_note ملاحظة/تحديث على مشروع (project, note_kind note|visit|issue|letter|milestone, body)؛ set_status حالة المشروع (project, status_note: منتظم|متأخر|متعثر)؛ create_boq مسودة جدول كميات مقطوعية (project, boq_name, ls_codes من search_ls_items)؛ create_brief عرض تنفيذي PowerPoint (title, intro, projects أسماء المشاريع). يمكن استدعاؤها عدة مرات لعدة إجراءات.",
    input_schema: { type: "object", properties: { type: { type: "string", enum: ["create_task", "send_message", "add_note", "set_status", "create_boq", "create_brief"] }, project: { type: "string" }, title: { type: "string" }, details: { type: "string" }, assignee: { type: "string" }, due_date: { type: "string" }, priority: { type: "string", enum: ["low", "normal", "high", "urgent"] }, recipients: { type: "array", items: { type: "string" } }, engineers_of_projects: { type: "array", items: { type: "string" } }, message: { type: "string" }, link: { type: "string" }, note_kind: { type: "string", enum: ["note", "visit", "issue", "letter", "milestone"] }, body: { type: "string" }, status_note: { type: "string", enum: ["منتظم", "متأخر", "متعثر"] }, boq_name: { type: "string" }, ls_codes: { type: "array", items: { type: "string" } }, intro: { type: "string" }, projects: { type: "array", items: { type: "string" } } }, required: ["type"] } },
  { name: "draft_document", description: "اكتب مستنداً رسمياً جاهزاً للتصدير PDF بهوية التجمع: letter خطاب، minutes محضر اجتماع، memo مذكرة، report تقرير. body بصيغة نص منظم (عناوين ## ونقاط -). اكتب بلغة رسمية دقيقة، واستند للأرقام من الأدوات فقط.",
    input_schema: { type: "object", properties: { kind: { type: "string", enum: ["letter", "minutes", "memo", "report"] }, title: { type: "string" }, to: { type: "string", description: "الموجَّه إليه (للخطاب والمذكرة)" }, subject: { type: "string" }, body: { type: "string" }, signer: { type: "string", description: "اسم الموقّع وصفته" } }, required: ["kind", "title", "body"] } },
  { name: "show", description: "اعرض للمستخدم رسماً أو جدولاً من مجموعة بيانات أعادتها أداة سابقة (source = معرّف مثل d1). kinds: kpis بطاقات أرقام، bar أعمدة أفقية، dumbbell الفعلي مقابل المخطط لكل مشروع، line منحنى عبر الزمن، table جدول. استخدمه حين يوضح الرسم الإجابة؛ لا تكرر الأرقام كلها في النص.",
    input_schema: { type: "object", properties: { source: { type: "string" }, kind: { type: "string", enum: ["kpis", "bar", "dumbbell", "line", "table"] }, title: { type: "string" }, metric: { type: "string", description: "لـ bar: اسم العمود الرقمي (مثل value أو count أو gap أو updated_pct)" }, limit: { type: "integer" } }, required: ["source", "kind", "title"] } },
];

async function runTool(c: Ctx, name: string, a: Row): Promise<unknown> {
  if (name === "portfolio_summary") {
    const pool = c.pick(await c.projects(), a), ex = pool.filter(p => p.stage === "execution");
    const V = pool.reduce((s, p) => s + num(p._value), 0), paid = pool.reduce((s, p) => s + num(p.paid_amount), 0);
    const avg = (k: string) => ex.length ? Math.round(ex.reduce((s, p) => s + num(p[k]), 0) / ex.length) : null;
    const live = pool.filter(p => !CLOSED.includes(String(p.stage))), fresh = live.filter(p => (num(p._lastDays) <= 7)).length;
    const kpis = [{ label: "المشاريع", value: pool.length, sub: `قيمتها ${Math.round(V / 1e5) / 10} مليون ر.س` }, { label: "تحت التنفيذ", value: ex.length, sub: `فعلي ${avg("progress_actual") ?? "—"}% مقابل مخطط ${avg("progress_planned") ?? "—"}%` },
      { label: "متأخرة عن المخطط", value: pool.filter(p => p._behind).length, sub: "فجوة 10 نقاط فأكثر", tone: "warn" }, { label: "متأخرة / متعثرة", value: pool.filter(p => p._late).length, tone: "bad" },
      { label: "بلا تحديث 14 يوماً", value: pool.filter(p => p._stale).length, sub: `المحدّث أسبوعياً ${live.length ? Math.round(fresh / live.length * 100) : 0}%`, tone: "warn" }, { label: "نسبة الصرف", value: (V ? Math.round(paid / V * 100) : 0) + "%", sub: `${Math.round(paid / 1e5) / 10} من ${Math.round(V / 1e5) / 10} مليون` }];
    const by = (k: string) => { const m: Record<string, { name: string; count: number; value: number }> = {}; pool.forEach(p => { const n = String(k === "stage" ? (STAGE[String(p.stage)] ?? p.stage) : p[k]); (m[n] ||= { name: n, count: 0, value: 0 }); m[n].count++; m[n].value += Math.round(num(p._value)); }); return Object.values(m).sort((x, y) => y.value - x.value || y.count - x.count); };
    const st = by("stage"), fa = by("_fac"), en = by("_eng");
    return { kpis_source: c.put("ملخص المحفظة", kpis as Row[], ["label", "value", "sub"]), kpis, note: "القيم بالريال قبل الضريبة",
      by_stage: { source: c.put("حسب المرحلة", st, ["name", "count", "value"]), rows: st }, by_facility: { source: c.put("حسب المنشأة", fa, ["name", "count", "value"]), rows: fa.slice(0, 12) },
      by_engineer: { source: c.put("حسب مدير المشروع", en, ["name", "count", "value"]), rows: en } };
  }
  if (name === "list_projects") {
    let L = c.pick(await c.projects(), a); const f = a.filter;
    if (f === "exec") L = L.filter(p => p.stage === "execution"); if (f === "behind") L = L.filter(p => p._behind); if (f === "late") L = L.filter(p => p._late); if (f === "stale") L = L.filter(p => p._stale);
    const s = a.sort ?? (f === "stale" ? "stale" : "gap");
    L.sort((x, y) => s === "value" ? num(y._value) - num(x._value) : s === "end" ? String(x.end_date ?? "9").localeCompare(String(y.end_date ?? "9")) : s === "stale" ? num(y._lastDays) - num(x._lastDays) : s === "name" ? String(x.name).localeCompare(String(y.name), "ar") : num(y._gap ?? -999) - num(x._gap ?? -999));
    const rows = L.slice(0, Math.min(Number(a.limit) || 40, 80)).map(row);
    return { source: c.put("المشاريع", rows, ["name", "stage", "facility", "engineer", "value", "planned", "actual", "gap", "end", "status", "last_update_days"]), total: L.length, rows };
  }
  if (name === "project_details") {
    const q = norm(a.project), P = await c.projects();
    const p = P.find(x => norm(x.ref) === q) ?? P.find(x => norm(x.name) === q) ?? P.find(x => norm(x.name).includes(q)) ?? P.find(x => q.split(/\s+/).every(w => norm(x.name).includes(w)));
    if (!p) return { error: "لم أجد مشروعاً بهذا الاسم", suggestions: P.filter(x => q.split(/\s+/).some(w => w.length > 2 && norm(x.name).includes(w))).slice(0, 6).map(x => x.name) };
    const [u, t, ch, pay] = await Promise.all([
      c.sb.from("project_updates").select("kind,body,happened_on").eq("project_id", p.id).order("id", { ascending: false }).limit(6),
      c.sb.from("tasks").select("title,status,due_date,assignee_name").eq("project_id", p.id).in("status", ["open", "in_progress"]).limit(10),
      c.sb.from("challenges").select("title,severity,status,due_date,action").eq("project_id", p.id).neq("status", "مغلق").limit(8),
      c.sb.from("payments").select("no,status,net_amount,period_to").eq("project_id", p.id).order("no")]);
    return { project: { ...row(p), budget: p.budget, contract_value: p.contract_value, paid: p.paid_amount, start: p.start_date, category: p.category, ref: p.ref },
      recent_updates: u.data ?? [], open_tasks: t.data ?? [], open_challenges: ch.data ?? [], payments: pay.data ?? [] };
  }
  if (name === "progress_trend") {
    const w = Math.min(Math.max(Number(a.weeks) || 5, 1), 26), from = new Date(Date.now() - w * 7 * 864e5).toISOString().slice(0, 10);
    const P = c.pick(await c.projects(), { ...a, scope: "all" }), ids = new Set(P.map(p => String(p.id)));
    const { data } = await c.sb.from("progress_snapshots").select("project_id,wk,stage,planned,actual").gte("wk", from).order("wk");
    const S = (data ?? []).filter((s: Row) => ids.has(String(s.project_id)));
    const weeks = [...new Set(S.map((s: Row) => String(s.wk)))].sort();
    const series = weeks.map(wk => { const r = S.filter((s: Row) => s.wk === wk && s.stage === "execution"); return { week: wk, actual: r.length ? Math.round(r.reduce((x: number, s: Row) => x + num(s.actual), 0) / r.length) : null, planned: r.length ? Math.round(r.reduce((x: number, s: Row) => x + num(s.planned), 0) / r.length) : null, projects: r.length }; });
    const first = weeks[0], last = weeks[weeks.length - 1];
    const change = P.filter(p => p.stage === "execution").map(p => { const a0 = S.find((s: Row) => s.project_id === p.id && s.wk === first), a1 = S.find((s: Row) => s.project_id === p.id && s.wk === last);
      return { name: p.name, engineer: p._eng, from_actual: a0 ? num(a0.actual) : null, to_actual: a1 ? num(a1.actual) : num(p.progress_actual), delta: a0 ? (a1 ? num(a1.actual) : num(p.progress_actual)) - num(a0.actual) : null, planned: num(p.progress_planned), link: `#/project/${p.id}/overview` }; })
      .sort((x, y) => num(y.delta) - num(x.delta));
    return { history_starts: weeks[0] ?? null, weeks_available: weeks.length, note: weeks.length < 2 ? "سجل اللقطات الأسبوعية بدأ حديثاً؛ لا تكفي البيانات لمقارنة فترة كاملة بعد. اذكر ذلك بوضوح واعرض الوضع الحالي." : "",
      trend: { source: c.put("متوسط الإنجاز أسبوعياً", series, ["week", "actual", "planned", "projects"]), rows: series }, by_project: { source: c.put("تغيّر الإنجاز لكل مشروع", change, ["name", "engineer", "from_actual", "to_actual", "delta", "planned"]), rows: change } };
  }
  if (name === "team_compliance") {
    const P = (await c.projects()).filter(p => !CLOSED.includes(String(p.stage))), m: Record<string, Row> = {};
    P.forEach(p => { const k = String(p._eng); const r = (m[k] ||= { name: k, projects: 0, exec: 0, updated_7d: 0, late: 0, gap_sum: 0, missing_data: 0 }) as Record<string, number>;
      r.projects++; if (p.stage === "execution") { r.exec++; r.gap_sum += num(p._gap); } if (num(p._lastDays) <= 7) r.updated_7d++; if (p._late) r.late++;
      if (!p.facility_id && !p.facility) r.missing_data++; if (["award", "execution", "handover"].includes(String(p.stage)) && (!p.contractor || !num(p.contract_value))) r.missing_data++; });
    const rows = Object.values(m).map(r => ({ name: r.name, projects: r.projects, exec: r.exec, updated_7d: r.updated_7d, updated_pct: Math.round(num(r.updated_7d) / num(r.projects) * 100), late: r.late, avg_gap: num(r.exec) ? Math.round(num(r.gap_sum) / num(r.exec)) : null, missing_data: r.missing_data })).sort((x, y) => num(y.projects) - num(x.projects));
    return { source: c.put("مديرو المشاريع", rows, ["name", "projects", "exec", "updated_7d", "updated_pct", "late", "avg_gap", "missing_data"]), rows };
  }
  if (name === "search_reference") {
    const words = norm(a.query).split(/\s+/).filter(w => w.length > 1).slice(0, 5); if (!words.length) return { results: [] };
    const like = (col: string) => words.map(w => `${col}.ilike.%${w}%`).join(",");
    const [gp, gr, sv, st, mt, ho] = await Promise.all([
      c.sb.from("gov_processes").select("code,title,goal").or(like("title")).limit(6), c.sb.from("gov_rules").select("code,title,statement").or(like("title") + "," + like("statement")).limit(6),
      c.sb.from("services").select("code,title,summary,status").or(like("title") + "," + like("summary")).limit(6), c.sb.from("standards").select("code,title,summary").or(like("title")).limit(5),
      c.sb.from("materials").select("code,name,makers,rule,category").or(like("name") + "," + like("category")).limit(6), c.sb.from("handover_reqs").select("code,title,deliver").or(like("title")).limit(5)]);
    const R = [...(sv.data ?? []).map((x: Row) => ({ type: "خدمة", code: x.code, title: x.title, text: x.summary, link: `#/services/${x.code}` })),
      ...(gp.data ?? []).map((x: Row) => ({ type: "إجراء", code: x.code, title: x.title, text: x.goal, link: `#/gov/procs/${x.code}` })),
      ...(gr.data ?? []).map((x: Row) => ({ type: "قاعدة", code: x.code, title: x.title, text: x.statement, link: `#/gov/rules/${x.code}` })),
      ...(st.data ?? []).map((x: Row) => ({ type: "معيار", code: x.code, title: x.title, text: x.summary, link: `#/standards` })),
      ...(mt.data ?? []).map((x: Row) => ({ type: "مادة معتمدة", code: x.code, title: x.name, text: `${x.category} — المصنّعون: ${(x.makers as string[] ?? []).join("، ")} (${x.rule === "only" ? "حصراً" : x.rule === "eq" ? "أو ما يعادله" : "من القائمة"})`, link: `#/standards` })),
      ...(ho.data ?? []).map((x: Row) => ({ type: "اشتراط تسليم", code: x.code, title: x.title, text: x.deliver, link: `#/handover` }))];
    return { results: R.map(r => ({ ...r, text: String(r.text ?? "").slice(0, 300) })).slice(0, 14) };
  }
  if (name === "search_ls_items") {
    const words = norm(a.query).split(/\s+/).filter(w => w.length > 1).slice(0, 5);
    if (!words.length) { const { data } = await c.sb.from("ls_templates").select("name,codes").eq("active", true).order("sort"); return { templates: data ?? [] }; }
    const like = (col: string) => words.map(w => `${col}.ilike.%${w}%`).join(",");
    const { data } = await c.sb.from("ls_items").select("code,grp,title,unit,descr").eq("active", true).or(like("title") + "," + like("grp") + "," + like("descr")).order("sort").limit(40);
    return { items: (data ?? []).map((x: Row) => ({ code: x.code, group: x.grp, title: x.title, unit: x.unit, scope: String(x.descr ?? "").slice(0, 160) })) };
  }
  if (name === "propose_action") {
    const t = String(a.type); if (c.role !== "admin") return { error: "تنفيذ الإجراءات متاح لمدير النظام فقط. اقترح على المستخدم توجيه الطلب لمدير النظام، أو جهّز له خطاباً بـ draft_document." };
    const P = await c.projects(); await c.people(); const pr = a.project ? c.findProject(P, a.project) : null;
    if (a.project && !pr) return { error: "لم أجد المشروع: " + a.project };
    const id = "a" + (++c.actSeq); let act: Row | null = null;
    if (t === "create_task") { if (!a.title) return { error: "عنوان المهمة مطلوب" };
      const asg = a.assignee ? c.findUser(a.assignee) : (pr?.engineer_id ? { id: pr.engineer_id, full_name: pr._eng } : null);
      if (a.assignee && !asg) return { error: "لم أجد المكلّف: " + a.assignee };
      act = { id, type: t, label: "إنشاء مهمة", fields: [["المهمة", a.title], ["المشروع", pr?.name ?? "بلا مشروع"], ["المكلّف", asg?.full_name ?? "—"], ["الموعد", a.due_date ?? "—"], ["الأولوية", ({ low: "منخفضة", normal: "عادية", high: "عالية", urgent: "عاجلة" } as Record<string, string>)[String(a.priority ?? "normal")]], ["التفاصيل", a.details ?? ""]],
        payload: { project_id: pr?.id ?? null, title: a.title, details: a.details ?? null, assignee_id: asg?.id ?? null, assignee_name: asg?.full_name ?? null, priority: a.priority ?? "normal", due_date: a.due_date || null }, link: pr ? `#/project/${pr.id}/work` : "#/work" }; }
    if (t === "send_message") { const ids = new Set<string>(); const names: string[] = [];
      for (const n of (a.recipients as string[] ?? [])) { const u = c.findUser(n); if (!u) return { error: "لم أجد المستلم: " + n }; ids.add(String(u.id)); }
      for (const n of (a.engineers_of_projects as string[] ?? [])) { const p = c.findProject(P, n); if (p?.engineer_id) ids.add(String(p.engineer_id)); }
      if (!ids.size || !a.message) return { error: "حدد المستلمين ونص الرسالة" };
      const U = await c.people(); ids.forEach(i => names.push(String(U.find(u => u.id === i)?.full_name ?? "")));
      act = { id, type: t, label: "إرسال رسالة داخلية", fields: [["إلى", names.join("، ")], ["الرسالة", a.message]], payload: { recipients: [...ids], body: a.message, link: a.link ?? null }, link: "#/today" }; }
    if (t === "add_note") { if (!pr || !a.body) return { error: "حدد المشروع ونص الملاحظة" };
      const K: Record<string, string> = { note: "ملاحظة", visit: "زيارة موقع", issue: "مشكلة", letter: "خطاب", milestone: "إنجاز" };
      act = { id, type: t, label: "تسجيل تحديث على المشروع", fields: [["المشروع", pr.name], ["النوع", K[String(a.note_kind ?? "note")] ?? "ملاحظة"], ["النص", a.body]], payload: { project_id: pr.id, kind: a.note_kind ?? "note", body: a.body }, link: `#/project/${pr.id}/overview` }; }
    if (t === "set_status") { if (!pr) return { error: "حدد المشروع" };
      act = { id, type: t, label: "تغيير حالة المشروع", fields: [["المشروع", pr.name], ["الحالة الحالية", pr.status_note || "منتظم"], ["الحالة الجديدة", a.status_note ?? "منتظم"]], payload: { project_id: pr.id, status_note: a.status_note === "منتظم" ? "" : a.status_note }, link: `#/project/${pr.id}/overview` }; }
    if (t === "create_boq") { if (!pr) return { error: "حدد المشروع" }; const codes = (a.ls_codes as string[] ?? []).map(String);
      const { data } = await c.sb.from("ls_items").select("code,title").in("code", codes.length ? codes : ["-"]); const found = data ?? [];
      if (!found.length) return { error: "لا بنود مقطوعية صالحة؛ استخدم search_ls_items أولاً" };
      act = { id, type: t, label: "إنشاء مسودة جدول كميات (مقطوعية)", fields: [["المشروع", pr.name], ["اسم الجدول", a.boq_name ?? "مقطوعية — مسودة"], ["البنود", `${found.length} بنداً: ` + found.map((x: Row) => `${x.code} ${x.title}`).join("، ")]], payload: { project_id: pr.id, name: a.boq_name ?? "مقطوعية — مسودة", codes: found.map((x: Row) => x.code) }, link: `#/project/${pr.id}/boq` }; }
    if (t === "create_brief") { const items = (a.projects as string[] ?? []).map(n => c.findProject(P, n)).filter(Boolean) as Row[];
      if (!a.title) return { error: "عنوان العرض مطلوب" };
      act = { id, type: t, label: "إنشاء عرض تنفيذي (PowerPoint)", fields: [["العنوان", a.title], ["التمهيد", a.intro ?? ""], ["المشاريع", items.map(p => p.name).join("، ") || "—"]], payload: { title: a.title, intro: a.intro ?? "", items: items.map(p => ({ title: p.name, project_id: p.id })) }, link: "#/briefs" }; }
    if (!act) return { error: "نوع إجراء غير معروف" };
    c.actions.push(act); return { proposed: true, id, note: "جُهّز الإجراء وينتظر ضغط المستخدم «تأكيد». لا تقل إنه نُفّذ." };
  }
  if (name === "draft_document") { c.docs.push({ kind: a.kind, title: a.title, to: a.to ?? "", subject: a.subject ?? "", body: a.body, signer: a.signer ?? "" }); return { drafted: true, note: "المستند معروض للمستخدم مع زر PDF. لا تكرر نصه كاملاً في ردك؛ اكتفِ بسطر." }; }
  if (name === "show") {
    const d = c.ds[String(a.source)]; if (!d) return { error: "معرّف بيانات غير معروف" };
    const lim = Math.min(Number(a.limit) || 30, 60), rows = d.rows.slice(0, lim);
    c.views.push({ kind: a.kind, title: a.title || d.label, metric: a.metric ?? null, cols: d.cols, rows, total: d.rows.length });
    return { shown: true, rows: rows.length };
  }
  return { error: "أداة غير معروفة" };
}

const SYSTEM = (who: Row) => `أنت «اسأل المنصة»، مساعد منصة إدارة الخدمات الفنية في تجمع الأحساء الصحي (قسم المشاريع وأقسام الإدارة). تجيب ${who.name} (${who.role_ar}).
اليوم ${todayISO()}.
القواعد:
- أي رقم أو اسم مشروع أو حالة: من الأدوات فقط. لا تخترع ولا تقدّر أرقاماً. إذا لم تتوفر البيانات قل ذلك بوضوح واقترح ما يلزم (مثل التحديث الأسبوعي من المهندسين).
- اكتب بالعربية الفصحى المبسطة المهنية، مختصراً ومنظماً: سطر خلاصة أولاً، ثم نقاط قصيرة، ثم «التوصية» إن لزم. بلا مقدمات ولا مجاملات.
- استخدم أداة show لعرض رسم أو جدول متى أوضح الإجابة (مثلاً dumbbell للفعلي مقابل المخطط، bar للتوزيع، line للتقدم الزمني، kpis للملخص)، ولا تكرر في النص كل الأرقام المعروضة.
- اربط أسماء المشاريع والصفحات بروابطها بصيغة [الاسم](#/project/ID/overview) كما تعيدها الأدوات. صفحات مفيدة: [مؤشرات المحفظة](#/insights)، [جودة البيانات](#/quality)، [التحديث الأسبوعي](#/myupdate)، [التقرير التنفيذي](#/report).
- التعريفات: «متأخر عن المخطط» فجوة 10 نقاط فأكثر بين المخطط والفعلي في مشاريع التنفيذ؛ «متأخر/متعثر» تجاوز موعد الانتهاء أو موسوم بذلك؛ «بلا تحديث» لا نشاط منذ 14 يوماً. المبالغ بالريال قبل الضريبة.
- تستطيع أن تُجهّز إجراءات بأداة propose_action (مهمة، رسالة داخلية، تحديث على مشروع، حالة مشروع، مسودة جدول كميات مقطوعية، عرض تنفيذي PowerPoint) — لا يُنفَّذ أي منها إلا بضغط المستخدم «تأكيد»، فلا تقل أبداً إنه نُفّذ. حين يطلب المستخدم تنفيذ شيء أو تكون التوصية واضحة، جهّز الإجراء مباشرة بدل أن تشرح كيف يُعمل. لمدير النظام فقط؛ لغيره اقترح توجيه الطلب لمدير النظام.
- تكتب المستندات الرسمية (خطاب، محضر، مذكرة، تقرير) بأداة draft_document بلغة رسمية مهنية وبأرقام من الأدوات، والمستخدم يصدّرها PDF بهوية التجمع.
- لجدول الكميات: ابحث ببنود المقطوعية (search_ls_items) واختر ما يناسب طبيعة المشروع بدقة (لا تُدخل بنوداً لا تخصه)، ثم propose_action بنوع create_boq. المنصة تبني الجدول من نصوص المرجع المعتمدة.
- للتقرير التنفيذي المطلوب للقيادة: اجمع البيانات، واعرض الرسوم بـ show، واكتب الخلاصة؛ زر PDF في الإجابة يصدّر كل ذلك.
- إن كان السؤال خارج عمل المنصة أجب باختصار ووجّه للمنصة.`;

// ===== الموجز الأسبوعي (المرحلة 4): يُعدّ مرة لكل أسبوع عند أول فتح من القيادة/المدير، ويُشارك بينهم ويُبلَّغون به =====
const weekStart = () => { const d = new Date(Date.now() + 3 * 36e5); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.toISOString().slice(0, 10); };
async function weeklyBrief(c: Ctx, admin: SupabaseClient, model: string, prof: Row, spent: number, budget: number) {
  const wk = weekStart();
  const { data: have } = await admin.from("ai_briefs").select("*").eq("wk", wk).maybeSingle();
  if (have) return { brief: have };
  const sum = await runTool(c, "portfolio_summary", {}) as Row, behind = await runTool(c, "list_projects", { filter: "behind", limit: 12 }) as Row,
    stale = await runTool(c, "list_projects", { filter: "stale", sort: "stale", limit: 10 }) as Row, late = await runTool(c, "list_projects", { filter: "late", limit: 10 }) as Row,
    trend = await runTool(c, "progress_trend", { weeks: 5 }) as Row, team = await runTool(c, "team_compliance", {}) as Row;
  const P = await c.projects(), soon = P.filter(p => p.end_date && !FINISHED.includes(String(p.stage)) && String(p.end_date) >= todayISO() && String(p.end_date) <= new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)).map(row);
  const views = [{ kind: "kpis", title: "المحفظة هذا الأسبوع", rows: sum.kpis, cols: ["label", "value", "sub"], total: 6 },
    { kind: "dumbbell", title: "المتأخرة عن المخطط", rows: (behind.rows as Row[]).slice(0, 12), cols: ["name", "planned", "actual", "gap"], total: behind.total },
    ...(((trend.trend as Row).rows as Row[]).length > 1 ? [{ kind: "line", title: "متوسط الإنجاز أسبوعياً", rows: (trend.trend as Row).rows, cols: ["week", "actual", "planned"], total: 0 }] : []),
    { kind: "bar", title: "التزام مديري المشاريع بالتحديث الأسبوعي (%)", metric: "updated_pct", rows: team.rows, cols: ["name", "projects", "updated_pct", "late"], total: (team.rows as Row[]).length }];
  const data = { kpis: sum.kpis, behind: behind.rows, late: late.rows, stale_count: stale.total, stale_top: stale.rows, trend: trend.trend, trend_note: trend.note, by_project_change: ((trend.by_project as Row).rows as Row[]).slice(0, 10), team: team.rows, ending_in_30_days: soon };
  const prompt = `اكتب «الموجز التنفيذي الأسبوعي» لمحفظة مشاريع قسم المشاريع بإدارة الخدمات الفنية (تجمع الأحساء الصحي) لأسبوع ${wk}، للقيادة التنفيذية. البيانات (JSON) من المنصة:\n${JSON.stringify(data).slice(0, 50000)}\n\nالمطلوب بالعربية الرسمية المختصرة: سطر «الخلاصة» ثم أقسام قصيرة: «ما تقدّم»، «ما يستدعي الانتباه» (أسماء المشاريع مع روابطها [الاسم](#/project/ID/overview))، «مواعيد خلال 30 يوماً»، «التزام الفريق»، ثم «القرارات/الإجراءات المقترحة» (3–5 بنود عملية بمن ينفذ). لا تكرر كل الأرقام فهي معروضة في الرسوم. لا تخترع أرقاماً. إن كان سجل اللقطات قصيراً فاذكر ذلك بجملة.`;
  const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": AKEY, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify({ model, max_tokens: 2500, messages: [{ role: "user", content: prompt }] }) });
  const res = await r.json(); if (!r.ok) return { error: "brief", message: "تعذّر إعداد الموجز الآن." };
  const text = (res.content ?? []).filter((b: Row) => b.type === "text").map((b: Row) => b.text).join("\n").trim();
  const us = res.usage ?? {}, pr = PRICE[model] ?? PRICE["claude-sonnet-5-5"], cost = (num(us.input_tokens) * pr[0] + num(us.output_tokens) * pr[1]) / 1e6;
  const { data: saved } = await admin.from("ai_briefs").upsert({ wk, text, views, created_by: c.me }, { onConflict: "wk", ignoreDuplicates: true }).select().maybeSingle();
  await admin.from("ai_usage").insert({ user_id: c.me, model, in_tok: num(us.input_tokens), out_tok: num(us.output_tokens), cost, q: "[الموجز الأسبوعي " + wk + "]", ok: true });
  if (saved) { const { data: who } = await admin.from("profiles").select("id").in("role", ["admin", "viewer"]);
    if (who?.length) await admin.from("notifications").insert(who.map((w: Row) => ({ user_id: w.id, kind: "info", title: "الموجز التنفيذي الأسبوعي جاهز", body: text.split("\n").find((l: string) => l.trim())?.replace(/[*#]/g, "").slice(0, 180) ?? "", link: "#/ask?brief=1" }))); }
  return { brief: saved ?? { wk, text, views }, usage: { cost: Math.round(cost * 10000) / 10000, month: Math.round((spent + cost) * 100) / 100, budget } };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return J({ error: "method" }, 405);
  const auth = req.headers.get("Authorization") ?? "";
  const user = createClient(SB_URL, SB_ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const admin = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false } });
  const { data: u } = await user.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u?.user) return J({ error: "auth" }, 401);
  const [{ data: prof }, { data: st }] = await Promise.all([admin.from("profiles").select("id,full_name,role,title").eq("id", u.user.id).maybeSingle(), admin.from("settings").select("value").eq("key", "ai").maybeSingle()]);
  const cfg = (st?.value ?? {}) as { enabled?: boolean; model?: string; budget_usd?: number; roles?: string[] };
  if (!prof || !(cfg.roles ?? ["admin", "viewer"]).includes(String(prof.role))) return J({ error: "forbidden", message: "المساعد متاح حالياً للقيادة ومدراء النظام." }, 403);
  if (cfg.enabled === false) return J({ error: "disabled", message: "المساعد موقوف مؤقتاً من الإعدادات." });
  if (!AKEY) return J({ error: "not_configured", message: "المساعد جاهز وينتظر تفعيل مفتاح الخدمة." });
  const month = new Date(); month.setUTCDate(1); month.setUTCHours(0, 0, 0, 0);
  const { data: used } = await admin.from("ai_usage").select("cost").gte("at", month.toISOString());
  const spent = (used ?? []).reduce((s: number, r: Row) => s + num(r.cost), 0), budget = Number(cfg.budget_usd ?? 30);
  if (spent >= budget) return J({ error: "budget", message: `بلغ استهلاك المساعد سقف هذا الشهر (${budget}$). يرفعه مدير النظام من الإعدادات.` });

  const body = await req.json().catch(() => ({}));
  if (body.mode === "brief") { const c0 = new Ctx(user); c0.role = String(prof.role); c0.me = String(u.user.id); return J(await weeklyBrief(c0, admin, String(cfg.model ?? "claude-sonnet-5-5"), prof, spent, budget)); }
  const hist = (Array.isArray(body.messages) ? body.messages : []).slice(-12).map((m: Row) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content ?? "").slice(0, 4000) })).filter((m: Row) => m.content);
  if (!hist.length || hist[hist.length - 1].role !== "user") return J({ error: "empty" }, 400);
  const model = String(cfg.model ?? "claude-sonnet-5-5");
  const c = new Ctx(user); c.role = String(prof.role); c.me = String(u.user.id);
  const roleAr: Record<string, string> = { admin: "مدير النظام", viewer: "القيادة التنفيذية" };
  const system = [{ type: "text", text: SYSTEM({ name: prof.full_name ?? "", role_ar: prof.title || roleAr[String(prof.role)] || prof.role }), cache_control: { type: "ephemeral" } }];
  const tools = TOOLS.map((t, i) => i === TOOLS.length - 1 ? { ...t, cache_control: { type: "ephemeral" } } : t);
  const messages: Row[] = hist.map((m: Row) => ({ ...m }));
  const tot = { in: 0, out: 0, cr: 0, cw: 0 }; let text = "", ok = true;
  try {
    for (let i = 0; i < 9; i++) {
      const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": AKEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model, max_tokens: 4000, system, tools, messages }) });
      const res = await r.json();
      if (!r.ok) { console.error("anthropic", r.status, JSON.stringify(res).slice(0, 400)); ok = false; text = "تعذّر الوصول إلى خدمة الذكاء الاصطناعي الآن. حاول بعد قليل."; break; }
      const us = res.usage ?? {}; tot.in += num(us.input_tokens); tot.out += num(us.output_tokens); tot.cr += num(us.cache_read_input_tokens); tot.cw += num(us.cache_creation_input_tokens);
      const blocks = (res.content ?? []) as Row[];
      text = blocks.filter(b => b.type === "text").map(b => b.text).join("\n").trim();
      const calls = blocks.filter(b => b.type === "tool_use");
      if (res.stop_reason !== "tool_use" || !calls.length) break;
      messages.push({ role: "assistant", content: blocks });
      const results = await Promise.all(calls.map(async b => { let out: unknown; try { out = await runTool(c, String(b.name), (b.input ?? {}) as Row); } catch (e) { out = { error: String((e as Error).message ?? e) }; }
        return { type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out).slice(0, 60000) }; }));
      messages.push({ role: "user", content: results });
    }
  } catch (e) { console.error(e); ok = false; text = "حدث خطأ أثناء إعداد الإجابة."; }
  const pr = PRICE[model] ?? PRICE["claude-sonnet-5-5"];
  const cost = (tot.in * pr[0] + tot.out * pr[1] + tot.cw * pr[2] + tot.cr * pr[3]) / 1e6;
  await admin.from("ai_usage").insert({ user_id: u.user.id, model, in_tok: tot.in, out_tok: tot.out, cache_read: tot.cr, cache_write: tot.cw, cost, q: String(hist[hist.length - 1].content).slice(0, 500), ok });
  return J({ text, views: c.views, actions: c.actions, docs: c.docs, usage: { cost: Math.round(cost * 10000) / 10000, month: Math.round((spent + cost) * 100) / 100, budget } });
});
