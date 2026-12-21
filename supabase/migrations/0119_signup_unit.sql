-- update179: المسجّل الجديد يحدد قسمه عند التسجيل؛ يُحفظ في profiles.unit ويبقى الحساب «بانتظار الاعتماد» حتى يعتمده المدير
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare admins jsonb; r text; u text;
begin
  select value into admins from public.settings where key='admin_emails';
  if admins is not null and admins ? lower(new.email) then r := 'admin'; else r := 'pending'; end if;
  u := nullif(new.raw_user_meta_data->>'unit', '');
  if u is not null and not exists (select 1 from public.gov_units where code = u) then u := null; end if;
  insert into public.profiles(id, email, full_name, role, unit)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), r, u)
  on conflict (id) do nothing;
  return new;
end $$;
