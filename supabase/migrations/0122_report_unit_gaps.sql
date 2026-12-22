-- update187: أسئلة التقرير المفتوحة تُنسب لقسمها فتظهر لرئيسه في صفحة القسم و«يومي»، وينبَّه مدير النظام عند الإجابة
update public.report_figures set unit_code='SAF' where report='holding-2026' and unit_code is null and axis='الأمن والسلامة';
update public.report_figures set unit_code='PRJ' where report='holding-2026' and unit_code is null and sort in (2,3,6,9);

insert into public.report_figures (sort, axis, item, needed, unit_code, achievement_key) values
 (101,'الأمن والسلامة','متطلبات FMS واعتماد سباهي (23 منشأة)','كم منشأة من الـ23 حصلت على اعتماد سباهي، وكم استوفت متطلبات FMS فقط؟ وكم منها مستشفيات وكم مراكز؟','SAF','sec1'),
 (102,'الأمن والسلامة','تاريخ صور الفرضيات','صورتا الفرضية المعروضتان في التقرير (الدفاع المدني، وطفاية الحريق): هل هما من عام 2026؟ اكتب التاريخ واسم المنشأة لكل صورة.','SAF','sec3'),
 (103,'الأمن والسلامة','نشر صورة مكافحة الحريق','هل لدى الزميلين الظاهرين في صورة طفاية الحريق علم بنشرها في التقرير؟','SAF','sec3')
on conflict (report, sort) do nothing;

create or replace function public.report_figures_answered() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' and coalesce(new.value,'') <> '' and not public.is_admin() then
    perform public.notify((select array_agg(id) from public.profiles where role = 'admin'), 'request',
      'إجابة جديدة لتقرير إنجاز 26: ' || new.item, new.value, '#/achievements');
  end if;
  return new;
end $$;
drop trigger if exists report_figures_answered on public.report_figures;
create trigger report_figures_answered after update on public.report_figures for each row execute function public.report_figures_answered();
