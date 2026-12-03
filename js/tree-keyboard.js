/**
 * Moving through the tree with the keyboard, the way a file tree works:
 *   ↓ ↑        the next or previous key that can be seen
 *   →          opens a closed branch; on an open one, goes to its first child
 *   ←          closes an open branch; otherwise goes to the branch it is in
 *   Home, End  the first and the last key
 *   Enter, Space  open or close a branch
 *
 * Only one key in the tree is a Tab stop (the last one moved to), so Tab passes the tree in one step
 * instead of stopping at every key. The tree is walked through the page itself, so a search, which
 * draws only some branches, and branches that are still closed need nothing special.
 */
import { setBranchOpen } from './tree-view.js';

/** A tree node is a <details> (object or array) or a .tree-leaf; its key is the first .tree-key in its row. */
const nodeOf = (key) => {
  const row = key.parentElement;
  return row.matches('summary') ? row.parentElement : row;
};
const keyOf = (node) => node.querySelector(':scope > summary > .tree-key, :scope > .tree-key');
const isBranch = (node) => node.matches('details');
const childNodes = (node) => [...(node.querySelector(':scope > .tree-children')?.children ?? [])];

/** The parent branch, or null at the top. */
function parentOf(node, root) {
  const parent = node.parentElement.closest('details');
  return parent && root.contains(parent) ? parent : null;
}

/** The last key that can be seen inside a node: down through its open branches, last child each time. */
function lastShownIn(node) {
  let current = node;
  while (isBranch(current) && current.open && childNodes(current).length > 0) current = childNodes(current).at(-1);
  return current;
}

function nextShown(node, root) {
  if (isBranch(node) && node.open && childNodes(node).length > 0) return childNodes(node)[0];
  for (let current = node; current; current = parentOf(current, root)) {
    if (current.nextElementSibling) return current.nextElementSibling;
  }
  return null;
}

function previousShown(node, root) {
  if (node.previousElementSibling) return lastShownIn(node.previousElementSibling);
  return parentOf(node, root);
}

/**
 * @param root the element the tree is drawn in. A key that gets focus is selected by the panel, so moving selects.
 */
export function setUpTreeKeyboard(root) {
  /** Makes this key the tree's one Tab stop. */
  function makeTabStop(key) {
    root.querySelectorAll('.tree-key[tabindex="0"]').forEach((other) => { if (other !== key) other.tabIndex = -1; });
    key.tabIndex = 0;
  }

  function moveTo(node) {
    if (!node) return;
    const key = keyOf(node);
    makeTabStop(key);
    key.focus();
  }

  function openOrClose(node, isOpen) {
    if (isBranch(node)) setBranchOpen(node, isOpen);
  }

  const KEY_ACTIONS = {
    ArrowDown: (node) => moveTo(nextShown(node, root)),
    ArrowUp: (node) => moveTo(previousShown(node, root)),
    ArrowRight: (node) => {
      if (!isBranch(node)) return;
      if (!node.open) openOrClose(node, true);
      else moveTo(childNodes(node)[0]);
    },
    ArrowLeft: (node) => {
      if (isBranch(node) && node.open) openOrClose(node, false);
      else moveTo(parentOf(node, root));
    },
    Home: () => moveTo(root.firstElementChild),
    End: () => moveTo(lastShownIn(root.firstElementChild)),
    Enter: (node) => openOrClose(node, !node.open),
    ' ': (node) => openOrClose(node, !node.open),
  };

  // A click on a row's brackets focuses the row (its <summary>) rather than its key; the keys work from there too
  root.addEventListener('keydown', (event) => {
    const action = KEY_ACTIONS[event.key];
    const { target } = event;
    if (!action || !target.matches('.tree-key, summary') || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    action(target.matches('summary') ? target.parentElement : nodeOf(target));
  });

  // A click on a key makes it the Tab stop too. A screen reader reads the whole row: key and value.
  root.addEventListener('focusin', (event) => {
    const key = event.target;
    if (!key.matches('.tree-key')) return;
    makeTabStop(key);
    key.setAttribute('aria-label', key.parentElement.textContent);
  });

  // Closing a branch with the mouse would hide the Tab stop inside it: the branch's own key takes over.
  // (toggle doesn't bubble, so it is caught on its way down)
  root.addEventListener('toggle', (event) => {
    const branch = event.target;
    keyOf(branch)?.setAttribute('aria-expanded', String(branch.open));
    if (branch.open) return;
    const hiddenStop = branch.querySelector(':scope > .tree-children .tree-key[tabindex="0"]');
    if (!hiddenStop) return;
    const hadFocus = hiddenStop === document.activeElement;
    makeTabStop(keyOf(branch));
    if (hadFocus) keyOf(branch).focus();
  }, true);

  /** From the search box: the first key whose row has a match, or the top of the tree. */
  function focusFirstMatch() {
    const match = root.querySelector('mark');
    moveTo(match ? nodeOf(keyOf(match.closest('details, .tree-leaf'))) : root.firstElementChild);
  }

  return { focusFirstMatch };
}

/**
 * The Text · Tree switch: ← and → (and Home, End) move between the two and show the view,
 * as tabs do. Only the shown one is a Tab stop.
 * @param tabs the tab buttons, in order
 * @param onChoose called with the tab to show
 */
export function setUpTabKeys(tabs, { onChoose }) {
  const enabledTabs = () => tabs.filter((tab) => !tab.disabled);
  const MOVES = {
    ArrowRight: (index, count) => (index + 1) % count,
    ArrowLeft: (index, count) => (index - 1 + count) % count,
    Home: () => 0,
    End: (index, count) => count - 1,
  };

  for (const tab of tabs) {
    tab.addEventListener('keydown', (event) => {
      const move = MOVES[event.key];
      if (!move || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const choices = enabledTabs();
      const target = choices[move(choices.indexOf(tab), choices.length)];
      if (!target || target === tab) return;
      onChoose(target);
      target.focus();
    });
  }
}

/** Keeps the shown tab as the only Tab stop of the switch. */
export function showTabStop(tabs) {
  for (const tab of tabs) tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
}
