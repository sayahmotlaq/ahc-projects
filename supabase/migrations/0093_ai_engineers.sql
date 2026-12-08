-- ===== update149: أدوات المهندس الذكية (التحديث بالكلام، قارئ المستندات، مطابقة المنشآت) و«اسأل المنصة» للمهندسين بمشاريعهم =====
-- مرة واحدة: إضافة المهندس لأدوار المساعد، وأدوار الأدوات، وسقف شخصي شهري (3$) لغير القيادة ومدراء النظام.
-- لا تكتب فوق ما يعدّله المدير لاحقاً من الإعدادات.
do $$ begin
  if exists (select 1 from public.seed_marks where key = 'ai_engineers_v1') then return; end if;
  update public.settings set value = value
      || jsonb_build_object('roles', (select coalesce(jsonb_agg(distinct r), '[]'::jsonb) from jsonb_array_elements_text(coalesce(value->'roles', '["admin","viewer"]'::jsonb) || '["engineer"]'::jsonb) r))
      || jsonb_build_object('tool_roles', coalesce(value->'tool_roles', '["admin","engineer"]'::jsonb))
      || jsonb_build_object('user_cap_usd', coalesce(value->'user_cap_usd', '3'::jsonb))
    where key = 'ai';
  insert into public.seed_marks(key) values ('ai_engineers_v1');
end $$;

-- ===== رمز QR على الأصل: المبلّغ (requester) لا يقرأ جدول الأصول، فتُعرض له بيانات الأصل الأساسية فقط عبر هذه الدالة =====
create or replace function public.qr_asset(p_id bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null or (not public.ops_read() and public.my_role() <> 'requester') then null else
    (select jsonb_build_object('id', a.id, 'code', a.code, 'name', a.name, 'unit', a.unit, 'facility_id', a.facility_id, 'location_id', a.location_id, 'status', a.status)
       from public.assets a where a.id = p_id and a.active) end;
$$;
revoke all on function public.qr_asset(bigint) from public;
grant execute on function public.qr_asset(bigint) to authenticated;
