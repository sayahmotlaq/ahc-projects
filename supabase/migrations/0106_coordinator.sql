-- ===== 0106 (update163): دور «منسق المنصة» — يقرأ المنصة كاملة، يدير السلة، ينشئ المهام، يذكّر المهندسين ومدراء المرافق،
-- ويستخدم «اسأل المنصة» والمحادثة. لا يدير المستخدمين، ولا يعدّل بيانات المشاريع المالية أو حالتها، ولا يحذف، ولا يعتمد صرفاً.
-- (قيد الأدوار في profiles يُعاد تعريفه في 0005/0013/0038/0042/0046 وأُضيف إليها coordinator؛ وقيد الدعوات في 0099)

do $$ begin
  alter table public.role_roster drop constraint if exists role_roster_role_check;
  alter table public.role_roster add constraint role_roster_role_check check (role in ('admin','engineer','viewer','finance','clerk','facility','tech','head','requester','coordinator'));
end $$;

-- القراءة والمستندات والمحادثة
create or replace function public.can_read() returns boolean language sql stable as $$ select public.my_role() in ('admin','engineer','viewer','finance','clerk','head','coordinator') $$;
create or replace function public.can_docs() returns boolean language sql stable as $$ select public.my_role() in ('admin','engineer','clerk','coordinator') $$;
create or replace function public.chat_member() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin','engineer','clerk','finance','coordinator'), false);
$$;
create or replace function public.is_coord() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin','coordinator'), false) $$;
grant execute on function public.is_coord() to authenticated;

-- المهام: المنسق ينشئ مهمة لأي موظف ويعدّل ما أنشأه
drop policy if exists p_ins on public.tasks;
create policy p_ins on public.tasks for insert with check (
  public.is_admin() or public.my_role() = 'coordinator'
  or (public.can_edit() and (assignee_id = auth.uid() or exists (select 1 from public.projects p where p.id = project_id and p.engineer_id = auth.uid())))
);

-- الرسائل الداخلية المباشرة من المنسق (إجراء «رسالة» في اسأل المنصة)
drop policy if exists p_coord on public.messages;
create policy p_coord on public.messages for insert with check (public.my_role() = 'coordinator' and author_id = auth.uid() and kind = 'direct');
drop policy if exists p_coord_own on public.messages;
create policy p_coord_own on public.messages for select using (public.my_role() = 'coordinator' and author_id = auth.uid());

-- سجل التنسيق: كل تذكير أرسله المنسق أو المدير (لعرض «ذُكّر قبل…» ومنع التكرار)
create table if not exists public.coord_log (
  id bigserial primary key,
  by_user uuid not null default auth.uid(),
  to_users uuid[] not null default '{}',
  kind text not null default 'nudge',
  title text not null default '', body text not null default '', link text not null default '',
  at timestamptz not null default now()
);
create index if not exists coord_log_at on public.coord_log(at desc);
alter table public.coord_log enable row level security;
grant select on public.coord_log to authenticated;
grant usage, select on sequence public.coord_log_id_seq to authenticated;
drop policy if exists p_read on public.coord_log; create policy p_read on public.coord_log for select using (public.is_coord());

-- تذكير جولة المتابعة: مدير النظام والمنسق
create or replace function public.fm_remind(fid bigint, p_note text default '') returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid[] := public.fm_managers(fid); nm text;
begin
  if not public.is_coord() then raise exception 'التذكير من مدير النظام أو منسق المنصة'; end if;
  select name into nm from public.facilities where id = fid;
  if coalesce(array_length(u, 1), 0) = 0 then return jsonb_build_object('ok', false, 'reason', 'no_manager'); end if;
  perform public.notify(u, 'fm', 'مطلوب تحديث جولة الأنظمة: ' || coalesce(nm, ''), coalesce(nullif(p_note, ''), 'نرجو اعتماد جولة هذا الشهر من «الجولة الشهرية»'), '#/fm/round?f=' || fid);
  insert into public.coord_log(by_user, to_users, kind, title, body, link) values (auth.uid(), u, 'fm', 'تذكير جولة: ' || coalesce(nm, ''), coalesce(p_note, ''), '#/fm/round?f=' || fid);
  return jsonb_build_object('ok', true, 'sent', array_length(u, 1));
end $$;

-- «ذكّر»: إشعار لموظف أو أكثر بعنوان ورابط (يُرفض تكرار التذكير نفسه للشخص نفسه خلال 20 ساعة)
create or replace function public.coord_nudge(p_users uuid[], p_kind text, p_title text, p_body text, p_link text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_to uuid[]; v_skip int;
begin
  if not public.is_coord() then return jsonb_build_object('error', 'forbidden'); end if;
  if coalesce(trim(p_title), '') = '' then return jsonb_build_object('error', 'empty'); end if;
  select coalesce(array_agg(u), '{}') into v_to from unnest(p_users) u
    where exists (select 1 from public.profiles p where p.id = u and p.role not in ('pending','disabled'))
      and not exists (select 1 from public.coord_log l where u = any(l.to_users) and l.kind = coalesce(p_kind, 'nudge') and l.at > now() - interval '20 hours');
  v_skip := coalesce(array_length(p_users, 1), 0) - coalesce(array_length(v_to, 1), 0);
  if coalesce(array_length(v_to, 1), 0) = 0 then return jsonb_build_object('ok', true, 'sent', 0, 'skipped', v_skip); end if;
  perform public.notify(v_to, 'nudge', left(p_title, 140), left(coalesce(p_body, ''), 400), coalesce(nullif(p_link, ''), '#/today'));
  insert into public.coord_log(by_user, to_users, kind, title, body, link) values (auth.uid(), v_to, coalesce(p_kind, 'nudge'), left(p_title, 140), left(coalesce(p_body, ''), 400), coalesce(p_link, ''));
  return jsonb_build_object('ok', true, 'sent', array_length(v_to, 1), 'skipped', v_skip);
end $$;
revoke all on function public.coord_nudge(uuid[], text, text, text, text) from public;
grant execute on function public.coord_nudge(uuid[], text, text, text, text) to authenticated;
