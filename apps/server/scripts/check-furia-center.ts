import { loadFuriaFeed } from '../src/helpers/furia-center';

const token = process.env.REVO_PANDASCORE_TOKEN?.trim();
const team = Number(process.env.REVO_PANDASCORE_TEAM);
if (!token || !Number.isSafeInteger(team) || team <= 0) {
  console.error(
    'Set REVO_PANDASCORE_TOKEN and REVO_PANDASCORE_TEAM on the server.'
  );
  process.exitCode = 1;
} else {
  try {
    const feed = await loadFuriaFeed(
      token,
      team,
      process.env.REVO_PANDASCORE_MAPS === '1'
    );
    const current = feed.live ?? feed.recent;
    console.log(
      JSON.stringify({
        live: !!feed.live,
        opponent: current?.opponent,
        score: current?.score,
        maps: current?.maps,
        hasStream: !!feed.live?.url,
        upcoming: feed.next.length,
        next: feed.next[0]?.event
      })
    );
    if (!current && !feed.next.length) {
      console.error('No matches returned. Verify the CS team ID and API plan.');
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(
      error instanceof Error && /^PandaScore HTTP [0-9]{3}$/.test(error.message)
        ? error.message
        : 'Unable to load PandaScore data.'
    );
    process.exitCode = 1;
  }
}
