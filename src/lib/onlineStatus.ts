import type { PresenceStatus } from './types';
import { isUserId } from './voiceRoster';

export type OnlineStatus = Exclude<PresenceStatus, 'invisible'>;

const VISIBLE: ReadonlySet<string> = new Set(['online', 'idle', 'dnd']);

/**
 * Онлайн-статусы из presence:global. У пользователя может быть несколько устройств
 * (несколько записей под одним ключом) — берётся самая свежая запись.
 * Невидимки не публикуют присутствие вовсе, поэтому их здесь нет; запись со статусом
 * «invisible» (например, от старой версии приложения) тоже игнорируется.
 */
export function reduceOnline(state: Record<string, Record<string, unknown>[] | undefined>): Record<string, OnlineStatus> {
  const best = new Map<string, { status: OnlineStatus; at: number }>();
  for (const metas of Object.values(state)) {
    for (const m of metas ?? []) {
      if (!m || !isUserId(m.user_id) || typeof m.status !== 'string' || !VISIBLE.has(m.status)) continue;
      const at = typeof m.at === 'number' ? m.at : 0;
      const prev = best.get(m.user_id);
      if (!prev || at >= prev.at) best.set(m.user_id, { status: m.status as OnlineStatus, at });
    }
  }
  const out: Record<string, OnlineStatus> = {};
  for (const [id, v] of best) out[id] = v.status;
  return out;
}

/** «Играет в …»: игра, которую пользователь сейчас запустил (передаётся в presence:global) */
export interface Activity {
  name: string;
  since: number;
}

/** Проверка чужих данных: название — короткая строка, время — число в разумных пределах */
export function parseActivity(v: unknown): Activity | null {
  if (!v || typeof v !== 'object') return null;
  const { name, since } = v as Record<string, unknown>;
  if (typeof name !== 'string') return null;
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 64);
  if (!clean) return null;
  const s = typeof since === 'number' && Number.isFinite(since) && since > 0 ? Math.min(since, Date.now()) : Date.now();
  return { name: clean, since: s };
}

/**
 * Игры пользователей из presence:global. Как и статус, берётся самая свежая запись пользователя:
 * если на одном устройстве игра закрыта, а запись другого устройства старее — игры нет.
 */
export function reduceActivities(state: Record<string, Record<string, unknown>[] | undefined>): Record<string, Activity> {
  const best = new Map<string, { activity: Activity | null; at: number }>();
  for (const metas of Object.values(state)) {
    for (const m of metas ?? []) {
      if (!m || !isUserId(m.user_id) || typeof m.status !== 'string' || !VISIBLE.has(m.status)) continue;
      const at = typeof m.at === 'number' ? m.at : 0;
      const prev = best.get(m.user_id);
      if (!prev || at >= prev.at) best.set(m.user_id, { activity: parseActivity(m.activity), at });
    }
  }
  const out: Record<string, Activity> = {};
  for (const [id, v] of best) if (v.activity) out[id] = v.activity;
  return out;
}

/** «25 мин», «1 ч 5 мин» — сколько идёт игра */
export function activityDuration(since: number, now = Date.now()): string {
  const min = Math.max(0, Math.floor((now - since) / 60_000));
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} ч ${m} мин` : `${h} ч`;
}
