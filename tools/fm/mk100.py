# مولّد 0100: تحديث المتابعة (الأنظمة الحرجة) من ملف التحديث الشهري — يُشغَّل: python3 tools/fm/mk100.py new.json
import json, sys
rows = json.load(open(sys.argv[1], encoding='utf-8'))
KF = 'مستشفى الملك فيصل'
for r in rows:
    if r['h'] == 'KF': r['h'] = KF
q = lambda s: "'" + str(s).replace("'", "''") + "'"
FAC = lambda h: f"(select id from public.facilities where name = {q(h)} order by id limit 1)"
MON = {'06': 'يونيو', '07': 'يوليو', '08': 'أغسطس', '09': 'سبتمبر', '10': 'أكتوبر', '11': 'نوفمبر', '12': 'ديسمبر'}
# ملاحظات الملف مترجمة (تظهر على الفحص)
CNOTE = {
  ('مركز الأمير سلطان لمعالجة أمراض وجراحة القلب', 'HVAC'): 'كلّف قسم المشاريع شركة آرام أساكون بموازنة المياه المبردة لنظام التكييف (المسؤول: مشرف الصيانة).',
  (KF, 'MGAS'): 'ملاحظات متبقية على المقاول السابق (المسؤول: مشرف الصيانة).',
  ('مستشفى الملك فهد', 'PWR'): 'القواطع الكهربائية كانت مشمولة سابقاً بمشروع وزاري، ومصاعد الطوارئ تحتاج إلى استبدال (المسؤول: مشرف الصيانة).',
  ('مستشفى الملك فهد', 'NCS'): 'بانتظار قطع الغيار (المسؤول: مشرف الصيانة).',
  ('مستشفى سعود بن جلوي', 'NCS'): 'تحت الصيانة (المسؤول: مشرف الصيانة).',
  ('مستشفى الملك فهد', 'FFS'): 'أعمال جارية — الإجراء: طلب المواد، والموعد المستهدف 15 يناير 2027 (المسؤول: مشرف الصيانة).',
}
by = {}
for r in rows: by.setdefault(r['h'], []).append(r)
out = ["-- ===== 0100: تحديث «المتابعة» (الأنظمة الحرجة) من ملف التحديث الشهري (ديسمبر 2026) =====",
       "-- المولّد: tools/fm/mk100.py — لكل منشأة جولة بشهر آخر فحص فيها (لا جولة إن لم يتجاوز سبتمبر)، وتحديث الملاحظات القائمة وإضافة الجديدة.",
       "-- يُنفَّذ مرة واحدة (seed_marks: fm_import_2026_12).",
       "do $$", "declare rid bigint;", "begin",
       "  if exists (select 1 from public.seed_marks where key = 'fm_import_2026_12') then return; end if;",
       f"  if {FAC('مستشفى الملك فهد')} is null then return; end if;"]
for h, L in by.items():
    per = max((r['d'] for r in L if r['d']), default=None)
    if not per or per <= '2026-09-01': continue
    vals = ', '.join(f"({q(r['c'])}, {q(r['s'])}, {q(CNOTE.get((h, r['c']), ''))}, {q(r['d']) + '::date' if r['d'] else 'null::date'})" for r in L)
    out += [f"  -- {h}: جولة {MON[per[5:7]]} 2026",
            "  rid := null;",
            f"  insert into public.fm_rounds(facility_id, period, status, note, submitted_at, track) select {FAC(h)}, {q(per)}, 'submitted', 'مستوردة من ملف متابعة أنظمة المنشآت — تحديث ديسمبر 2026 (تاريخ كل فحص كما ورد في الملف)', now(), 'SYS' where {FAC(h)} is not null on conflict (facility_id, period, track) do nothing returning id into rid;",
            f"  if rid is not null then insert into public.fm_checks(round_id, system_code, status, note, checked_on) select rid, v.c, v.s, v.n, v.d from (values {vals}) v(c, s, n, d); end if;"]
def upd(h, c, sets, cond="status <> 'closed'"):
    return f"  update public.fm_obs set {sets} where facility_id = {FAC(h)} and system_code = {q(c)} and {cond};"
F, CL = 'مستشفى الملك فهد', "status = 'closed', last_action = {a}, close_note = {a}"
closes = [(F, 'BOIL', 'تحديث نوفمبر 2026: الغلايات والسخانات تعمل جيداً — أُغلقت حسب ملف متابعة الأنظمة.'),
          ('مستشفى العيون', 'CCTV', 'تحديث أكتوبر 2026: نظام الكاميرات يعمل جيداً — أُغلقت حسب ملف متابعة الأنظمة.'),
          ('مستشفى العمران', 'CCTV', 'تحديث أكتوبر 2026: نظام الكاميرات يعمل جيداً — أُغلقت حسب ملف متابعة الأنظمة.'),
          ('مستشفى الجفر العام', 'CCTV', 'تحديث أكتوبر 2026: نظام الكاميرات يعمل جيداً — أُغلقت حسب ملف متابعة الأنظمة.'),
          ('مستشفى الجفر العام', 'FFS', 'حسب ملف التحديث: أنظمة الإطفاء تعمل جيداً (آخر فحص يوليو 2026) — أُغلقت.')]
out.append("  -- إغلاق ما صار يعمل جيداً")
for h, c, a in closes: out.append(upd(h, c, CL.format(a=q(a))))
out.append("  -- تعارض يحتاج تحققاً ميدانياً قبل الإغلاق")
out.append(upd('مستشفى العيون', 'UPS', f"status = 'verify', last_action = {q('ملف التحديث يذكر أن الـUPS يعمل جيداً (آخر فحص مسجّل يونيو 2026)، بينما سُجّل معطلاً في سبتمبر — يُتحقق ميدانياً قبل الإغلاق.')}"))
out.append(upd('مستشفى الجفر العام', 'UPS', f"severity = 'down', last_action = {q('ملف التحديث يذكر أن الـUPS معطل (آخر فحص مسجّل يونيو 2026) بعد أن سُجّل «يحتاج انتباهاً» في سبتمبر — يلزم تأكيد الحالة وخطة الإصلاح.')}"))
out.append("  -- متابعات على ملاحظات ما زالت قائمة")
fol = [(F, 'NCS', 'تحديث نوفمبر 2026: بانتظار قطع الغيار (مشرف الصيانة).', "assignee_name = case when coalesce(assignee_name, '') = '' then 'مشرف الصيانة' else assignee_name end, "),
       ('مركز الأمير سلطان لمعالجة أمراض وجراحة القلب', 'HVAC', 'تحديث أكتوبر 2026: الحالة كما هي — شركة آرام أساكون مكلّفة من قسم المشاريع بموازنة المياه المبردة (مشرف الصيانة).', "assignee_name = case when coalesce(assignee_name, '') = '' then 'مشرف الصيانة' else assignee_name end, "),
       ('مستشفى سعود بن جلوي', 'NCS', 'تحديث أكتوبر 2026: النظام تحت الصيانة (مشرف الصيانة).', "assignee_name = case when coalesce(assignee_name, '') = '' then 'مشرف الصيانة' else assignee_name end, "),
       ('مستشفى العمران', 'NCS', 'تحديث أكتوبر 2026: ما زال يحتاج انتباهاً.', ''),
       ('مركز أمراض الدم الوراثية', 'NCS', 'تحديث أكتوبر 2026: ما زال يحتاج انتباهاً — تحديث النظام لقدمه.', '')]
for h, c, a, extra in fol: out.append(upd(h, c, f"{extra}last_action = {q(a)}"))
out.append(upd(F, 'FFS', "status = 'in_progress', title = 'أنظمة الإطفاء: أعمال جارية بانتظار المواد', due_date = '2027-01-15', assignee_name = 'مشرف الصيانة', "
               "details = coalesce(details, '') || E'\\n\\nتحديث نوفمبر 2026: الأعمال جارية — الإجراء المطلوب: طلب المواد، والموعد المستهدف 15 يناير 2027.', "
               f"last_action = {q('تحديث نوفمبر 2026: الأعمال جارية بانتظار المواد — الموعد المستهدف 15 يناير 2027 (مشرف الصيانة).')}"))
out.append("  -- ملاحظات جديدة وردت في الملف")
new = [(KF, 'MGAS', 'الغازات الطبية: ملاحظات متبقية على المقاول السابق', 'تحديث ديسمبر 2026: النظام يعمل مع ملاحظات متبقية من المقاول السابق لم تُعالج بعد. المطلوب حصر الملاحظات ومخاطبة المقاول أو معالجتها.', 'attention'),
       (F, 'PWR', 'منظومة الطاقة: القواطع ضمن مشروع وزاري ومصاعد الطوارئ تحتاج استبدالاً', 'تحديث نوفمبر 2026: القواطع الكهربائية كانت مشمولة سابقاً بمشروع وزاري، ومصاعد الطوارئ تحتاج إلى استبدال. المطلوب التحقق من وضع المشروع الوزاري ورفع احتياج استبدال المصاعد.', 'attention')]
for h, c, t, d, sv in new:
    out.append(f"  insert into public.fm_obs(facility_id, system_code, title, details, severity, status, proc, owner, assignee_name, source, round_id, last_action) "
               f"select {FAC(h)}, {q(c)}, {q(t)}, {q(d)}, {q(sv)}, 'open', s.proc, s.owner, 'مشرف الصيانة', 'import', "
               f"(select r.id from public.fm_rounds r where r.facility_id = {FAC(h)} and r.track = 'SYS' order by r.period desc limit 1), {q('سُجّلت من ملف متابعة الأنظمة — تحديث ديسمبر 2026.')} "
               f"from public.fm_systems s where s.code = {q(c)} and {FAC(h)} is not null and not exists (select 1 from public.fm_obs o where o.facility_id = {FAC(h)} and o.system_code = {q(c)} and o.status <> 'closed');")
out += ["  insert into public.seed_marks(key) values ('fm_import_2026_12') on conflict do nothing;", "end $$;", ""]
open('supabase/migrations/0100_fm_update_2026_12.sql', 'w', encoding='utf-8').write('\n'.join(out))
print('ok', len(out))
