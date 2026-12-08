-- ===== update150: «السلة» — إدخال بلا عناء ثم فرز يعتمده المهندس المسؤول =====
-- أي موظف يرمي (نص، صوت مكتوب، صور، ملفات) بلا خانات إلزامية؛ المساعد يقترح الوجهة، والإداري قد يجهّز الفرز،
-- لكن التنفيذ (status = done) لا يكون إلا من المهندس صاحب المشروع (owner_id) أو من رمى العنصر إن لم يُحدَّد مشروع، أو مدير النظام.
create table if not exists public.inbox_items (
  id bigserial primary key,
  created_by uuid not null default auth.uid(),
  owner_id uuid,
  source text not null default 'app' check (source in ('app','bulk','email','share')),
  body text not null default '',
  files jsonb not null default '[]'::jsonb,
  status text not null default 'new' check (status in ('new','suggested','presorted','done','discarded')),
  suggestion jsonb,
  sorted_by uuid, sorted_at timestamptz,
  approved_by uuid, approved_at timestamptz,
  result jsonb,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists inbox_owner_idx on public.inbox_items(owner_id, status);
create index if not exists inbox_creator_idx on public.inbox_items(created_by, status);
create index if not exists inbox_status_idx on public.inbox_items(status, created_at desc);
alter table public.inbox_items enable row level security;
grant select, insert, update, delete on public.inbox_items to authenticated;
grant usage, select on sequence public.inbox_items_id_seq to authenticated;
drop policy if exists p_read on public.inbox_items;
create policy p_read on public.inbox_items for select using (created_by = auth.uid() or owner_id = auth.uid() or public.my_role() in ('admin','clerk'));
drop policy if exists p_ins on public.inbox_items;
create policy p_ins on public.inbox_items for insert with check (public.can_read() and created_by = auth.uid());
drop policy if exists p_upd on public.inbox_items;
create policy p_upd on public.inbox_items for update using (created_by = auth.uid() or owner_id = auth.uid() or public.my_role() in ('admin','clerk'));
drop policy if exists p_del on public.inbox_items;
create policy p_del on public.inbox_items for delete using (public.is_admin() or (created_by = auth.uid() and status in ('new','suggested','discarded')));

create or replace function public.inbox_biu() returns trigger language plpgsql security definer set search_path = public as $$
declare v_pid uuid; v_old uuid; v_eng uuid;
begin
  new.updated_at := now();
  -- المسؤول عن الاعتماد = مدير المشروع المقترح، وإلا من رمى العنصر
  begin v_pid := nullif(new.suggestion->>'project_id', '')::uuid; exception when others then v_pid := null; end;
  if tg_op = 'UPDATE' then begin v_old := nullif(old.suggestion->>'project_id', '')::uuid; exception when others then v_old := null; end; end if;
  if v_pid is not null and (tg_op = 'INSERT' or v_pid is distinct from v_old or new.owner_id is null) then
    select engineer_id into v_eng from public.projects where id = v_pid;
    new.owner_id := coalesce(v_eng, new.owner_id, new.created_by);
  end if;
  if new.owner_id is null then new.owner_id := new.created_by; end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'presorted' then new.sorted_by := auth.uid(); new.sorted_at := now(); end if;
    if new.status = 'done' then
      if auth.uid() is not null and auth.uid() <> new.owner_id and not public.is_admin() then
        raise exception 'اعتماد الفرز للمهندس المسؤول عن المشروع';
      end if;
      new.approved_by := auth.uid(); new.approved_at := now();
    end if;
  end if;
  return new;
end $$;
drop trigger if exists inbox_biu on public.inbox_items;
create trigger inbox_biu before insert or update on public.inbox_items for each row execute function public.inbox_biu();

-- إشعار المهندس حين يُجهَّز له فرز من غيره (مرة لكل عنصر)
create or replace function public.inbox_aiu() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'presorted' and (tg_op = 'INSERT' or old.status is distinct from 'presorted')
     and new.owner_id is not null and new.owner_id is distinct from auth.uid() then
    perform public.notify(array[new.owner_id], 'inbox', 'عنصر في السلة بانتظار اعتمادك',
      left(coalesce(new.suggestion->>'summary', new.body, ''), 160), '#/inbox?t=mine');
  end if;
  return null;
end $$;
drop trigger if exists inbox_aiu on public.inbox_items;
create trigger inbox_aiu after insert or update on public.inbox_items for each row execute function public.inbox_aiu();
