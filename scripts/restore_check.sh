#!/usr/bin/env bash
# تجربة استرجاع فعلية: تُستعاد نسخة pg_dump في قاعدة فارغة ثم تُقارن أعداد الصفوف بالإنتاج
# الاستخدام: restore_check.sh <ملف dump> <رابط قاعدة الاختبار> <رابط الإنتاج>
set -u
DUMP="$1"; TEST="$2"; LIVE="$3"
psql "$TEST" -q -v ON_ERROR_STOP=0 <<'SQL' >/dev/null 2>&1
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role; end if;
end $$;
create schema if not exists auth; create schema if not exists storage; create schema if not exists extensions;
create table if not exists auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, email_confirmed_at timestamptz);
create or replace function auth.uid() returns uuid language sql stable as 'select null::uuid';
create or replace function auth.role() returns text language sql stable as 'select null::text';
create or replace function auth.jwt() returns jsonb language sql stable as 'select ''{}''::jsonb';
SQL
pg_restore --no-owner --no-privileges -d "$TEST" "$DUMP" > restore.log 2>&1; echo "pg_restore finished ($(grep -c 'error' restore.log) errors logged — expected for Supabase-only objects)"
FAIL=0
for t in projects project_updates documents boqs boq_lines tasks payments profiles attachments; do
  a=$(psql "$LIVE" -tAc "select count(*) from public.$t" 2>/dev/null || echo NA); b=$(psql "$TEST" -tAc "select count(*) from public.$t" 2>/dev/null || echo NA)
  s=OK; if [ "$a" != "$b" ]; then s=MISMATCH; FAIL=1; fi; printf '%-18s live=%-7s restored=%-7s %s\n' "$t" "$a" "$b" "$s"
done
exit $FAIL
