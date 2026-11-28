import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ChevronDown, Crown, Gamepad2, HeadphoneOff, MessageSquare, MicOff, MonitorUp, RefreshCw, Search, Server, ShieldAlert, Users, Video, Volume2,
} from 'lucide-react';
import { fetchAdminOverview, type AdminOverview, type AdminServer, type AdminUser } from '@/lib/admin';
import { errorMessage } from '@/lib/errors';
import { colorFromId, formatDay, initials, plural } from '@/lib/format';
import { activityDuration } from '@/lib/onlineStatus';
import { publicUrl } from '@/lib/supabase';
import { STATUS_LABEL } from '@/lib/types';
import { activityOf, displayStatus, usePresence, type VoiceMember } from '@/stores/presence';
import { useUi } from '@/stores/ui';
import { ServerIcon, StatusDot } from '@/components/ui/Avatar';
import { Spinner } from '@/components/ui/primitives';

type Tab = 'live' | 'users' | 'servers';
const REFRESH_MS = 60_000;

// ---------- данные ----------

function useOverview() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchAdminOverview());
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);
  return { data, error, loading, reload: load };
}

/** Пока панель открыта — смотрим голосовые каналы всех серверов (только чтение) */
function useWatchAllVoice(servers: AdminServer[] | undefined) {
  const ids = useMemo(() => (servers ?? []).map((s) => s.id).slice(0, 300), [servers]);
  useEffect(() => {
    usePresence.getState().watchVoiceAdmin(ids);
  }, [ids]);
  useEffect(() => () => usePresence.getState().watchVoiceAdmin([]), []);
}

// ---------- мелкие части ----------

function UserAvatar({ user, size = 32 }: { user: Pick<AdminUser, 'id' | 'avatar_path' | 'display_name'> | undefined; size?: number }) {
  const status = usePresence((s) => (user ? displayStatus(s, user.id) : 'offline'));
  const url = publicUrl('avatars', user?.avatar_path ?? null);
  const dot = Math.max(9, Math.round(size * 0.3));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div className="h-full w-full overflow-hidden rounded-full" style={{ background: url ? undefined : colorFromId(user?.id ?? 'x') }}>
        {url ? (
          <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />
        ) : (
          <div className="flex h-full w-full items-center justify-center font-semibold text-white" style={{ fontSize: size * 0.38 }}>
            {initials(user?.display_name ?? '?')}
          </div>
        )}
      </div>
      <span className="absolute -bottom-0.5 -right-0.5" style={{ width: dot, height: dot }}>
        <StatusDot status={status} className="h-full w-full" />
      </span>
    </div>
  );
}

function BadgeTag({ badge }: { badge: AdminUser['badge'] }) {
  if (badge === 'owner') return <span className="rounded bg-gradient-to-r from-amber-300 to-yellow-500 px-1.5 text-[10px] font-bold leading-4 text-amber-950">Owner</span>;
  if (badge === 'tester') return <span className="rounded bg-gradient-to-r from-slate-200 to-slate-400 px-1.5 text-[10px] font-bold leading-4 text-slate-800">TESTER</span>;
  return null;
}

function StatTile({ icon, label, value, hint, tone }: { icon: ReactNode; label: string; value: number | string; hint?: string; tone: string }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-black/25 p-4">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${tone}`}>{icon}</span>
        {label}
      </div>
      <div className="mt-2 text-2xl font-bold tabular-nums text-white">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-slate-500">{hint}</div>}
    </div>
  );
}

function Panel({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-black/20">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{title}</div>
        {right}
      </div>
      <div className="p-2">{children}</div>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="px-3 py-6 text-center text-sm text-slate-500">{children}</div>;
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="flex w-64 items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-1.5 text-sm">
      <Search className="h-4 w-4 text-slate-500" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-slate-200 outline-none placeholder:text-slate-500" />
    </label>
  );
}

function openProfile(userId: string) {
  useUi.getState().openModal({ type: 'profile', userId });
}

/** Строка состояния пользователя: игра, статус или когда был в сети */
function UserState({ user }: { user: AdminUser }) {
  const status = usePresence((s) => displayStatus(s, user.id));
  const activity = usePresence((s) => activityOf(s, user.id));
  if (activity)
    return (
      <span className="flex items-center gap-1 text-emerald-300/90">
        <Gamepad2 className="h-3 w-3" /> {activity.name} · {activityDuration(activity.since)}
      </span>
    );
  if (status !== 'offline') return <span className="text-slate-400">{STATUS_LABEL[status]}</span>;
  return <span className="text-slate-500">{user.last_seen_at ? `Был(а): ${formatDay(user.last_seen_at)}` : 'Не в сети'}</span>;
}

function VoiceFlags({ m }: { m: VoiceMember }) {
  return (
    <span className="flex items-center gap-1 text-slate-500">
      {m.screen && <MonitorUp className="h-3.5 w-3.5 text-sky-300" />}
      {m.camera && <Video className="h-3.5 w-3.5 text-sky-300" />}
      {m.muted && <MicOff className="h-3.5 w-3.5 text-rose-300" />}
      {m.deafened && <HeadphoneOff className="h-3.5 w-3.5 text-rose-300" />}
    </span>
  );
}

// ---------- вкладка «Сейчас» ----------

function LiveTab({ data, users }: { data: AdminOverview; users: Map<string, AdminUser> }) {
  const voice = usePresence((s) => s.voice);
  const online = usePresence((s) => s.online);
  const me = usePresence((s) => s.me);
  const self = usePresence((s) => s.self);

  const active = data.servers
    .map((s) => ({ server: s, members: voice[s.id] ?? [] }))
    .filter((x) => x.members.length > 0)
    .sort((a, b) => b.members.length - a.members.length);

  const onlineUsers = data.users
    .filter((u) => (u.id === me ? !!self && self !== 'invisible' : !!online[u.id]))
    .sort((a, b) => a.display_name.localeCompare(b.display_name));

  return (
    <div className="grid grid-cols-[1.25fr_1fr] gap-4">
      <Panel title={`В голосе — ${active.reduce((n, x) => n + x.members.length, 0)}`}>
        {active.length === 0 && <Empty>Сейчас никто не разговаривает</Empty>}
        {active.map(({ server, members }) => (
          <div key={server.id} className="mb-2 rounded-xl bg-white/[0.03] p-2.5 last:mb-0">
            <div className="mb-1.5 flex items-center gap-2">
              <div className="h-7 w-7 overflow-hidden rounded-lg">
                <ServerIcon id={server.id} name={server.name} iconPath={server.icon_path} size={28} />
              </div>
              <span className="truncate text-sm font-semibold text-white">{server.name}</span>
            </div>
            {server.voice_channels
              .map((c) => ({ c, list: members.filter((m) => m.channel_id === c.id) }))
              .filter((x) => x.list.length > 0)
              .map(({ c, list }) => (
                <div key={c.id} className="ml-2 border-l border-white/10 pl-3">
                  <div className="flex items-center gap-1.5 py-1 text-xs text-slate-400">
                    <Volume2 className="h-3.5 w-3.5" /> {c.name}
                  </div>
                  {list.map((m) => {
                    const u = users.get(m.user_id);
                    return (
                      <button key={m.user_id} onClick={() => openProfile(m.user_id)} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-white/5">
                        <UserAvatar user={u} size={22} />
                        <span className="flex-1 truncate text-sm text-slate-200">{u?.display_name ?? 'Пользователь'}</span>
                        <VoiceFlags m={m} />
                      </button>
                    );
                  })}
                </div>
              ))}
          </div>
        ))}
      </Panel>
      <Panel title={`В сети — ${onlineUsers.length}`}>
        {onlineUsers.length === 0 && <Empty>Никого нет в сети</Empty>}
        <div className="max-h-[480px] overflow-y-auto">
          {onlineUsers.map((u) => (
            <button key={u.id} onClick={() => openProfile(u.id)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-white/5">
              <UserAvatar user={u} size={30} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm text-slate-200">{u.display_name}</span>
                  <BadgeTag badge={u.badge} />
                </div>
                <div className="truncate text-xs">
                  <UserState user={u} />
                </div>
              </div>
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );
}

// ---------- вкладка «Пользователи» ----------

function UsersTab({ data }: { data: AdminOverview }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'online' | 'playing'>('all');
  const online = usePresence((s) => s.online);
  const activities = usePresence((s) => s.activities);
  const me = usePresence((s) => s.me);
  const self = usePresence((s) => s.self);
  const selfActivity = usePresence((s) => s.selfActivity);
  const isOnline = (id: string) => (id === me ? !!self && self !== 'invisible' : !!online[id]);
  const isPlaying = (id: string) => (id === me ? !!selfActivity : !!activities[id]);

  const list = data.users.filter((u) => {
    const s = q.trim().toLowerCase();
    if (s && !u.username.includes(s) && !u.display_name.toLowerCase().includes(s)) return false;
    if (filter === 'online') return isOnline(u.id);
    if (filter === 'playing') return isPlaying(u.id);
    return true;
  });

  return (
    <Panel
      title={`${list.length} ${plural(list.length, 'пользователь', 'пользователя', 'пользователей')}`}
      right={
        <div className="flex items-center gap-2">
          {(
            [
              ['all', 'Все'],
              ['online', 'В сети'],
              ['playing', 'Играют'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={`rounded-lg px-2.5 py-1 text-xs transition ${filter === id ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'}`}
            >
              {label}
            </button>
          ))}
          <SearchBox value={q} onChange={setQ} placeholder="Ник или @username" />
        </div>
      }
    >
      <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_80px_110px] gap-3 px-2 pb-1.5 pt-1 text-[11px] uppercase tracking-wider text-slate-500">
        <span>Пользователь</span>
        <span>Сейчас</span>
        <span className="text-right">Серверов</span>
        <span className="text-right">Регистрация</span>
      </div>
      {list.length === 0 && <Empty>Никого не найдено</Empty>}
      <div className="max-h-[540px] overflow-y-auto">
        {list.map((u) => (
          <button
            key={u.id}
            onClick={() => openProfile(u.id)}
            className="grid w-full grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)_80px_110px] items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-white/5"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <UserAvatar user={u} size={30} />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-sm text-slate-200">{u.display_name}</span>
                  <BadgeTag badge={u.badge} />
                </span>
                <span className="block truncate text-xs text-slate-500">@{u.username}</span>
              </span>
            </span>
            <span className="truncate text-xs">
              <UserState user={u} />
            </span>
            <span className="text-right text-sm tabular-nums text-slate-300">{u.servers}</span>
            <span className="text-right text-xs text-slate-400">{formatDay(u.created_at)}</span>
          </button>
        ))}
      </div>
    </Panel>
  );
}

// ---------- вкладка «Серверы» ----------

function ServerRow({ server, users }: { server: AdminServer; users: Map<string, AdminUser> }) {
  const [open, setOpen] = useState(false);
  const voice = usePresence((s) => s.voice[server.id]);
  const online = usePresence((s) => s.online);
  const me = usePresence((s) => s.me);
  const self = usePresence((s) => s.self);
  const owner = users.get(server.owner_id);
  const isOnline = (id: string) => (id === me ? !!self && self !== 'invisible' : !!online[id]);
  const onlineCount = server.members.filter(isOnline).length;
  const inVoice = voice ?? [];

  return (
    <div className="rounded-xl bg-white/[0.03]">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-white/5">
        <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl">
          <ServerIcon id={server.id} name={server.name} iconPath={server.icon_path} size={36} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white">{server.name}</div>
          <div className="flex items-center gap-1 truncate text-xs text-slate-500">
            <Crown className="h-3 w-3 text-amber-300" /> {owner ? `${owner.display_name} (@${owner.username})` : '—'} · создан {formatDay(server.created_at)}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4 text-xs tabular-nums">
          <span className="text-slate-300" title="Участников">
            <Users className="mr-1 inline h-3.5 w-3.5 text-slate-500" />
            {server.members.length}
          </span>
          <span className="text-emerald-300" title="В сети">
            ● {onlineCount}
          </span>
          <span className={inVoice.length ? 'text-sky-300' : 'text-slate-500'} title="В голосе">
            <Volume2 className="mr-1 inline h-3.5 w-3.5" />
            {inVoice.length}
          </span>
          <ChevronDown className={`h-4 w-4 text-slate-500 transition ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>
      {open && (
        <div className="grid grid-cols-2 gap-3 border-t border-white/[0.06] p-3">
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Голосовые каналы · текстовых: {server.text_channels}
            </div>
            {server.voice_channels.length === 0 && <div className="text-xs text-slate-500">Нет голосовых каналов</div>}
            {server.voice_channels.map((c) => {
              const list = inVoice.filter((m) => m.channel_id === c.id);
              return (
                <div key={c.id} className="py-0.5">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Volume2 className="h-3.5 w-3.5" /> {c.name}
                    {list.length > 0 && <span className="text-sky-300">· {list.length}</span>}
                  </div>
                  {list.map((m) => (
                    <button key={m.user_id} onClick={() => openProfile(m.user_id)} className="ml-4 flex w-[calc(100%-1rem)] items-center gap-2 rounded-lg px-1.5 py-0.5 text-left hover:bg-white/5">
                      <UserAvatar user={users.get(m.user_id)} size={20} />
                      <span className="flex-1 truncate text-xs text-slate-200">{users.get(m.user_id)?.display_name ?? 'Пользователь'}</span>
                      <VoiceFlags m={m} />
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Участники — {server.members.length}</div>
            <div className="max-h-56 overflow-y-auto">
              {[...server.members]
                .sort((a, b) => Number(isOnline(b)) - Number(isOnline(a)))
                .map((id) => {
                  const u = users.get(id);
                  return (
                    <button key={id} onClick={() => openProfile(id)} className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-white/5">
                      <UserAvatar user={u} size={22} />
                      <span className="min-w-0 flex-1 truncate text-xs text-slate-200">{u?.display_name ?? 'Пользователь'}</span>
                      {u && (
                        <span className="max-w-[45%] truncate text-[11px]">
                          <UserState user={u} />
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ServersTab({ data, users }: { data: AdminOverview; users: Map<string, AdminUser> }) {
  const [q, setQ] = useState('');
  const list = data.servers.filter((s) => !q.trim() || s.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Panel
      title={`${list.length} ${plural(list.length, 'сервер', 'сервера', 'серверов')}`}
      right={<SearchBox value={q} onChange={setQ} placeholder="Название сервера" />}
    >
      {list.length === 0 && <Empty>Серверов не найдено</Empty>}
      <div className="space-y-1.5">
        {list.map((s) => (
          <ServerRow key={s.id} server={s} users={users} />
        ))}
      </div>
    </Panel>
  );
}

// ---------- панель ----------

export function AdminSection() {
  const { data, error, loading, reload } = useOverview();
  const [tab, setTab] = useState<Tab>('live');
  const online = usePresence((s) => s.online);
  const voice = usePresence((s) => s.voice);
  const activities = usePresence((s) => s.activities);
  useWatchAllVoice(data?.servers);

  const users = useMemo(() => new Map((data?.users ?? []).map((u) => [u.id, u])), [data]);
  const inVoice = useMemo(() => (data?.servers ?? []).reduce((n, s) => n + (voice[s.id]?.length ?? 0), 0), [data, voice]);

  if (!data) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-black/20 p-6 text-sm text-slate-400">
        {error ? (
          <>
            <ShieldAlert className="h-5 w-5 text-rose-300" />
            <span className="flex-1">Не удалось загрузить данные: {error}</span>
            <button className="btn-ghost py-1" onClick={() => void reload()}>
              Повторить
            </button>
          </>
        ) : (
          <>
            <Spinner /> Загрузка админ-панели…
          </>
        )}
      </div>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'live', label: 'Сейчас' },
    { id: 'users', label: `Пользователи · ${data.stats.users}` },
    { id: 'servers', label: `Серверы · ${data.stats.servers}` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Crown className="h-4 w-4 text-amber-300" />
          Видно только вам. Обновлено {new Date(data.generated_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
          {error && <span className="text-rose-300">· ошибка обновления</span>}
        </div>
        <button className="btn-ghost py-1" onClick={() => void reload()} disabled={loading}>
          {loading ? <Spinner /> : <RefreshCw className="h-4 w-4" />} Обновить
        </button>
      </div>

      <div className="grid grid-cols-5 gap-3">
        <StatTile icon={<Users className="h-4 w-4 text-violet-200" />} tone="bg-violet-500/20" label="Пользователи" value={data.stats.users} hint={`+${data.stats.users_today} за сутки · +${data.stats.users_week} за неделю`} />
        <StatTile icon={<span className="h-2 w-2 rounded-full bg-emerald-400" />} tone="bg-emerald-500/15" label="В сети" value={Object.keys(online).length} hint="Невидимки не учитываются" />
        <StatTile icon={<Volume2 className="h-4 w-4 text-sky-200" />} tone="bg-sky-500/20" label="В голосе" value={inVoice} />
        <StatTile icon={<Server className="h-4 w-4 text-amber-200" />} tone="bg-amber-500/20" label="Серверы" value={data.stats.servers} />
        <StatTile icon={<MessageSquare className="h-4 w-4 text-pink-200" />} tone="bg-pink-500/20" label="Сообщений за сутки" value={data.stats.messages_today} hint={`Играют: ${Object.keys(activities).length}`} />
      </div>

      <div className="flex gap-1 rounded-xl bg-black/25 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 rounded-lg px-3 py-1.5 text-sm transition ${tab === t.id ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'live' && <LiveTab data={data} users={users} />}
      {tab === 'users' && <UsersTab data={data} />}
      {tab === 'servers' && <ServersTab data={data} users={users} />}
    </div>
  );
}
