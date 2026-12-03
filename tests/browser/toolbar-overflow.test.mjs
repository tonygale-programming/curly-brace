// The phone layout (640px wide and less): the logo and header buttons on one row, and all the buttons above the field
// (Download and Copy included) in one group of at most three rows, with the rest in ⋮ More.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startSiteServer, launchChrome, openSite, waitForCheck, fieldText, typeIntoField,
} from './helpers.mjs';

let server;
let browser;
let site;

const PHONE = { width: 375, height: 700 };
const SMALL_PHONE = { width: 320, height: 640 };
const TABLET = { width: 768, height: 800 };
const DESKTOP = { width: 1280, height: 800 };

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
  site = await openSite(browser, server.url, { viewport: PHONE });
});

const menuItem = (page, label) => page.locator(`#more-menu [data-value]:text-is("${label}")`);
const topOf = (page, selector) => page.$eval(selector, (element) => Math.round(element.getBoundingClientRect().top));
const middleOf = (page, selector) => page.$eval(selector, (element) => {
  const box = element.getBoundingClientRect();
  return Math.round(box.top + box.height / 2);
});
const rowsOfControls = (page) => page.$eval('#controls', (controls) => {
  const style = getComputedStyle(controls);
  const rowHeight = parseFloat(style.getPropertyValue('--control-height'));
  return Math.round((controls.getBoundingClientRect().height + parseFloat(style.rowGap)) / (rowHeight + parseFloat(style.rowGap)));
});

test('on a phone: logo and header buttons on one row, buttons in three rows with Download and Copy', async () => {
  const { page, consoleErrors } = site;
  assert.equal(await topOf(page, '#theme-button'), await topOf(page, '#shortcuts-button'));
  assert.ok(Math.abs(await topOf(page, '#theme-button') - await topOf(page, '.brand-mark')) < 8, 'theme beside the logo');
  assert.ok(await topOf(page, '.brand-tagline') > await topOf(page, '.brand-mark'), 'the tagline on the row below');

  assert.equal(await rowsOfControls(page), 3);
  assert.equal(await page.$eval('#download-button', (button) => Boolean(button.closest('#controls'))), true);
  for (const id of ['#format-button', '#text-tab', '#download-button', '#copy-button', '#more-button']) {
    assert.equal(await page.isVisible(id), true, `${id} is shown`);
  }
  assert.ok(await topOf(page, '#copy-button') < await topOf(page, '#json-input'), 'Copy is above the field');
  assert.equal(await page.isVisible('#sample-button'), false); // the first to move into ⋮

  // On a wide screen everything is back where it was, and ⋮ goes away
  await page.setViewportSize(DESKTOP);
  await page.waitForFunction(() => document.getElementById('download-button').closest('.status-bar'));
  assert.equal(await page.isVisible('#more-button'), false);
  for (const id of ['#sample-button', '#stringify-button', '#clear-button', '#sort-keys-button']) {
    assert.equal(await page.isVisible(id), true, `${id} is back`);
  }
  assert.deepEqual(consoleErrors, []);
});

test('a tablet (641 to 860px) keeps the two rows, with Download and Copy in the status row', async () => {
  const { page } = site;
  await page.setViewportSize(TABLET);
  await page.waitForFunction(() => document.getElementById('download-button').closest('.status-bar'));
  assert.equal(await page.isVisible('#more-button'), false);
  assert.equal(await page.$$eval('.is-in-overflow', (elements) => elements.length), 0);
  assert.ok(await topOf(page, '#open-file-button') > await topOf(page, '#format-button'), 'two rows');
  assert.ok(Math.abs(await middleOf(page, '.brand-tagline') - await middleOf(page, '.brand-mark')) < 4, 'tagline beside the logo');
});

test('⋮ presses the real buttons: Sort keys on and off, and Indent choices', async () => {
  const { page } = site;
  await page.setViewportSize(SMALL_PHONE);
  await page.waitForFunction(() => !document.getElementById('indent-button').checkVisibility());
  await typeIntoField(page, '{"b": 1, "a": [2]}');

  await page.click('#more-button');
  assert.equal(await page.textContent('#more-menu .menu-heading'), 'Indent');
  assert.equal(await menuItem(page, '2 spaces').getAttribute('aria-checked'), 'true');
  await menuItem(page, '4 spaces').click();
  assert.equal(await page.isVisible('#more-menu'), false);
  await waitForCheck(page);
  assert.equal(await fieldText(page), '{\n    "b": 1,\n    "a": [\n        2\n    ]\n}');

  await page.click('#more-button');
  assert.equal(await menuItem(page, 'Sort keys').getAttribute('aria-checked'), 'false');
  await menuItem(page, 'Sort keys').click();
  assert.equal(await page.getAttribute('#sort-keys-button', 'aria-pressed'), 'true');
  assert.match(await fieldText(page), /^\{\n {4}"a"/);
  await page.click('#more-button');
  assert.equal(await menuItem(page, 'Sort keys').getAttribute('aria-checked'), 'true');
  await menuItem(page, 'Sort keys').click(); // off again
  await page.click('#more-button');
  await menuItem(page, '2 spaces').click(); // back to the default
});

test('⋮ by keyboard: it skips what is disabled, and Clear clears', async () => {
  const { page } = site;
  await page.focus('#more-button');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.closest('#more-menu'));
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Stringify');
  assert.equal(await menuItem(page, 'Repair').isDisabled(), true); // the sample is valid
  await page.keyboard.press('End');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Clear');
  await page.keyboard.press('ArrowUp'); // past Repair, which is disabled
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Sample');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await fieldText(page), '');
  // As with the Clear button itself, the empty field gets focus, ready to paste into
  assert.equal(await page.evaluate(() => document.activeElement.id), 'json-input');
});

test('shortcuts still work for a button that is in ⋮', async () => {
  const { page } = site;
  assert.equal(await page.isVisible('#stringify-button'), false);
  await typeIntoField(page, '{"a":1}');
  await page.keyboard.press('Shift+Alt+KeyS'); // Stringify
  await waitForCheck(page);
  assert.match(await fieldText(page), /^"\{/);
});

test('on a small phone a long ⋮ stays on the screen and scrolls to its last item', async () => {
  const { page } = site;
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForFunction(() => !document.getElementById('indent-button').checkVisibility());
  await page.click('#more-button');
  const menuBottom = await page.$eval('#more-menu', (menu) => menu.getBoundingClientRect().bottom);
  assert.ok(menuBottom <= 568, `the menu ends at ${menuBottom}`);
  // Indent and Text size sit next to each other there, and share one divider
  const kinds = await page.$$eval('#more-menu > *', (children) => children.map((child) => (
    child.matches('.menu-divider') ? 'divider' : child.matches('.menu-heading') ? child.textContent : 'item')));
  assert.ok(kinds.includes('Indent') && kinds.includes('Text size'), kinds.join(', '));
  assert.notEqual(kinds[0], 'divider');
  assert.notEqual(kinds.at(-1), 'divider');
  assert.equal(kinds.some((kind, index) => kind === 'divider' && kinds[index + 1] === 'divider'), false, kinds.join(', '));
  await menuItem(page, 'Clear').click(); // Playwright scrolls it into view, as a finger would
  assert.equal(await fieldText(page), '');
});

test('in the tree view, Text · Tree and Expand all stay, and Wrap is not offered', async () => {
  const { page } = site;
  await page.click('#tree-tab');
  assert.equal(await page.isVisible('#expand-toggle'), true);
  assert.ok(await rowsOfControls(page) <= 3);
  await page.click('#more-button');
  const labels = await page.$$eval('#more-menu [data-value]', (items) => items.map((item) => item.textContent));
  assert.ok(!labels.includes('Wrap'), labels.join(', '));
  assert.ok(labels.includes('Sample'), labels.join(', '));
});
