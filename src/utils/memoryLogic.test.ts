import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SAVED_MEMORIES,
  addMemoryNote,
  extractRememberDirective,
  formatMemoriesForSystemPrompt,
  isMemorySaved,
  removeMemoryNote,
  sanitizeIncomingMemories,
} from './memoryLogic';

test('addMemoryNote adds valid facts, prevents duplicates, and caps max count', () => {
  const first = addMemoryNote([], '  Mera naam Rahul hai  ', 'manual', '2026-11-27T10:00:00Z');
  assert.equal(first.added, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.notes.length, 1);
  assert.equal(first.notes[0].text, 'Mera naam Rahul hai');

  const dup = addMemoryNote(first.notes, 'mera naam rahul hai', 'chat');
  assert.equal(dup.added, false);
  assert.equal(dup.duplicate, true);
  assert.equal(dup.notes.length, 1);

  const empty = addMemoryNote(first.notes, '   ');
  assert.equal(empty.added, false);
  assert.ok(empty.error);

  let many = first.notes;
  for (let i = 0; i < MAX_SAVED_MEMORIES + 5; i++) {
    many = addMemoryNote(many, `Fact number ${i}`, 'manual').notes;
  }
  assert.equal(many.length, MAX_SAVED_MEMORIES);
});

test('removeMemoryNote and isMemorySaved manage saved memories accurately', () => {
  const res1 = addMemoryNote([], 'Blood group O positive');
  const res2 = addMemoryNote(res1.notes, 'Lives near Sitapur highway');
  assert.equal(isMemorySaved(res2.notes, 'blood group o positive'), true);
  assert.equal(isMemorySaved(res2.notes, 'Unknown fact'), false);

  const removed = removeMemoryNote(res2.notes, res1.note!.id);
  assert.equal(removed.length, 1);
  assert.equal(removed[0].text, 'Lives near Sitapur highway');
});

test('extractRememberDirective extracts English, Hinglish, and Hindi remember statements but ignores recall questions', () => {
  assert.deepEqual(extractRememberDirective('Remember that my name is Akarshit.'), {
    matched: true,
    fact: 'my name is Akarshit',
  });
  assert.deepEqual(extractRememberDirective('Yaad rakho ki mere ghar mein 2 senior citizens hain'), {
    matched: true,
    fact: 'mere ghar mein 2 senior citizens hain',
  });
  assert.deepEqual(extractRememberDirective('याद रखो मेरा ब्लड ग्रुप बी पॉजिटिव है'), {
    matched: true,
    fact: 'मेरा ब्लड ग्रुप बी पॉजिटिव है',
  });
  assert.deepEqual(extractRememberDirective('Kya tumhe yaad hai mera naam kya hai?'), {
    matched: false,
    fact: null,
  });
  assert.deepEqual(extractRememberDirective('Do you remember my blood group?'), {
    matched: false,
    fact: null,
  });
});

test('formatMemoriesForSystemPrompt and sanitizeIncomingMemories format clean unique context', () => {
  const sanitized = sanitizeIncomingMemories([
    '  Mera naam Rahul hai  ',
    'mera naam rahul hai',
    { text: 'Blood group B+' },
    '',
  ]);
  assert.deepEqual(sanitized, ['Mera naam Rahul hai', 'Blood group B+']);

  const block = formatMemoriesForSystemPrompt(sanitized);
  assert.match(block, /USER SAVED MEMORIES/i);
  assert.match(block, /1\. Mera naam Rahul hai/);
  assert.match(block, /2\. Blood group B\+/);
  assert.equal(formatMemoriesForSystemPrompt([]), '');
});
