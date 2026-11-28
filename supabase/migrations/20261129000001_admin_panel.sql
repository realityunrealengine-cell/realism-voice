-- =====================================================================
-- Realism Voice — 0012: админ-панель владельца (версия 1.4.1)
--
--   * is_platform_owner() — вызывающий пользователь владелец Realism Voice (значок owner).
--     Значок клиент изменить не может (колонка закрыта, триггер profiles_protect_badge, см. 0008),
--     поэтому права владельца нельзя получить, просто назвавшись «realism».
--   * admin_overview() — сводка для админ-панели: все пользователи, все серверы с участниками
--     и голосовыми каналами. Любому другому пользователю функция отвечает ошибкой 42501.
--   * Владелец может ПОЛУЧАТЬ состав голосовых каналов любого сервера (тема voice:<server_id>),
--     но не может туда ничего отправлять: право на запись (INSERT) осталось только у участников.
--
-- Миграция только добавляет функции и меняет одну политику чтения Realtime. Данные не меняются.
-- Повторный запуск безопасен.
-- =====================================================================

create or replace function public.is_platform_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.badge = 'owner'
  )
$$;
revoke all on function public.is_platform_owner() from public;
grant execute on function public.is_platform_owner() to authenticated;

-- ---------- сводка для админ-панели ----------
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_result jsonb;
begin
  if not public.is_platform_owner() then
    raise exception 'Доступно только владельцу Realism Voice' using errcode = '42501';
  end if;
  if not public.mfa_satisfied() then
    raise exception 'mfa required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'generated_at', now(),
    'stats', jsonb_build_object(
      'users', (select count(*) from public.profiles),
      'users_today', (select count(*) from public.profiles where created_at > now() - interval '1 day'),
      'users_week', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
      'servers', (select count(*) from public.servers),
      'messages_today', (select count(*) from public.messages where created_at > now() - interval '1 day')
    ),
    'users', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'username', p.username,
        'display_name', p.display_name,
        'avatar_path', p.avatar_path,
        'badge', p.badge,
        'created_at', p.created_at,
        'last_seen_at', p.last_seen_at,
        'servers', (select count(*) from public.server_members sm where sm.user_id = p.id)
      ) order by p.created_at desc)
      from public.profiles p
    ), '[]'::jsonb),
    'servers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'icon_path', s.icon_path,
        'owner_id', s.owner_id,
        'created_at', s.created_at,
        'members', coalesce((
          select jsonb_agg(sm.user_id order by sm.joined_at)
          from public.server_members sm where sm.server_id = s.id
        ), '[]'::jsonb),
        'text_channels', (select count(*) from public.channels c where c.server_id = s.id and c.type = 'text'),
        'voice_channels', coalesce((
          select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.position, c.created_at)
          from public.channels c where c.server_id = s.id and c.type = 'voice'
        ), '[]'::jsonb)
      ) order by s.created_at desc)
      from public.servers s
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end $$;
revoke all on function public.admin_overview() from public;
grant execute on function public.admin_overview() to authenticated;

-- ---------- Realtime: владелец видит состав голосовых каналов всех серверов ----------
-- Только чтение (политика SELECT). Политика INSERT (track, broadcast) не меняется: в чужой
-- голосовой канал владелец не «заходит» и сообщений туда не отправляет.
create or replace function public.realtime_topic_readable(p_topic text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if public.realtime_topic_allowed(p_topic) then return true; end if;
  return p_topic like 'voice:%'
     and public.try_uuid(substr(p_topic, 7)) is not null
     and public.is_platform_owner();
end $$;
revoke all on function public.realtime_topic_readable(text) from public;
grant execute on function public.realtime_topic_readable(text) to authenticated;

-- В Supabase новые функции схемы public по умолчанию доступны и anon: явно закрываем
revoke execute on function public.is_platform_owner() from anon;
revoke execute on function public.admin_overview() from anon;
revoke execute on function public.realtime_topic_readable(text) from anon;

drop policy if exists rv_realtime_select on realtime.messages;
create policy rv_realtime_select on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and public.realtime_topic_readable((select realtime.topic()))
  );
