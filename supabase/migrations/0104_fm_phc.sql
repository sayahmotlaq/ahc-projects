-- ===== 0104: منشأة «المراكز الصحية» — كل المراكز الصحية منشأة واحدة في المتابعة (مدير مرافقها واحد) — بطلب المستخدم 9 ديسمبر =====
insert into public.facilities(name, kind, sort)
select 'المراكز الصحية', 'center', 30
where not exists (select 1 from public.facilities where btrim(name) = 'المراكز الصحية');
update public.facilities set active = true where btrim(name) = 'المراكز الصحية' and not active;
