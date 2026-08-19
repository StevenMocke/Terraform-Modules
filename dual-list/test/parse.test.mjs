// node --test dual-list/test/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseItems } from '../js/parse.js';

const texts = (items) => items.map((item) => item.text);
const buckets = (items) => items.map((item) => item.bucket);

test('splits a run-on dictation into separate items', () => {
  const items = parseItems('call the plumber, and then book flights, and then pay the invoice', 'today');
  assert.deepEqual(texts(items), ['Call the plumber', 'Book flights', 'Pay the invoice']);
});

test('routes items by their time cue', () => {
  const items = parseItems('buy milk today; renew passport tomorrow; eventually clean the garage', 'today');
  assert.deepEqual(buckets(items), ['today', 'next', 'later']);
  assert.deepEqual(texts(items), ['Buy milk', 'Renew passport', 'Clean the garage']);
});

test('falls back to the chosen default list', () => {
  assert.deepEqual(buckets(parseItems('water the plants', 'later')), ['later']);
});

test('drops filler words and dictation framing', () => {
  assert.deepEqual(texts(parseItems('um, uh, I need to send the report', 'today')), ['Send the report']);
  assert.deepEqual(texts(parseItems('note to self: review the PR', 'today')), ['Review the PR']);
});

test('ignores a cue buried mid-sentence', () => {
  const items = parseItems('the later flight is cheaper so book that one', 'today');
  assert.deepEqual(buckets(items), ['today']);
  assert.equal(items[0].text, 'The later flight is cheaper so book that one');
});

test('returns nothing for silence or pure filler', () => {
  assert.deepEqual(parseItems('', 'today'), []);
  assert.deepEqual(parseItems('uh um', 'today'), []);
});

test('splits on sentence boundaries and semicolons', () => {
  assert.equal(parseItems('Draft the deck. Book the room; order lunch', 'today').length, 3);
});
