// Each try gets its own mix (2026-12-02): attemptSeed gives different words and layouts, and every game still
// builds from the sample list with any attempt key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, GAME_IDS, generateGame, attemptSeed, gameSeed } from '../engines/games/index.js';
import sample from '../engines/fixtures/sample-family-b1.js';

test('attempt seeds: same key, same puzzle; different keys, different mixes', () => {
  assert.equal(attemptSeed('abc', 2, 'k1'), `${gameSeed('abc', 2)}:k1`);
  const a = generateGame('hangman', sample, GAMES.hangman.defaults, attemptSeed('room', 0, 'k1'));
  const b = generateGame('hangman', sample, GAMES.hangman.defaults, attemptSeed('room', 0, 'k1'));
  assert.deepEqual(a, b);
  const words = new Set();
  for (let i = 0; i < 20; i += 1) {
    const p = generateGame('hangman', sample, GAMES.hangman.defaults, attemptSeed('room', 0, `k${i}`));
    words.add(p.rounds.map((r) => r.itemId).join());
  }
  assert.ok(words.size > 15, `only ${words.size} different mixes out of 20`);
});

test('every game builds with any attempt key', () => {
  for (const type of GAME_IDS) {
    let fails = 0;
    for (let i = 0; i < 200; i += 1) if (!generateGame(type, sample, GAMES[type].defaults, attemptSeed('room', 0, `k${i}`)).ok) fails += 1;
    assert.equal(fails, 0, `${type}: ${fails} of 200 mixes failed`);
  }
});
