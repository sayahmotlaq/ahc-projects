-- ===== 0102: المتابعة للجهة التنفيذية — ما يحتاج قرار الإدارة أو دعمها =====
alter table public.fm_obs add column if not exists exec_flag boolean not null default false;
alter table public.fm_obs add column if not exists exec_ask text not null default '';
create index if not exists fm_obs_exec on public.fm_obs(exec_flag) where exec_flag;
