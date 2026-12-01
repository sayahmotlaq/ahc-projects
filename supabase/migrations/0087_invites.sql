-- ===== 0087: الدعوات الشخصية (رابط خاص باسم المدعو يفعّل حسابه بدوره مباشرة) وطلب الجولة التعريفية =====
create table if not exists public.invites (
  id bigserial primary key,
  token uuid not null default gen_random_uuid() unique,
  full_name text not null,
  honorific text default '',
  title text default '',
  note text default '',
  role text not null default 'viewer' check (role in ('admin','engineer','viewer','finance','clerk','facility','tech','head','requester')),
  unit text references public.gov_units(code) on update cascade on delete set null,
  fac_ids bigint[] default '{}',
  expires_at timestamptz default now() + interval '14 days',
  used_by uuid, used_at timestamptz,
  revoked boolean default false,
  views int default 0, last_view_at timestamptz,
  tour_requested_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz default now()
);
alter table public.invites add column if not exists tour_requested_at timestamptz;
alter table public.invites enable row level security;
grant select, insert, update, delete on public.invites to authenticated;
grant usage on sequence public.invites_id_seq to authenticated;
drop policy if exists p_admin on public.invites;
create policy p_admin on public.invites for all using (public.is_admin()) with check (public.is_admin());

-- حالة الدعوة
create or replace function public.invite_state(i public.invites) returns text language sql stable as $$
  select case when i.id is null then 'invalid' when i.revoked then 'revoked' when i.used_at is not null then 'used'
              when i.expires_at is not null and i.expires_at < now() then 'expired' else 'ok' end $$;

-- ما تعرضه صفحة الدعوة (متاح بلا دخول بالرمز فقط، ويحسب المشاهدات)
create or replace function public.invite_info(t uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare i public.invites; s text;
begin
  select * into i from public.invites where token = t;
  s := public.invite_state(i);
  if s = 'invalid' then return jsonb_build_object('state', 'invalid'); end if;
  update public.invites set views = views + 1, last_view_at = now() where id = i.id;
  return jsonb_build_object('state', s, 'name', i.full_name, 'honorific', i.honorific, 'title', i.title, 'note', i.note,
    'role', i.role, 'tour', i.tour_requested_at is not null);
end $$;
grant execute on function public.invite_info(uuid) to anon, authenticated;

-- تطبيق الدعوة على ملف المستخدم (داخلي)
create or replace function public.invite_apply(p_uid uuid, i public.invites) returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('ahc.invite', '1', true);
  update public.profiles set role = i.role, unit = coalesce(i.unit, unit), fac_ids = coalesce(i.fac_ids, '{}'),
    facility_id = coalesce(facility_id, i.fac_ids[1]),
    title = case when coalesce(i.title, '') <> '' then i.title else title end,
    full_name = trim(coalesce(nullif(i.honorific, '') || ' ', '') || i.full_name)
  where id = p_uid and role <> 'admin';
  update public.invites set used_by = p_uid, used_at = now() where id = i.id;
  perform public.notify(public.admins(), 'invite', 'تفعيل دعوة: ' || trim(coalesce(nullif(i.honorific, '') || ' ', '') || i.full_name),
    'فُعّل الحساب عبر الرابط الشخصي', '#/admin/users');
  perform set_config('ahc.invite', '', true);
end $$;
revoke execute on function public.invite_apply(uuid, public.invites) from public, anon, authenticated;

-- حراسة الملف الشخصي: تُتجاوز فقط أثناء تطبيق الدعوة
create or replace function public.profiles_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('ahc.invite', true), '') = '1' then return new; end if;
  if auth.uid() is not null and not public.is_admin() then new.unit := old.unit; new.facility_id := old.facility_id; end if;
  return new;
end $$;

-- عند التسجيل من رابط الدعوة: الرمز في بيانات التسجيل، فيأخذ المدعو دوره واسمه لحظة إنشاء الحساب (حتى قبل تأكيد البريد)
create or replace function public.profiles_invite_bi() returns trigger language plpgsql security definer set search_path = public as $$
declare t text; i public.invites;
begin
  select raw_user_meta_data->>'invite' into t from auth.users where id = new.id;
  if t is null or t !~ '^[0-9a-fA-F-]{36}$' then return new; end if;
  select * into i from public.invites where token = t::uuid;
  if public.invite_state(i) <> 'ok' then return new; end if;
  new.role := i.role; new.unit := coalesce(i.unit, new.unit); new.fac_ids := coalesce(i.fac_ids, '{}');
  if coalesce(i.title, '') <> '' then new.title := i.title; end if;
  new.full_name := trim(coalesce(nullif(i.honorific, '') || ' ', '') || i.full_name);
  if new.facility_id is null and array_length(i.fac_ids, 1) > 0 then new.facility_id := i.fac_ids[1]; end if;
  update public.invites set used_by = new.id, used_at = now() where id = i.id;
  perform public.notify(public.admins(), 'invite', 'تفعيل دعوة: ' || new.full_name, 'أنشأ حسابه عبر الرابط الشخصي', '#/admin/users');
  return new;
end $$;
drop trigger if exists profiles_invite_bi on public.profiles;
create trigger profiles_invite_bi before insert on public.profiles for each row execute function public.profiles_invite_bi();

-- لمن لديه حساب مسبقاً: يسجّل دخوله في صفحة الدعوة ثم يطالب بها
create or replace function public.claim_invite(t uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare i public.invites; s text;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'state', 'auth'); end if;
  select * into i from public.invites where token = t;
  s := public.invite_state(i);
  if s = 'used' and i.used_by = auth.uid() then return jsonb_build_object('ok', true, 'state', 'used'); end if;
  if s <> 'ok' then return jsonb_build_object('ok', false, 'state', s); end if;
  perform public.invite_apply(auth.uid(), i);
  return jsonb_build_object('ok', true, 'state', 'applied');
end $$;
grant execute on function public.claim_invite(uuid) to authenticated;

-- طلب جولة تعريفية: من صفحة الدعوة (بالرمز) أو من داخل المنصة
create or replace function public.request_tour(t uuid default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare i public.invites; nm text;
begin
  if t is not null then
    select * into i from public.invites where token = t;
    if i.id is null or i.revoked then return jsonb_build_object('ok', false); end if;
    if i.tour_requested_at is not null and i.tour_requested_at > now() - interval '1 day' then return jsonb_build_object('ok', true, 'dup', true); end if;
    update public.invites set tour_requested_at = now() where id = i.id;
    nm := trim(coalesce(nullif(i.honorific, '') || ' ', '') || i.full_name);
  elsif auth.uid() is not null then
    select full_name into nm from public.profiles where id = auth.uid();
    if exists (select 1 from public.notifications where kind = 'tour' and body like '%' || coalesce(nm, '') || '%' and created_at > now() - interval '1 day') then return jsonb_build_object('ok', true, 'dup', true); end if;
  else return jsonb_build_object('ok', false); end if;
  perform public.notify(public.admins(), 'tour', 'طلب جولة تعريفية بالمنصة', coalesce(nm, '') || ' يرغب في جولة تعريفية — رتّب موعداً مناسباً', '#/admin/users');
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.request_tour(uuid) to anon, authenticated;

-- المدعو لا يحتاج تأكيد بريد ولا اعتماداً: يُؤكَّد بريده تلقائياً لحظة التسجيل إذا كان رمز الدعوة صالحاً
create or replace function public.auth_invite_confirm() returns trigger language plpgsql security definer set search_path = public as $$
declare t text; i public.invites;
begin
  t := new.raw_user_meta_data->>'invite';
  if t is null or t !~ '^[0-9a-fA-F-]{36}$' then return new; end if;
  select * into i from public.invites where token = t::uuid;
  if public.invite_state(i) = 'ok' and new.email_confirmed_at is null then new.email_confirmed_at := now(); end if;
  return new;
exception when others then return new;
end $$;
do $$ begin
  drop trigger if exists auth_invite_confirm on auth.users;
  create trigger auth_invite_confirm before insert on auth.users for each row execute function public.auth_invite_confirm();
exception when others then raise notice 'auth_invite_confirm: %', sqlerrm; end $$;
