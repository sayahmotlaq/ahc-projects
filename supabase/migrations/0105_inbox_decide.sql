-- ===== 0105 (update161): «السلة» مكان قرار — طلب الرأي من شخص والرد عليه، ومشاركة «منسق المنصة» في إدارة السلة =====
-- الوجهات الجديدة (مشروع جديد، مهمة، قرار) تُنفَّذ من الواجهة على الجداول القائمة بصلاحياتها؛ هنا فقط «اطلب رأي» وردّه.
alter table public.inbox_items add column if not exists consult jsonb;   -- طلب الرأي القائم: {by, to, at, t}

-- من يدير السلة (يرى الكل ويجهّز الفرز ويحوّل ويذكّر): مدير النظام والإداري ومنسق المنصة
create or replace function public.inbox_mgr() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin','clerk','coordinator'), false) $$;
grant execute on function public.inbox_mgr() to authenticated;
drop policy if exists p_read on public.inbox_items;
create policy p_read on public.inbox_items for select using (created_by = auth.uid() or owner_id = auth.uid() or public.inbox_mgr());
drop policy if exists p_upd on public.inbox_items;
create policy p_upd on public.inbox_items for update using (created_by = auth.uid() or owner_id = auth.uid() or public.inbox_mgr());

-- إشعار المسؤول عند تجهيز الفرز له أو تحويله إليه (يُسكت أثناء طلب الرأي وردّه لأن لهما إشعارهما)
create or replace function public.inbox_aiu() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('ahc.inbox_quiet', true), '') = '1' then return null; end if;
  if new.status in ('new','suggested','presorted') and new.owner_id is not null and new.owner_id is distinct from auth.uid()
     and ((new.status = 'presorted' and (tg_op = 'INSERT' or old.status is distinct from 'presorted'))
          or (tg_op = 'UPDATE' and new.owner_id is distinct from old.owner_id)) then
    perform public.notify(array[new.owner_id], 'inbox', 'عنصر في السلة بانتظار اعتمادك',
      left(coalesce(new.suggestion->>'summary', new.body, ''), 160), '#/inbox?i=' || new.id);
  end if;
  return null;
end $$;

-- أوامر المتابعة (كما في 0097) مع منسق المنصة ضمن من يدير السلة
create or replace function public.inbox_ping(p_id bigint, p_kind text, p_text text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare it record; v_me uuid := auth.uid(); v_mgr boolean := public.inbox_mgr(); v_t text := left(coalesce(trim(p_text), ''), 1000); v_n int; v_to uuid;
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

-- «اطلب رأي»: يُحال العنصر لشخص بسؤال، فيصير عنده حتى يرد، ثم يعود لمن سأل
create or replace function public.inbox_consult(p_id bigint, p_to uuid, p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare it record; v_me uuid := auth.uid(); v_t text := left(coalesce(trim(p_text), ''), 1000);
begin
  select * into it from public.inbox_items where id = p_id;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if not (public.inbox_mgr() or v_me = it.owner_id) then return jsonb_build_object('error', 'forbidden'); end if;
  if it.status not in ('new','suggested','presorted') then return jsonb_build_object('error', 'closed'); end if;
  if v_t = '' then return jsonb_build_object('error', 'empty'); end if;
  if p_to is null or p_to = v_me or not exists (select 1 from public.profiles where id = p_to and role not in ('pending','disabled','contractor','requester')) then return jsonb_build_object('error', 'to'); end if;
  perform set_config('ahc.inbox_quiet', '1', true);
  update public.inbox_items set owner_id = p_to, consult = jsonb_build_object('by', v_me, 'to', p_to, 'at', now(), 't', v_t, 'back', it.owner_id),
    thread = thread || jsonb_build_array(jsonb_build_object('k', 'consult', 'by', v_me, 'to', p_to, 'at', now(), 't', v_t)) where id = p_id;
  perform set_config('ahc.inbox_quiet', '', true);
  perform public.notify(array[p_to], 'inbox', 'مطلوب رأيك على عنصر في السلة', v_t, '#/inbox?i=' || p_id);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.inbox_consult(bigint, uuid, text) from public;
grant execute on function public.inbox_consult(bigint, uuid, text) to authenticated;

create or replace function public.inbox_answer(p_id bigint, p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare it record; v_me uuid := auth.uid(); v_t text := left(coalesce(trim(p_text), ''), 2000); v_back uuid;
begin
  select * into it from public.inbox_items where id = p_id;
  if not found or it.consult is null then return jsonb_build_object('error', 'not_found'); end if;
  if v_me is distinct from (it.consult->>'to')::uuid and not public.is_admin() then return jsonb_build_object('error', 'forbidden'); end if;
  if v_t = '' then return jsonb_build_object('error', 'empty'); end if;
  v_back := (it.consult->>'by')::uuid;
  perform set_config('ahc.inbox_quiet', '1', true);
  update public.inbox_items set owner_id = coalesce(v_back, owner_id), consult = null,
    thread = thread || jsonb_build_array(jsonb_build_object('k', 'answer', 'by', v_me, 'at', now(), 't', v_t)) where id = p_id;
  perform set_config('ahc.inbox_quiet', '', true);
  if v_back is not null and v_back is distinct from v_me then
    perform public.notify(array[v_back], 'inbox', 'وصلك الرأي على عنصر في السلة', v_t, '#/inbox?i=' || p_id);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.inbox_answer(bigint, text) from public;
grant execute on function public.inbox_answer(bigint, text) to authenticated;
