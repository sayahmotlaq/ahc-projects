// نسخ المرفقات (حاوية project-files) إلى مستودع النسخ الاحتياطي، تراكمياً ومشفّراً
// - القائمة من storage.objects عبر اتصال قاعدة البيانات؛ التنزيل بمفتاح الخدمة (سر GitHub: SUPABASE_SERVICE_ROLE_KEY)
// - كل ملف يُشفَّر AES-256-GCM بمفتاح مشتق من BACKUP_PASS ويُحفظ باسم بصمة مساره؛ manifest.json يربط المسار بالبصمة
// - الملفات المنسوخة سابقاً لا تُنزَّل ثانية (المسارات فريدة بطابع الوقت ولا تُعدَّل)
// الاستخدام: node scripts/backup_files.mjs <مجلد files في مستودع النسخ>
import pg from 'pg'; import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2], url = process.env.DB_URL_RESOLVED, key = process.env.SERVICE_KEY, base = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), pass = process.env.BACKUP_PASS;
if (!dir || !url || !pass) { console.error('usage: DB_URL_RESOLVED, BACKUP_PASS required'); process.exit(1); }
if (!key || !base) { console.log('SUPABASE_SERVICE_ROLE_KEY not set — skipping attachments backup'); process.exit(0); }
const MAX = 90 * 1024 * 1024;
fs.mkdirSync(dir, { recursive: true });
const mfPath = path.join(dir, 'manifest.json'); const mf = fs.existsSync(mfPath) ? JSON.parse(fs.readFileSync(mfPath, 'utf8')) : { salt: crypto.randomBytes(16).toString('hex'), files: {} };
const k = crypto.scryptSync(pass, Buffer.from(mf.salt, 'hex'), 32);
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } }); await c.connect();
const { rows } = await c.query(`select name, coalesce((metadata->>'size')::bigint, 0) as size from storage.objects where bucket_id = 'project-files' order by name`);
await c.end();
let added = 0, skipped = 0, bytes = 0, failed = 0;
for (const r of rows) {
  if (mf.files[r.name]) continue;
  if (Number(r.size) > MAX) { skipped++; continue; }
  const res = await fetch(`${base}/storage/v1/object/project-files/${r.name.split('/').map(encodeURIComponent).join('/')}`, { headers: { Authorization: `Bearer ${key}`, apikey: key } });
  if (!res.ok) { failed++; console.log('fail', res.status, r.name.slice(0, 80)); continue; }
  const buf = Buffer.from(await res.arrayBuffer()), iv = crypto.randomBytes(12), ci = crypto.createCipheriv('aes-256-gcm', k, iv);
  const enc = Buffer.concat([iv, ci.update(buf), ci.final(), ci.getAuthTag()]);
  const h = crypto.createHash('sha256').update(r.name).digest('hex').slice(0, 32), sub = h.slice(0, 2);
  fs.mkdirSync(path.join(dir, sub), { recursive: true }); fs.writeFileSync(path.join(dir, sub, h + '.enc'), enc);
  mf.files[r.name] = { h, size: buf.length, at: new Date().toISOString().slice(0, 10) }; added++; bytes += buf.length;
}
fs.writeFileSync(mfPath, JSON.stringify(mf));
console.log(`attachments: ${rows.length} in bucket, ${Object.keys(mf.files).length} backed up, +${added} new (${(bytes / 1048576).toFixed(1)} MB), ${skipped} over 90MB skipped, ${failed} failed`);
if (failed) process.exitCode = 2;
