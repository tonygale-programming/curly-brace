// Keyboard navigation: arrow keys in the tree, and between Text · Tree.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startSiteServer, launchChrome, openSite } from './helpers.mjs';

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

const focusedKey = (page) => page.evaluate(() => document.activeElement.textContent);
const selectedPath = (page) => page.textContent('#selected-path');
const tabStops = (page) => page.$$eval('#tree-root [tabindex="0"]', (elements) => elements.map((element) => element.textContent));

async function press(page, ...keys) {
  for (const key of keys) await page.keyboard.press(key);
}

test('the arrow keys move through the tree, open and close branches, and select as they go', async () => {
  const { page, consoleErrors } = site;
  await page.click('#tree-tab');
  await page.focus('#tree-root .tree-key');
  assert.equal(await focusedKey(page), '$');

  await press(page, 'ArrowDown');
  assert.equal(await focusedKey(page), '"order"');
  assert.equal(await selectedPath(page), '$.order');

  // "customer" starts closed: → opens it, → again goes into it
  await press(page, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown');
  assert.equal(await focusedKey(page), '"customer"');
  assert.equal(await page.getAttribute('[data-path="$.order.customer"] .tree-key', 'aria-expanded'), 'false');
  await press(page, 'ArrowRight');
  assert.equal(await focusedKey(page), '"customer"');
  assert.equal(await page.getAttribute('[data-path="$.order.customer"] .tree-key', 'aria-expanded'), 'true');
  await press(page, 'ArrowRight');
  assert.equal(await selectedPath(page), '$.order.customer.name');

  // ↓ past the end of a branch goes on to the next key after it; ↑ comes back into it
  await press(page, 'ArrowDown', 'ArrowDown', 'ArrowDown');
  assert.equal(await selectedPath(page), '$.order.items');
  await press(page, 'ArrowUp');
  assert.equal(await selectedPath(page), '$.order.customer.loyaltyTier');

  // ← on a key goes up to its branch, then closes it
  await press(page, 'ArrowLeft');
  assert.equal(await selectedPath(page), '$.order.customer');
  await press(page, 'ArrowLeft');
  assert.equal(await page.getAttribute('[data-path="$.order.customer"] .tree-key', 'aria-expanded'), 'false');
  await press(page, 'ArrowUp');
  assert.equal(await selectedPath(page), '$.order.status');

  await press(page, 'End');
  assert.equal(await selectedPath(page), '$.order.notes');
  await press(page, 'Home');
  assert.equal(await selectedPath(page), '$');

  // Enter opens and closes too
  await press(page, 'ArrowDown', 'Enter');
  assert.equal(await page.getAttribute('[data-path="$.order"] .tree-key', 'aria-expanded'), 'false');
  await press(page, 'Enter');
  assert.equal(await page.getAttribute('[data-path="$.order"] .tree-key', 'aria-expanded'), 'true');
  assert.deepEqual(consoleErrors, []);
});

test('the tree is one Tab stop, and Tab comes back to the key last moved to', async () => {
  const { page } = site;
  await page.click('#tree-tab');
  assert.deepEqual(await tabStops(page), ['$']);
  await page.focus('#tree-root .tree-key');
  await press(page, 'ArrowDown', 'ArrowDown');
  assert.deepEqual(await tabStops(page), ['"id"']);

  await press(page, 'Tab');
  assert.equal(await page.evaluate(() => document.activeElement.matches('#tree-root *')), false);
  await press(page, 'Shift+Tab');
  assert.equal(await focusedKey(page), '"id"');
});

test('closing a branch with the mouse moves the Tab stop from inside it to the branch', async () => {
  const { page } = site;
  await page.click('#tree-tab');
  await page.focus('#tree-root .tree-key');
  await press(page, 'ArrowDown', 'ArrowDown');
  assert.equal(await focusedKey(page), '"id"');
  await page.click('[data-path="$.order"] .child-count');
  await page.waitForFunction(() => document.querySelector('#tree-root [tabindex="0"]').textContent === '"order"');
  // The click focused the row; the arrow keys go on from it
  await press(page, 'ArrowUp');
  assert.equal(await focusedKey(page), '$');
});

test('↓ in the search box goes to the first match', async () => {
  const { page } = site;
  await page.click('#tree-tab');
  await page.fill('#tree-search-input', 'DHL');
  await press(page, 'ArrowDown'); // right away, without waiting for the pause after typing
  assert.equal(await selectedPath(page), '$.order.shipping.carrier');
  assert.equal(await page.textContent('#tree-search-count'), '1 match');
});

test('← and → switch between Text and Tree; only the shown one is a Tab stop', async () => {
  const { page } = site;
  await page.focus('#text-tab');
  await press(page, 'ArrowRight');
  assert.equal(await page.getAttribute('#tree-tab', 'aria-selected'), 'true');
  assert.equal(await page.isVisible('#tree-view'), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tree-tab');
  assert.equal(await page.getAttribute('#text-tab', 'tabindex'), '-1');
  await press(page, 'ArrowLeft');
  assert.equal(await page.getAttribute('#text-tab', 'aria-selected'), 'true');
  assert.equal(await page.isVisible('#editor'), true);
  assert.equal(await page.getAttribute('#tree-tab', 'tabindex'), '-1');
});

test('the shortcuts window lists the tree keys', async () => {
  const { page } = site;
  await page.click('#shortcuts-button');
  const text = await page.textContent('#shortcut-groups');
  assert.match(text, /Tree.*Next or previous key.*↓.*↑/s);
});
