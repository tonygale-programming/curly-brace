// Pasting or opening JSON does what was pressed last of Format and Minify, also on the next visit.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startSiteServer, launchChrome, openSite, waitForCheck, fieldText,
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

const JSON_TEXT = '{ "id": 7,\n  "tags": ["a", "b"] }';
const MINIFIED = '{"id":7,"tags":["a","b"]}';
const FORMATTED = '{\n  "id": 7,\n  "tags": [\n    "a",\n    "b"\n  ]\n}';

/** Pastes into the empty field the way a browser does: the paste event, then the text arrives. */
async function pasteIntoEmptyField(page, text) {
  await page.click('#clear-button');
  await page.focus('#json-input');
  await page.evaluate((pastedText) => {
    const data = new DataTransfer();
    data.setData('text/plain', pastedText);
    const input = document.getElementById('json-input');
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
    input.value = pastedText;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, text);
  await waitForCheck(page);
}

async function openFileNamed(page, name, text) {
  await page.setInputFiles('#file-input', { name, mimeType: 'application/json', buffer: Buffer.from(text) });
  await page.waitForFunction((fileName) => document.getElementById('toast').textContent === `Opened ${fileName}`, name);
  await waitForCheck(page);
}

test('at first, pasting and opening JSON formats it', async () => {
  const { page } = site;
  await pasteIntoEmptyField(page, JSON_TEXT);
  assert.equal(await fieldText(page), FORMATTED);
  await openFileNamed(page, 'first.json', JSON_TEXT);
  assert.equal(await fieldText(page), FORMATTED);
});

test('after Minify, pasting and opening JSON minifies it, also after a reload; Format turns it back', async () => {
  const { page, consoleErrors } = site;
  await page.click('#minify-button');
  await pasteIntoEmptyField(page, JSON_TEXT);
  assert.equal(await fieldText(page), MINIFIED);

  await page.reload();
  await page.waitForSelector('#status-chip');
  await openFileNamed(page, 'log.json', JSON_TEXT);
  assert.equal(await fieldText(page), MINIFIED);
  assert.equal(await page.evaluate(() => localStorage.getItem('curly-brace:output')), 'minify');

  // The shortcut counts as pressing the button
  await page.keyboard.press('Shift+Alt+KeyF');
  await pasteIntoEmptyField(page, JSON_TEXT);
  assert.equal(await fieldText(page), FORMATTED);
  assert.deepEqual(consoleErrors, []);
});

test('Stringify and Indent leave the remembered choice alone', async () => {
  const { page } = site;
  await page.click('#minify-button');
  await page.click('#stringify-button');
  await page.click('#indent-button');
  await page.click('#indent-menu [data-value="4"]');
  await pasteIntoEmptyField(page, JSON_TEXT);
  assert.equal(await fieldText(page), MINIFIED);
});
