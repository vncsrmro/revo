import { detectGame, gameCatalog } from '@sharkord/shared';
import { expect, test } from 'bun:test';
test('Steam takes priority, otherwise exact executable names only', () => {
  expect(detectGame(730, [{ name: 'GTAIV.exe' }])).toBe('CS2');
  expect(detectGame(0, [{ name: 'GTAIV.EXE' }])).toBe('GTA IV');
  expect(
    detectGame(123456789, [{ name: 'test-cs2.exe' }, { name: 'Discord.exe' }])
  ).toBeNull();
  expect(detectGame(0, [])).toBeNull();
  expect(new Set(gameCatalog.map((g) => g.name)).size).toBe(gameCatalog.length);
});
