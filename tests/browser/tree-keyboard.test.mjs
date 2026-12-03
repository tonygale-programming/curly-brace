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

// The rows take focus; these name a row by its key
const focusedKey = (page) => page.evaluate(() => document.activeElement.querySelector('.tree-key')?.textContent);
const selectedPath = (page) => page.textContent('#selected-path');
const tabStops = (page) => page.$$eval('#tree-root [tabindex="0"]', (rows) => rows.map((row) => row.querySelector('.tree-key').textContent));
const focusTopRow = (page) => page.focus('#tree-root [role="treeitem"]');

async function press(page, ...keys) {
  for (const key of keys) await page.keyboard.press(key);
}

test('the arrow keys move through the tree, open and close branches, and select as they go', async () => {
  const { page, consoleErrors } = site;
  await page.click('#tree-tab');
  await focusTopRow(page);
  assert.equal(await focusedKey(page), '$');

  await press(page, 'ArrowDown');
  assert.equal(await focusedKey(page), '"order"');
  assert.equal(await selectedPath(page), '$.order');

  // "customer" starts closed: → opens it, → again goes into it
  await press(page, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown');
  assert.equal(await focusedKey(page), '"customer"');
  assert.equal(await page.getAttribute('[data-path="$.order.customer"]', 'aria-expanded'), 'false');
  await press(page, 'ArrowRight');
  assert.equal(await focusedKey(page), '"customer"');
  assert.equal(await page.getAttribute('[data-path="$.order.customer"]', 'aria-expanded'), 'true');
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
  assert.equal(await page.getAttribute('[data-path="$.order.customer"]', 'aria-expanded'), 'false');
  await press(page, 'ArrowUp');
  assert.equal(await selectedPath(page), '$.order.status');

  await press(page, 'End');
  assert.equal(await selectedPath(page), '$.order.notes');
  await press(page, 'Home');
  assert.equal(await selectedPath(page), '$');

  // Enter opens and closes too
  await press(page, 'ArrowDown', 'Enter');
  assert.equal(await page.getAttribute('[data-path="$.order"]', 'aria-expanded'), 'false');
  await press(page, 'Enter');
  assert.equal(await page.getAttribute('[data-path="$.order"]', 'aria-expanded'), 'true');
  assert.deepEqual(consoleErrors, []);
});

test('the tree is one Tab stop, and Tab comes back to the key last moved to', async () => {
  const { page } = site;
  await page.click('#tree-tab');
  assert.deepEqual(await tabStops(page), ['$']);
  await focusTopRow(page);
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
  await focusTopRow(page);
  await press(page, 'ArrowDown', 'ArrowDown');
  assert.equal(await focusedKey(page), '"id"');
  await page.click('[data-path="$.order"] .child-count');
  await page.waitForFunction(() => document.querySelector('#tree-root [tabindex="0"] .tree-key').textContent === '"order"');
  // The click focused the row; the arrow keys go on from it
  await press(page, 'ArrowUp');
  assert.equal(await focusedKey(page), '$');
});

test('rows are the tree items: a screen reader hears the key and its value, and whether a branch is open', async () => {
  const { page } = site;
  await page.click('#tree-tab');
  assert.equal(await page.getByRole('treeitem', { name: '"id": "ORD-20419"', exact: true }).count(), 1);
  assert.equal(await page.getByRole('treeitem', { name: '"customer": {3 keys}', exact: true }).getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('#tree-root .tree-key[role], #tree-root .tree-key[tabindex]').count(), 0);
  const snapshot = await page.locator('#tree-root').ariaSnapshot();
  assert.doesNotMatch(snapshot, /DisclosureTriangle|button/);
});

test('↓ in the search box skips matches in closed branches; Shift+↓ stays in the box', async () => {
  const { page } = site;
  await page.click('#tree-tab');
  await page.fill('#tree-search-input', 'a');
  await page.waitForTimeout(300);
  await page.click('[data-path="$.order"] .child-count'); // every match is inside "order", now closed
  await page.focus('#tree-search-input');
  await press(page, 'Shift+ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tree-search-input');
  await press(page, 'ArrowDown');
  assert.equal(await focusedKey(page), '$');
  assert.deepEqual(await tabStops(page), ['$']);
});

test('holding ↓ in a tree of 50,000 items stays quick: a move never searches the whole tree', async () => {
  const { page, consoleErrors } = site;
  const largeJson = JSON.stringify(Array.from({ length: 50000 }, (unused, index) => ({ id: index, name: `item ${index}`, tags: ['a', 'b'] })));
  await page.evaluate((text) => {
    const input = document.getElementById('json-input');
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, largeJson);
  await page.waitForFunction(() => !document.getElementById('tree-tab').disabled);
  await page.click('#tree-tab');
  await focusTopRow(page);
  await press(page, 'ArrowRight'); // opens the 50,000 items, each with its keys: 200,000 rows

  const result = await page.evaluate(() => {
    // Count the searches made from the tree's own element while the keys move
    const root = document.getElementById('tree-root');
    let treeSearches = 0;
    const originals = { querySelector: Element.prototype.querySelector, querySelectorAll: Element.prototype.querySelectorAll };
    for (const [name, original] of Object.entries(originals)) {
      Element.prototype[name] = function countingSearch(...selectors) {
        if (this === root) treeSearches++;
        return original.apply(this, selectors);
      };
    }
    const pressKey = (key) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    const start = performance.now();
    for (let step = 0; step < 30; step++) pressKey('ArrowDown');
    pressKey('End');
    pressKey('ArrowUp');
    pressKey('Home');
    const averageMs = (performance.now() - start) / 33;
    Object.assign(Element.prototype, originals);
    return {
      treeSearches,
      averageMs,
      tabStops: root.querySelectorAll('[tabindex="0"]').length,
      selectedRows: root.querySelectorAll('.selected').length,
    };
  });

  assert.equal(result.treeSearches, 0);
  // Was 75 ms a step when each move searched the whole tree three times; generous, so a slow machine still passes
  assert.ok(result.averageMs < 50, `a step took ${result.averageMs.toFixed(1)} ms on average`);
  assert.equal(result.tabStops, 1);
  assert.equal(result.selectedRows, 1);
  assert.equal(await selectedPath(page), '$');
  assert.deepEqual(consoleErrors, []);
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
