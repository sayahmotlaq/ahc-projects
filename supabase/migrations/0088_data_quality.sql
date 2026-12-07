-- ===== 0088: تنظيف بيانات المشاريع لجودة المؤشرات (update137) =====
-- 1) ربط مدير المشروع بملفه حين يطابق الاسم النصي اسماً واحداً فقط (بعد حذف «م.»)
with n as (
  select p.id, trim(regexp_replace(coalesce(p.engineer_name, ''), '^\s*م\.?\s*', '')) as nm from public.projects p where p.engineer_id is null and coalesce(p.engineer_name, '') <> ''
), m as (
  select n.id, (array_agg(pr.id))[1] as pid, count(*) as c
  from n join public.profiles pr on trim(regexp_replace(coalesce(pr.full_name, ''), '^\s*م\.?\s*', '')) = n.nm and pr.role in ('admin', 'engineer')
  group by n.id
)
update public.projects p set engineer_id = m.pid from m where p.id = m.id and m.c = 1;

-- 2) اسم مدير المشروع يُؤخذ من ملفه حين يكون مرتبطاً (يوحّد «م. سعد الشريدة» و«سعد الشريدة»)
update public.projects p set engineer_name = pr.full_name
from public.profiles pr
where p.engineer_id = pr.id and coalesce(pr.full_name, '') <> '' and p.engineer_name is distinct from pr.full_name;

-- 3) ربط المنشأة النصية بسجل المنشآت حين يتطابق الاسم تماماً
update public.projects p set facility_id = f.id
from public.facilities f
where p.facility_id is null and coalesce(trim(p.facility), '') <> '' and trim(f.name) = trim(p.facility)
  and (select count(*) from public.facilities f2 where trim(f2.name) = trim(p.facility)) = 1;
