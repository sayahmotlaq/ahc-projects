-- ===== 0108 (update165): مكتبة المحاضر والنماذج — محضر لكل نموذج (تسليم موقع، فحص قبل التغطية، استلام مواد، حصر كميات،
-- إيقاف/استئناف، استلام ابتدائي ونهائي، تسليم للتشغيل) يُعبأ من بيانات المشروع ويُصدر برقم مرجعي متسلسل عند الاعتماد =====
create table if not exists public.minutes (
  id bigserial primary key,
  project_id uuid references public.projects(id) on delete cascade,
  kind text not null,
  ref_no text unique,
  title text not null default '',
  doc_date date not null default current_date,
  data jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','final','cancelled')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  finalized_by uuid, finalized_at timestamptz
);
create index if not exists minutes_project on public.minutes(project_id, doc_date desc);
alter table public.minutes enable row level security;
grant select, insert, update, delete on public.minutes to authenticated;
grant usage, select on sequence public.minutes_id_seq to authenticated;

-- من يحرّر: كاتب المحضر، ومهندس المشروع، ومدير النظام (والمعتمد لا يُعدَّل إلا بإرجاعه مسودة من مدير النظام)
create or replace function public.min_can(p_project uuid, p_by uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or auth.uid() = p_by or exists (select 1 from public.projects p where p.id = p_project and p.engineer_id = auth.uid()) $$;
drop policy if exists p_read on public.minutes; create policy p_read on public.minutes for select using (public.can_read());
drop policy if exists p_ins on public.minutes; create policy p_ins on public.minutes for insert with check (public.can_docs() and created_by = auth.uid());
drop policy if exists p_upd on public.minutes; create policy p_upd on public.minutes for update using (public.min_can(project_id, created_by)) with check (public.min_can(project_id, created_by));
drop policy if exists p_del on public.minutes; create policy p_del on public.minutes for delete using (public.is_admin() or (created_by = auth.uid() and status = 'draft'));

-- الرقم المرجعي عند الاعتماد: AHC-TSD-<رمز النموذج>-<السنة>-<تسلسل>، ويُمنع تعديل المعتمد إلا بإرجاعه من مدير النظام
create or replace function public.minutes_biu() returns trigger language plpgsql security definer set search_path = public as $$
declare v_code text; v_n int; v_pre text;
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and old.status = 'final' and new.status = 'final' and not public.is_admin()
     and (new.data is distinct from old.data or new.doc_date is distinct from old.doc_date or new.title is distinct from old.title) then
    raise exception 'المحضر معتمد ولا يُعدَّل — اطلب من مدير النظام إرجاعه مسودة';
  end if;
  if tg_op = 'UPDATE' and old.status = 'final' and new.status <> 'final' and not public.is_admin() then
    raise exception 'إرجاع المحضر المعتمد مسودة من صلاحية مدير النظام';
  end if;
  if new.status = 'final' and (tg_op = 'INSERT' or old.status is distinct from 'final') then
    new.finalized_by := auth.uid(); new.finalized_at := now();
    if new.ref_no is null then
      v_code := case new.kind when 'site_handover' then 'SH' when 'precover' then 'PC' when 'material_receipt' then 'MR' when 'qty_survey' then 'QS'
        when 'suspend' then 'SR' when 'initial_handover' then 'IH' when 'final_handover' then 'FH' when 'ops_handover' then 'OH' else 'MN' end;
      v_pre := 'AHC-TSD-' || v_code || '-' || to_char(coalesce(new.doc_date, current_date), 'YYYY') || '-';
      perform pg_advisory_xact_lock(hashtext(v_pre));
      select coalesce(max(substring(ref_no from length(v_pre) + 1)::int), 0) + 1 into v_n from public.minutes where ref_no like v_pre || '%' and substring(ref_no from length(v_pre) + 1) ~ '^[0-9]+$';
      new.ref_no := v_pre || lpad(v_n::text, 3, '0');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists minutes_biu on public.minutes;
create trigger minutes_biu before insert or update on public.minutes for each row execute function public.minutes_biu();
