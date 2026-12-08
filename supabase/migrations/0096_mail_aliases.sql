-- ===== update152: عناوين بريد إضافية للمستخدم (مثل بريد العمل الرسمي إلى جانب بريد الحساب) =====
-- يضيفها مدير النظام فقط حتى لا يربط أحد بريد غيره بسلته. لا تُكتب عناوين أشخاص في الترحيلات (المستودع عام).
create table if not exists public.mail_aliases (
  email text primary key check (email = lower(trim(email)) and email like '%@%'),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.mail_aliases enable row level security;
grant select, insert, delete on public.mail_aliases to authenticated;
drop policy if exists p_read on public.mail_aliases;
create policy p_read on public.mail_aliases for select using (public.is_admin() or user_id = auth.uid());
drop policy if exists p_ins on public.mail_aliases;
create policy p_ins on public.mail_aliases for insert with check (public.is_admin());
drop policy if exists p_del on public.mail_aliases;
create policy p_del on public.mail_aliases for delete using (public.is_admin());

create or replace function public.mail_user(p_email text) returns uuid
language sql stable security definer set search_path = public, auth as $$
  select x.id from (
    select u.id from auth.users u where lower(u.email) = lower(trim(p_email))
    union all
    select a.user_id from public.mail_aliases a where a.email = lower(trim(p_email))
  ) x join public.profiles p on p.id = x.id
  where p.role in ('admin','engineer','viewer','finance','clerk') limit 1;
$$;
revoke all on function public.mail_user(text) from public, anon, authenticated;
grant execute on function public.mail_user(text) to service_role;
