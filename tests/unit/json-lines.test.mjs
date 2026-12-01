import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from './load-engine.mjs'; // loads the libraries the JSON Lines module relies on

const { readJsonLines, writeJsonLines, repairJsonLines } = await import('../../js/json-lines.js');
const { stringifyJson, readJson } = engine;

const LOG = '{"level":"info","msg":"started"}\n{"level":"error","msg":"timeout","ms":30000}\n';

test('one record per line reads as JSON Lines', () => {
  const { records, error } = readJsonLines(LOG);
  assert.equal(error, null);
  assert.equal(records.length, 2);
  assert.equal(stringifyJson(records[1]), '{"level":"error","msg":"timeout","ms":30000}');
});

test('Windows line endings and blank lines between records are fine', () => {
  assert.equal(readJsonLines('{"a":1}\r\n\r\n{"a":2}\r\n').records.length, 2);
});

test('formatted records separated by blank lines read back as JSON Lines', () => {
  const { records } = readJsonLines(LOG);
  const formatted = writeJsonLines(records, 2);
  assert.equal(formatted, '{\n  "level": "info",\n  "msg": "started"\n}\n\n{\n  "level": "error",\n  "msg": "timeout",\n  "ms": 30000\n}');
  assert.deepEqual(readJsonLines(formatted).records.map((record) => stringifyJson(record)), records.map((record) => stringifyJson(record)));
});

test('minified, JSON Lines are one record per line', () => {
  const { records } = readJsonLines(writeJsonLines(readJsonLines(LOG).records, 4));
  assert.equal(writeJsonLines(records), LOG.trimEnd());
});

test('a broken record is reported where it is in the whole text', () => {
  const text = '{"a":1}\n{"a":2,}\n{"a":3}';
  const { records, error } = readJsonLines(text);
  assert.equal(records, null);
  // The trailing comma on line 2: the position points into that line, not the first
  assert.ok(error.position > text.indexOf('\n') && error.position < text.lastIndexOf('\n'), `position ${error.position}`);
  assert.ok(error.repairable);
});

test('text that is not JSON Lines is left to the normal check', () => {
  assert.equal(readJsonLines('{\n  "a": 1,\n}'), null); // one broken object over several lines
  assert.equal(readJsonLines('{"a": 1}'), null); // a single record
  assert.equal(readJsonLines('hello\nworld'), null);
  assert.equal(readJsonLines('"text"\n{"a":'), null); // the first record isn't an object or array
});

test('repair fixes broken records one by one and keeps the layout', () => {
  const text = "{\"a\":1}\n{'a':2,}\n{\"a\":3}";
  const repaired = repairJsonLines(text);
  assert.equal(repaired, '{"a":1}\n{"a":2}\n{"a":3}');
  assert.equal(readJsonLines(repaired).records.length, 3);
  // Without JSON Lines, repair works on the whole text as before
  assert.equal(readJson(repairJsonLines("{'a': 1}")).error, null);
});
