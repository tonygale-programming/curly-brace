/**
 * The tree view and its controls: showing the tree for the current JSON, searching it, selecting a key,
 * the path bar with Copy path and Copy value, and the Expand all / Collapse all button with its
 * menu of levels (1, 2, 3, All).
 * The tree itself is drawn by tree-view.js; the arrow keys move through it with tree-keyboard.js.
 */
import { renderTree, expandToLevel, selectNode, EXPAND_ALL_LIMIT } from './tree-view.js';
import { stringifyJson } from './json-engine.js';
import { showToast, copyToClipboard } from './notifications.js';
import { createPopupMenu } from './popup-menu.js';
import { findMatches } from './tree-search.js';
import { setUpTreeKeyboard } from './tree-keyboard.js';

const SEARCH_DELAY_MS = 150; // wait for a pause in typing before searching a big file

/**
 * @param elements { view, root, searchBar, searchInput, searchCount, searchClearButton, pathBar, selectedPath, expandControls,
 *                   expandToggle, expandMenuButton, expandMenu, copyPathButton, copyValueButton }
 * @param getIndent returns the indent chosen in the toolbar, used by Copy value
 */
export function createTreePanel(elements, { getIndent }) {
  const {
    view, root, searchBar, searchInput, searchCount, searchClearButton, pathBar, selectedPath, expandControls,
    expandToggle, expandMenuButton, expandMenu, copyPathButton, copyValueButton,
  } = elements;
  let shownText = null;
  let shownData;
  let selectedValue;
  let searchTimer;

  /** Shows or hides the tree with its search box, path bar and Expand controls. */
  function setVisible(isVisible) {
    view.hidden = !isVisible;
    searchBar.hidden = !isVisible;
    pathBar.hidden = !isVisible;
    expandControls.hidden = !isVisible;
  }

  /** Draws the tree for this JSON, searched if there is search text. Switching views keeps the tree as it was. */
  function show(data, sourceText) {
    if (sourceText === shownText) return;
    shownText = sourceText;
    shownData = data;
    draw();
  }

  function describeMatches({ matchCount, isLimited }) {
    if (isLimited) return `First ${matchCount.toLocaleString()} matches`;
    if (matchCount === 0) return 'No matches';
    return matchCount === 1 ? '1 match' : `${matchCount.toLocaleString()} matches`;
  }

  /** Draws the whole tree, or with search text only the branches that lead to a match. */
  function draw() {
    clearTimeout(searchTimer);
    searchTimer = undefined;
    const query = searchInput.value.trim();
    const search = query ? findMatches(shownData, query) : null;
    renderTree(root, shownData, search);
    searchCount.textContent = search ? describeMatches(search) : '';
    searchClearButton.hidden = !searchInput.value;
    selectedPath.textContent = '$';
    selectedValue = shownData;
    expandToggle.setAttribute('aria-expanded', 'false');
    // A single value such as 42 or "text" has nothing to open
    const hasNothingToOpen = !root.querySelector('details');
    expandToggle.disabled = hasNothingToOpen;
    expandMenuButton.disabled = hasNothingToOpen;
  }

  /** Selects the row of a clicked key, or a row that gets focus (a click on it, or the arrow keys). */
  function selectRow(event) {
    const { target } = event;
    if (event.type === 'click') {
      if (!target.classList.contains('tree-key')) return;
      event.preventDefault(); // a click on a key selects it, without opening or closing
    } else if (target.getAttribute('role') !== 'treeitem') return;
    const selection = selectNode(target);
    if (!selection) return;
    selectedPath.textContent = selection.path;
    selectedValue = selection.value;
  }

  function copyValue() {
    // A string is copied as its text; anything else as JSON
    const text = typeof selectedValue === 'string' ? selectedValue : stringifyJson(selectedValue, getIndent());
    copyToClipboard(text, 'Copied value', selectedPath);
  }

  /** Opens the tree down to a level (Infinity for all). The button then offers the opposite. */
  function expandTo(level) {
    if (!expandToLevel(root, level)) {
      showToast(`Expanded the first ${EXPAND_ALL_LIMIT.toLocaleString()} nodes`);
    }
    expandToggle.setAttribute('aria-expanded', String(level === Infinity));
  }

  /** One button: Expand all, then Collapse all. Its label always says what the next press does. */
  function toggleExpansion() {
    const isExpanded = expandToggle.getAttribute('aria-expanded') === 'true';
    expandTo(isExpanded ? 1 : Infinity);
  }

  function searchAfterPause() {
    searchClearButton.hidden = !searchInput.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(draw, SEARCH_DELAY_MS);
  }

  function clearSearch() {
    searchInput.value = '';
    clearTimeout(searchTimer);
    draw();
  }

  // Escape clears the search, then a second Escape leaves the box; ↓ goes to the first match in the tree
  function handleSearchKeys(event) {
    const isPlainKey = !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && !event.isComposing;
    if (event.key === 'ArrowDown' && isPlainKey) {
      event.preventDefault();
      if (searchTimer) draw(); // a search still waiting for the pause after typing
      treeKeyboard.focusFirstMatch();
      return;
    }
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (searchInput.value) clearSearch();
    else searchInput.blur();
  }

  function focusSearch() {
    searchInput.focus();
    searchInput.select();
  }

  searchInput.addEventListener('input', searchAfterPause);
  searchInput.addEventListener('keydown', handleSearchKeys);
  searchClearButton.addEventListener('click', () => {
    clearSearch();
    searchInput.focus();
  });
  const treeKeyboard = setUpTreeKeyboard(root);
  root.addEventListener('click', selectRow);
  root.addEventListener('focusin', selectRow);
  copyPathButton.addEventListener('click', () => copyToClipboard(selectedPath.textContent, 'Copied path', selectedPath));
  copyValueButton.addEventListener('click', copyValue);
  expandToggle.addEventListener('click', toggleExpansion);
  // The ▾ beside it: a menu of levels (1, 2, 3, All)
  createPopupMenu({
    menu: expandMenu,
    button: expandMenuButton,
    anchor: expandControls,
    onChoose: (level) => expandTo(level === 'all' ? Infinity : Number(level)),
  });

  return { setVisible, show, focusSearch };
}
