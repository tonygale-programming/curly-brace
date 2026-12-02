// The tree view and its controls, keyboard shortcuts, and the shortcuts window.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  startSiteServer, launchChrome, openSite, waitForCheck, fieldText, typeIntoField, compact,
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
  await site.context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: server.url });
});

const readClipboard = (page) => page.evaluate(() => navigator.clipboard.readText());

test('Tree view: select a key, copy its path and value', async () => {
  const { page } = site;
  await typeIntoField(page, '{"order": {"first name": "Ada", "items": [7, 8]}}');
  await page.click('#tree-tab');
  assert.ok(await page.isVisible('#tree-view'));
  assert.ok(await page.isHidden('#editor'));

  await page.click('.tree-key:text-is("\\"first name\\"")');
  assert.equal(await page.textContent('#selected-path'), '$.order["first name"]');
  await page.click('#copy-value-button');
  assert.equal(await readClipboard(page), 'Ada');

  await page.click('.tree-key:text-is("\\"items\\"")');
  await page.click('#copy-path-button');
  assert.equal(await readClipboard(page), '$.order.items');
  await page.click('#copy-value-button');
  assert.equal(compact(await readClipboard(page)), '[7,8]');
});

test('Tree view: text-only controls are disabled, Sort keys still works', async () => {
  const { page } = site;
  await typeIntoField(page, '{"b": 1, "a": 2}');
  await page.click('#tree-tab');
  for (const id of ['#format-button', '#minify-button', '#stringify-button', '#indent-button']) {
    assert.ok(await page.isDisabled(id), `${id} is disabled`);
  }
  await page.click('#sort-keys-button');
  const keys = await page.$$eval('#tree-root .tree-key', (elements) => elements.map((element) => element.textContent));
  assert.deepEqual(keys, ['$', '"a"', '"b"']);
});

test('Tree view: one button expands all, then collapses all but the top level', async () => {
  const { page } = site;
  await typeIntoField(page, '{"a": {"b": {"c": {"d": 1}}}}');
  await page.click('#tree-tab');
  const openCount = () => page.$$eval('#tree-root details[open]', (elements) => elements.length);
  await page.click('#expand-toggle');
  assert.equal(await page.getAttribute('#expand-toggle', 'aria-expanded'), 'true');
  assert.equal(await openCount(), 4);
  await page.click('#expand-toggle');
  assert.equal(await page.getAttribute('#expand-toggle', 'aria-expanded'), 'false');
  assert.equal(await openCount(), 1);
});

test('Indent: the menu reformats the JSON, ticks the choice and remembers it', async () => {
  const { page } = site;
  await typeIntoField(page, '{"a": [1]}');
  await page.click('#indent-button');
  assert.equal(await page.getAttribute('#indent-menu [data-value="2"]', 'aria-checked'), 'true');
  await page.click('#indent-menu [role="menuitemradio"]:text-is("4 spaces")');
  assert.equal(await page.isVisible('#indent-menu'), false);
  await waitForCheck(page);
  assert.equal(await fieldText(page), '{\n    "a": [\n        1\n    ]\n}');
  assert.equal(await page.textContent('#indent-label'), '4 spaces');
  assert.equal(await page.getAttribute('#indent-button', 'aria-label'), 'Indent: 4 spaces');

  // By keyboard: it opens on the current choice
  await page.focus('#indent-button');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.dataset.value === '4');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await waitForCheck(page);
  assert.equal(await fieldText(page), '{\n\t"a": [\n\t\t1\n\t]\n}');
  assert.equal(await page.getAttribute('#indent-menu [data-value="tab"]', 'aria-checked'), 'true');
  assert.equal(await page.getAttribute('#indent-menu [data-value="4"]', 'aria-checked'), 'false');

  await page.reload();
  await page.waitForSelector('#status-chip');
  assert.equal(await page.textContent('#indent-label'), 'Tabs');
  await page.click('#indent-button');
  await page.click('#indent-menu [data-value="2"]'); // back to the default, for the other tests
});

test('Tree view: the ▾ menu opens the tree down to a level', async () => {
  const { page } = site;
  await typeIntoField(page, '{"a": {"b": {"c": {"d": 1}}}, "e": [{"f": 2}]}');
  await page.click('#tree-tab');
  const openPaths = () => page.$$eval('#tree-root details[open] > summary',
    (elements) => elements.map((element) => element.dataset.path));
  const chooseLevel = async (label) => {
    await page.click('#expand-menu-button');
    await page.click(`#expand-menu [role="menuitem"]:text-is("${label}")`);
    assert.equal(await page.isVisible('#expand-menu'), false, 'the menu closes after a choice');
  };

  await chooseLevel('3 levels');
  assert.deepEqual(await openPaths(), ['$', '$.a', '$.a.b', '$.e', '$.e[0]']);
  assert.equal(await page.getAttribute('#expand-toggle', 'aria-expanded'), 'false'); // still offers Expand all

  await chooseLevel('1 level'); // closes what is deeper
  assert.deepEqual(await openPaths(), ['$']);

  await chooseLevel('All levels');
  assert.deepEqual(await openPaths(), ['$', '$.a', '$.a.b', '$.a.b.c', '$.e', '$.e[0]']);
  assert.equal(await page.getAttribute('#expand-toggle', 'aria-expanded'), 'true'); // now offers Collapse all

  // By keyboard: the first level has focus, the arrows move, Enter chooses, Escape closes
  await page.focus('#expand-menu-button');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.dataset.value === '1');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.deepEqual(await openPaths(), ['$', '$.a', '$.e']);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'expand-menu-button');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.dataset.value === '1');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#expand-menu'), false);
});

test('JSON Lines at level 1 show one row per record', async () => {
  const { page } = site;
  await typeIntoField(page, '{"id":1,"tags":["a"]}\n{"id":2,"tags":["b"]}\n{"id":3,"tags":["c"]}');
  await page.click('#tree-tab');
  await page.click('#expand-menu-button');
  await page.click('#expand-menu [data-value="1"]');
  const visibleRows = await page.$$eval('#tree-root .tree-key', (elements) => elements
    .filter((element) => element.checkVisibility()).map((element) => element.textContent));
  assert.deepEqual(visibleRows, ['$', '0', '1', '2']);
});

test('invalid JSON leaves the tree for the text', async () => {
  const { page } = site;
  await page.click('#tree-tab');
  await page.click('#text-tab');
  await typeIntoField(page, '{"a": }');
  assert.ok(await page.isDisabled('#tree-tab'));
  assert.ok(await page.isVisible('#editor'));
});

test('shortcuts: Minify, Format and Switch Text / Tree', async () => {
  const { page } = site;
  await typeIntoField(page, '{"a": [1, 2]}');
  await page.keyboard.press('Shift+Alt+KeyM');
  assert.equal(await fieldText(page), '{"a":[1,2]}');
  await page.keyboard.press('ControlOrMeta+Enter');
  assert.equal(await fieldText(page), '{\n  "a": [\n    1,\n    2\n  ]\n}');
  await page.keyboard.press('Shift+Alt+KeyT');
  assert.equal(await page.getAttribute('#tree-tab', 'aria-selected'), 'true');
  await page.keyboard.press('Shift+Alt+KeyT');
  assert.equal(await page.getAttribute('#text-tab', 'aria-selected'), 'true');
});

test('shortcuts window: opens with ?, ignores other shortcuts, closes with Esc or a click outside', async () => {
  const { page } = site;
  await typeIntoField(page, '{"a": [1, 2]}');
  await page.focus('#format-button');
  await page.keyboard.press('?');
  assert.ok(await page.isVisible('#shortcuts-dialog'));
  assert.ok((await page.textContent('#shortcut-groups')).includes('Minify'));

  await page.keyboard.press('Shift+Alt+KeyM');
  assert.equal(await fieldText(page), '{"a": [1, 2]}', 'Minify did not run behind the window');

  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#shortcuts-dialog'));

  await page.click('#shortcuts-button');
  assert.ok(await page.isVisible('#shortcuts-dialog'));
  await page.mouse.click(4, 4);
  assert.ok(await page.isHidden('#shortcuts-dialog'));
});

test('pressing a button with the keyboard keeps focus on it', async () => {
  const { page } = site;
  await typeIntoField(page, '{"a": [1]}');
  await page.focus('#minify-button');
  await page.keyboard.press('Enter');
  assert.equal(await fieldText(page), '{"a":[1]}');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'minify-button');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  assert.equal(await fieldText(page), '{\n  "a": [\n    1\n  ]\n}');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'format-button');
});

test('typing ? in the field types it, without opening the window', async () => {
  const { page } = site;
  await typeIntoField(page, '');
  await page.focus('#json-input');
  await page.keyboard.type('?');
  assert.equal(await fieldText(page), '?');
  assert.ok(await page.isHidden('#shortcuts-dialog'));
});

test('the theme button switches theme and remembers it', async () => {
  const { page } = site;
  const before = await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  await page.click('#theme-button');
  const expected = before === 'dark' ? 'light' : 'dark';
  assert.equal(await page.getAttribute('html', 'data-theme'), expected);
  await page.reload();
  assert.equal(await page.getAttribute('html', 'data-theme'), expected);
});

/** How the field lays out: whether it scrolls sideways, and the top of each line in the coloured copy. */
const fieldLayout = (page) => page.evaluate(() => {
  const editor = document.getElementById('editor');
  const highlight = document.getElementById('editor-highlight');
  const input = document.getElementById('json-input');
  const highlightTop = highlight.getBoundingClientRect().top;
  return {
    scrollsSideways: editor.scrollWidth > editor.clientWidth,
    // The textarea must wrap exactly like the coloured copy under it, or the caret drifts from the text
    sameHeight: Math.abs(input.scrollHeight - highlight.offsetHeight) <= 1,
    lineTops: [...highlight.children].map((line) => Math.round(line.getBoundingClientRect().top - highlightTop)),
    lineNumbers: [...highlight.children].map((line) => getComputedStyle(line, '::before').content),
  };
});

const LONG_LINE_JSON = `{\n  "short": 1,\n  "long": "${'word '.repeat(120)}",\n  "after": 2\n}`;

test('Wrap wraps long lines, keeps each line number at its line, and is remembered', async () => {
  const { page } = site;
  await typeIntoField(page, LONG_LINE_JSON);
  assert.equal(await page.getAttribute('#wrap-button', 'aria-pressed'), 'false');
  const unwrapped = await fieldLayout(page);
  assert.equal(unwrapped.scrollsSideways, true);
  assert.deepEqual(unwrapped.lineTops, [12, 32, 52, 72, 92]);

  await page.click('#wrap-button');
  assert.equal(await page.getAttribute('#wrap-button', 'aria-pressed'), 'true');
  const wrapped = await fieldLayout(page);
  assert.equal(wrapped.scrollsSideways, false);
  assert.equal(wrapped.sameHeight, true);
  // The long third line takes several rows, so the fourth line starts lower
  assert.ok(wrapped.lineTops[3] - wrapped.lineTops[2] >= 60, `line tops ${wrapped.lineTops}`);
  assert.deepEqual(wrapped.lineNumbers, Array(5).fill('counter(line)'));

  await page.reload();
  assert.equal(await page.getAttribute('#wrap-button', 'aria-pressed'), 'true');
  assert.equal((await fieldLayout(page)).scrollsSideways, false);
});

test('Wrap: Shift+Alt+W, hidden in the tree view, and very large input', async () => {
  const { page } = site;
  await typeIntoField(page, LONG_LINE_JSON);
  await page.focus('#json-input');
  await page.keyboard.press('Shift+Alt+KeyW');
  assert.equal(await page.getAttribute('#wrap-button', 'aria-pressed'), 'true');

  await page.click('#tree-tab');
  assert.equal(await page.isVisible('#wrap-button'), false);
  assert.equal(await page.isVisible('#expand-toggle'), true);
  await page.click('#text-tab');
  assert.equal(await page.isVisible('#wrap-button'), true);

  // Above the colouring limit the text is uncoloured; it still wraps, without line numbers
  const largeJson = JSON.stringify(Array.from({ length: 4000 }, (unused, index) => ({ index, text: 'x '.repeat(60) })));
  await page.evaluate((text) => {
    const input = document.getElementById('json-input');
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, largeJson);
  await waitForCheck(page);
  assert.equal(await page.evaluate(() => document.getElementById('editor').classList.contains('is-plain')), true);
  const layout = await fieldLayout(page);
  assert.equal(layout.scrollsSideways, false);
  assert.equal(layout.sameHeight, true);
  assert.deepEqual(layout.lineTops, []);
});

test('Wrap: line numbers of two and more digits stay on one row', async () => {
  const { page } = site;
  await page.click('#sample-button');
  await page.click('#wrap-button');
  const numberHeights = await page.evaluate(() => [...document.getElementById('editor-highlight').children]
    .map((line) => getComputedStyle(line, '::before').height));
  assert.ok(numberHeights.length >= 10, `only ${numberHeights.length} lines`);
  assert.deepEqual(numberHeights, Array(numberHeights.length).fill('20px'));
});

test('after Stringify, the tree shows the JSON inside and Expand all works', async () => {
  const { page } = site;
  await typeIntoField(page, '{"order": {"items": [{"sku": "KB-7720"}]}}');
  await page.click('#stringify-button');
  await waitForCheck(page);
  await page.click('#tree-tab');
  assert.equal(await page.isDisabled('#expand-toggle'), false);
  await page.click('#expand-toggle');
  const tree = await page.evaluate(() => ({
    openNodes: document.querySelectorAll('#tree-root details[open]').length,
    closedNodes: document.querySelectorAll('#tree-root details:not([open])').length,
    hasSku: document.getElementById('tree-root').textContent.includes('KB-7720'),
  }));
  assert.deepEqual(tree, { openNodes: 4, closedNodes: 0, hasSku: true });
  // The field itself still holds the stringified text
  assert.ok((await fieldText(page)).startsWith('"{\\"order\\"'));
});

test('after Stringify, the status row counts the JSON inside; one value is singular', async () => {
  const { page } = site;
  const statsText = () => page.evaluate(() => document.getElementById('stats').textContent);
  await typeIntoField(page, '{"order": {"items": [{"sku": "KB-7720"}]}}');
  await waitForCheck(page);
  const before = await statsText();
  assert.match(before, /5 values/);
  assert.match(before, /Depth 5/);
  await page.click('#stringify-button');
  await waitForCheck(page);
  const after = await statsText();
  assert.match(after, /5 values/);
  assert.match(after, /Depth 5/);
  await typeIntoField(page, '"just text"');
  await waitForCheck(page);
  assert.match(await statsText(), /1 value(?!s)/);
});

test('a single value has nothing to expand, so Expand all and its menu are disabled', async () => {
  const { page } = site;
  await typeIntoField(page, '"just text"');
  await page.click('#tree-tab');
  assert.equal(await page.isDisabled('#expand-toggle'), true);
  assert.equal(await page.isDisabled('#expand-menu-button'), true);
  await page.click('#text-tab');
  await typeIntoField(page, '{"a": [1]}');
  await page.click('#tree-tab');
  assert.equal(await page.isDisabled('#expand-toggle'), false);
  assert.equal(await page.isDisabled('#expand-menu-button'), false);
});

test('short keys such as $ and 0 select when clicked in the middle, instead of opening or closing', async () => {
  const { page } = site;
  await typeIntoField(page, '[{"b": 1}, {"d": 3}]');
  await page.click('#tree-tab');
  // A plain click lands in the middle of the key, where the turned arrow used to cover it
  await page.click('#tree-root .tree-key.array-index:text-is("0")', { timeout: 2000 });
  assert.equal(await page.textContent('#selected-path'), '$[0]');
  assert.equal(await page.evaluate(() => document.querySelector('summary[data-path="$[0]"]').parentElement.open), true);
  await page.click('#tree-root .tree-key:text-is("$")', { timeout: 2000 });
  assert.equal(await page.textContent('#selected-path'), '$');
});
