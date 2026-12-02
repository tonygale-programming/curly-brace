/**
 * The tree view and its controls: showing the tree for the current JSON, selecting a key,
 * the path bar with Copy path and Copy value, and the Expand all / Collapse all button with its
 * menu of levels (1, 2, 3, All).
 * The tree itself is drawn by tree-view.js.
 */
import { renderTree, expandToLevel, selectNode, EXPAND_ALL_LIMIT } from './tree-view.js';
import { stringifyJson } from './json-engine.js';
import { showToast, copyToClipboard } from './notifications.js';
import { createPopupMenu } from './popup-menu.js';

/**
 * @param elements { view, root, pathBar, selectedPath, expandControls, expandToggle, expandMenuButton, expandMenu,
 *                   copyPathButton, copyValueButton }
 * @param getIndent returns the indent chosen in the toolbar, used by Copy value
 */
export function createTreePanel(elements, { getIndent }) {
  const {
    view, root, pathBar, selectedPath, expandControls, expandToggle, expandMenuButton, expandMenu,
    copyPathButton, copyValueButton,
  } = elements;
  let shownText = null;
  let selectedValue;

  /** Shows or hides the tree with its path bar and Expand controls. */
  function setVisible(isVisible) {
    view.hidden = !isVisible;
    pathBar.hidden = !isVisible;
    expandControls.hidden = !isVisible;
  }

  /** Draws the tree for this JSON. Switching views back and forth keeps the tree as it was. */
  function show(data, sourceText) {
    if (sourceText === shownText) return;
    shownText = sourceText;
    renderTree(root, data);
    selectedPath.textContent = '$';
    selectedValue = data;
    expandToggle.setAttribute('aria-expanded', 'false');
    // A single value such as 42 or "text" has nothing to open
    const hasNothingToOpen = !root.querySelector('details');
    expandToggle.disabled = hasNothingToOpen;
    expandMenuButton.disabled = hasNothingToOpen;
  }

  function selectKey(event) {
    if (!event.target.classList.contains('tree-key')) return;
    event.preventDefault();
    const selection = selectNode(root, event.target);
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

  root.addEventListener('click', selectKey);
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') selectKey(event);
  });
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

  return { setVisible, show };
}
