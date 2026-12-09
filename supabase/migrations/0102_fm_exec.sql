-- ===== 0102: المتابعة للجهة التنفيذية — ما يحتاج قرار الإدارة أو دعمها =====
alter table public.fm_obs add column if not exists exec_flag boolean not null default false;
alter table public.fm_obs add column if not exists exec_ask text not null default '';
create index if not exists fm_obs_exec on public.fm_obs(exec_flag) where exec_flag;

-- إصلاح: 0039 كان يعيد إنشاء ملاحظة مستوردة إذا تغيّر عنوانها (حدث لملاحظة إطفاء مستشفى الملك فهد) — تُغلق النسخة المكررة وتُحال للأصل
update public.fm_obs d set status = 'closed',
  last_action = 'ملاحظة مكررة أُنشئت آلياً بالخطأ عند النشر — المعتمدة هي #' || (select min(o.id) from public.fm_obs o where o.facility_id = d.facility_id and o.system_code = d.system_code and o.source = 'import' and o.id < d.id),
  close_note = 'مكررة — المعتمدة هي #' || (select min(o.id) from public.fm_obs o where o.facility_id = d.facility_id and o.system_code = d.system_code and o.source = 'import' and o.id < d.id)
where d.source = 'import' and d.status <> 'closed' and d.created_at < '2026-10-01'
  and exists (select 1 from public.fm_obs o where o.facility_id = d.facility_id and o.system_code = d.system_code and o.source = 'import' and o.id < d.id and o.created_at < '2026-10-01');
