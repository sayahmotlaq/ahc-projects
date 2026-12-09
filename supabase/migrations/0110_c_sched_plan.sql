-- ===== 0110 (update167): طلب تعديل الخطة الزمنية من المقاول — تواريخ مخططة جديدة للحزم والمعالم مع السبب، يعتمدها مهندس المشروع =====
-- (تحديث الإنجاز الدوري يبقى kind='progress'؛ وتعديل الخطة kind='plan'، ولكل نوع مقترح مفتوح واحد في المشروع)
alter table public.c_sched_updates add column if not exists kind text not null default 'progress';
alter table public.c_sched_updates add column if not exists reason text not null default '';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'c_sched_updates_kind_check') then
    alter table public.c_sched_updates add constraint c_sched_updates_kind_check check (kind in ('progress', 'plan'));
  end if;
end $$;
drop index if exists public.c_sched_one_open;
create unique index if not exists c_sched_one_open_kind on public.c_sched_updates(project_id, kind) where status = 'submitted';

create or replace function public.c_sched_biu() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if public.is_contractor() then
    if tg_op = 'INSERT' then new.contractor_id := public.my_contractor(); new.created_by := auth.uid(); new.status := 'submitted'; new.review_note := ''; new.reviewed_by := null; new.reviewed_at := null; new.applied := null;
    elsif new.status <> old.status or new.project_id <> old.project_id or new.applied is distinct from old.applied or new.kind <> old.kind then raise exception 'غير مسموح'; end if;
    if exists (select 1 from jsonb_array_elements(new.items) x where not exists (select 1 from public.schedule_items s where s.id = (x->>'id')::bigint and s.project_id = new.project_id)) then raise exception 'بنود الجدول غير صحيحة'; end if;
    if new.kind = 'progress' then
      if exists (select 1 from jsonb_array_elements(new.items) x where coalesce((x->>'pct')::numeric, 0) not between 0 and 100) then raise exception 'نسب الإنجاز بين 0 و100'; end if;
    else
      if coalesce(btrim(new.reason), '') = '' then raise exception 'اذكروا سبب تعديل الخطة'; end if;
      if exists (select 1 from jsonb_array_elements(new.items) x where nullif(x->>'planned_start', '') is not null and nullif(x->>'planned_end', '') is not null
                 and (x->>'planned_start')::date > (x->>'planned_end')::date) then raise exception 'تاريخ البداية بعد تاريخ النهاية في أحد البنود'; end if;
    end if;
    if tg_op = 'INSERT' then
      perform public.notify(array[public.proj_eng(new.project_id)], 'schedule', case new.kind when 'plan' then 'طلب تعديل الخطة الزمنية من المقاول' else 'تحديث إنجاز مقترح من المقاول' end,
        public.proj_name(new.project_id) || case new.kind when 'plan' then ' · ' || left(new.reason, 80) else ' · حتى ' || to_char(new.as_of, 'YYYY-MM-DD') end, '#/project/' || new.project_id || '/schedule');
    end if;
  end if;
  return new;
end $$;

-- الاعتماد: تحديث الإنجاز يحدّث النسب والتواريخ الفعلية؛ تعديل الخطة يحدّث التواريخ المخططة ويحفظ القديمة في applied
create or replace function public.c_sched_review(p_id bigint, p_approve boolean, p_note text default '', p_items jsonb default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare u public.c_sched_updates; x jsonb; n int := 0; it jsonb; old jsonb := '[]'::jsonb; s record; v_end date; v_cend date;
begin
  select * into u from public.c_sched_updates where id = p_id;
  if u.id is null or not public.c_mgr(u.project_id) then raise exception 'اعتماد تحديث الجدول لمهندس المشروع أو مدير النظام'; end if;
  if u.status <> 'submitted' then raise exception 'سبقت مراجعة هذا المقترح'; end if;
  it := coalesce(p_items, u.items);
  if p_approve then
    for x in select * from jsonb_array_elements(it) loop
      if u.kind = 'plan' then
        select * into s from public.schedule_items where id = (x->>'id')::bigint and project_id = u.project_id;
        if not found then continue; end if;
        old := old || jsonb_build_array(jsonb_build_object('id', s.id, 'planned_start', s.planned_start, 'planned_end', s.planned_end));
        update public.schedule_items set
          planned_start = coalesce(nullif(x->>'planned_start', '')::date, planned_start),
          planned_end = coalesce(nullif(x->>'planned_end', '')::date, planned_end)
        where id = s.id;
      else
        update public.schedule_items set
          pct = least(100, greatest(0, coalesce((x->>'pct')::numeric, pct))),
          actual_start = coalesce(nullif(x->>'actual_start', '')::date, actual_start),
          actual_end = case when x ? 'actual_end' then nullif(x->>'actual_end', '')::date else actual_end end
        where id = (x->>'id')::bigint and project_id = u.project_id;
      end if;
      if found then n := n + 1; end if;
    end loop;
  end if;
  update public.c_sched_updates set status = case when p_approve then 'approved' else 'rejected' end, review_note = coalesce(p_note, ''), reviewed_by = auth.uid(), reviewed_at = now(),
    applied = case when p_approve then (case when u.kind = 'plan' then jsonb_build_object('new', it, 'old', old) else it end) end where id = p_id;
  perform public.notify(public.c_users(u.contractor_id), 'schedule',
    case when u.kind = 'plan' then (case when p_approve then 'اعتُمد تعديل الخطة الزمنية' else 'لم يُعتمد تعديل الخطة الزمنية' end) else (case when p_approve then 'اعتُمد تحديث الإنجاز' else 'لم يُعتمد تحديث الإنجاز' end) end,
    coalesce(nullif(p_note, ''), public.proj_name(u.project_id)), '#/c/p/' || u.project_id || '/sched');
  select max(planned_end) into v_end from public.schedule_items where project_id = u.project_id;
  select coalesce(revised_end_date, end_date) into v_cend from public.projects where id = u.project_id;
  return jsonb_build_object('ok', true, 'applied', n, 'plan_end', v_end, 'contract_end', v_cend, 'beyond', u.kind = 'plan' and p_approve and v_end is not null and v_cend is not null and v_end > v_cend);
end $$;
grant execute on function public.c_sched_review(bigint, boolean, text, jsonb) to authenticated;
