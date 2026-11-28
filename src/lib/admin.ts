// Админ-панель владельца Realism Voice: данные приходят из функции базы admin_overview(),
// которая проверяет на сервере, что её вызывает владелец (значок owner). Клиентская проверка
// isPlatformOwner() только прячет пункт меню — доступ к данным она не даёт.
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

export interface AdminUser {
  id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  badge: 'owner' | 'tester' | 'legend' | null;
  created_at: string;
  last_seen_at: string | null;
  servers: number;
}

export interface AdminServer {
  id: string;
  name: string;
  icon_path: string | null;
  owner_id: string;
  created_at: string;
  members: string[];
  text_channels: number;
  voice_channels: { id: string; name: string }[];
}

export interface AdminOverview {
  generated_at: string;
  stats: { users: number; users_today: number; users_week: number; servers: number; messages_today: number };
  users: AdminUser[];
  servers: AdminServer[];
}

export function isPlatformOwner(profile: Pick<Profile, 'badge'> | null | undefined): boolean {
  return profile?.badge === 'owner';
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const { data, error } = await supabase.rpc('admin_overview');
  if (error) throw error;
  const d = (data ?? {}) as Partial<AdminOverview>;
  return {
    generated_at: d.generated_at ?? new Date().toISOString(),
    stats: { users: 0, users_today: 0, users_week: 0, servers: 0, messages_today: 0, ...(d.stats ?? {}) },
    users: Array.isArray(d.users) ? d.users : [],
    servers: Array.isArray(d.servers) ? d.servers : [],
  };
}
