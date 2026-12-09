-- ===== update155: «المحادثة» — شات واحد للقسم (team) + خاص بين شخصين (dm:<a>:<b>)، وسم المشروع، المنشن، تحويل الرسالة لعمل، والقرارات =====
-- أعضاء المحادثة: مدير النظام، المهندس، الإداري، المالية (القيادة خارجها)
create or replace function public.chat_member() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin','engineer','clerk','finance'), false);
$$;
grant execute on function public.chat_member() to authenticated;

create table if not exists public.chat_messages (
  id bigserial primary key,
  room text not null default 'team' check (room = 'team' or room ~ '^dm:[0-9a-f-]{36}:[0-9a-f-]{36}$'),
  author uuid not null default auth.uid(),
  body text not null default '',
  project_id uuid references public.projects(id) on delete set null,
  mentions uuid[] not null default '{}',
  files jsonb not null default '[]'::jsonb,
  reply_to bigint references public.chat_messages(id) on delete set null,
  is_decision boolean not null default false,
  decided_by uuid, decided_at timestamptz,
  links jsonb not null default '[]'::jsonb,
  edited_at timestamptz,
  deleted boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists chat_room_idx on public.chat_messages(room, id desc);
create index if not exists chat_project_idx on public.chat_messages(project_id, id desc) where project_id is not null;
create index if not exists chat_decision_idx on public.chat_messages(project_id) where is_decision;
create index if not exists chat_mentions_idx on public.chat_messages using gin(mentions);

create or replace function public.chat_in_room(p_room text) returns boolean language sql stable security definer set search_path = public as $$
  select public.chat_member() and (p_room = 'team' or (p_room like 'dm:%' and auth.uid()::text in (split_part(p_room, ':', 2), split_part(p_room, ':', 3))));
$$;
grant execute on function public.chat_in_room(text) to authenticated;

alter table public.chat_messages enable row level security;
grant select, insert, update on public.chat_messages to authenticated;
grant usage, select on sequence public.chat_messages_id_seq to authenticated;
drop policy if exists p_read on public.chat_messages;
create policy p_read on public.chat_messages for select using (public.chat_in_room(room));
drop policy if exists p_ins on public.chat_messages;
create policy p_ins on public.chat_messages for insert with check (author = auth.uid() and public.chat_in_room(room) and not is_decision and links = '[]'::jsonb);
drop policy if exists p_upd on public.chat_messages;
create policy p_upd on public.chat_messages for update using (author = auth.uid() or public.is_admin());

-- صاحب الرسالة يعدّل نصها أو يحذفها فقط؛ القرار والروابط عبر chat_mark
create or replace function public.chat_biu() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and current_setting('ahc.chat_mark', true) is distinct from '1' then
    if new.is_decision is distinct from old.is_decision or new.links is distinct from old.links or new.room <> old.room or new.author <> old.author then
      raise exception 'يُعدَّل القرار والتحويل من خيارات الرسالة';
    end if;
    if new.body is distinct from old.body then new.edited_at := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists chat_biu on public.chat_messages;
create trigger chat_biu before insert or update on public.chat_messages for each row execute function public.chat_biu();

-- قرار أو رابط عمل نتج من الرسالة (مهمة، سلة، تحدٍّ)
create or replace function public.chat_mark(p_id bigint, p_kind text, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m record; v_eng uuid;
begin
  select * into m from public.chat_messages where id = p_id;
  if not found or not public.chat_in_room(m.room) then return jsonb_build_object('error', 'not_found'); end if;
  perform set_config('ahc.chat_mark', '1', true);
  if p_kind in ('decision', 'undecide') then
    select engineer_id into v_eng from public.projects where id = m.project_id;
    if not (public.is_admin() or auth.uid() = m.author or auth.uid() = v_eng) then return jsonb_build_object('error', 'forbidden'); end if;
    update public.chat_messages set is_decision = (p_kind = 'decision'), decided_by = case when p_kind = 'decision' then auth.uid() end, decided_at = case when p_kind = 'decision' then now() end where id = p_id;
  elsif p_kind = 'link' then
    update public.chat_messages set links = links || jsonb_build_array(p_payload || jsonb_build_object('by', auth.uid(), 'at', now())) where id = p_id;
  else return jsonb_build_object('error', 'kind'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.chat_mark(bigint, text, jsonb) from public;
grant execute on function public.chat_mark(bigint, text, jsonb) to authenticated;

-- آخر رسالة مقروءة لكل مستخدم في كل غرفة
create table if not exists public.chat_reads (
  user_id uuid not null default auth.uid(),
  room text not null,
  last_id bigint not null default 0,
  primary key (user_id, room)
);
alter table public.chat_reads enable row level security;
grant select, insert, update on public.chat_reads to authenticated;
drop policy if exists p_own on public.chat_reads;
create policy p_own on public.chat_reads for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- إشعارات: المنشن دائماً، والخاص للطرف الآخر (مرة كل 10 دقائق للمحادثة نفسها)
create or replace function public.chat_aiu() returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text; v_to uuid; v_ms uuid[];
begin
  select full_name into v_name from public.profiles where id = new.author;
  v_ms := array(select distinct x from unnest(new.mentions) x where x is distinct from new.author);
  if array_length(v_ms, 1) > 0 then
    perform public.notify(v_ms, 'chat', coalesce(v_name, '') || ' أشار إليك في المحادثة', left(new.body, 160), '#/chat?m=' || new.id);
  end if;
  if new.room like 'dm:%' then
    v_to := (case when split_part(new.room, ':', 2) = new.author::text then split_part(new.room, ':', 3) else split_part(new.room, ':', 2) end)::uuid;
    if not (v_to = any(v_ms)) and not exists (select 1 from public.notifications n where n.user_id = v_to and n.kind = 'chat' and n.link like '#/chat?r=dm%' and n.created_at > now() - interval '10 minutes' and n.title like coalesce(v_name, '') || '%') then
      perform public.notify(array[v_to], 'chat', coalesce(v_name, '') || ' — رسالة خاصة', left(new.body, 160), '#/chat?r=' || new.room);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists chat_aiu on public.chat_messages;
create trigger chat_aiu after insert on public.chat_messages for each row execute function public.chat_aiu();

-- البث اللحظي (Supabase Realtime يحترم RLS)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    execute 'alter publication supabase_realtime add table public.chat_messages';
  end if;
end $$;
