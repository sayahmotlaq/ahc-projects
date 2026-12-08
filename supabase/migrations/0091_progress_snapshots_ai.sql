-- 0091: لقطات أسبوعية لنسبة إنجاز المشاريع + أساس «اسأل المنصة» (سجل الاستهلاك وإعداداته)
-- اللقطة: صف لكل مشروع لكل أسبوع (يبدأ الأحد)، يُحدَّث بآخر قيمة خلال الأسبوع؛ تُؤخذ عند أي تغيير في الإنجاز أو المرحلة، وفي كل نشر وجدولة.

create table if not exists public.progress_snapshots (
  project_id uuid not null references public.projects(id) on delete cascade,
  wk date not null,
  stage text, planned numeric, actual numeric, status_note text, contract_value numeric, paid numeric,
  taken_at timestamptz not null default now(),
  primary key (project_id, wk)
);
create index if not exists progress_snapshots_wk_idx on public.progress_snapshots(wk);
alter table public.progress_snapshots enable row level security;
grant select on public.progress_snapshots to authenticated;
drop policy if exists p_read on public.progress_snapshots;
create policy p_read on public.progress_snapshots for select using (public.can_read());

create or replace function public.week_start(d date) returns date language sql immutable as $$ select d - extract(dow from d)::int $$;

create or replace function public.snap_progress() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.progress_snapshots(project_id, wk, stage, planned, actual, status_note, contract_value, paid, taken_at)
  select p.id, public.week_start((now() at time zone 'Asia/Riyadh')::date), p.stage, p.progress_planned, p.progress_actual, p.status_note, p.contract_value, p.paid_amount, now()
  from public.projects p where coalesce(p.archived, false) = false and p.stage not in ('cancelled')
  on conflict (project_id, wk) do update set stage = excluded.stage, planned = excluded.planned, actual = excluded.actual,
    status_note = excluded.status_note, contract_value = excluded.contract_value, paid = excluded.paid, taken_at = excluded.taken_at;
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.snap_one() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.archived, false) then return new; end if;
  insert into public.progress_snapshots(project_id, wk, stage, planned, actual, status_note, contract_value, paid, taken_at)
  values (new.id, public.week_start((now() at time zone 'Asia/Riyadh')::date), new.stage, new.progress_planned, new.progress_actual, new.status_note, new.contract_value, new.paid_amount, now())
  on conflict (project_id, wk) do update set stage = excluded.stage, planned = excluded.planned, actual = excluded.actual,
    status_note = excluded.status_note, contract_value = excluded.contract_value, paid = excluded.paid, taken_at = excluded.taken_at;
  return new;
end $$;
drop trigger if exists projects_snap on public.projects;
create trigger projects_snap after insert or update of progress_planned, progress_actual, stage, status_note, contract_value, paid_amount on public.projects
  for each row execute function public.snap_one();

select public.snap_progress();

-- ===== «اسأل المنصة»: سجل الاستهلاك (يكتبه الخادم فقط، ويقرؤه المدير) والإعدادات =====
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete set null,
  at timestamptz not null default now(),
  model text, in_tok int default 0, out_tok int default 0, cache_read int default 0, cache_write int default 0,
  cost numeric(10,5) default 0, q text, ok boolean default true
);
create index if not exists ai_usage_at_idx on public.ai_usage(at);
alter table public.ai_usage enable row level security;
grant select on public.ai_usage to authenticated;
drop policy if exists p_admin_read on public.ai_usage;
create policy p_admin_read on public.ai_usage for select using (public.is_admin() or user_id = auth.uid());

insert into public.settings(key, value) values
  ('ai', '{"enabled": true, "model": "claude-sonnet-5-5", "budget_usd": 30, "roles": ["admin", "viewer"]}'::jsonb)
on conflict (key) do nothing;
