// Search in the tree: only the branches that lead to a match, with the search text marked.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startSiteServer, launchChrome, openSite, waitForCheck, typeIntoField,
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

const SEARCH_PAUSE_MS = 300; // longer than the pause the search waits for after typing
const shownKeys = (page) => page.$$eval('#tree-root .tree-key', (keys) => keys
  .filter((key) => key.checkVisibility()).map((key) => key.textContent));
const marks = (page) => page.$$eval('#tree-root mark', (elements) => elements.map((element) => element.textContent));

async function search(page, text) {
  await page.fill('#tree-search-input', text);
  await page.waitForTimeout(SEARCH_PAUSE_MS);
}

test('search shows only the branches that lead to a match, marks it, and counts', async () => {
  const { page, consoleErrors } = site;
  await page.click('#tree-tab');
  assert.equal(await page.isVisible('#tree-search'), true);
  await search(page, 'SKU');
  assert.deepEqual(await shownKeys(page), ['$', '"order"', '"items"', '0', '"sku"', '1', '"sku"']);
  assert.deepEqual(await marks(page), ['sku', 'sku']);
  assert.equal(await page.textContent('#tree-search-count'), '2 matches');

  // A value matches too, and the path of a match copies as usual
  await search(page, 'mara@');
  assert.equal(await page.textContent('#tree-search-count'), '1 match');
  await page.click('.tree-key:text-is("\\"email\\"")');
  assert.equal(await page.textContent('#selected-path'), '$.order.customer.email');

  await search(page, 'nothing like this');
  assert.equal(await page.textContent('#tree-search-count'), 'No matches');
  assert.deepEqual(await shownKeys(page), ['$']);
  assert.deepEqual(consoleErrors, []);
});

test('Escape clears the search and brings the whole tree back; a second Escape leaves the box', async () => {
  const { page } = site;
  await page.click('#tree-tab');
  const wholeTree = await shownKeys(page);
  await search(page, 'sku');
  assert.equal(await page.isVisible('#tree-search-clear'), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.inputValue('#tree-search-input'), '');
  assert.deepEqual(await shownKeys(page), wholeTree);
  assert.equal(await page.textContent('#tree-search-count'), '');
  assert.equal(await page.isVisible('#tree-search-clear'), false);
  await page.keyboard.press('Escape');
  assert.notEqual(await page.evaluate(() => document.activeElement.id), 'tree-search-input');

  // The × button clears too
  await search(page, 'sku');
  await page.click('#tree-search-clear');
  assert.deepEqual(await shownKeys(page), wholeTree);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tree-search-input');
});

test('/ opens the tree and puts the cursor in the search box', async () => {
  const { page } = site;
  await page.click('#format-button'); // focus outside the field, so / is not typed into it
  await page.keyboard.press('/');
  assert.equal(await page.getAttribute('#tree-tab', 'aria-selected'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tree-search-input');
  await page.keyboard.type('qty');
  await page.waitForTimeout(SEARCH_PAUSE_MS);
  assert.equal(await page.textContent('#tree-search-count'), '2 matches');
});

test('the search stays when the JSON changes, and works on JSON Lines', async () => {
  const { page } = site;
  await page.click('#tree-tab');
  await search(page, 'error');
  await page.click('#text-tab');
  await typeIntoField(page, '{"level":"info","msg":"ok"}\n{"level":"error","msg":"timeout"}\n{"level":"error","msg":"refused"}');
  await waitForCheck(page);
  await page.click('#tree-tab');
  assert.equal(await page.inputValue('#tree-search-input'), 'error');
  assert.equal(await page.textContent('#tree-search-count'), '2 matches');
  assert.deepEqual(await shownKeys(page), ['$', '1', '"level"', '2', '"level"']);
});
