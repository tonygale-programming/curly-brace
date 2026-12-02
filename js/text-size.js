/**
 * Text size for the code: the field, its line numbers and the tree (the buttons stay as they are).
 * Four sizes, chosen from a menu beside Indent and remembered in this browser, like the theme.
 *
 * The size is set as data-text-size on <html>, and styles.css turns it into font sizes and line heights.
 * A small script in index.html applies a saved size before the page draws, so the text never jumps.
 */
import { createPopupMenu } from './popup-menu.js';
import { saveSetting } from './storage.js';

const NORMAL_SIZE = 'normal'; // needs no attribute

/**
 * @param button the Text size button; it opens `menu`
 * @param menu the menu of sizes, one item per size with data-value (small, normal, large, extra-large)
 */
export function createTextSizeControl({ button, menu }) {
  const popupMenu = createPopupMenu({ menu, button, onChoose: changeSize });

  /** Names the size on the button, for screen readers, and ticks it in the menu. */
  function showSize(size) {
    const label = menu.querySelector(`[data-value="${size}"]`).textContent.trim();
    button.setAttribute('aria-label', `Text size: ${label}`);
    popupMenu.setChosen(size);
  }

  function changeSize(size) {
    if (size === NORMAL_SIZE) delete document.documentElement.dataset.textSize;
    else document.documentElement.dataset.textSize = size;
    saveSetting('text-size', size);
    showSize(size);
  }

  showSize(document.documentElement.dataset.textSize ?? NORMAL_SIZE);
}
