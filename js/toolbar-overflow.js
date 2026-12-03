/**
 * On a phone, all the buttons above the field share one group that wraps onto at most a few rows.
 * What doesn't fit moves into a ⋮ More menu at the end of the group, and comes back when there is room.
 *
 * Buttons that may move carry data-overflow="<rank>": rank 1 moves first, then 2, and so on. The
 * others (Format, Text · Tree, Expand all, Download, Copy) always stay. The menu is rebuilt from the
 * moved buttons each time it opens, so it always shows their current label, on/off state and whether
 * they are disabled. Choosing an item presses the original button, so everything else (shortcuts,
 * settings, undo) works exactly as before. On a wide screen nothing moves.
 */
import { createPopupMenu } from './popup-menu.js';

// After the label, on the right of the item; styles.css hides it while the item is not chosen or on
const CHECK_ICON = '<svg class="icon menu-check" viewBox="0 0 24 24" aria-hidden="true" data-lucide="check"><path d="M20 6 9 17l-5-5"/></svg>';

/**
 * @param container the group of buttons; on a phone its rows wrap
 * @param moreButton the ⋮ button at the end of the group; it opens `menu`
 * @param menu an empty element with role="menu" and the popover attribute
 * @param maxRows how many rows the group may take
 * @param phoneLayout a matchMedia list that matches while the phone layout is on
 */
export function createToolbarOverflow({ container, moreButton, menu, maxRows, phoneLayout }) {
  const movableControls = [...container.querySelectorAll('[data-overflow]')];
  const controlsInMovingOrder = movableControls.toSorted((first, second) => first.dataset.overflow - second.dataset.overflow);
  const itemTargets = new Map(); // a menu item's data-value → the element it presses

  /** Taller than maxRows rows of controls (all the same height) and the gaps between them */
  function hasTooManyRows() {
    const style = getComputedStyle(container);
    const rowHeight = parseFloat(style.getPropertyValue('--control-height'));
    const rowGap = parseFloat(style.rowGap) || 0;
    const tallestAllowed = maxRows * rowHeight + (maxRows - 1) * rowGap;
    return container.getBoundingClientRect().height > tallestAllowed + 1;
  }

  /** Puts every control back, then moves them into the menu in rank order until the group fits. */
  function fitRows() {
    movableControls.forEach((control) => control.classList.remove('is-in-overflow'));
    moreButton.classList.remove('is-needed');
    if (!phoneLayout.matches || !hasTooManyRows()) return;

    moreButton.classList.add('is-needed');
    for (const control of controlsInMovingOrder.filter((each) => !each.hidden)) {
      control.classList.add('is-in-overflow');
      if (!hasTooManyRows()) return;
    }
  }

  function createItem({ role, value, label, isDisabled, checked, iconHtml }) {
    const item = document.createElement('button');
    item.type = 'button';
    item.setAttribute('role', role);
    item.dataset.value = value;
    item.disabled = isDisabled;
    if (checked !== undefined) item.setAttribute('aria-checked', checked);
    if (iconHtml) item.insertAdjacentHTML('afterbegin', iconHtml);
    item.append(label);
    if (checked !== undefined) item.insertAdjacentHTML('beforeend', CHECK_ICON);
    return item;
  }

  /** Adds a divider, but never at the top or right after another one (two choice groups in a row share one). */
  function addDivider() {
    if (!menu.lastElementChild || menu.lastElementChild.matches('.menu-divider')) return;
    const divider = document.createElement('div');
    divider.className = 'menu-divider';
    divider.setAttribute('role', 'separator');
    menu.append(divider);
  }

  /** A control with its own menu (Indent) shows that menu's choices under a heading. */
  function addChoices(control, choicesMenu) {
    addDivider();
    const heading = document.createElement('div');
    heading.className = 'menu-heading';
    heading.setAttribute('role', 'presentation');
    heading.textContent = choicesMenu.getAttribute('aria-label');
    menu.append(heading);

    for (const choice of choicesMenu.querySelectorAll('[data-value]')) {
      const value = `${control.id}:${choice.dataset.value}`;
      itemTargets.set(value, choice);
      menu.append(createItem({
        role: 'menuitemradio',
        value,
        label: choice.textContent.trim(),
        isDisabled: control.disabled,
        checked: choice.getAttribute('aria-checked'),
      }));
    }
    addDivider();
  }

  function addItem(control) {
    // Open file is a label around the real file input; pressing the input opens the file picker
    const target = control.querySelector('input[type="file"]') ?? control;
    const isToggle = control.hasAttribute('aria-pressed');
    itemTargets.set(control.id, target);
    menu.append(createItem({
      role: isToggle ? 'menuitemcheckbox' : 'menuitem',
      value: control.id,
      label: control.textContent.trim(),
      isDisabled: Boolean(control.disabled),
      checked: isToggle ? control.getAttribute('aria-pressed') : undefined,
      iconHtml: control.querySelector('.icon')?.outerHTML, // a toggle's first icon is its "off" look
    }));
  }

  function buildMenu(event) {
    if (event.newState !== 'open') return;
    menu.replaceChildren();
    itemTargets.clear();
    for (const control of movableControls.filter((each) => each.classList.contains('is-in-overflow'))) {
      const choicesMenu = control.dataset.overflowChoices && document.getElementById(control.dataset.overflowChoices);
      if (choicesMenu) addChoices(control, choicesMenu);
      else addItem(control);
    }
    if (menu.lastElementChild?.matches('.menu-divider')) menu.lastElementChild.remove();
  }

  menu.addEventListener('beforetoggle', buildMenu); // before the popup menu reads the items
  createPopupMenu({ menu, button: moreButton, onChoose: (value) => itemTargets.get(value)?.click() });

  // Fit again when the window resizes or switches layout, when the web fonts arrive, and when a control
  // changes: a new label (Indent, Expand all / Collapse all), the view switching which controls are
  // shown, or Download and Copy moving in.
  new ResizeObserver(fitRows).observe(container);
  phoneLayout.addEventListener('change', fitRows);
  document.fonts?.ready.then(fitRows);
  // The observer collects all of a change's mutations and runs once, before the page is drawn.
  // fitRows itself only changes classes, which it doesn't watch, so it can't set itself off again.
  new MutationObserver(fitRows).observe(container, {
    subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'aria-expanded'],
  });
}
