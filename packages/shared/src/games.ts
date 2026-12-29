type TGame = { name: string; steam: number; files: string[] };
export const gameCatalog: TGame[] = [
  { name: 'CS2', steam: 730, files: ['cs2.exe'] },
  { name: 'GTA IV', steam: 12210, files: ['gtaiv.exe'] },
  { name: 'GTA V', steam: 271590, files: ['gta5.exe', 'fivem_gtaprocess.exe'] },
  { name: 'GTA V Enhanced', steam: 3240220, files: ['gta5_enhanced.exe'] },
  { name: 'Dota 2', steam: 570, files: ['dota2.exe'] },
  { name: 'PUBG', steam: 578080, files: ['tslgame.exe'] },
  {
    name: 'Apex Legends',
    steam: 1172470,
    files: ['r5apex.exe', 'r5apex_dx12.exe']
  },
  { name: 'Rust', steam: 252490, files: ['rustclient.exe'] },
  { name: 'Red Dead Redemption 2', steam: 1174180, files: ['rdr2.exe'] },
  { name: 'Elden Ring', steam: 1245620, files: ['eldenring.exe'] },
  { name: 'Left 4 Dead 2', steam: 550, files: ['left4dead2.exe'] },
  { name: 'Euro Truck Simulator 2', steam: 227300, files: ['eurotrucks2.exe'] },
  {
    name: 'Marvel Rivals',
    steam: 2767030,
    files: ['marvel-win64-shipping.exe']
  },
  { name: 'Rocket League', steam: 252950, files: ['rocketleague.exe'] },
  {
    name: 'Rainbow Six Siege',
    steam: 359550,
    files: ['rainbowsix.exe', 'rainbowsix_dx11.exe']
  },
  { name: 'VALORANT', steam: 0, files: ['valorant-win64-shipping.exe'] },
  { name: 'Fortnite', steam: 0, files: ['fortniteclient-win64-shipping.exe'] },
  { name: 'Roblox', steam: 0, files: ['robloxplayerbeta.exe'] },
  { name: 'League of Legends', steam: 0, files: ['league of legends.exe'] }
];
export const detectGame = (steam: number, windows: { name: string }[]) => {
  const files = new Set(windows.map((w) => w.name.toLowerCase()));
  return (
    (
      (steam > 0 && gameCatalog.find((g) => g.steam === steam)) ||
      gameCatalog.find((g) => g.files.some((file) => files.has(file)))
    )?.name ?? null
  );
};
