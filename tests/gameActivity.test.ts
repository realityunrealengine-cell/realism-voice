import { describe, expect, it } from 'vitest';
import { detectGame, isMinecraftTitle, parseTasklistCsv, parseTasklistTitles } from '../electron/games';
import { activityDuration, parseActivity, reduceActivities } from '../src/lib/onlineStatus';
import { SupervisedChannel, type RtChannel, type RtClient } from '../src/lib/presenceChannel';

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';

describe('определение игры по процессам', () => {
  const csv = [
    '"System Idle Process","0","Services","0","8 K"',
    '"explorer.exe","4321","Console","1","120 512 K"',
    '"cs2.exe","9876","Console","1","3 145 728 K"',
    '"Realism Voice.exe","1111","Console","1","200 000 K"',
  ].join('\r\n');

  it('читает имена процессов из tasklist', () => {
    expect(parseTasklistCsv(csv)).toEqual(['System Idle Process', 'explorer.exe', 'cs2.exe', 'Realism Voice.exe']);
  });

  it('находит CS2 без учёта регистра', () => {
    expect(detectGame(['explorer.exe', 'CS2.EXE'])).toBe('Counter-Strike 2');
    expect(detectGame(parseTasklistCsv(csv))).toBe('Counter-Strike 2');
  });

  it('без игр — null', () => {
    expect(detectGame(['explorer.exe', 'chrome.exe', 'Realism Voice.exe'])).toBeNull();
  });

  it('пока текущая игра запущена, статус не прыгает на другую', () => {
    expect(detectGame(['dota2.exe', 'cs2.exe'], 'Counter-Strike 2')).toBe('Counter-Strike 2');
    expect(detectGame(['dota2.exe'], 'Counter-Strike 2')).toBe('Dota 2');
  });

  it('Minecraft на Java узнаётся по заголовку окна', () => {
    const v = '"javaw.exe","555","Console","1","900 000 K","Running","PC\\user","0:01:00","Minecraft 1.20.1"';
    expect(parseTasklistTitles(v)).toEqual(['Minecraft 1.20.1']);
    expect(isMinecraftTitle('Minecraft* 1.21 - Singleplayer')).toBe(true);
    expect(isMinecraftTitle('IntelliJ IDEA')).toBe(false);
  });
});

describe('«Играет в …» в presence', () => {
  it('берётся из самой свежей записи пользователя', () => {
    const state = {
      [U1]: [
        { user_id: U1, status: 'online', at: 10, activity: { name: 'Dota 2', since: 5 } },
        { user_id: U1, status: 'online', at: 20, activity: { name: 'Counter-Strike 2', since: 15 } },
      ],
      [U2]: [
        { user_id: U2, status: 'online', at: 30, activity: { name: 'VALORANT', since: 1 } },
        { user_id: U2, status: 'online', at: 40 }, // игру закрыли на более свежем устройстве
      ],
    };
    const r = reduceActivities(state);
    expect(r[U1]).toEqual({ name: 'Counter-Strike 2', since: 15 });
    expect(r[U2]).toBeUndefined();
  });

  it('чужие данные проверяются', () => {
    expect(parseActivity({ name: '   ' })).toBeNull();
    expect(parseActivity({ name: 42 })).toBeNull();
    expect(parseActivity({ name: 'x'.repeat(200), since: 1 })?.name).toHaveLength(64);
    expect(parseActivity({ name: 'CS2\u0000\u0007', since: 1 })?.name).toBe('CS2');
    const future = parseActivity({ name: 'CS2', since: Date.now() + 1e9 });
    expect(future!.since).toBeLessThanOrEqual(Date.now());
  });

  it('невидимки и записи без статуса не показываются', () => {
    expect(reduceActivities({ [U1]: [{ user_id: U1, status: 'invisible', at: 1, activity: { name: 'CS2', since: 1 } }] })).toEqual({});
  });

  it('длительность игры', () => {
    const now = 10_000_000;
    expect(activityDuration(now - 20_000, now)).toBe('только что');
    expect(activityDuration(now - 25 * 60_000, now)).toBe('25 мин');
    expect(activityDuration(now - 65 * 60_000, now)).toBe('1 ч 5 мин');
    expect(activityDuration(now - 120 * 60_000, now)).toBe('2 ч');
  });
});

describe('канал только для просмотра (админ-панель)', () => {
  it('не отправляет untrack, если ничего не отправлял', async () => {
    const calls: string[] = [];
    let cb: ((s: 'SUBSCRIBED') => void) | null = null;
    const ch: RtChannel = {
      on: () => ch,
      subscribe: (c) => {
        cb = c as (s: 'SUBSCRIBED') => void;
        return ch;
      },
      track: async () => {
        calls.push('track');
        return 'ok';
      },
      untrack: async () => {
        calls.push('untrack');
        return 'error'; // у владельца нет права записи в чужой голосовой канал
      },
      presenceState: () => ({}),
    };
    const client: RtClient = { channel: () => ch, removeChannel: async () => 'ok' };
    const s = new SupervisedChannel({ client, topic: 'voice:x', key: U1, session: 's', onSync: () => undefined });
    s.setPayload(null);
    s.start();
    cb!('SUBSCRIBED');
    await Promise.resolve();
    s.check();
    await s.stop();
    expect(calls).toEqual([]);
  });
});
