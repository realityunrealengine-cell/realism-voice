import { useEffect, useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import { useActivity } from '@/stores/presence';
import { activityDuration } from '@/lib/onlineStatus';

/** Короткая строка «Играет в CS2» под ником (список участников, друзья) */
export function ActivityLine({ userId, className = '' }: { userId: string; className?: string }) {
  const a = useActivity(userId);
  if (!a) return null;
  return (
    <div className={`flex min-w-0 items-center gap-1 text-xs text-emerald-300/90 ${className}`} title={`Играет в ${a.name}`}>
      <Gamepad2 className="h-3 w-3 shrink-0" />
      <span className="truncate">
        Играет в <span className="font-semibold">{a.name}</span>
      </span>
    </div>
  );
}

/** Карточка в профиле: игра и сколько она уже идёт */
export function ActivityCard({ userId }: { userId: string }) {
  const a = useActivity(userId);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!a) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [a]);
  if (!a) return null;
  return (
    <div className="mt-3 rounded-xl border border-emerald-400/15 bg-emerald-500/[0.07] p-3">
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">Играет</div>
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400/30 to-sky-500/30">
          <Gamepad2 className="h-6 w-6 text-emerald-200" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-white">{a.name}</div>
          <div className="text-xs text-slate-400">{activityDuration(a.since, now)}</div>
        </div>
      </div>
    </div>
  );
}
