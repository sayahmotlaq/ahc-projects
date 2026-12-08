// فك تشفير المرفقات من نسخة files/ إلى مجلد محلي بمساراتها الأصلية (للاسترجاع)
// الاستخدام: BACKUP_PASS=... node scripts/restore_files.mjs <مجلد files> <مجلد الإخراج>
import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path';
const [dir, out] = process.argv.slice(2), pass = process.env.BACKUP_PASS;
if (!dir || !out || !pass) { console.error('usage: BACKUP_PASS=… node scripts/restore_files.mjs <files dir> <out dir>'); process.exit(1); }
const mf = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')), k = crypto.scryptSync(pass, Buffer.from(mf.salt, 'hex'), 32);
let n = 0;
for (const [name, { h }] of Object.entries(mf.files)) {
  const enc = fs.readFileSync(path.join(dir, h.slice(0, 2), h + '.enc')), iv = enc.subarray(0, 12), tag = enc.subarray(enc.length - 16), body = enc.subarray(12, enc.length - 16);
  const d = crypto.createDecipheriv('aes-256-gcm', k, iv); d.setAuthTag(tag);
  const dst = path.join(out, name); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, Buffer.concat([d.update(body), d.final()])); n++;
}
console.log(`restored ${n} files to ${out}`);
