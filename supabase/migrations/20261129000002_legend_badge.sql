-- =====================================================================
-- Realism Voice — 0013: значок Legend (версия 1.4.2)
--   badge: owner — владелец, tester — тестировщик, legend — легенда (серебряная галочка,
--   надпись LEGEND на красном фоне), null — нет значка.
--   Как и Tester, значок только визуальный: на права и RLS не влияет, выдаётся через
--   SQL Editor (см. supabase/admin/tester-badge.sql), клиент изменить его не может (см. 0008).
-- Миграция меняет только допустимые значения колонки, данные не трогает. Повторный запуск безопасен.
-- =====================================================================

alter table public.profiles
  drop constraint if exists profiles_badge_check;
alter table public.profiles
  add constraint profiles_badge_check check (badge is null or badge in ('owner', 'tester', 'legend'));

notify pgrst, 'reload schema';
