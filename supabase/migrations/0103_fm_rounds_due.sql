-- ===== 0103: المتابعة (2) — موعد الجولة الشهرية، والتذكير التلقائي لمدراء المرافق، والتذكير اليدوي من الإدارة =====
insert into public.settings(key, value) values ('fm_due_day', '5'::jsonb) on conflict (key) do nothing;

-- مدراء المرافق لمنشأة (دور «مدير مرفق» ومنشآته في ملفه)
create or replace function public.fm_managers(fid bigint) returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from public.profiles where role = 'facility' and fid = any(coalesce(fac_ids, '{}')) $$;

-- التذكير الصباحي: قبل الموعد بيومين وحتى اعتماد الجولة (مرة كل يومين لكل مدير)، وملخص للإدارة بعد الموعد بثلاثة أيام (أسبوعياً)
create or replace function public.fm_round_reminders() returns int language plpgsql security definer set search_path = public as $$
declare due int := coalesce((select (value #>> '{}')::int from public.settings where key = 'fm_due_day'), 5);
  m date := date_trunc('month', current_date)::date; d int := extract(day from current_date)::int; u record; n int := 0; late text;
begin
  if d < due - 2 then return 0; end if;
  for u in select p.id, array_agg(f.name order by f.name) names from public.profiles p join public.facilities f on f.id = any(coalesce(p.fac_ids, '{}')) and f.active
           where p.role = 'facility' and not exists (select 1 from public.fm_rounds r where r.facility_id = f.id and r.period = m and coalesce(r.track, 'SYS') = 'SYS' and r.status = 'submitted')
           group by p.id loop
    if exists (select 1 from public.notifications where user_id = u.id and kind = 'fm' and link = '#/fm/round' and created_at > now() - interval '44 hours') then continue; end if;
    perform public.notify(array[u.id], 'fm', case when d > due then 'تأخرت جولة الأنظمة لهذا الشهر' else 'تذكير: جولة الأنظمة الشهرية' end,
      array_to_string(u.names, '، ') || ' — الموعد ' || due || ' من الشهر', '#/fm/round');
    n := n + 1;
  end loop;
  if d >= due + 3 and not exists (select 1 from public.notifications where kind = 'fm' and link = '#/fm/brief' and title like 'منشآت لم تحدّث%' and created_at > now() - interval '6 days') then
    select string_agg(f.name, '، ' order by f.name) into late from public.facilities f where f.active
      and exists (select 1 from public.fm_rounds r where r.facility_id = f.id and coalesce(r.track, 'SYS') = 'SYS')
      and not exists (select 1 from public.fm_rounds r where r.facility_id = f.id and r.period = m and coalesce(r.track, 'SYS') = 'SYS' and r.status = 'submitted');
    if late is not null then perform public.notify(public.admins(), 'fm', 'منشآت لم تحدّث جولة الأنظمة هذا الشهر', late, '#/fm/brief'); end if;
  end if;
  return n;
end $$;

-- تذكير يدوي من الإدارة لمدراء منشأة
create or replace function public.fm_remind(fid bigint, p_note text default '') returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid[] := public.fm_managers(fid); nm text;
begin
  if not public.is_admin() then raise exception 'التذكير من مدير النظام'; end if;
  select name into nm from public.facilities where id = fid;
  if coalesce(array_length(u, 1), 0) = 0 then return jsonb_build_object('ok', false, 'reason', 'no_manager'); end if;
  perform public.notify(u, 'fm', 'مطلوب تحديث جولة الأنظمة: ' || coalesce(nm, ''), coalesce(nullif(p_note, ''), 'نرجو اعتماد جولة هذا الشهر من «الجولة الشهرية»'), '#/fm/round?f=' || fid);
  return jsonb_build_object('ok', true, 'sent', array_length(u, 1));
end $$;
grant execute on function public.fm_remind(bigint, text) to authenticated;
