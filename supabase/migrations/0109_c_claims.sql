-- ===== 0109 (update166): مستخلصات المقاول من البوابة — يرفع المقاول الكميات المنفذة على بنود الجدول المعتمد (بلا أسعار)
-- بمرفقاتها، فيراجعها مهندس المشروع (يعتمد الكميات كلها أو بعضها، أو يعيدها بملاحظة)، ثم يُنشأ المستخلص في مسار الصرف القائم =====
create table if not exists public.c_claims (
  id bigserial primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_id bigint references public.contractors(id) on delete set null,
  no int not null default 1,
  period_from date, period_to date,
  invoice_no text not null default '',
  lines jsonb not null default '[]',        -- [{id, code, title, unit, qty, prev, this, ok}] ok = الكمية التي اعتمدها المهندس
  notes text not null default '',
  files jsonb not null default '[]',        -- [{path, file_name, file_size, mime}]
  status text not null default 'submitted' check (status in ('submitted', 'returned', 'approved', 'rejected', 'withdrawn')),
  review_note text not null default '', reviewed_by uuid, reviewed_at timestamptz,
  value numeric(16,2),                      -- قيمة الأعمال المعتمدة (يحسبها المهندس من أسعار الجدول — لا تظهر للمقاول قبل الاعتماد)
  payment_id bigint references public.payments(id) on delete set null,
  created_by uuid default auth.uid(), created_at timestamptz default now(), updated_at timestamptz default now()
);
create index if not exists c_claims_project on public.c_claims(project_id, no desc);
create unique index if not exists c_claims_no on public.c_claims(project_id, contractor_id, no);
alter table public.c_claims enable row level security;
grant select, insert, update, delete on public.c_claims to authenticated;
grant usage, select on sequence public.c_claims_id_seq to authenticated;
drop policy if exists p_read on public.c_claims;
create policy p_read on public.c_claims for select using (public.can_read() or (public.is_contractor() and public.c_proj(project_id) and contractor_id = public.my_contractor()));
drop policy if exists p_c_ins on public.c_claims;
create policy p_c_ins on public.c_claims for insert with check (public.is_contractor() and public.c_proj(project_id) and created_by = auth.uid());
drop policy if exists p_c_upd on public.c_claims;
create policy p_c_upd on public.c_claims for update using (public.is_contractor() and public.c_proj(project_id) and contractor_id = public.my_contractor() and status in ('submitted', 'returned'))
  with check (public.is_contractor() and public.c_proj(project_id) and contractor_id = public.my_contractor());
drop policy if exists p_rev on public.c_claims;
create policy p_rev on public.c_claims for update using (public.c_mgr(project_id)) with check (public.c_mgr(project_id));
drop policy if exists p_del on public.c_claims;
create policy p_del on public.c_claims for delete using (public.is_admin());

create or replace function public.c_claims_biu() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if public.is_contractor() then
    if tg_op = 'INSERT' then
      new.contractor_id := public.my_contractor(); new.created_by := auth.uid(); new.status := 'submitted';
      new.review_note := ''; new.reviewed_by := null; new.reviewed_at := null; new.value := null; new.payment_id := null;
      perform pg_advisory_xact_lock(hashtext('c_claims' || new.project_id::text || coalesce(new.contractor_id, 0)::text));
      select coalesce(max(no), 0) + 1 into new.no from public.c_claims where project_id = new.project_id and contractor_id is not distinct from new.contractor_id;
    else
      if old.status in ('approved', 'rejected') then raise exception 'المستخلص بتّ فيه المهندس ولا يُعدّل'; end if;
      if new.project_id <> old.project_id or new.contractor_id is distinct from old.contractor_id or new.created_by is distinct from old.created_by or new.no <> old.no then raise exception 'غير مسموح'; end if;
      new.status := case when new.status = 'withdrawn' then 'withdrawn' else 'submitted' end;
      new.review_note := old.review_note; new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at; new.value := old.value; new.payment_id := old.payment_id;
    end if;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('approved', 'returned', 'rejected') then
    new.reviewed_by := auth.uid(); new.reviewed_at := now();
  end if;
  return new;
end $$;
drop trigger if exists c_claims_biu on public.c_claims;
create trigger c_claims_biu before insert or update on public.c_claims for each row execute function public.c_claims_biu();

create or replace function public.c_claims_aiu() returns trigger language plpgsql security definer set search_path = public as $$
declare cn text;
begin
  select name into cn from public.contractors where id = new.contractor_id;
  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status <> 'submitted') then
    perform public.notify(array[public.proj_eng(new.project_id)], 'creport', 'مستخلص رقم ' || new.no || ' من المقاول: ' || coalesce(cn, ''),
      public.proj_name(new.project_id) || ' — بانتظار مراجعة الكميات', '#/project/' || new.project_id || '/cclaims?c=' || new.id);
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('approved', 'returned', 'rejected') then
    perform public.notify(public.c_users(new.contractor_id), 'creport',
      case new.status when 'approved' then 'اعتُمدت كميات المستخلص رقم ' || new.no when 'returned' then 'أُعيد المستخلص رقم ' || new.no || ' للتعديل' else 'رُفض المستخلص رقم ' || new.no end,
      coalesce(nullif(new.review_note, ''), public.proj_name(new.project_id)), '#/c/p/' || new.project_id || '/claims?c=' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists c_claims_aiu on public.c_claims;
create trigger c_claims_aiu after insert or update on public.c_claims for each row execute function public.c_claims_aiu();
drop trigger if exists audit_c_claims on public.c_claims;
create trigger audit_c_claims after insert or update on public.c_claims for each row execute function public.audit();

-- الكميات المعتمدة سابقاً لكل بند (لعرض «السابق» و«التراكمي» في مستخلص جديد) — للمقاول بشركته فقط
create or replace function public.c_claim_prev(p uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select case when not (public.can_read() or (public.is_contractor() and public.c_proj(p))) then '{}'::jsonb else coalesce((
    select jsonb_object_agg(k, s) from (
      select l->>'id' as k, sum(coalesce(nullif(l->>'ok', '')::numeric, 0)) as s
      from public.c_claims c, jsonb_array_elements(c.lines) l
      where c.project_id = p and c.status = 'approved' and (not public.is_contractor() or c.contractor_id = public.my_contractor())
      group by 1) x), '{}'::jsonb) end $$;
grant execute on function public.c_claim_prev(uuid) to authenticated;
