/**
 * A small menu that opens under its button: the Indent choices and the tree's levels.
 *
 * The browser shows and hides it (the `popover` attribute, opened by the button's `popovertarget`),
 * including Escape and clicks outside. This module places it under the button, moves through it
 * with the arrow keys, closes it when focus leaves, and reports the item chosen.
 */

/**
 * @param menu the element with role="menu" and the popover attribute; its items carry data-value
 * @param button the button that opens it; focus returns there after a choice
 * @param anchor the element the menu lines up under (the button, or the pill it is part of)
 * @param onChoose called with the chosen item's data-value
 * @returns { setChosen(value) } marks one item of a menu of choices (role="menuitemradio") as chosen
 */
export function createPopupMenu({ menu, button, anchor = button, onChoose }) {
  const items = [...menu.querySelectorAll('[data-value]')];

  function placeUnderAnchor(event) {
    if (event.newState !== 'open') return;
    const anchorBox = anchor.getBoundingClientRect();
    menu.style.top = `${anchorBox.bottom}px`;
    menu.style.left = `${anchorBox.left}px`;
  }

  // The chosen item gets focus, or the first one in a menu of actions
  function focusFirstItem(event) {
    if (event.newState !== 'open') return;
    const chosenItem = items.find((item) => item.getAttribute('aria-checked') === 'true');
    (chosenItem ?? items[0]).focus();
  }

  function moveThroughItems(event) {
    const index = items.indexOf(document.activeElement);
    const targets = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 };
    if (!(event.key in targets)) return;
    event.preventDefault();
    items[(targets[event.key] + items.length) % items.length].focus();
  }

  function choose(event) {
    const item = event.target.closest('[data-value]');
    if (!item) return;
    menu.hidePopover();
    button.focus();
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
      for (const item of items) item.setAttribute('aria-checked', String(item.dataset.value === value));
    },
  };
}
