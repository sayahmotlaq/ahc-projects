-- update189: الانتهاء الساري للمشروع، وسجل أخطاء المتصفح وعدّاد استخدام الصفحات

-- ---------- 1) الانتهاء المعدّل = التعاقدي + مدد التمديد المعتمدة، ويُحسب دائماً (كان يبقى قديماً لو عُدّل الانتهاء التعاقدي بعده)
create or replace function public.projects_effective_end() returns trigger language plpgsql set search_path = public as $$
begin
  new.revised_end_date := case when new.end_date is not null and coalesce(new.extra_days, 0) <> 0 then new.end_date + new.extra_days end;
  return new;
end $$;
drop trigger if exists projects_effective_end_trg on public.projects;
create trigger projects_effective_end_trg before insert or update on public.projects for each row execute function public.projects_effective_end();
-- تصحيح الموجود دون أن يُحتسب «تحديثاً» على المشروع
alter table public.projects disable trigger user;
update public.projects set revised_end_date = case when end_date is not null and coalesce(extra_days, 0) <> 0 then end_date + extra_days end
 where revised_end_date is distinct from (case when end_date is not null and coalesce(extra_days, 0) <> 0 then end_date + extra_days end);
alter table public.projects enable trigger user;

-- ---------- 2) بوابة المقاول ترى الانتهاء الساري
create or replace function public.c_my_projects() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'name'), '[]') from (
    select jsonb_build_object('id', p.id, 'ref', p.ref, 'name', p.name, 'facility', coalesce(f.name, p.facility), 'type', p.type, 'stage', p.stage,
      'status_note', p.status_note, 'start_date', p.start_date, 'end_date', coalesce(p.revised_end_date, p.end_date), 'duration_days', p.duration_days,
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

-- ---------- 3) صحة المنصة: أخطاء المتصفح وعدد فتح الصفحات. مجمّعة باليوم والدور، بلا اسم مستخدم ولا محتوى
create table if not exists public.client_log (
  id bigint generated always as identity primary key,
  day date not null, kind text not null check (kind in ('error', 'page')),
  page text not null default '', msg text not null default '', role text not null default '', device text not null default '',
  n int not null default 1, ver text not null default '', last_at timestamptz not null default now(),
  unique (day, kind, page, msg, role, device)
);
alter table public.client_log enable row level security;
drop policy if exists client_log_sel on public.client_log;
create policy client_log_sel on public.client_log for select using (public.is_admin());
revoke all on public.client_log from anon, authenticated;
grant select on public.client_log to authenticated;

create or replace function public.log_client(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare r text; e jsonb; d date := (now() at time zone 'Asia/Riyadh')::date;
begin
  select role into r from public.profiles where id = auth.uid(); if r is null then return; end if;
  if jsonb_typeof(p) <> 'array' then return; end if;
  for e in select value from jsonb_array_elements(p) limit 40 loop
    if coalesce(e->>'k', '') not in ('error', 'page') then continue; end if;
    insert into public.client_log as c (day, kind, page, msg, role, device, n, ver)
    values (d, e->>'k', left(coalesce(e->>'p', ''), 40), left(coalesce(e->>'m', ''), 240), r, case when e->>'d' = 'm' then 'm' else 'd' end, least(greatest(coalesce((e->>'n')::int, 1), 1), 200), left(coalesce(e->>'v', ''), 20))
    on conflict (day, kind, page, msg, role, device) do update set n = c.n + excluded.n, ver = excluded.ver, last_at = now();
  end loop;
  if random() < 0.02 then delete from public.client_log where day < d - 120; end if;
end $$;
revoke all on function public.log_client(jsonb) from public, anon;
grant execute on function public.log_client(jsonb) to authenticated;
