-- ===== update151: استقبال البريد في «السلة» (in@ahc-tsd.com عبر Cloudflare Email Routing) =====
-- الربط بلا أسرار يكتبها أحد: مدير النظام يفتح «نافذة ربط» 15 دقيقة من المنصة، وبرنامج Cloudflare يولّد مفتاحه بنفسه
-- ويسجّله مرة واحدة؛ تُحفظ بصمته فقط (sha256) في settings.mail_in.
insert into public.settings(key, value) values ('mail_in', '{"enabled": true, "address": "in@ahc-tsd.com"}'::jsonb)
on conflict (key) do nothing;

-- معرّف المستخدم من بريده (للخادم فقط): مستخدم نشط بدور يقرأ المنصة
create or replace function public.mail_user(p_email text) returns uuid
language sql stable security definer set search_path = public, auth as $$
  select u.id from auth.users u join public.profiles p on p.id = u.id
   where lower(u.email) = lower(trim(p_email)) and p.role in ('admin','engineer','viewer','finance','clerk') limit 1;
$$;
revoke all on function public.mail_user(text) from public, anon, authenticated;
grant execute on function public.mail_user(text) to service_role;
