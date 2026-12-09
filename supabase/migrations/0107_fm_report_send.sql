-- ===== 0107 (update164): التقرير الشهري للجهة التنفيذية — اعتماده وإرساله من مدير النظام، وتنبيه شهري بجاهزيته =====
alter table public.fm_shares add column if not exists sent_to uuid[] not null default '{}';
alter table public.fm_shares add column if not exists sent_at timestamptz;
alter table public.fm_shares add column if not exists note text not null default '';
insert into public.settings(key, value) values ('fm_report_to', '[]'::jsonb) on conflict (key) do nothing;

-- اعتماد وإرسال: إشعار لمستلمي التقرير داخل المنصة (القيادة ومن يختاره المدير) ويُحفظون مستلمين افتراضيين للشهر القادم
create or replace function public.fm_report_send(p_share bigint, p_users uuid[], p_note text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; v_to uuid[]; v_m text;
begin
  if not public.is_admin() then return jsonb_build_object('error', 'forbidden'); end if;
  select * into s from public.fm_shares where id = p_share;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  select coalesce(array_agg(u), '{}') into v_to from unnest(p_users) u where exists (select 1 from public.profiles p where p.id = u and p.role not in ('pending','disabled','contractor','requester'));
  if coalesce(array_length(v_to, 1), 0) = 0 then return jsonb_build_object('error', 'no_users'); end if;
  v_m := to_char(s.period, 'YYYY-MM');
  update public.fm_shares set sent_to = v_to, sent_at = now(), note = left(coalesce(p_note, ''), 600) where id = p_share;
  perform public.notify(v_to, 'fm', 'تقرير حالة الأنظمة الحرجة — ' || v_m,
    coalesce(nullif(left(p_note, 300), ''), left(coalesce(s.data->>'verdict', 'التقرير الشهري للأنظمة الحرجة في المنشآت جاهز للاطلاع.'), 300)), '#/fm/report?p=' || v_m);
  insert into public.settings(key, value) values ('fm_report_to', to_jsonb(v_to)) on conflict (key) do update set value = excluded.value, updated_at = now();
  return jsonb_build_object('ok', true, 'sent', array_length(v_to, 1));
end $$;
revoke all on function public.fm_report_send(bigint, uuid[], text) from public;
grant execute on function public.fm_report_send(bigint, uuid[], text) to authenticated;

-- تنبيه صباحي: بعد موعد الجولات بثلاثة أيام، إن لم يُرسل تقرير هذا الشهر، يُنبَّه مدير النظام مرة كل 3 أيام
create or replace function public.fm_report_ready() returns int language plpgsql security definer set search_path = public as $$
declare due int := coalesce((select (value #>> '{}')::int from public.settings where key = 'fm_due_day'), 5);
  m date := date_trunc('month', current_date)::date; n int;
begin
  if extract(day from current_date)::int < due + 3 then return 0; end if;
  if exists (select 1 from public.fm_shares where period = m and sent_at is not null) then return 0; end if;
  if exists (select 1 from public.notifications where kind = 'fm' and link = '#/fm/report' and created_at > now() - interval '70 hours') then return 0; end if;
  select count(*) into n from public.fm_rounds where period = m and coalesce(track, 'SYS') = 'SYS' and status = 'submitted';
  perform public.notify(public.admins(), 'fm', 'تقرير الأنظمة الحرجة لهذا الشهر جاهز للاعتماد والإرسال',
    n || ' منشأة اعتمدت جولتها. راجع التقرير ثم «اعتماد وإرسال للجهة التنفيذية».', '#/fm/report');
  return 1;
end $$;
