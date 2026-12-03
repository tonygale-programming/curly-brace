// Text size: four sizes for the code (field, line numbers, tree), remembered like the theme.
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

const fontSize = (page, selector) => page.$eval(selector, (element) => getComputedStyle(element).fontSize);
const lineHeight = (page, selector) => page.$eval(selector, (element) => getComputedStyle(element).lineHeight);

async function chooseSize(page, value) {
  await page.click('#text-size-button');
  await page.click(`#text-size-menu [data-value="${value}"]`);
}

test('a bigger size grows the field, its line numbers and the tree, and the buttons stay the same', async () => {
  const { page, consoleErrors } = site;
  assert.equal(await fontSize(page, '#json-input'), '13px');
  const buttonSize = await fontSize(page, '#format-button');

  await chooseSize(page, 'large');
  assert.equal(await page.getAttribute('html', 'data-text-size'), 'large');
  for (const selector of ['#json-input', '#editor-highlight', '#editor-gutter']) {
    assert.equal(await fontSize(page, selector), '15px', selector);
    assert.equal(await lineHeight(page, selector), '24px', selector);
  }
  assert.equal(await fontSize(page, '#format-button'), buttonSize);
  assert.equal(await page.getAttribute('#text-size-button', 'aria-label'), 'Text size: Large');
  assert.equal(await page.getAttribute('#text-size-menu [data-value="large"]', 'aria-checked'), 'true');

  // The tree too, and the control stays usable there
  await page.click('#tree-tab');
  assert.equal(await page.isDisabled('#text-size-button'), false);
  assert.equal(await fontSize(page, '#tree-root'), '15px');
  await chooseSize(page, 'extra-large');
  assert.equal(await fontSize(page, '#tree-root'), '18px');
  assert.deepEqual(consoleErrors, []);
});

test('the size is remembered and applied before the page draws; Normal takes it away again', async () => {
  const { page } = site;
  await chooseSize(page, 'small');
  // The script in the page's head applies it, before the modules run
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      window.textSizeBeforeModules = document.documentElement.dataset.textSize;
    });
  });
  await page.reload();
  await page.waitForSelector('#status-chip');
  assert.equal(await page.evaluate(() => window.textSizeBeforeModules), 'small');
  assert.equal(await fontSize(page, '#json-input'), '12px');
  assert.equal(await page.getAttribute('#text-size-button', 'aria-label'), 'Text size: Small');

  await chooseSize(page, 'normal');
  assert.equal(await page.getAttribute('html', 'data-text-size'), null);
  assert.equal(await page.evaluate(() => localStorage.getItem('curly-brace:text-size')), 'normal');
  assert.equal(await fontSize(page, '#json-input'), '13px');
});

test('the check for the current size is on the right of its label', async () => {
  const { page } = site;
  await page.click('#text-size-button');
  const layout = await page.$eval('#text-size-menu [aria-checked="true"]', (item) => {
    const check = item.querySelector('.menu-check').getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(item.firstChild); // the label's text
    return { checkLeft: check.left, labelRight: range.getBoundingClientRect().right, itemRight: item.getBoundingClientRect().right };
  });
  assert.ok(layout.checkLeft > layout.labelRight, `check at ${layout.checkLeft}, label ends at ${layout.labelRight}`);
  assert.ok(layout.itemRight - (layout.checkLeft + 16) <= 16, 'the check sits at the right edge');
});

test('by keyboard, the menu opens on the current size', async () => {
  const { page } = site;
  await page.focus('#text-size-button');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.dataset.value === 'normal');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await page.getAttribute('html', 'data-text-size'), 'large');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'text-size-button');
});
