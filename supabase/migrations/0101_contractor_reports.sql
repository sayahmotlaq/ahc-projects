-- ===== 0101: بوابة المقاولين (2) — تقارير المقاول اليومية والأسبوعية، ومقترحات تحديث الجدول الزمني باعتماد المهندس، والتذكير =====

-- دورية التقرير المطلوبة من كل شركة في كل مشروع
alter table public.contractor_projects add column if not exists report_freq text not null default 'weekly';
alter table public.contractor_projects drop constraint if exists contractor_projects_report_freq_check;
alter table public.contractor_projects add constraint contractor_projects_report_freq_check check (report_freq in ('daily', 'weekly', 'none'));

-- ---------- تقارير المقاول
create table if not exists public.c_reports (
  id bigserial primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_id bigint references public.contractors(id) on delete set null,
  kind text not null default 'daily' check (kind in ('daily', 'weekly')),
  report_date date not null default current_date,
  period_from date,
  weather text default '',
  manpower jsonb not null default '[]',      -- [{t: المهنة, n: العدد}]
  equipment text default '',
  work_done text not null default '',
  next_plan text default '',
  issues text default '',
  hse text default '',
  materials text default '',
  progress numeric(5,2),                     -- تقدير المقاول (للاطلاع، لا يغيّر نسبة المشروع)
  photos jsonb not null default '[]',        -- [{path, file_name, file_size}]
  status text not null default 'submitted' check (status in ('submitted', 'accepted', 'returned')),
  review_note text default '', reviewed_by uuid, reviewed_at timestamptz,
  created_by uuid default auth.uid(), created_at timestamptz default now(), updated_at timestamptz default now()
);
create index if not exists c_reports_project on public.c_reports(project_id, report_date desc);
create unique index if not exists c_reports_one_per_day on public.c_reports(project_id, contractor_id, kind, report_date);
alter table public.c_reports enable row level security;
grant select, insert, update, delete on public.c_reports to authenticated;
grant usage, select on sequence public.c_reports_id_seq to authenticated;
drop policy if exists p_read on public.c_reports;
create policy p_read on public.c_reports for select using (public.can_read() or (public.is_contractor() and public.c_proj(project_id)));
drop policy if exists p_c_ins on public.c_reports;
create policy p_c_ins on public.c_reports for insert with check (public.is_contractor() and public.c_proj(project_id) and created_by = auth.uid());
drop policy if exists p_c_upd on public.c_reports;
create policy p_c_upd on public.c_reports for update using (public.is_contractor() and public.c_proj(project_id) and status in ('submitted', 'returned'))
  with check (public.is_contractor() and public.c_proj(project_id));
drop policy if exists p_rev on public.c_reports;
create policy p_rev on public.c_reports for update using (public.c_mgr(project_id)) with check (public.c_mgr(project_id));
drop policy if exists p_del on public.c_reports;
create policy p_del on public.c_reports for delete using (public.is_admin() or (public.is_contractor() and created_by = auth.uid() and status = 'submitted'));

create or replace function public.c_reports_biu() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if public.is_contractor() then
    if tg_op = 'INSERT' then
      new.contractor_id := public.my_contractor(); new.created_by := auth.uid(); new.status := 'submitted';
      new.review_note := ''; new.reviewed_by := null; new.reviewed_at := null;
    else
      if old.status = 'accepted' then raise exception 'التقرير معتمد ولا يُعدّل'; end if;
      if new.project_id <> old.project_id or new.contractor_id is distinct from old.contractor_id or new.created_by is distinct from old.created_by then raise exception 'غير مسموح'; end if;
      new.status := 'submitted'; new.review_note := old.review_note; new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at;
    end if;
    if new.kind = 'weekly' and new.period_from is null then new.period_from := new.report_date - 6; end if;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('accepted', 'returned') then
    new.reviewed_by := auth.uid(); new.reviewed_at := now();
  end if;
  return new;
end $$;
drop trigger if exists c_reports_biu on public.c_reports;
create trigger c_reports_biu before insert or update on public.c_reports for each row execute function public.c_reports_biu();

create or replace function public.c_reports_aiu() returns trigger language plpgsql security definer set search_path = public as $$
declare cn text; k text;
begin
  select name into cn from public.contractors where id = new.contractor_id;
  k := case new.kind when 'weekly' then 'تقرير أسبوعي' else 'تقرير يومي' end;
  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status <> 'submitted') then
    perform public.notify(array[public.proj_eng(new.project_id)], 'creport', k || ' من المقاول: ' || coalesce(cn, ''), public.proj_name(new.project_id) || ' · ' || to_char(new.report_date, 'YYYY-MM-DD'), '#/project/' || new.project_id || '/creports?r=' || new.id);
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('accepted', 'returned') then
    perform public.notify(public.c_users(new.contractor_id), 'creport', case new.status when 'accepted' then 'اعتُمد ' || k || ' ' || to_char(new.report_date, 'YYYY-MM-DD') else 'أُعيد ' || k || ' ' || to_char(new.report_date, 'YYYY-MM-DD') || ' للتعديل' end,
      coalesce(nullif(new.review_note, ''), public.proj_name(new.project_id)), '#/c/p/' || new.project_id || '/rep?r=' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists c_reports_aiu on public.c_reports;
create trigger c_reports_aiu after insert or update on public.c_reports for each row execute function public.c_reports_aiu();
drop trigger if exists audit_c_reports on public.c_reports;
create trigger audit_c_reports after insert or update or delete on public.c_reports for each row execute function public.audit();

-- ---------- الجدول الزمني: المقاول يقرأ جدول مشروعه ويقترح التحديث، والمهندس يعتمده
drop policy if exists p_c_read on public.schedule_items;
create policy p_c_read on public.schedule_items for select using (public.is_contractor() and public.c_proj(project_id));

create table if not exists public.c_sched_updates (
  id bigserial primary key,
  project_id uuid not null references public.projects(id) on delete cascade,
  contractor_id bigint references public.contractors(id) on delete set null,
  as_of date not null default current_date,
  items jsonb not null default '[]',         -- [{id, pct, actual_start, actual_end, note}]
  note text default '',
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  review_note text default '', reviewed_by uuid, reviewed_at timestamptz, applied jsonb,
  created_by uuid default auth.uid(), created_at timestamptz default now(), updated_at timestamptz default now()
);
create unique index if not exists c_sched_one_open on public.c_sched_updates(project_id) where status = 'submitted';
alter table public.c_sched_updates enable row level security;
grant select, insert, update, delete on public.c_sched_updates to authenticated;
grant usage, select on sequence public.c_sched_updates_id_seq to authenticated;
drop policy if exists p_read on public.c_sched_updates;
create policy p_read on public.c_sched_updates for select using (public.can_read() or (public.is_contractor() and public.c_proj(project_id)));
drop policy if exists p_c_ins on public.c_sched_updates;
create policy p_c_ins on public.c_sched_updates for insert with check (public.is_contractor() and public.c_proj(project_id) and created_by = auth.uid());
drop policy if exists p_c_upd on public.c_sched_updates;
create policy p_c_upd on public.c_sched_updates for update using (public.is_contractor() and public.c_proj(project_id) and status = 'submitted') with check (public.is_contractor() and public.c_proj(project_id) and status = 'submitted');
drop policy if exists p_c_del on public.c_sched_updates;
create policy p_c_del on public.c_sched_updates for delete using (public.is_admin() or (public.is_contractor() and created_by = auth.uid() and status = 'submitted'));

create or replace function public.c_sched_biu() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if public.is_contractor() then
    if tg_op = 'INSERT' then new.contractor_id := public.my_contractor(); new.created_by := auth.uid(); new.status := 'submitted'; new.review_note := ''; new.reviewed_by := null; new.reviewed_at := null; new.applied := null;
    elsif new.status <> old.status or new.project_id <> old.project_id or new.applied is distinct from old.applied then raise exception 'غير مسموح'; end if;
    -- لا يُقبل إلا بنود جدول المشروع نفسه وبنسب بين 0 و100
    if exists (select 1 from jsonb_array_elements(new.items) x where not exists (select 1 from public.schedule_items s where s.id = (x->>'id')::bigint and s.project_id = new.project_id)
               or coalesce((x->>'pct')::numeric, 0) not between 0 and 100) then raise exception 'بنود التحديث غير صحيحة'; end if;
    if tg_op = 'INSERT' then perform public.notify(array[public.proj_eng(new.project_id)], 'schedule', 'تحديث إنجاز مقترح من المقاول', public.proj_name(new.project_id) || ' · حتى ' || to_char(new.as_of, 'YYYY-MM-DD'), '#/project/' || new.project_id || '/schedule'); end if;
  end if;
  return new;
end $$;
drop trigger if exists c_sched_biu on public.c_sched_updates;
create trigger c_sched_biu before insert or update on public.c_sched_updates for each row execute function public.c_sched_biu();

-- اعتماد المقترح (بقيم المهندس إن عدّلها) أو رفضه
create or replace function public.c_sched_review(p_id bigint, p_approve boolean, p_note text default '', p_items jsonb default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare u public.c_sched_updates; x jsonb; n int := 0; it jsonb;
begin
  select * into u from public.c_sched_updates where id = p_id;
  if u.id is null or not public.c_mgr(u.project_id) then raise exception 'اعتماد تحديث الجدول لمهندس المشروع أو مدير النظام'; end if;
  if u.status <> 'submitted' then raise exception 'سبقت مراجعة هذا المقترح'; end if;
  it := coalesce(p_items, u.items);
  if p_approve then
    for x in select * from jsonb_array_elements(it) loop
      update public.schedule_items set
        pct = least(100, greatest(0, coalesce((x->>'pct')::numeric, pct))),
        actual_start = coalesce(nullif(x->>'actual_start', '')::date, actual_start),
        actual_end = case when x ? 'actual_end' then nullif(x->>'actual_end', '')::date else actual_end end
      where id = (x->>'id')::bigint and project_id = u.project_id;
      if found then n := n + 1; end if;
    end loop;
  end if;
  update public.c_sched_updates set status = case when p_approve then 'approved' else 'rejected' end, review_note = coalesce(p_note, ''), reviewed_by = auth.uid(), reviewed_at = now(), applied = case when p_approve then it end where id = p_id;
  perform public.notify(public.c_users(u.contractor_id), 'schedule', case when p_approve then 'اعتُمد تحديث الإنجاز' else 'لم يُعتمد تحديث الإنجاز' end,
    coalesce(nullif(p_note, ''), public.proj_name(u.project_id)), '#/c/p/' || u.project_id || '/sched');
  return jsonb_build_object('ok', true, 'applied', n);
end $$;
grant execute on function public.c_sched_review(bigint, boolean, text, jsonb) to authenticated;

-- دورية التقرير (مهندس المشروع أو مدير النظام)
create or replace function public.c_set_freq(p_project uuid, p_contractor bigint, p_freq text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.c_mgr(p_project) then raise exception 'لمهندس المشروع أو مدير النظام'; end if;
  update public.contractor_projects set report_freq = p_freq where project_id = p_project and contractor_id = p_contractor;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.c_set_freq(uuid, bigint, text) to authenticated;

-- ---------- التذكير اليومي (الصباح): التقرير المتأخر للمقاول، والمتأخر كثيراً للمهندس
create or replace function public.c_report_reminders() returns int language plpgsql security definer set search_path = public as $$
declare r record; last date; due boolean; n int := 0; prev date;
begin
  -- آخر يوم عمل (الجمعة والسبت عطلة)
  prev := current_date - 1; while extract(isodow from prev) in (5, 6) loop prev := prev - 1; end loop;
  for r in select cp.*, p.name pname, p.engineer_id, c.name cname from public.contractor_projects cp join public.projects p on p.id = cp.project_id join public.contractors c on c.id = cp.contractor_id
           where cp.active and c.active and cp.report_freq <> 'none' and p.stage = 'execution' and not coalesce(p.archived, false) loop
    select max(report_date) into last from public.c_reports where project_id = r.project_id and contractor_id = r.contractor_id;
    due := (case r.report_freq when 'daily' then coalesce(last, '2000-01-01') < prev and extract(isodow from current_date) not in (5, 6)
                               else coalesce(last, '2000-01-01') < current_date - 7 end);
    if not due then continue; end if;
    if not exists (select 1 from public.notifications where kind = 'creport' and link = '#/c/p/' || r.project_id || '/rep' and created_at > now() - interval '20 hours') then
      perform public.notify(public.c_users(r.contractor_id), 'creport', case r.report_freq when 'daily' then 'تذكير: التقرير اليومي' else 'تذكير: التقرير الأسبوعي' end,
        r.pname || ' — ' || case when last is null then 'لم يُرفع أي تقرير بعد' else 'آخر تقرير ' || to_char(last, 'YYYY-MM-DD') end, '#/c/p/' || r.project_id || '/rep');
      n := n + 1;
    end if;
    if coalesce(last, '2000-01-01') < current_date - (case r.report_freq when 'daily' then 3 else 10 end)
       and not exists (select 1 from public.notifications where kind = 'creport' and user_id = r.engineer_id and link = '#/project/' || r.project_id || '/creports' and created_at > now() - interval '6 days') then
      perform public.notify(array[r.engineer_id], 'creport', 'المقاول متأخر في تقاريره: ' || r.cname, r.pname || ' — ' || case when last is null then 'لم يرفع أي تقرير' else 'آخر تقرير ' || to_char(last, 'YYYY-MM-DD') end, '#/project/' || r.project_id || '/creports');
    end if;
  end loop;
  return n;
end $$;

-- ---------- واجهة المقاول: بيانات التقرير والجدول في بطاقة المشروع
create or replace function public.c_my_projects() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'name'), '[]') from (
    select jsonb_build_object('id', p.id, 'ref', p.ref, 'name', p.name, 'facility', coalesce(f.name, p.facility), 'type', p.type, 'stage', p.stage,
      'status_note', p.status_note, 'start_date', p.start_date, 'end_date', p.end_date, 'duration_days', p.duration_days,
      'planned', p.progress_planned, 'actual', p.progress_actual, 'handover_initial_date', p.handover_initial_date, 'handover_final_date', p.handover_final_date,
      'warranty_end', p.warranty_end, 'kind', cp.kind, 'contract_value', case when cp.kind = 'main' then p.contract_value end, 'report_freq', cp.report_freq,
      'engineer', (select jsonb_build_object('id', e.id, 'name', e.full_name, 'title', e.title, 'phone', e.phone) from public.profiles e where e.id = p.engineer_id),
      'sub_open', (select count(*) from public.submittals s where s.project_id = p.id and s.status <> 'decided'),
      'sub_back', (select count(*) from public.submittals s where s.project_id = p.id and s.status = 'decided' and s.decision in ('resubmit', 'rejected') and not exists (select 1 from public.submittals c where c.parent_id = s.id)),
      'docs', (select count(*) from public.documents d where d.project_id = p.id and d.c_share) + (select count(*) from public.drawings d where d.project_id = p.id and d.c_share),
      'last_report', (select max(report_date) from public.c_reports r where r.project_id = p.id and r.contractor_id = cp.contractor_id),
      'rep_back', (select count(*) from public.c_reports r where r.project_id = p.id and r.contractor_id = cp.contractor_id and r.status = 'returned'),
      'sched', (select count(*) from public.schedule_items s where s.project_id = p.id),
      'sched_open', exists (select 1 from public.c_sched_updates u where u.project_id = p.id and u.status = 'submitted')) x
    from public.contractor_projects cp join public.projects p on p.id = cp.project_id join public.contractors c on c.id = cp.contractor_id
    left join public.facilities f on f.id = p.facility_id
    where cp.contractor_id = public.my_contractor() and cp.active and c.active and not coalesce(p.archived, false)) z $$;
grant execute on function public.c_my_projects() to authenticated;

-- فريق المقاول في المشروع: أُضيفت الدورية وآخر تقرير
create or replace function public.c_project_team(p uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare mgr boolean := public.c_mgr(p);
begin
  if not (mgr or public.can_read()) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'cr_no', c.cr_no, 'kind', cp.kind, 'active', cp.active and c.active, 'report_freq', cp.report_freq,
      'last_report', (select max(report_date) from public.c_reports r where r.project_id = p and r.contractor_id = c.id),
      'users', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', u.full_name, 'title', u.title, 'phone', u.phone, 'disabled', u.role <> 'contractor')), '[]') from public.profiles u where u.contractor_id = c.id),
      'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.full_name, 'title', i.title, 'phone', i.note, 'state', public.invite_state(i), 'views', i.views,
          'created_at', i.created_at, 'token', case when mgr then i.token end) order by i.id desc), '[]') from public.invites i where i.contractor_id = c.id and i.project_id = p and i.used_at is null and not i.revoked)
    ) order by cp.kind, c.name)
    from public.contractor_projects cp join public.contractors c on c.id = cp.contractor_id where cp.project_id = p), '[]'::jsonb);
end $$;
grant execute on function public.c_project_team(uuid) to authenticated;
