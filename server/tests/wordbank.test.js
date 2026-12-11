import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, DIFFICULTIES, WORD_BANK, pickWord } from '../wordbank.js';

test('every category except Random has at least 12 words with all three hint levels', () => {
  assert.deepEqual(CATEGORIES, ['Movies', 'Actors', 'Cities', 'Food', 'Animals', 'Sports', 'Brands', 'Random']);
  for (const [cat, entries] of Object.entries(WORD_BANK)) {
    assert.ok(entries.length >= 12, `${cat} has ${entries.length}`);
    for (const e of entries) for (const d of DIFFICULTIES) assert.ok(e.hints[d]?.length > 5, `${cat}/${e.word}/${d}`);
  }
});

test('no hint contains its own word, and words are unique within a category', () => {
  for (const [cat, entries] of Object.entries(WORD_BANK)) {
    assert.equal(new Set(entries.map((e) => e.word)).size, entries.length, `${cat} has duplicates`);
    for (const e of entries) {
      for (const d of DIFFICULTIES) {
        assert.ok(!e.hints[d].toLowerCase().includes(e.word.toLowerCase()), `${e.word} leaks in ${d}: ${e.hints[d]}`);
      }
    }
  }
});

test('pickWord respects category, difficulty and Random', () => {
  for (const cat of CATEGORIES) {
    for (const diff of DIFFICULTIES) {
      const p = pickWord(cat, diff);
      assert.ok(p.word && p.hint);
      if (cat !== 'Random') assert.equal(p.category, cat);
    }
  }
  const seen = new Set(Array.from({ length: 300 }, () => pickWord('Random', 'Easy').category));
  assert.ok(seen.size >= 6, 'Random should draw from many categories');
});
