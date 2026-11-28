// Опрос списка процессов Windows раз в POLL_MS и уведомление renderer, когда игра запускается или закрывается.
import { execFile } from 'node:child_process';
import type { GameActivity } from './shared';
import { detectGame, isMinecraftTitle, JAVA_PROCESSES, parseTasklistCsv, parseTasklistTitles } from './games';

const POLL_MS = 15_000;
const FIRST_POLL_MS = 3_000;

let current: GameActivity | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;

function tasklist(args: string[]): Promise<string> {
  return new Promise((resolve) => {
    execFile('tasklist', args, { windowsHide: true, timeout: 10_000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) =>
      resolve(err ? '' : String(stdout)),
    );
  });
}

async function scan(): Promise<string | null> {
  const names = parseTasklistCsv(await tasklist(['/fo', 'csv', '/nh']));
  if (names.length === 0) return current?.name ?? null; // tasklist не ответил — не сбрасываем статус
  const game = detectGame(names, current?.name ?? null);
  if (game) return game;
  // Minecraft на Java — только если запущена Java: заголовки окон запрашиваются лишь у её процессов
  for (const exe of new Set(names.map((n) => n.toLowerCase()).filter((n) => JAVA_PROCESSES.has(n)))) {
    const titles = parseTasklistTitles(await tasklist(['/v', '/fo', 'csv', '/nh', '/fi', `IMAGENAME eq ${exe}`]));
    if (titles.some(isMinecraftTitle)) return 'Minecraft';
  }
  return null;
}

export function getActivity(): GameActivity | null {
  return current;
}

export function startActivityWatch(onChange: (a: GameActivity | null) => void): void {
  if (process.platform !== 'win32' || timer) return;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const name = await scan();
      if ((name ?? null) !== (current?.name ?? null)) {
        current = name ? { name, since: Date.now() } : null;
        onChange(current);
      }
    } catch {
      /* следующий опрос */
    } finally {
      running = false;
      timer = setTimeout(() => void tick(), POLL_MS);
      timer.unref?.();
    }
  };
  timer = setTimeout(() => void tick(), FIRST_POLL_MS);
  timer.unref?.();
}

export function stopActivityWatch(): void {
  if (timer) clearTimeout(timer);
  timer = null;
}
