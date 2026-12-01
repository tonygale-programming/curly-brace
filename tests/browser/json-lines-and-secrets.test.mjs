// JSON Lines (one record per line, as in logs) and the note when the field holds a secret.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startSiteServer, launchChrome, openSite, waitForCheck, fieldText, typeIntoField,
} from './helpers.mjs';

let server;
let browser;
let site;

before(async () => {
  server = await startSiteServer();
  browser = await launchChrome();
});
after(async () => {
  await browser?.close();
  await server?.close();
});
beforeEach(async () => {
  await site?.context.close();
  site = await openSite(browser, server.url);
});

const LOG = '{"level":"info","msg":"started"}\n{"level":"error","msg":"timeout","ms":30000}';
const statsText = (page) => page.textContent('#stats');

test('JSON Lines are valid: Format indents each record, Minify puts each back on one line', async () => {
  const { page, consoleErrors } = site;
  await typeIntoField(page, LOG);
  await waitForCheck(page);
  assert.equal(await page.textContent('#status-label'), 'Valid JSON Lines');
  assert.match(await statsText(page), /2 records/);
  assert.match(await statsText(page), /7 values/);
  assert.match(await statsText(page), /Depth 2/);
  // One string can't hold several values, so Stringify is off
  assert.equal(await page.isDisabled('#stringify-button'), true);

  await page.click('#format-button');
  await waitForCheck(page);
  assert.equal(await fieldText(page),
    '{\n  "level": "info",\n  "msg": "started"\n}\n\n{\n  "level": "error",\n  "msg": "timeout",\n  "ms": 30000\n}');
  assert.equal(await page.textContent('#status-label'), 'Valid JSON Lines');

  await page.click('#minify-button');
  await waitForCheck(page);
  assert.equal(await fieldText(page), LOG);
  assert.deepEqual(consoleErrors, []);
});

test('JSON Lines: Sort keys sorts each record, and the tree lists the records', async () => {
  const { page } = site;
  await typeIntoField(page, '{"b":1,"a":2}\n{"d":3,"c":4}');
  await page.click('#sort-keys-button');
  await waitForCheck(page);
  assert.equal(await fieldText(page), '{\n  "a": 2,\n  "b": 1\n}\n\n{\n  "c": 4,\n  "d": 3\n}');
  await page.click('#sort-keys-button'); // off again, for the other tests

  await page.click('#tree-tab');
  assert.match(await page.textContent('#tree-root'), /2 items/);
  await page.locator('#tree-root .tree-key', { hasText: '1' }).first().click();
  assert.equal(await page.textContent('#selected-path'), '$[1]');
});

test('a broken record shows where it is, and Repair fixes only that record', async () => {
  const { page } = site;
  await typeIntoField(page, '{"a":1}\n{"a":2,}\n{"a":3}');
  await waitForCheck(page);
  assert.equal(await page.textContent('#status-label'), 'Invalid JSON Lines');
  assert.match(await page.textContent('#error-title'), /^Line 2, column \d+$/);

  await page.click('#error-repair-button');
  await waitForCheck(page);
  assert.equal(await fieldText(page), '{"a":1}\n{"a":2}\n{"a":3}');
  assert.equal(await page.textContent('#status-label'), 'Valid JSON Lines');
});

test('pasting JSON Lines into the empty field formats each record', async () => {
  const { page } = site;
  await page.click('#clear-button');
  await page.focus('#json-input');
  await page.evaluate((text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    const input = document.getElementById('json-input');
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
    input.value = text; // the browser would insert it after the event
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, LOG);
  await waitForCheck(page);
  assert.match(await fieldText(page), /^\{\n {2}"level": "info",[\s\S]*\}\n\n\{\n/);
});

test('a secret in the field gets a calm note, which goes when the secret does', async () => {
  const { page } = site;
  assert.equal(await page.isVisible('#secret-note'), false); // the sample holds none
  await typeIntoField(page, '{"aws": "AKIAIOSFODNN7EXAMPLE", "jwt": "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJl"}');
  await waitForCheck(page);
  assert.equal(await page.isVisible('#secret-note'), true);
  assert.equal(await page.textContent('#secret-note-text'), 'Contains an AWS access key and a JWT. It stays on this device.');

  // Also while the JSON is invalid
  await typeIntoField(page, '{"key": "AKIAIOSFODNN7EXAMPLE",}');
  await waitForCheck(page);
  assert.equal(await page.textContent('#secret-note-text'), 'Contains an AWS access key. It stays on this device.');

  await typeIntoField(page, '{"key": "nothing secret"}');
  await waitForCheck(page);
  assert.equal(await page.isVisible('#secret-note'), false);
});
