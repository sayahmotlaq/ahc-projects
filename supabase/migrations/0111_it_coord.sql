-- ===== 0111 (update169): «منسقة تقنية المعلومات» — نفس دور منسق المنصة (coordinator) مع القسم IT في profiles.unit.
-- تقرأ المنصة وأعمال الأقسام، وتذكّر، وتنشئ المهام، وتستخدم «اسأل المنصة» والمحادثة (من 0106).
-- الفرق الوحيد في قاعدة البيانات: لا تدير السلة كلها؛ ترى ما رمته هي وما أُسند إليها فقط، والفرز والقرار عند مدير النظام.
create or replace function public.inbox_mgr() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin','clerk') or (public.my_role() = 'coordinator' and coalesce(public.my_unit(), '') <> 'IT'), false) $$;
grant execute on function public.inbox_mgr() to authenticated;
