import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from './load-engine.mjs'; // loads the libraries the search relies on

const { findMatches, MATCH_LIMIT } = await import('../../js/tree-search.js');
const { readJson } = engine;

const read = (text) => readJson(text).data;
const ORDER = read(`{
  "order": {
    "id": "ORD-20419",
    "customer": { "name": "Mara", "email": "mara@example.com" },
    "items": [ { "sku": "KB-7720", "qty": 1 }, { "sku": "CB-0031", "qty": 2 } ],
    "giftWrap": false,
    "notes": null,
    "total": 129.0
  }
}`);

test('finds keys and values, ignoring case, and keeps the branches that lead to them', () => {
  const { shownKeys, matchCount } = findMatches(ORDER, 'SKU');
  assert.equal(matchCount, 2);
  assert.deepEqual(shownKeys.get(ORDER), ['order']);
  assert.deepEqual(shownKeys.get(ORDER.order), ['items']);
  assert.deepEqual(shownKeys.get(ORDER.order.items), ['0', '1']);
  assert.deepEqual(shownKeys.get(ORDER.order.items[0]), ['sku']);
  assert.equal(shownKeys.has(ORDER.order.customer), false); // nothing in it matches
});

test('values are searched as they read: string text, numbers as written, true, false, null', () => {
  assert.deepEqual(findMatches(ORDER, 'example.com').shownKeys.get(ORDER.order.customer), ['email']);
  assert.deepEqual(findMatches(ORDER, '129.0').shownKeys.get(ORDER.order), ['total']);
  assert.deepEqual(findMatches(ORDER, 'false').shownKeys.get(ORDER.order), ['giftWrap']);
  assert.deepEqual(findMatches(ORDER, 'null').shownKeys.get(ORDER.order), ['notes']);
  assert.equal(findMatches(ORDER, '"KB').matchCount, 0); // the quotes are only how a string is shown
});

test('a matching object shows all its contents; array positions are not searched', () => {
  const { shownKeys, matchCount } = findMatches(ORDER, 'customer');
  assert.equal(matchCount, 1);
  assert.deepEqual(shownKeys.get(ORDER.order), ['customer']);
  assert.equal(shownKeys.has(ORDER.order.customer), false); // no entry: all of it shows when opened
  assert.equal(findMatches(read('[["a"], ["b"]]'), '1').matchCount, 0);
});

test('blank search text finds nothing; a single value can match too', () => {
  assert.equal(findMatches(ORDER, '   ').matchCount, 0);
  assert.equal(findMatches(read('"just text"'), 'TEXT').matchCount, 1);
});

test('stops at the limit, so a huge file stays quick to draw', () => {
  const many = Array.from({ length: MATCH_LIMIT + 500 }, (_, index) => ({ id: index }));
  const { matchCount, isLimited } = findMatches(many, 'id');
  assert.equal(matchCount, MATCH_LIMIT);
  assert.equal(isLimited, true);
});
