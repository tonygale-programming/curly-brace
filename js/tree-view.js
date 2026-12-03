/**
 * The collapsible tree view of parsed JSON.
 *
 * Each object or array is a <details> element. Its children are only built the first
 * time it opens, so even very large documents render quickly.
 *
 * With a search (from tree-search.js), it draws only the branches that lead to a match, opened,
 * and marks the search text in keys and values.
 */
import { escapeHtml } from './html.js';
import { isPrimitive, getNumberText } from './json-engine.js';

const AUTO_EXPAND_DEPTH = 2;
const AUTO_EXPAND_MAX_CHILDREN = 200;
export const EXPAND_ALL_LIMIT = 5000;

const IDENTIFIER_PATTERN = /^[A-Za-z_$][\w$]*$/;

// <details> element → { value, path, depth, childrenRendered }
const containerData = new WeakMap();

// Row or <summary> element → the value it shows, for "Copy value"
const rowValues = new WeakMap();

// The highlighted row, whose path the path bar shows
let selectedRow = null;

// The search the tree is drawn with ({ needle, shownKeys } from findMatches), or null for the whole tree
let activeSearch = null;

/** Builds a JSONPath-style path such as $.order.items[0]["first name"]. */
function getChildPath(parentPath, key, parentIsArray) {
  if (parentIsArray) return `${parentPath}[${key}]`;
  if (IDENTIFIER_PATTERN.test(key)) return `${parentPath}.${key}`;
  return `${parentPath}[${JSON.stringify(key)}]`;
}

function countChildren(value) {
  return Array.isArray(value) ? value.length : Object.keys(value).length;
}

/** Escapes the text and wraps each place the search text appears in <mark>. */
function markMatches(text) {
  const needle = activeSearch?.needle;
  if (!needle) return escapeHtml(text);
  const lowerText = text.toLowerCase();
  let html = '';
  let start = 0;
  let index = lowerText.indexOf(needle);
  while (index !== -1) {
    html += `${escapeHtml(text.slice(start, index))}<mark>${escapeHtml(text.slice(index, index + needle.length))}</mark>`;
    start = index + needle.length;
    index = lowerText.indexOf(needle, start);
  }
  return html + escapeHtml(text.slice(start));
}

function keyHtml(key, isArrayIndex) {
  if (key === undefined) return '<span class="tree-key">$</span> ';

  const label = isArrayIndex ? String(key) : JSON.stringify(key);
  const cssClass = isArrayIndex ? 'tree-key array-index' : 'tree-key';
  // Array positions are not searched, so they are never marked
  const labelHtml = isArrayIndex ? escapeHtml(label) : markMatches(label);
  return `<span class="${cssClass}">${labelHtml}</span><span class="token-punctuation">: </span>`;
}

function primitiveHtml(value) {
  if (value === null) return `<span class="token-null">${markMatches('null')}</span>`;
  if (typeof value === 'string') return `<span class="token-string">${markMatches(JSON.stringify(value))}</span>`;
  if (typeof value === 'boolean') return `<span class="token-boolean">${markMatches(String(value))}</span>`;
  return `<span class="token-number">${markMatches(getNumberText(value))}</span>`;
}

function containerSummaryHtml(key, value, isArrayIndex) {
  const isArray = Array.isArray(value);
  const childCount = countChildren(value);
  const singular = isArray ? 'item' : 'key';
  const noun = childCount === 1 ? singular : `${singular}s`;
  const [openingBracket, closingBracket] = isArray ? ['[', ']'] : ['{', '}'];

  return keyHtml(key, isArrayIndex)
    + `<span class="token-punctuation">${openingBracket}</span>`
    + `<span class="child-count">${childCount} ${noun}</span>`
    + `<span class="token-punctuation">${closingBracket}</span>`;
}

/**
 * Each row (a <summary> or a .tree-leaf) is a treeitem: what the keyboard moves between (tree-keyboard.js) and
 * what a screen reader reads, key and value. Only one row is a Tab stop: the top one, until another is moved to.
 */
function makeTreeItem(row, depth) {
  row.setAttribute('role', 'treeitem');
  row.setAttribute('aria-level', String(depth + 1));
  row.tabIndex = depth === 0 ? 0 : -1;
}

function createPrimitiveRow({ key, value, path, depth, isArrayIndex }) {
  const row = document.createElement('div');
  row.className = 'tree-leaf';
  makeTreeItem(row, depth);
  row.dataset.path = path;
  row.innerHTML = keyHtml(key, isArrayIndex) + primitiveHtml(value);
  rowValues.set(row, value);
  return row;
}

function createContainer({ key, value, path, depth, isArrayIndex }) {
  const container = document.createElement('details');
  const summary = document.createElement('summary');
  container.setAttribute('role', 'none');
  makeTreeItem(summary, depth);
  summary.setAttribute('aria-expanded', 'false');
  summary.dataset.path = path;
  summary.innerHTML = containerSummaryHtml(key, value, isArrayIndex);
  rowValues.set(summary, value);
  container.append(summary);

  containerData.set(container, { value, path, depth, childrenRendered: false });
  container.addEventListener('toggle', () => {
    if (container.open) renderChildren(container);
  });

  // While searching, the branches that lead to a match open; otherwise the small ones near the top do
  const opensAtFirst = activeSearch
    ? activeSearch.shownKeys.has(value)
    : depth < AUTO_EXPAND_DEPTH && countChildren(value) <= AUTO_EXPAND_MAX_CHILDREN;
  if (opensAtFirst) {
    renderChildren(container);
    container.open = true;
    summary.setAttribute('aria-expanded', 'true');
  }
  return container;
}

function createNode(node) {
  return isPrimitive(node.value) ? createPrimitiveRow(node) : createContainer(node);
}

function renderChildren(container) {
  const data = containerData.get(container);
  if (!data || data.childrenRendered) return;
  data.childrenRendered = true;

  const { value, path, depth } = data;
  const isArray = Array.isArray(value);
  const childList = document.createElement('div');
  childList.className = 'tree-children';
  childList.setAttribute('role', 'group');

  const keys = activeSearch?.shownKeys.get(value) ?? Object.keys(value);
  for (const key of keys) {
    childList.append(createNode({
      key,
      value: value[key],
      path: getChildPath(path, key, isArray),
      depth: depth + 1,
      isArrayIndex: isArray,
    }));
  }
  container.append(childList);
}

/** Draws the tree; with a search from findMatches, only the branches that lead to its matches. */
export function renderTree(rootElement, data, search = null) {
  activeSearch = search?.needle ? search : null;
  selectedRow = null;
  const rootNode = createNode({ key: undefined, value: data, path: '$', depth: 0, isArrayIndex: false });
  rootElement.replaceChildren(rootNode);
}

/**
 * Opens the nodes above a level and closes the rest. Level 1 shows only the top-level keys;
 * Infinity opens everything. It opens level by level and stops after EXPAND_ALL_LIMIT nodes,
 * so a huge file can't freeze the tab. Returns false if the limit stopped it early.
 */
export function expandToLevel(rootElement, level) {
  rootElement.querySelectorAll('details[open]').forEach((node) => {
    if (containerData.get(node).depth >= level) node.open = false;
  });

  let openedCount = 0;
  let nodesOnThisLevel = [...rootElement.querySelectorAll(':scope > details')];
  while (nodesOnThisLevel.length > 0) {
    const nodesOnNextLevel = [];
    for (const node of nodesOnThisLevel) {
      if (containerData.get(node).depth >= level) continue;
      if (!node.open) {
        if (openedCount >= EXPAND_ALL_LIMIT) return false;
        renderChildren(node);
        node.open = true;
        openedCount++;
      }
      nodesOnNextLevel.push(...node.querySelectorAll(':scope > .tree-children > details'));
    }
    nodesOnThisLevel = nodesOnNextLevel;
  }
  return true;
}

/** Opens or closes a branch now, drawing its children first, so the keyboard can move into them straight away. */
export function setBranchOpen(container, isOpen) {
  if (isOpen) renderChildren(container);
  container.open = isOpen;
  container.firstElementChild.setAttribute('aria-expanded', String(isOpen));
}

/** Highlights the row of a clicked key, or of a row moved to, and returns { path, value }, or null if it has none. */
export function selectNode(element) {
  const row = element.closest('[data-path]');
  if (!row) return null;

  selectedRow?.classList.remove('selected'); // kept, not searched for: arrow keys select on every move
  selectedRow = row;
  row.classList.add('selected');
  return { path: row.dataset.path, value: rowValues.get(row) };
}
