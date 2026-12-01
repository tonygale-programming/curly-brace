/**
 * The tree view and its controls: showing the tree for the current JSON, selecting a key,
 * the path bar with Copy path and Copy value, and the Expand all / Collapse all button with its
 * menu of levels (1, 2, 3, All).
 * The tree itself is drawn by tree-view.js.
 */
import { renderTree, expandToLevel, selectNode, EXPAND_ALL_LIMIT } from './tree-view.js';
import { stringifyJson } from './json-engine.js';
import { showToast, copyToClipboard } from './notifications.js';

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
  const menuItems = [...expandMenu.querySelectorAll('[role="menuitem"]')];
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

  /* The ▾ menu of levels. The browser opens and closes it (popover), including Escape and
     clicks outside; this places it under the button and moves through it with the arrow keys. */
  function placeMenu(event) {
    if (event.newState !== 'open') return;
    const buttonBox = expandControls.getBoundingClientRect();
    expandMenu.style.top = `${buttonBox.bottom}px`;
    expandMenu.style.left = `${buttonBox.left}px`;
  }

  function moveThroughMenu(event) {
    const index = menuItems.indexOf(document.activeElement);
    const targets = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: menuItems.length - 1 };
    if (!(event.key in targets)) return;
    event.preventDefault();
    menuItems[(targets[event.key] + menuItems.length) % menuItems.length].focus();
  }

  function chooseLevel(event) {
    const item = event.target.closest('[data-level]');
    if (!item) return;
    expandMenu.hidePopover();
    expandMenuButton.focus();
    expandTo(item.dataset.level === 'all' ? Infinity : Number(item.dataset.level));
  }

  root.addEventListener('click', selectKey);
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') selectKey(event);
  });
  copyPathButton.addEventListener('click', () => copyToClipboard(selectedPath.textContent, 'Copied path', selectedPath));
  copyValueButton.addEventListener('click', copyValue);
  expandToggle.addEventListener('click', toggleExpansion);
  expandMenu.addEventListener('beforetoggle', placeMenu);
  expandMenu.addEventListener('toggle', (event) => {
    if (event.newState === 'open') menuItems[0].focus();
  });
  expandMenu.addEventListener('keydown', moveThroughMenu);
  expandMenu.addEventListener('click', chooseLevel);
  // Tabbing out of the menu closes it, as a click outside does
  expandMenu.addEventListener('focusout', (event) => {
    if (!expandMenu.contains(event.relatedTarget) && expandMenu.matches(':popover-open')) expandMenu.hidePopover();
  });

  return { setVisible, show };
}
