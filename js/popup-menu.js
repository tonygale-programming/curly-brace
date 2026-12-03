/**
 * A small menu that opens under its button: the Indent choices, the tree's levels, and ⋮ More.
 *
 * The browser shows and hides it (the `popover` attribute, opened by the button's `popovertarget`),
 * including Escape and clicks outside. This module places it under the button, moves through it
 * with the arrow keys, closes it when focus leaves, and reports the item chosen.
 */

/**
 * @param menu the element with role="menu" and the popover attribute; its items carry data-value
 *             (read each time it opens, so a menu may rebuild its items in a beforetoggle listener)
 * @param button the button that opens it; focus returns there after a choice
 * @param anchor the element the menu lines up under (the button, or the pill it is part of)
 * @param onChoose called with the chosen item's data-value
 * @returns { setChosen(value) } marks one item of a menu of choices (role="menuitemradio") as chosen
 */
export function createPopupMenu({ menu, button, anchor = button, onChoose }) {
  // Disabled items can't take focus, so the arrow keys skip them
  const getItems = () => [...menu.querySelectorAll('[data-value]:not(:disabled)')];

  function placeUnderAnchor(event) {
    if (event.newState !== 'open') return;
    const anchorBox = anchor.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    menu.style.top = `${anchorBox.bottom}px`;
    // styles.css limits the menu to the room below this, so a long one scrolls instead of running off the screen
    menu.style.setProperty('--menu-top', `${anchorBox.bottom}px`);
    // On the right half of the window the menu opens leftwards, so it never runs off the edge
    const opensLeftwards = anchorBox.left > viewportWidth / 2;
    menu.style.left = opensLeftwards ? 'auto' : `${anchorBox.left}px`;
    menu.style.right = opensLeftwards ? `${viewportWidth - anchorBox.right}px` : 'auto';
  }

  // A menu of choices (Indent, Text size) opens on the chosen one; any other menu, such as ⋮ More
  // with its mix of buttons and choices, on its first item
  function focusFirstItem(event) {
    if (event.newState !== 'open') return;
    const items = getItems();
    const isMenuOfChoices = items.every((item) => item.getAttribute('role') === 'menuitemradio');
    const chosenItem = isMenuOfChoices ? items.find((item) => item.getAttribute('aria-checked') === 'true') : undefined;
    (chosenItem ?? items[0])?.focus();
  }

  function moveThroughItems(event) {
    const items = getItems();
    const index = items.indexOf(document.activeElement);
    const targets = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 };
    if (!(event.key in targets)) return;
    event.preventDefault();
    items[(targets[event.key] + items.length) % items.length].focus();
  }

  function choose(event) {
    const item = event.target.closest('[data-value]');
    if (!item) return;
    // The ⋮ menu also chooses through a closed menu whose button is out of sight; then focus stays on ⋮
    if (menu.matches(':popover-open')) {
      menu.hidePopover();
      button.focus();
    }
    onChoose(item.dataset.value);
  }

  // Tabbing out of the menu closes it, as a click outside does
  function closeWhenFocusLeaves(event) {
    if (!menu.contains(event.relatedTarget) && menu.matches(':popover-open')) menu.hidePopover();
  }

  menu.addEventListener('beforetoggle', placeUnderAnchor);
  menu.addEventListener('toggle', focusFirstItem);
  menu.addEventListener('keydown', moveThroughItems);
  menu.addEventListener('click', choose);
  menu.addEventListener('focusout', closeWhenFocusLeaves);

  return {
    setChosen(value) {
      for (const item of menu.querySelectorAll('[data-value]')) item.setAttribute('aria-checked', String(item.dataset.value === value));
    },
  };
}
