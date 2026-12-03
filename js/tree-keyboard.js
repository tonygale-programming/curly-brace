/**
 * Moving through the tree with the keyboard, the way a file tree works:
 *   ↓ ↑        the next or previous row that can be seen
 *   →          opens a closed branch; on an open one, goes to its first child
 *   ←          closes an open branch; otherwise goes to the branch it is in
 *   Home, End  the first and the last row
 *   Enter, Space  open or close a branch
 *
 * The rows (a branch's <summary>, or a .tree-leaf) are the treeitems that take focus. Only one is a Tab stop
 * (the last one moved to), so Tab passes the tree in one step instead of stopping at every row.
 * The tree is walked through the page itself, so a search, which draws only some branches, and branches
 * that are still closed need nothing special. A move touches only the rows next to it, never the whole tree,
 * so holding ↓ stays smooth in a file with 100,000 items.
 */
import { setBranchOpen } from './tree-view.js';

/** A tree node is a <details> (object or array) or a .tree-leaf; its row is the <summary> or the leaf itself. */
const isBranch = (node) => node.matches('details');
const rowOf = (node) => (isBranch(node) ? node.firstElementChild : node);
const nodeOf = (row) => (row.matches('summary') ? row.parentElement : row);
const childListOf = (node) => node.lastElementChild?.matches('.tree-children') ? node.lastElementChild : null;
const firstChildOf = (node) => (isBranch(node) && node.open ? childListOf(node)?.firstElementChild ?? null : null);

/** The parent branch, or null at the top. */
function parentOf(node, root) {
  const parent = node.parentElement.closest('details');
  return parent && root.contains(parent) ? parent : null;
}

/** The last row that can be seen inside a node: down through its open branches, last child each time. */
function lastShownIn(node) {
  let current = node;
  while (firstChildOf(current)) current = childListOf(current).lastElementChild;
  return current;
}

function nextShown(node, root) {
  const firstChild = firstChildOf(node);
  if (firstChild) return firstChild;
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
 * @param root the element the tree is drawn in. A row that gets focus is selected by the panel, so moving selects.
 */
export function setUpTreeKeyboard(root) {
  // The row that is the Tab stop. A redraw replaces the rows, and the new top row is the Tab stop then.
  let tabStop = null;

  function currentTabStop() {
    if (!tabStop?.isConnected || !root.contains(tabStop)) tabStop = root.querySelector('[role="treeitem"][tabindex="0"]');
    return tabStop;
  }

  function makeTabStop(row) {
    const previous = currentTabStop();
    if (previous === row) return;
    if (previous) previous.tabIndex = -1;
    row.tabIndex = 0;
    tabStop = row;
  }

  function moveTo(node) {
    if (!node) return;
    const row = rowOf(node);
    if (!row.checkVisibility()) return; // a row in a closed branch can't take focus, so it mustn't take the Tab stop
    makeTabStop(row);
    row.focus();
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
      else moveTo(firstChildOf(node));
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

  root.addEventListener('keydown', (event) => {
    const action = KEY_ACTIONS[event.key];
    const { target } = event;
    if (!action || target.getAttribute('role') !== 'treeitem' || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    action(nodeOf(target));
  });

  // A click on a row makes it the Tab stop too
  root.addEventListener('focusin', (event) => {
    if (event.target.getAttribute('role') === 'treeitem') makeTabStop(event.target);
  });

  // Closing a branch with the mouse would hide the Tab stop inside it: the branch's own row takes over.
  // (toggle doesn't bubble, so it is caught on its way down)
  root.addEventListener('toggle', (event) => {
    const branch = event.target;
    const branchRow = branch.firstElementChild;
    branchRow.setAttribute('aria-expanded', String(branch.open));
    const stop = currentTabStop();
    if (branch.open || !stop || stop === branchRow || !branch.contains(stop)) return;
    const hadFocus = stop.contains(document.activeElement);
    makeTabStop(branchRow);
    if (hadFocus) branchRow.focus();
  }, true);

  /** From the search box: the first row with a match that can be seen, or the top of the tree. */
  function focusFirstMatch() {
    for (const match of root.querySelectorAll('mark')) {
      if (match.checkVisibility()) {
        moveTo(nodeOf(match.closest('[role="treeitem"]')));
        return;
      }
    }
    moveTo(root.firstElementChild);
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
