-- 0092: «اسأل المنصة» المراحل 2–4: حفظ المحادثات، والموجز الأسبوعي الذكي
create table if not exists public.ai_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null default '',
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ai_chats_user_idx on public.ai_chats(user_id, updated_at desc);
alter table public.ai_chats enable row level security;
grant select, insert, update, delete on public.ai_chats to authenticated;
drop policy if exists p_own on public.ai_chats;
create policy p_own on public.ai_chats for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- الموجز الأسبوعي: واحد لكل أسبوع يُشارك بين القيادة ومدراء النظام (يكتبه الخادم فقط)
create table if not exists public.ai_briefs (
  wk date primary key,
  text text not null default '',
  views jsonb not null default '[]'::jsonb,
  created_by uuid,
  created_at timestamptz not null default now()
);
alter table public.ai_briefs enable row level security;
grant select on public.ai_briefs to authenticated;
drop policy if exists p_read on public.ai_briefs;
create policy p_read on public.ai_briefs for select using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'viewer')));
