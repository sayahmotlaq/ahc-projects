// استقبال البريد في «السلة»: يستدعيه برنامج Cloudflare Email Routing فقط (مفتاح يُولَّد هناك ويُربط مرة واحدة)
// - x-ahc-pair: ربط المفتاح (يُقبل فقط أثناء نافذة ربط يفتحها مدير النظام من المنصة، ومرة واحدة)
// - x-ahc-key: رسالة بريد خام (RFC822) ← عنصر في سلة المرسل المسجّل + مرفقاته، ثم إشعار له
// لا يُنفَّذ شيء: الفرز والاعتماد في المنصة كالمعتاد
import { createClient } from "npm:@supabase/supabase-js@2";
import PostalMime from "npm:postal-mime@2.7.6";

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
const J = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map(b => b.toString(16).padStart(2, "0")).join("");
const OK_MIME = /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf|application\/(msword|vnd\.openxmlformats-officedocument\.[a-z.]+|vnd\.ms-excel)|text\/csv)$/i;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

// نص الرسالة بلا الردود المقتبسة والتواقيع الطويلة
function clean(t: string) {
  const lines = String(t || "").replace(/\r/g, "").split("\n"); const out: string[] = [];
  for (const l of lines) { if (/^(-{2,}\s*Original Message|From:|من:|Sent:|أُرسل:|On .+ wrote:|-- ?$)/i.test(l.trim())) break; if (/^>/.test(l)) continue; out.push(l); }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return J({ error: "method" }, 405);
  const { data: st } = await admin.from("settings").select("value").eq("key", "mail_in").maybeSingle();
  const cfg = (st?.value ?? {}) as Record<string, unknown>;
  const pair = req.headers.get("x-ahc-pair"), key = req.headers.get("x-ahc-key");
  if (pair) {
    if (pair.length < 40) return J({ error: "weak" }, 400);
    if (cfg.hash) return J({ error: "already_paired" }, 409);
    if (!cfg.pair_until || new Date(String(cfg.pair_until)) < new Date()) return J({ error: "window_closed" }, 403);
    await admin.from("settings").update({ value: { ...cfg, hash: await sha(pair), paired_at: new Date().toISOString(), pair_until: null } }).eq("key", "mail_in");
    return J({ ok: true, paired: true });
  }
  if (!key || !cfg.hash || (await sha(key)) !== cfg.hash) return J({ error: "auth" }, 401);
  if (cfg.enabled === false) return J({ reject: "استقبال البريد في المنصة موقوف مؤقتاً." });
  const raw = new Uint8Array(await req.arrayBuffer());
  let mail: any; try { mail = await PostalMime.parse(raw); } catch (_) { return J({ reject: "تعذّر قراءة الرسالة." }); }
  const from = String(mail.from?.address || req.headers.get("x-ahc-from") || "").toLowerCase();
  const { data: uid } = await admin.rpc("mail_user", { p_email: from });
  if (!uid) return J({ reject: "هذا البريد غير مسجّل في منصة إدارة الخدمات الفنية. أرسل من بريدك المسجّل في المنصة." });
  const subject = String(mail.subject || "").replace(/^\s*((fw|fwd|re|رد|إعادة توجيه)\s*:\s*)+/i, "").trim();
  const text = clean(mail.text || (mail.html ? String(mail.html).replace(/<[^>]+>/g, " ") : ""));
  const body = [subject, text].filter(Boolean).join("\n").slice(0, 4000);
  const files: Record<string, unknown>[] = []; let skipped = 0;
  for (const a of (mail.attachments || []) as any[]) {
    const mime = String(a.mimeType || ""), size = (a.content?.byteLength ?? a.content?.length ?? 0) as number;
    if (!OK_MIME.test(mime) || size > 15 * 1048576 || files.length >= 10) { skipped++; continue; }
    if (/^image\//.test(mime) && size < 15000 && a.disposition === "inline") continue; // شعارات التواقيع
    const name = String(a.filename || "ملف." + (EXT[mime] || "bin")), m = name.match(/\.([A-Za-z0-9]{1,6})$/), ext = m ? m[1].toLowerCase() : (EXT[mime] || "bin");
    const path = `attach/inbox_${uid}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error } = await admin.storage.from("project-files").upload(path, a.content, { contentType: mime, upsert: false });
    if (error) { skipped++; continue; }
    files.push({ path, name, size, mime });
  }
  if (!body && !files.length) return J({ reject: "الرسالة فارغة: لا نص ولا مرفقات مدعومة." });
  const { data: it, error } = await admin.from("inbox_items").insert({ created_by: uid, owner_id: uid, source: "email", body, files, note: skipped ? `${skipped} مرفق لم يُحفظ (صيغة غير مدعومة أو أكبر من 15 م.ب)` : "" }).select("id").single();
  if (error) { console.error(error); return J({ reject: "تعذّر الحفظ في المنصة الآن، أعد الإرسال لاحقاً." }); }
  await admin.from("notifications").insert({ user_id: uid, kind: "inbox", title: "وصل بريدك إلى السلة", body: (subject || text).slice(0, 140), link: "#/inbox?t=mine" });
  return J({ ok: true, id: it.id, files: files.length, skipped });
});
