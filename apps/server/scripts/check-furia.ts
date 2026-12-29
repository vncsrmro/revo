import { fetchFuriaMatch, scheduleError } from '../src/helpers/furia-match';

try {
  const match = await fetchFuriaMatch();
  if (match) {
    console.log(
      'OK MATCH',
      new Date(match.start).toISOString(),
      match.opponent || 'TBD',
      'https://www.hltv.org' + match.path
    );
  } else {
    console.log('OK EMPTY');
  }
} catch (error) {
  console.error('FAIL', scheduleError(error));
  process.exitCode = 1;
}
