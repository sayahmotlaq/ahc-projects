-- ===== 0099: بوابة المقاولين — الأساس =====
-- المقاول شركة لها مستخدمون (دور contractor) ومرتبطة بمشاريعها. لا يقرأ المنصة (can_read لا يشمله)،
-- وكل ما يراه بسياسات صريحة على مشاريعه فقط. التسجيل بدعوة من مهندس المشروع أو مدير النظام.

-- ---------- الجداول
create table if not exists public.contractors (
  id bigserial primary key,
  name text not null,
  cr_no text default '', phone text default '', email text default '', city text default '', notes text default '',
  active boolean not null default true,
  created_by uuid default auth.uid(), created_at timestamptz default now(), updated_at timestamptz default now()
);
create unique index if not exists contractors_name_uq on public.contractors (lower(btrim(name)));
alter table public.profiles add column if not exists contractor_id bigint references public.contractors(id) on delete set null;

create table if not exists public.contractor_projects (
  contractor_id bigint not null references public.contractors(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  kind text not null default 'main' check (kind in ('main', 'sub')),
  active boolean not null default true,
  created_by uuid default auth.uid(), created_at timestamptz default now(),
  primary key (contractor_id, project_id)
);
create index if not exists contractor_projects_p on public.contractor_projects(project_id);

alter table public.invites add column if not exists contractor_id bigint references public.contractors(id) on delete cascade;
alter table public.invites add column if not exists project_id uuid references public.projects(id) on delete set null;
alter table public.invites drop constraint if exists invites_role_check;
alter table public.invites add constraint invites_role_check check (role in ('admin','engineer','viewer','finance','clerk','facility','tech','head','requester','contractor','coordinator'));

-- ما يُشارك مع المقاول من المستندات والمخططات (اختيار المهندس لكل مستند)
alter table public.documents add column if not exists c_share boolean not null default false;
alter table public.drawings add column if not exists c_share boolean not null default false;
-- مصدر طلب الاعتماد: من الفريق أو من بوابة المقاول
alter table public.submittals add column if not exists via text not null default 'staff';
alter table public.submittals add column if not exists contractor_id bigint references public.contractors(id) on delete set null;

-- ---------- دوال الصلاحية
create or replace function public.is_contractor() returns boolean language sql stable set search_path = public as $$ select public.my_role() = 'contractor' $$;
create or replace function public.my_contractor() returns bigint language sql stable security definer set search_path = public as $$
  select contractor_id from public.profiles where id = auth.uid() and role = 'contractor' $$;
-- هل المشروع من مشاريع شركة المستخدم (والشركة والربط نشطان)
create or replace function public.c_proj(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select p is not null and exists (select 1 from public.contractor_projects cp join public.contractors c on c.id = cp.contractor_id
    where cp.project_id = p and cp.active and c.active and cp.contractor_id = public.my_contractor()) $$;
-- من يدير مقاولي المشروع: مدير النظام أو مهندس المشروع
create or replace function public.c_mgr(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from public.projects where id = p and engineer_id = auth.uid()) $$;
-- مستخدمو الشركة النشطون
create or replace function public.c_users(cid bigint) returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from public.profiles where contractor_id = cid and role = 'contractor' $$;

-- «مستخدم نشط» للمراجع العامة الداخلية (الأسطول، أدلة المنشآت…) لا يشمل المقاول
create or replace function public.is_active_user() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() not in ('pending', 'disabled', 'contractor'), false) $$;

-- ---------- سدّ ما كان مفتوحاً لكل مسجّل
drop policy if exists p_read on public.settings;
create policy p_read on public.settings for select using (auth.uid() is not null and (not public.is_contractor()
  or key in ('org', 'stale_days', 'submittal_sla_days', 'warranty_alert_days', 'doc_expiry_alert_days', 'perf_leaderboard')));
drop policy if exists p_read on public.doc_issues;
create policy p_read on public.doc_issues for select using (auth.uid() is not null and not public.is_contractor());
do $$ begin alter view public.v_leaves_cal set (security_invoker = true); exception when others then null; end $$;

-- الملف الشخصي: لا يغيّر المستخدم شركته بنفسه
create or replace function public.profiles_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('ahc.invite', true), '') = '1' then return new; end if;
  if auth.uid() is not null and not public.is_admin() then
    new.unit := old.unit; new.facility_id := old.facility_id; new.contractor_id := old.contractor_id;
  end if;
  return new;
end $$;

-- ---------- صلاحيات الجداول الجديدة
alter table public.contractors enable row level security;
alter table public.contractor_projects enable row level security;
grant select, insert, update, delete on public.contractors, public.contractor_projects to authenticated;
grant usage, select on sequence public.contractors_id_seq to authenticated;
drop policy if exists p_read on public.contractors;
create policy p_read on public.contractors for select using (public.can_read() or id = public.my_contractor());
drop policy if exists p_ins on public.contractors;
create policy p_ins on public.contractors for insert with check (public.can_edit());
drop policy if exists p_upd on public.contractors;
create policy p_upd on public.contractors for update using (public.can_edit()) with check (public.can_edit());
drop policy if exists p_del on public.contractors;
create policy p_del on public.contractors for delete using (public.is_admin());
drop policy if exists p_read on public.contractor_projects;
create policy p_read on public.contractor_projects for select using (public.can_read() or contractor_id = public.my_contractor());
drop policy if exists p_adm on public.contractor_projects;
create policy p_adm on public.contractor_projects for all using (public.is_admin()) with check (public.is_admin());

drop trigger if exists touch_contractors on public.contractors;
create trigger touch_contractors before update on public.contractors for each row execute function public.touch();
drop trigger if exists audit_contractors on public.contractors;
create trigger audit_contractors after insert or update or delete on public.contractors for each row execute function public.audit();
drop trigger if exists audit_contractor_projects on public.contractor_projects;
create trigger audit_contractor_projects after insert or update or delete on public.contractor_projects for each row execute function public.audit();

-- ---------- ما يراه المقاول: طلبات الاعتماد
drop policy if exists p_c_read on public.submittals;
create policy p_c_read on public.submittals for select using (public.is_contractor() and public.c_proj(project_id));
drop policy if exists p_c_ins on public.submittals;
create policy p_c_ins on public.submittals for insert with check (public.is_contractor() and public.c_proj(project_id) and created_by = auth.uid());
drop policy if exists p_c_upd on public.submittals;
create policy p_c_upd on public.submittals for update using (public.is_contractor() and public.c_proj(project_id) and status = 'submitted')
  with check (public.is_contractor() and public.c_proj(project_id) and status = 'submitted');
drop policy if exists r_c_del on public.submittals;
create policy r_c_del on public.submittals as restrictive for delete using (not public.is_contractor() or (status = 'submitted' and created_by = auth.uid()));

-- حارس طلب المقاول: الرقم والمراجعة والمهلة والحالة يحددها الخادم، ولا يلمس المراجعة ولا القرار
create or replace function public.c_submittal_biu() returns trigger language plpgsql security definer set search_path = public as $$
declare par public.submittals; sla int; cn text;
begin
  if not public.is_contractor() then return new; end if;
  if tg_op = 'INSERT' then
    select name into cn from public.contractors where id = public.my_contractor();
    new.via := 'portal'; new.contractor_id := public.my_contractor(); new.submitted_by := coalesce(cn, new.submitted_by);
    new.status := 'submitted'; new.created_by := auth.uid(); new.submitted_on := current_date;
    new.engineer_recommend := null; new.engineer_note := ''; new.engineer_by := null; new.engineer_at := null;
    new.decision := null; new.decision_note := ''; new.decided_by := null; new.decided_at := null;
    if new.parent_id is not null then
      select * into par from public.submittals where id = new.parent_id;
      if par.id is null or par.project_id <> new.project_id or par.status <> 'decided' or par.decision not in ('resubmit', 'rejected', 'approved_notes')
         or exists (select 1 from public.submittals x where x.parent_id = par.id) then
        raise exception 'لا يمكن إعادة تقديم هذا الطلب';
      end if;
      new.no := par.no; new.rev := par.rev + 1;
    else
      select coalesce(max(no), 0) + 1 into new.no from public.submittals where project_id = new.project_id; new.rev := 0;
    end if;
    sla := coalesce((select (value #>> '{}')::int from public.settings where key = 'submittal_sla_days'), 7);
    new.due_on := current_date + sla;
  else
    if new.project_id <> old.project_id or new.no <> old.no or new.rev <> old.rev or new.parent_id is distinct from old.parent_id
       or new.status <> old.status or new.via <> old.via or new.contractor_id is distinct from old.contractor_id or new.due_on is distinct from old.due_on
       or new.engineer_recommend is distinct from old.engineer_recommend or new.engineer_note is distinct from old.engineer_note
       or new.submitted_by is distinct from old.submitted_by or new.created_by is distinct from old.created_by then
      raise exception 'لا يُعدّل المقاول إلا محتوى طلبه قبل مراجعته';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists c_submittal_biu on public.submittals;
create trigger c_submittal_biu before insert or update on public.submittals for each row execute function public.c_submittal_biu();

-- إشعار بقية مستخدمي الشركة بالقرار (صاحب الطلب يصله إشعار الطلبات العام)
create or replace function public.c_submittal_aiu() returns trigger language plpgsql security definer set search_path = public as $$
declare t text; u uuid[];
begin
  if new.contractor_id is null or new.status <> 'decided' or old.status = 'decided' then return new; end if;
  u := array(select x from unnest(public.c_users(new.contractor_id)) x where x is distinct from new.created_by);
  if coalesce(array_length(u, 1), 0) = 0 then return new; end if;
  t := 'SUB-' || lpad(new.no::text, 3, '0') || case when new.rev > 0 then '-R' || new.rev else '' end || ' ' || new.title;
  perform public.notify(u, 'submittal', 'صدر القرار على ' || t, case new.decision when 'approved' then 'معتمد (A)' when 'approved_notes' then 'معتمد بملاحظات (B)' when 'resubmit' then 'أعد التقديم (C)' else 'مرفوض (D)' end,
    '#/c/p/' || new.project_id || '/sub?s=' || new.id);
  return new;
end $$;
drop trigger if exists c_submittal_aiu on public.submittals;
create trigger c_submittal_aiu after update on public.submittals for each row execute function public.c_submittal_aiu();

drop policy if exists p_c_read on public.submittal_files;
create policy p_c_read on public.submittal_files for select using (public.is_contractor() and exists (select 1 from public.submittals s where s.id = submittal_id and public.c_proj(s.project_id)));
drop policy if exists p_c_ins on public.submittal_files;
create policy p_c_ins on public.submittal_files for insert with check (public.is_contractor() and side = 'submitted' and created_by = auth.uid() and coalesce(path, '') like 'c/%'
  and exists (select 1 from public.submittals s where s.id = submittal_id and public.c_proj(s.project_id) and s.status = 'submitted'));
drop policy if exists r_c_del on public.submittal_files;
create policy r_c_del on public.submittal_files as restrictive for delete using (not public.is_contractor()
  or (created_by = auth.uid() and exists (select 1 from public.submittals s where s.id = submittal_id and s.status = 'submitted')));

-- ---------- ما يراه المقاول: المستندات والمخططات المشاركة فقط
drop policy if exists p_c_read on public.documents;
create policy p_c_read on public.documents for select using (public.is_contractor() and c_share and public.c_proj(project_id));
drop policy if exists p_c_read on public.drawings;
create policy p_c_read on public.drawings for select using (public.is_contractor() and c_share and public.c_proj(project_id));
drop policy if exists p_c_read on public.drawing_revisions;
create policy p_c_read on public.drawing_revisions for select using (public.is_contractor() and exists (select 1 from public.drawings d where d.id = drawing_id and d.c_share and public.c_proj(d.project_id)));

-- ---------- الملفات: يرفع المقاول تحت c/<المشروع>/ فقط، ويقرأ ملفاته وما شُورك معه وردود طلباته
create or replace function public.c_path_ok(n text) returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if n is null or n !~ '^c/[0-9a-fA-F-]{36}/' then return false; end if;
  return public.c_proj(split_part(n, '/', 2)::uuid);
exception when others then return false; end $$;
create or replace function public.c_file_ok(n text) returns boolean language sql stable security definer set search_path = public as $$
  select public.c_path_ok(n)
    or exists (select 1 from public.documents d where d.path = n and d.c_share and public.c_proj(d.project_id))
    or exists (select 1 from public.drawing_revisions r join public.drawings d on d.id = r.drawing_id where r.path = n and d.c_share and public.c_proj(d.project_id))
    or exists (select 1 from public.submittal_files f join public.submittals s on s.id = f.submittal_id where f.path = n and public.c_proj(s.project_id)) $$;
do $$ begin
  drop policy if exists pf_c_read on storage.objects;
  create policy pf_c_read on storage.objects for select to authenticated using (bucket_id = 'project-files' and public.is_contractor() and public.c_file_ok(name));
  drop policy if exists pf_c_ins on storage.objects;
  create policy pf_c_ins on storage.objects for insert to authenticated with check (bucket_id = 'project-files' and public.is_contractor() and public.c_path_ok(name));
exception when others then raise notice 'storage policies (contractor): %', sqlerrm; end $$;

-- ---------- واجهة المقاول (قراءة محددة الأعمدة بلا تكاليف داخلية)
create or replace function public.c_my_projects() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'name'), '[]') from (
    select jsonb_build_object('id', p.id, 'ref', p.ref, 'name', p.name, 'facility', coalesce(f.name, p.facility), 'type', p.type, 'stage', p.stage,
      'status_note', p.status_note, 'start_date', p.start_date, 'end_date', p.end_date, 'duration_days', p.duration_days,
      'planned', p.progress_planned, 'actual', p.progress_actual, 'handover_initial_date', p.handover_initial_date, 'handover_final_date', p.handover_final_date,
      'warranty_end', p.warranty_end, 'kind', cp.kind, 'contract_value', case when cp.kind = 'main' then p.contract_value end,
      'engineer', (select jsonb_build_object('id', e.id, 'name', e.full_name, 'title', e.title, 'phone', e.phone) from public.profiles e where e.id = p.engineer_id),
      'sub_open', (select count(*) from public.submittals s where s.project_id = p.id and s.status <> 'decided'),
      'sub_back', (select count(*) from public.submittals s where s.project_id = p.id and s.status = 'decided' and s.decision in ('resubmit', 'rejected') and not exists (select 1 from public.submittals c where c.parent_id = s.id)),
      'docs', (select count(*) from public.documents d where d.project_id = p.id and d.c_share) + (select count(*) from public.drawings d where d.project_id = p.id and d.c_share)) x
    from public.contractor_projects cp join public.projects p on p.id = cp.project_id join public.contractors c on c.id = cp.contractor_id
    left join public.facilities f on f.id = p.facility_id
    where cp.contractor_id = public.my_contractor() and cp.active and c.active and not coalesce(p.archived, false)) z $$;
grant execute on function public.c_my_projects() to authenticated;

create or replace function public.c_me() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'cr_no', c.cr_no, 'phone', c.phone, 'email', c.email,
    'users', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', u.full_name, 'title', u.title) order by u.full_name), '[]') from public.profiles u where u.contractor_id = c.id and u.role = 'contractor'))
  from public.contractors c where c.id = public.my_contractor() $$;
grant execute on function public.c_me() to authenticated;

-- بنود جدول الكميات المعتمد للمشروع (بلا أسعار) لاختيار البند في طلب الاعتماد
create or replace function public.c_boq_lines(p uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select case when not (public.c_proj(p) or public.can_read()) then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'boq', b.name, 'code', coalesce(nullif(l.ls_code, ''), i.code, l.variant_code),
      'title', coalesce(nullif(l.title, ''), i.ar, v.ar), 'variant', case when l.kind = 'ref' and v.ar is distinct from i.ar then v.ar end,
      'qty', l.qty, 'unit', coalesce(nullif(l.unit, ''), v.unit, i.unit), 'loc', l.loc) order by b.created_at, l.sort, l.id)
    from public.boqs b join public.boq_lines l on l.boq_id = b.id left join public.variants v on v.code = l.variant_code left join public.items i on i.code = v.item_code
    where b.project_id = p and b.status in ('tender', 'awarded', 'final')), '[]'::jsonb) end $$;
grant execute on function public.c_boq_lines(uuid) to authenticated;

-- أسماء من يتعامل معهم المقاول (بلا بيانات أخرى)
create or replace function public.c_names(ids uuid[]) returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.is_contractor() or public.can_read() then coalesce((select jsonb_object_agg(id, full_name) from public.profiles where id = any(ids)), '{}'::jsonb) else '{}'::jsonb end $$;
grant execute on function public.c_names(uuid[]) to authenticated;

-- ---------- إدارة مقاولي المشروع (مهندس المشروع أو مدير النظام)
create or replace function public.c_invite(p_project uuid, p_contractor bigint, p_company text, p_person text, p_title text default '', p_phone text default '', p_kind text default 'main')
returns jsonb language plpgsql security definer set search_path = public as $$
declare cid bigint := p_contractor; tok uuid;
begin
  if not public.c_mgr(p_project) then raise exception 'دعوة المقاول لمهندس المشروع أو مدير النظام'; end if;
  if coalesce(btrim(p_person), '') = '' then raise exception 'اكتب اسم ممثل المقاول'; end if;
  if cid is null then
    if coalesce(btrim(p_company), '') = '' then raise exception 'اختر الشركة أو اكتب اسمها'; end if;
    select id into cid from public.contractors where lower(btrim(name)) = lower(btrim(p_company));
    if cid is null then insert into public.contractors(name, phone) values (btrim(p_company), coalesce(p_phone, '')) returning id into cid; end if;
  end if;
  insert into public.contractor_projects(contractor_id, project_id, kind) values (cid, p_project, case when p_kind = 'sub' then 'sub' else 'main' end)
    on conflict (contractor_id, project_id) do update set active = true, kind = excluded.kind;
  insert into public.invites(full_name, title, note, role, contractor_id, project_id, expires_at)
    values (btrim(p_person), coalesce(p_title, ''), coalesce(p_phone, ''), 'contractor', cid, p_project, now() + interval '14 days') returning token into tok;
  perform public.notify(public.c_users(cid), 'project', 'أُضيف مشروع إلى بوابتكم', public.proj_name(p_project), '#/c/p/' || p_project);
  return jsonb_build_object('token', tok, 'contractor_id', cid);
end $$;
grant execute on function public.c_invite(uuid, bigint, text, text, text, text, text) to authenticated;

-- ربط شركة مسجلة بمشروع دون دعوة جديدة (مستخدموها يرون المشروع فوراً)
create or replace function public.c_link(p_project uuid, p_contractor bigint, p_kind text default 'main', p_active boolean default true) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.c_mgr(p_project) then raise exception 'لمهندس المشروع أو مدير النظام'; end if;
  insert into public.contractor_projects(contractor_id, project_id, kind, active) values (p_contractor, p_project, case when p_kind = 'sub' then 'sub' else 'main' end, p_active)
    on conflict (contractor_id, project_id) do update set active = p_active, kind = excluded.kind;
  if p_active then perform public.notify(public.c_users(p_contractor), 'project', 'أُضيف مشروع إلى بوابتكم', public.proj_name(p_project), '#/c/p/' || p_project); end if;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.c_link(uuid, bigint, text, boolean) to authenticated;

create or replace function public.c_revoke_invite(p_id bigint) returns jsonb language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select project_id into pid from public.invites where id = p_id and role = 'contractor';
  if pid is null or not public.c_mgr(pid) then raise exception 'غير مسموح'; end if;
  update public.invites set revoked = true where id = p_id and used_at is null;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.c_revoke_invite(bigint) to authenticated;

-- فريق المقاول في المشروع: الشركات ومستخدموها والدعوات (الرموز لمن يدير فقط)
create or replace function public.c_project_team(p uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare mgr boolean := public.c_mgr(p);
begin
  if not (mgr or public.can_read()) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'cr_no', c.cr_no, 'kind', cp.kind, 'active', cp.active and c.active,
      'users', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', u.full_name, 'title', u.title, 'phone', u.phone, 'disabled', u.role <> 'contractor')), '[]') from public.profiles u where u.contractor_id = c.id),
      'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.full_name, 'title', i.title, 'phone', i.note, 'state', public.invite_state(i), 'views', i.views,
          'created_at', i.created_at, 'token', case when mgr then i.token end) order by i.id desc), '[]') from public.invites i where i.contractor_id = c.id and i.project_id = p and i.used_at is null and not i.revoked)
    ) order by cp.kind, c.name)
    from public.contractor_projects cp join public.contractors c on c.id = cp.contractor_id where cp.project_id = p), '[]'::jsonb);
end $$;
grant execute on function public.c_project_team(uuid) to authenticated;

-- ---------- الدعوة: صفحة الدعوة تعرض الشركة والمشروع، والتفعيل يربط الحساب بالشركة
create or replace function public.invite_info(t uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare i public.invites; s text;
begin
  select * into i from public.invites where token = t;
  s := public.invite_state(i);
  if s = 'invalid' then return jsonb_build_object('state', 'invalid'); end if;
  update public.invites set views = views + 1, last_view_at = now() where id = i.id;
  return jsonb_build_object('state', s, 'name', i.full_name, 'honorific', i.honorific, 'title', i.title, 'note', case when i.role = 'contractor' then '' else i.note end,
    'role', i.role, 'tour', i.tour_requested_at is not null,
    'company', (select name from public.contractors where id = i.contractor_id),
    'project', case when i.role = 'contractor' then (select name from public.projects where id = i.project_id) end,
    'engineer', case when i.role = 'contractor' then (select e.full_name from public.projects p join public.profiles e on e.id = p.engineer_id where p.id = i.project_id) end);
end $$;
grant execute on function public.invite_info(uuid) to anon, authenticated;

create or replace function public.invite_apply(p_uid uuid, i public.invites) returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('ahc.invite', '1', true);
  update public.profiles set role = i.role, unit = case when i.role = 'contractor' then null else coalesce(i.unit, unit) end, fac_ids = coalesce(i.fac_ids, '{}'),
    facility_id = case when i.role = 'contractor' then null else coalesce(facility_id, i.fac_ids[1]) end,
    contractor_id = case when i.role = 'contractor' then i.contractor_id else contractor_id end,
    title = case when coalesce(i.title, '') <> '' then i.title else title end,
    phone = case when i.role = 'contractor' and coalesce(i.note, '') <> '' and coalesce(phone, '') = '' then i.note else phone end,
    full_name = trim(coalesce(nullif(i.honorific, '') || ' ', '') || i.full_name)
  where id = p_uid and role <> 'admin';
  update public.invites set used_by = p_uid, used_at = now() where id = i.id;
  if i.role = 'contractor' then
    perform public.notify(array[i.created_by], 'invite', 'فعّل المقاول حسابه: ' || i.full_name, coalesce((select name from public.contractors where id = i.contractor_id), '') || ' — ' || coalesce(public.proj_name(i.project_id), ''), '#/project/' || i.project_id || '/contractor');
  else
    perform public.notify(public.admins(), 'invite', 'تفعيل دعوة: ' || trim(coalesce(nullif(i.honorific, '') || ' ', '') || i.full_name), 'فُعّل الحساب عبر الرابط الشخصي', '#/admin/users');
  end if;
  perform set_config('ahc.invite', '', true);
end $$;
revoke execute on function public.invite_apply(uuid, public.invites) from public, anon, authenticated;

create or replace function public.profiles_invite_bi() returns trigger language plpgsql security definer set search_path = public as $$
declare t text; i public.invites;
begin
  select raw_user_meta_data->>'invite' into t from auth.users where id = new.id;
  if t is null or t !~ '^[0-9a-fA-F-]{36}$' then return new; end if;
  select * into i from public.invites where token = t::uuid;
  if public.invite_state(i) <> 'ok' then return new; end if;
  new.role := i.role; new.fac_ids := coalesce(i.fac_ids, '{}');
  if i.role = 'contractor' then
    new.contractor_id := i.contractor_id; new.unit := null; new.facility_id := null;
    if coalesce(i.note, '') <> '' and coalesce(new.phone, '') = '' then new.phone := i.note; end if;
  else
    new.unit := coalesce(i.unit, new.unit);
    if new.facility_id is null and array_length(i.fac_ids, 1) > 0 then new.facility_id := i.fac_ids[1]; end if;
  end if;
  if coalesce(i.title, '') <> '' then new.title := i.title; end if;
  new.full_name := trim(coalesce(nullif(i.honorific, '') || ' ', '') || i.full_name);
  update public.invites set used_by = new.id, used_at = now() where id = i.id;
  if i.role = 'contractor' then
    perform public.notify(array[i.created_by], 'invite', 'فعّل المقاول حسابه: ' || new.full_name, coalesce((select name from public.contractors where id = i.contractor_id), '') || ' — ' || coalesce(public.proj_name(i.project_id), ''), '#/project/' || i.project_id || '/contractor');
  else
    perform public.notify(public.admins(), 'invite', 'تفعيل دعوة: ' || new.full_name, 'أنشأ حسابه عبر الرابط الشخصي', '#/admin/users');
  end if;
  return new;
end $$;
