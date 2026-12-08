-- ===== update153: إدارة «السلة» — طلب توضيح، تذكير، تحويل لمهندس، وسجل محادثة لكل عنصر =====
alter table public.inbox_items add column if not exists thread jsonb not null default '[]'::jsonb;
alter table public.inbox_items add column if not exists needs_info boolean not null default false;

-- إشعار المسؤول عند تجهيز الفرز له أو تحويل العنصر إليه
create or replace function public.inbox_aiu() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('new','suggested','presorted') and new.owner_id is not null and new.owner_id is distinct from auth.uid()
     and ((new.status = 'presorted' and (tg_op = 'INSERT' or old.status is distinct from 'presorted'))
          or (tg_op = 'UPDATE' and new.owner_id is distinct from old.owner_id)) then
    perform public.notify(array[new.owner_id], 'inbox', 'عنصر في السلة بانتظار اعتمادك',
      left(coalesce(new.suggestion->>'summary', new.body, ''), 160), '#/inbox?i=' || new.id);
  end if;
  return null;
end $$;

-- أوامر المتابعة: ask طلب توضيح من صاحب العنصر، remind تذكير المسؤول، reply ردّ صاحب العنصر بالتوضيح
create or replace function public.inbox_ping(p_id bigint, p_kind text, p_text text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare it record; v_me uuid := auth.uid(); v_mgr boolean := public.my_role() in ('admin','clerk'); v_t text := left(coalesce(trim(p_text), ''), 1000); v_n int; v_to uuid;
begin
  select * into it from public.inbox_items where id = p_id;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if p_kind = 'ask' then
    if not (v_mgr or v_me = it.owner_id) then return jsonb_build_object('error', 'forbidden'); end if;
    if v_t = '' then return jsonb_build_object('error', 'empty'); end if;
    update public.inbox_items set needs_info = true, thread = thread || jsonb_build_array(jsonb_build_object('k', 'ask', 'by', v_me, 'at', now(), 't', v_t)) where id = p_id;
    if it.created_by is distinct from v_me then
      perform public.notify(array[it.created_by], 'inbox', 'مطلوب توضيح على ما رميته في السلة', v_t, '#/inbox?i=' || p_id);
    end if;
  elsif p_kind = 'remind' then
    if not v_mgr then return jsonb_build_object('error', 'forbidden'); end if;
    select count(*) into v_n from public.inbox_items where owner_id = it.owner_id and status in ('new','suggested','presorted');
    update public.inbox_items set thread = thread || jsonb_build_array(jsonb_build_object('k', 'remind', 'by', v_me, 'at', now(), 't', v_t)) where id = p_id;
    perform public.notify(array[it.owner_id], 'inbox', 'تذكير: ' || v_n || ' عنصر في السلة بانتظار اعتمادك', coalesce(nullif(v_t, ''), 'نرجو مراجعتها واعتمادها'), '#/inbox?t=mine');
  elsif p_kind = 'reply' then
    if v_me is distinct from it.created_by then return jsonb_build_object('error', 'forbidden'); end if;
    if v_t = '' then return jsonb_build_object('error', 'empty'); end if;
    select (e->>'by')::uuid into v_to from jsonb_array_elements(it.thread) e where e->>'k' = 'ask' order by (e->>'at') desc limit 1;
    update public.inbox_items set needs_info = false, body = trim(body || E'\n— توضيح: ' || v_t),
      thread = thread || jsonb_build_array(jsonb_build_object('k', 'reply', 'by', v_me, 'at', now(), 't', v_t)) where id = p_id;
    if v_to is not null and v_to is distinct from v_me then
      perform public.notify(array[v_to], 'inbox', 'وصل التوضيح على عنصر في السلة', v_t, '#/inbox?i=' || p_id);
    end if;
  else return jsonb_build_object('error', 'kind'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.inbox_ping(bigint, text, text) from public;
grant execute on function public.inbox_ping(bigint, text, text) to authenticated;
