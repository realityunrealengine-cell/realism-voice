// Определение запущенной игры по имени процесса — как статус «Играет в …» в Discord.
// Только чтение списка процессов Windows (tasklist), без доступа к памяти или файлам игр:
// античиты (VAC, FACEIT, Vanguard, EAC) такое не трогают.
// Модуль без зависимостей от Electron — чтобы его можно было проверить тестами.

/** Имя исполняемого файла в нижнем регистре → название игры */
export const KNOWN_GAMES: Record<string, string> = {
  'cs2.exe': 'Counter-Strike 2',
  'csgo.exe': 'Counter-Strike: Global Offensive',
  'dota2.exe': 'Dota 2',
  'deadlock.exe': 'Deadlock',
  'project8.exe': 'Deadlock',
  'valorant-win64-shipping.exe': 'VALORANT',
  'r5apex.exe': 'Apex Legends',
  'r5apex_dx12.exe': 'Apex Legends',
  'fortniteclient-win64-shipping.exe': 'Fortnite',
  'gta5.exe': 'Grand Theft Auto V',
  'gta5_enhanced.exe': 'Grand Theft Auto V',
  'gta_sa.exe': 'GTA: San Andreas',
  'rdr2.exe': 'Red Dead Redemption 2',
  'robloxplayerbeta.exe': 'Roblox',
  'minecraft.windows.exe': 'Minecraft',
  'league of legends.exe': 'League of Legends',
  'overwatch.exe': 'Overwatch 2',
  'tslgame.exe': 'PUBG: BATTLEGROUNDS',
  'rustclient.exe': 'Rust',
  'destiny2.exe': 'Destiny 2',
  'eldenring.exe': 'Elden Ring',
  'witcher3.exe': 'The Witcher 3',
  'cyberpunk2077.exe': 'Cyberpunk 2077',
  'rocketleague.exe': 'Rocket League',
  'deadbydaylight-win64-shipping.exe': 'Dead by Daylight',
  'escapefromtarkov.exe': 'Escape from Tarkov',
  'aces.exe': 'War Thunder',
  'worldoftanks.exe': 'World of Tanks',
  'worldofwarships64.exe': 'World of Warships',
  'wow.exe': 'World of Warcraft',
  'hearthstone.exe': 'Hearthstone',
  'diablo iv.exe': 'Diablo IV',
  'cod.exe': 'Call of Duty',
  'bf2042.exe': 'Battlefield 2042',
  'bf6.exe': 'Battlefield 6',
  'rainbowsix.exe': 'Rainbow Six Siege',
  'rainbowsix_be.exe': 'Rainbow Six Siege',
  'pathofexile_x64.exe': 'Path of Exile',
  'pathofexilesteam.exe': 'Path of Exile',
  'pathofexile_x64steam.exe': 'Path of Exile',
  'terraria.exe': 'Terraria',
  'stardew valley.exe': 'Stardew Valley',
  'among us.exe': 'Among Us',
  'phasmophobia.exe': 'Phasmophobia',
  'lethal company.exe': 'Lethal Company',
  'helldivers2.exe': 'Helldivers 2',
  'palworld-win64-shipping.exe': 'Palworld',
  'bg3.exe': "Baldur's Gate 3",
  'bg3_dx11.exe': "Baldur's Gate 3",
  'genshinimpact.exe': 'Genshin Impact',
  'starrail.exe': 'Honkai: Star Rail',
  'zenlesszonezero.exe': 'Zenless Zone Zero',
  'dayz_x64.exe': 'DayZ',
  'arma3_x64.exe': 'Arma 3',
  'squadgame.exe': 'Squad',
  'huntgame.exe': 'Hunt: Showdown',
  'marvel-win64-shipping.exe': 'Marvel Rivals',
  'discovery.exe': 'THE FINALS',
  'sonsoftheforest.exe': 'Sons of the Forest',
  'valheim.exe': 'Valheim',
  'factorio.exe': 'Factorio',
  'factorygame-win64-shipping.exe': 'Satisfactory',
  'factorygamesteam-win64-shipping.exe': 'Satisfactory',
  'cities2.exe': 'Cities: Skylines II',
  'eurotrucks2.exe': 'Euro Truck Simulator 2',
  'amtrucks.exe': 'American Truck Simulator',
  'fc25.exe': 'EA SPORTS FC 25',
  'fc26.exe': 'EA SPORTS FC 26',
  'osu!.exe': 'osu!',
  'crossout.exe': 'Crossout',
  'bannerlord.exe': 'Mount & Blade II: Bannerlord',
  'deltaforceclient-win64-shipping.exe': 'Delta Force',
  'stalker2-win64-shipping.exe': 'S.T.A.L.K.E.R. 2',
  'atomicheart-win64-shipping.exe': 'Atomic Heart',
  'repo.exe': 'R.E.P.O.',
  'peak.exe': 'PEAK',
  'schedule i.exe': 'Schedule I',
  'brawlhalla.exe': 'Brawlhalla',
  'left4dead2.exe': 'Left 4 Dead 2',
  'portal2.exe': 'Portal 2',
  'teardown.exe': 'Teardown',
  'sea of thieves.exe': 'Sea of Thieves',
  'sotgame.exe': 'Sea of Thieves',
  'forzahorizon5.exe': 'Forza Horizon 5',
  'nms.exe': "No Man's Sky",
  'subnautica.exe': 'Subnautica',
  'hoi4.exe': 'Hearts of Iron IV',
  'eu4.exe': 'Europa Universalis IV',
  'stellaris.exe': 'Stellaris',
  'civilizationvi.exe': 'Civilization VI',
  'cs.exe': 'Counter-Strike 1.6',
};

/** Процессы Java: Minecraft (в т.ч. через TLauncher) узнаётся по заголовку окна */
export const JAVA_PROCESSES = new Set(['javaw.exe', 'java.exe']);

/** Имена процессов из вывода `tasklist /fo csv /nh` (первый столбец CSV) */
export function parseTasklistCsv(out: string): string[] {
  const names: string[] = [];
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^"([^"]+)"/);
    if (m) names.push(m[1]);
  }
  return names;
}

/** Заголовки окон из вывода `tasklist /v /fo csv /nh` (последний столбец CSV) */
export function parseTasklistTitles(out: string): string[] {
  const titles: string[] = [];
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/"([^"]*)"\s*$/);
    if (m && line.startsWith('"')) titles.push(m[1]);
  }
  return titles;
}

/**
 * Какая игра запущена. Если игра, показанная раньше, всё ещё работает — остаётся она
 * (не прыгаем между двумя запущенными играми при каждом опросе).
 */
export function detectGame(processNames: string[], current: string | null = null): string | null {
  const found = new Set<string>();
  for (const p of processNames) {
    const name = KNOWN_GAMES[p.toLowerCase()];
    if (name) found.add(name);
  }
  if (current && found.has(current)) return current;
  for (const name of found) return name;
  return null;
}

/** Minecraft на Java: окно называется «Minecraft 1.20.1» / «Minecraft* 1.21 - Singleplayer» */
export function isMinecraftTitle(title: string): boolean {
  return /^minecraft\*?\s/i.test(title.trim());
}
