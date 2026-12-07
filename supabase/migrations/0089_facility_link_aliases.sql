-- 0089: ربط المشاريع ذات المنشأة الواحدة المكتوبة نصاً بصيغ مختلفة بسجل المنشأة (آمن للتكرار)
update projects p set facility_id = f.id
from (values
  ('مستفى الملك فهد','مستشفى الملك فهد'),
  ('الملك فهد','مستشفى الملك فهد'),
  ('مبنى الطوارئ بمستشفى الملك فهد','مستشفى الملك فهد'),
  ('مركز الامير سلطان','مركز الأمير سلطان لمعالجة أمراض وجراحة القلب')
) as m(alias, fname)
join facilities f on trim(f.name) = m.fname
where p.facility_id is null and trim(p.facility) = m.alias;
