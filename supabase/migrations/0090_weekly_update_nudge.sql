-- 0090: تنبيه «التحديث الأسبوعي» بدل إشعار لكل مشروع متأخر التحديث
-- المهندس: إشعار واحد أسبوعياً بعدد مشاريعه التي لم تُحدَّث منذ 7 أيام ← #/myupdate
-- المدير: ملخص واحد أسبوعياً بالمشاريع بلا تحديث منذ 14 يوماً ← #/insights?x=stale
-- يُستدعى في كل نشر وجدولة (deploy.yml)؛ التكرار محكوم بفاصل 6 أيام لكل مستخدم. يحل محل نسخة 0009.
create or replace function public.notify_stale_projects() returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; a uuid; cnt int; names text;
begin
  -- مديرو المشاريع
  for r in
    select p.engineer_id as uid, count(*) as c, string_agg(p.name, ' · ' order by coalesce(x.last_activity, p.updated_at)) as nm
    from public.projects p left join public.v_project_activity x on x.project_id = p.id
    where p.archived = false and p.engineer_id is not null
      and p.stage in ('execution', 'award', 'handover', 'onhold')
      and coalesce(x.last_activity, p.updated_at) < now() - interval '7 days'
    group by p.engineer_id
  loop
    if not exists (select 1 from public.notifications where user_id = r.uid and kind = 'stale' and link = '#/myupdate' and created_at > now() - interval '6 days') then
      insert into public.notifications(user_id, kind, title, body, link)
      values (r.uid, 'stale', 'تحديثك الأسبوعي: ' || case when r.c = 1 then 'مشروع ينتظر' when r.c = 2 then 'مشروعان ينتظران' when r.c <= 10 then r.c || ' مشاريع تنتظر' else r.c || ' مشروعاً بانتظارك' end,
              left('دقيقتان من شاشة واحدة: ' || r.nm, 300), '#/myupdate');
      n := n + 1;
    end if;
  end loop;
  -- ملخص المدير
  select count(*), string_agg(p.name, ' · ') into cnt, names
  from public.projects p left join public.v_project_activity x on x.project_id = p.id
  where p.archived = false and p.stage not in ('closed', 'cancelled', 'warranty', 'handover')
    and coalesce(x.last_activity, p.updated_at) < now() - interval '14 days';
  if cnt > 0 then
    foreach a in array coalesce(public.admins(), '{}'::uuid[]) loop
      if not exists (select 1 from public.notifications where user_id = a and kind = 'stale' and link = '#/insights?x=stale' and created_at > now() - interval '6 days') then
        insert into public.notifications(user_id, kind, title, body, link)
        values (a, 'stale', case when cnt = 1 then 'مشروع' when cnt = 2 then 'مشروعان' when cnt <= 10 then cnt || ' مشاريع' else cnt || ' مشروعاً' end || ' بلا تحديث منذ 14 يوماً', left(names, 300), '#/insights?x=stale');
        n := n + 1;
      end if;
    end loop;
  end if;
  return n;
end $$;
