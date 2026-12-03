/**
 * Curly Brace JSON Formatter: entry point.
 *
 * One field holds the JSON. Format, Minify and Stringify rewrite it in place (Ctrl/⌘+Z goes back),
 * and everything else follows whatever is in the field: the status row, the error card,
 * which buttons can be used, and the tree.
 */
import {
  readJson, stringifyJson, stringifyAsEscapedString, unwrapStringifiedJson, sortKeysDeep, repairJson, canRepair,
} from './json-engine.js';
import { readJsonLines, writeJsonLines, repairJsonLines } from './json-lines.js';
import { findSecrets } from './secret-detector.js';
import { getLineAndColumn } from './syntax-checker.js';
import { createEditor } from './editor.js';
import { createErrorCard } from './error-card.js';
import { createStatusBar } from './status-bar.js';
import { createTreePanel } from './tree-panel.js';
import { setUpTabKeys, showTabStop } from './tree-keyboard.js';
import { createPopupMenu } from './popup-menu.js';
import { createToolbarOverflow } from './toolbar-overflow.js';
import { createTextSizeControl } from './text-size.js';
import { createSortMemory } from './sort-memory.js';
import { readFileAsText, acceptDroppedFiles } from './files.js';
import { showToast, copyToClipboard, LONG_TOAST_MS } from './notifications.js';
import { bindShortcuts, setUpShortcutsDialog } from './keyboard.js';
import { saveTextAsFile } from './download.js';
import { loadSetting, saveSetting, loadDraft, saveDraft, migrateOldSettings } from './storage.js';
import { toggleTheme } from './theme.js';
import { enableOfflineUse } from './offline.js';

const TYPING_DELAY_MS = 180;
const MAX_SAVED_DRAFT_LENGTH = 500_000; // characters; larger inputs are not kept on reload
const BYTE_ORDER_MARK = /^\uFEFF/; // some editors put this invisible mark at the start of a file
const DEFAULT_FILE_NAME = 'curly-brace.json';

const SAMPLE_JSON = '{"order":{"id":"ORD-20419","placedAt":"2026-11-08T09:41:27Z","status":"shipped","customer":{"name":"Mara Lindqvist","email":"mara@example.com","loyaltyTier":"gold"},"items":[{"sku":"KB-7720","title":"Mechanical keyboard, 75% layout","qty":1,"unitPrice":129.0},{"sku":"CB-0031","title":"Braided USB-C cable, 2 m","qty":2,"unitPrice":14.5}],"shipping":{"carrier":"DHL","tracking":"JD014600006281990","address":{"line1":"Sveavägen 44","city":"Stockholm","postcode":"111 34","country":"SE"}},"totals":{"subtotal":158.0,"shipping":0,"tax":39.5,"currency":"EUR"},"giftWrap":false,"notes":null}}';

const getElement = (id) => document.getElementById(id);

const elements = {
  editorPane: getElement('editor-pane'),
  editor: getElement('editor'),
  input: getElement('json-input'),
  fileInput: getElement('file-input'),
  formatButton: getElement('format-button'),
  minifyButton: getElement('minify-button'),
  stringifyButton: getElement('stringify-button'),
  indentButton: getElement('indent-button'),
  indentLabel: getElement('indent-label'),
  indentMenu: getElement('indent-menu'),
  sortKeysButton: getElement('sort-keys-button'),
  wrapButton: getElement('wrap-button'),
  sampleButton: getElement('sample-button'),
  repairButton: getElement('repair-button'),
  clearButton: getElement('clear-button'),
  textTab: getElement('text-tab'),
  treeTab: getElement('tree-tab'),
  errorRepairButton: getElement('error-repair-button'),
  errorShowButton: getElement('error-show-button'),
  downloadButton: getElement('download-button'),
  copyButton: getElement('copy-button'),
  themeButton: getElement('theme-button'),
  shortcutsButton: getElement('shortcuts-button'),
  shortcutsDialog: getElement('shortcuts-dialog'),
};

const editor = createEditor({
  container: elements.editor,
  input: elements.input,
  highlight: getElement('editor-highlight'),
  gutter: getElement('editor-gutter'),
});

const errorCard = createErrorCard({
  card: getElement('error-card'),
  title: getElement('error-title'),
  message: getElement('error-message'),
  snippet: getElement('error-snippet'),
  repairButton: elements.errorRepairButton,
});

const statusBar = createStatusBar({
  chip: getElement('status-chip'),
  label: getElement('status-label'),
  stats: getElement('stats'),
  cursorPosition: getElement('cursor-position'),
  secretNote: getElement('secret-note'),
  secretNoteText: getElement('secret-note-text'),
});

const treePanel = createTreePanel({
  view: getElement('tree-view'),
  root: getElement('tree-root'),
  searchBar: getElement('tree-search'),
  searchInput: getElement('tree-search-input'),
  searchCount: getElement('tree-search-count'),
  searchClearButton: getElement('tree-search-clear'),
  pathBar: getElement('path-bar'),
  selectedPath: getElement('selected-path'),
  expandControls: getElement('expand-controls'),
  expandToggle: getElement('expand-toggle'),
  expandMenuButton: getElement('expand-menu-button'),
  expandMenu: getElement('expand-menu'),
  copyPathButton: getElement('copy-path-button'),
  copyValueButton: getElement('copy-value-button'),
}, { getIndent });

const sortMemory = createSortMemory();

const state = {
  lastAction: 'format', // 'format', 'minify' or 'stringify': re-applied when Sort keys changes
  parsed: null,         // { data, isStringified, isJsonLines, treeData } while the field holds valid JSON or JSON Lines
  errorLocation: null,  // { position, line, column } while it doesn't
  isBrokenJsonLines: false, // the error is in one record of JSON Lines, so Repair fixes records one by one
  view: 'text',         // 'text' or 'tree'
  fileName: DEFAULT_FILE_NAME,
};

let typingTimer = null;

/* ---------- Following the field ---------- */

function getFieldText() {
  return editor.getText().replace(BYTE_ORDER_MARK, '');
}

/** Checks the field and updates everything that depends on it. */
function refresh() {
  clearTimeout(typingTimer);
  const text = getFieldText();
  state.parsed = null;
  state.errorLocation = null;
  state.isBrokenJsonLines = false;

  if (!text.trim()) {
    statusBar.showWaiting();
    errorCard.hide();
    editor.markErrorLine(null);
  } else {
    const { data, error } = readJson(text);
    // Text that is not one JSON value may be JSON Lines: one record per line, as in logs
    const jsonLines = error ? readJsonLines(text) : null;

    if (!error) {
      // The tree shows what Stringify wrapped, like Format reads it, rather than one long string
      const innerData = unwrapStringifiedJson(data);
      state.parsed = { data, isStringified: innerData !== null, isJsonLines: false, treeData: innerData ?? data };
    } else if (jsonLines?.records) {
      state.parsed = { data: jsonLines.records, isStringified: false, isJsonLines: true, treeData: jsonLines.records };
    }

    if (state.parsed) {
      errorCard.hide();
      editor.markErrorLine(null);
      statusBar.showValid(text, state.parsed.treeData, { isJsonLines: state.parsed.isJsonLines });
    } else {
      const shownError = jsonLines?.error ?? error;
      state.isBrokenJsonLines = Boolean(jsonLines?.error);
      state.errorLocation = errorCard.show(text, shownError, { canRepair: canRepair && shownError.repairable });
      editor.markErrorLine(state.errorLocation.line);
      statusBar.showInvalid({ isJsonLines: state.isBrokenJsonLines });
    }
  }
  statusBar.showSecrets(findSecrets(text));

  // Leave the tree if the JSON stopped being valid; otherwise this redraws it for the new text
  showView(state.view === 'tree' && state.parsed ? 'tree' : 'text');
}

/** A control that can't do anything right now is disabled, rather than explaining after the click. */
function updateButtons() {
  const isValid = Boolean(state.parsed);
  const isInvalid = Boolean(state.errorLocation);
  // Format, Minify, Stringify and Indent only shape the text, which the tree view hides.
  // Sort keys stays, because it reorders the tree too.
  const canShapeText = isValid && state.view === 'text';

  for (const button of [elements.downloadButton, elements.copyButton, elements.treeTab]) button.disabled = !isValid;
  elements.formatButton.disabled = !canShapeText;
  elements.minifyButton.disabled = !canShapeText;
  // Text that Stringify made is already one escaped string; stringifying it again would only add backslashes.
  // JSON Lines are many values, which one string can't hold.
  elements.stringifyButton.disabled = !canShapeText || Boolean(state.parsed?.isStringified || state.parsed?.isJsonLines);
  elements.indentButton.disabled = state.view === 'tree';
  elements.repairButton.disabled = !(isInvalid && canRepair);
  elements.clearButton.disabled = !getFieldText().trim();
}

function keepDraft(text) {
  if (text.length <= MAX_SAVED_DRAFT_LENGTH) saveDraft(text);
}

function handleTyping() {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => {
    refresh();
    keepDraft(editor.getText());
  }, TYPING_DELAY_MS);
}

/** Replaces the field's text (Ctrl/⌘+Z can bring the old one back) and updates everything. */
function replaceFieldText(text) {
  editor.setText(text);
  refresh();
  keepDraft(text);
}

/* ---------- Format, Minify, Stringify ---------- */

function getIndent() {
  const choice = elements.indentButton.dataset.value;
  return choice === 'tab' ? '\t' : Number(choice);
}

const isSortingKeys = () => elements.sortKeysButton.getAttribute('aria-pressed') === 'true';

/** @param isJsonLines data is a list of JSON Lines records, written back as records */
function buildOutput(data, action, isJsonLines = false) {
  const orderedData = isSortingKeys() ? sortKeysDeep(data) : data;
  if (isJsonLines) return writeJsonLines(orderedData, action === 'minify' ? undefined : getIndent());
  if (action === 'minify') return stringifyJson(orderedData);
  if (action === 'stringify') return stringifyAsEscapedString(orderedData);
  return stringifyJson(orderedData, getIndent());
}

/** Format or Minify, whichever was pressed last; pasting and opening JSON do it again. Format at first. */
function rememberedOutput() {
  return loadSetting('output') === 'minify' ? 'minify' : 'format';
}

/** The Format and Minify buttons: do it, and remember it for the next paste or file. */
function formatOrMinify(action) {
  saveSetting('output', action);
  applyAction(action);
}

/** Rewrites the field as formatted, minified or stringified JSON. */
function applyAction(action) {
  refresh();
  if (!state.parsed) return;

  // Every action starts from the real data, unwrapping text that Stringify made. That lets Format undo a
  // Stringify, and makes pressing Stringify twice give the same result instead of more backslashes.
  const { data, isJsonLines } = state.parsed;
  if (isJsonLines && action === 'stringify') return;
  const sourceData = isJsonLines ? data : unwrapStringifiedJson(data) ?? data;
  const isSorting = isSortingKeys();
  if (isSorting) sortMemory.beforeSorting(editor.getText(), sourceData);

  state.lastAction = action;
  const output = buildOutput(sourceData, action, isJsonLines);
  replaceFieldText(output);
  if (isSorting) sortMemory.afterSorting(output);
}

/** Wraps long lines to the field's width; remembered like the theme. */
function setWrapping(isOn) {
  elements.wrapButton.setAttribute('aria-pressed', String(isOn));
  editor.setWrapped(isOn);
}

function toggleWrapping() {
  const isOn = elements.wrapButton.getAttribute('aria-pressed') !== 'true';
  setWrapping(isOn);
  saveSetting('wrap', isOn ? '1' : '');
}

/* ---------- Indent: a button with a menu of 2 spaces, 4 spaces, Tabs ---------- */

const indentMenu = createPopupMenu({
  menu: elements.indentMenu,
  button: elements.indentButton,
  onChoose: changeIndent,
});

/** Shows the indent on the button and ticks it in the menu. */
function showIndent(value) {
  const label = elements.indentMenu.querySelector(`[data-value="${value}"]`).textContent;
  elements.indentButton.dataset.value = value;
  elements.indentButton.setAttribute('aria-label', `Indent: ${label}`);
  elements.indentLabel.textContent = label;
  indentMenu.setChosen(value);
}

function changeIndent(value) {
  showIndent(value);
  saveSetting('indent', value);
  if (state.parsed) applyAction('format');
}

/** On: sorts the keys. Off: brings the earlier order back, unless the JSON was edited in between. */
function toggleSortKeys() {
  const isOn = !isSortingKeys();
  elements.sortKeysButton.setAttribute('aria-pressed', String(isOn));
  saveSetting('sort', isOn ? '1' : '');
  if (!state.parsed) return;

  // JSON Lines can't be stringified, so after a Stringify elsewhere they are formatted
  const action = state.parsed.isJsonLines && state.lastAction === 'stringify' ? 'format' : state.lastAction;
  if (isOn) {
    applyAction(action);
    return;
  }
  const unsortedData = sortMemory.takeUnsortedData(editor.getText());
  if (unsortedData !== null) replaceFieldText(buildOutput(unsortedData, action, state.parsed.isJsonLines));
}

/**
 * Pasting into an empty field, or over all of its text, formats it straight away (or minifies it, if
 * Minify was pressed last); one Undo brings back what was pasted.
 */
function handlePaste() {
  if (getFieldText().trim() && !editor.isAllSelected()) return;
  // The pasted text arrives after this event, so wait for it.
  setTimeout(() => {
    refresh();
    if (state.parsed) applyAction(rememberedOutput());
  }, 0);
}

/* ---------- Repair, Sample, Clear, files ---------- */

// Each of these goes through the editor's undoable replace, so Ctrl/⌘+Z brings the earlier text back.

function repairInput() {
  const text = editor.getText();
  let repairedText;
  try {
    // A broken record in JSON Lines is repaired on its own; the whole text would become one array
    repairedText = state.isBrokenJsonLines ? repairJsonLines(text) : repairJson(text);
  } catch (error) {
    const lineHint = typeof error.position === 'number'
      ? ` (line ${getLineAndColumn(text, error.position).line})`
      : '';
    showToast(`Could not repair this automatically${lineHint}. Fix it by hand using the error details.`,
      { durationMs: LONG_TOAST_MS });
    return;
  }
  if (repairedText === text) {
    showToast('Repair cannot fix this one. Fix it by hand using the error details.', { durationMs: LONG_TOAST_MS });
    return;
  }
  replaceFieldText(repairedText);
  showToast('Repaired');
}

function formattedSample() {
  return buildOutput(readJson(SAMPLE_JSON).data, 'format');
}

function loadSample() {
  state.fileName = DEFAULT_FILE_NAME;
  replaceFieldText(formattedSample());
  showToast('Sample loaded');
}

function clearField() {
  state.fileName = DEFAULT_FILE_NAME;
  replaceFieldText('');
  showToast('Cleared');
  elements.input.focus();
}

async function openFile(file) {
  if (!file) return;
  try {
    const text = await readFileAsText(file);
    state.fileName = file.name;
    replaceFieldText(text);
    if (state.parsed) applyAction(rememberedOutput());
    showToast(`Opened ${file.name}`);
  } catch (error) {
    showToast(error.message, { durationMs: LONG_TOAST_MS });
  }
}

function showErrorInInput() {
  if (!state.errorLocation) return;
  showView('text');
  editor.showPosition(state.errorLocation.position, state.errorLocation.line);
}

/* ---------- Text and Tree ---------- */

/* ---------- Cursor position ---------- */

let cursorFrame = null;

/** "Ln, Col" in the status row, for the text view while the field has text. */
function updateCursorPosition() {
  cursorFrame = null;
  const text = editor.getText();
  const isShown = state.view === 'text' && Boolean(text.trim());
  statusBar.showCursor(isShown ? getLineAndColumn(text, editor.getCursorOffset()) : null);
}

// Holding an arrow key moves the cursor many times a frame; counting lines once a frame is enough.
function scheduleCursorPosition() {
  cursorFrame ??= requestAnimationFrame(updateCursorPosition);
}

function showView(view) {
  const isTree = view === 'tree' && Boolean(state.parsed);
  state.view = isTree ? 'tree' : 'text';

  elements.textTab.setAttribute('aria-selected', String(!isTree));
  elements.treeTab.setAttribute('aria-selected', String(isTree));
  showTabStop([elements.textTab, elements.treeTab]);
  elements.editor.hidden = isTree;
  elements.wrapButton.hidden = isTree; // the tree's Expand / Collapse takes its place
  treePanel.setVisible(isTree);
  if (isTree) treePanel.show(state.parsed.treeData, editor.getText());
  updateButtons();
  updateCursorPosition();
}

function toggleView() {
  if (!elements.treeTab.disabled) showView(state.view === 'tree' ? 'text' : 'tree');
}

/** Opens the tree, if the JSON is valid, and puts the cursor in its search box. */
function searchTree() {
  if (elements.treeTab.disabled) return;
  showView('tree');
  treePanel.focusSearch();
}

/* ---------- Download and Copy ---------- */

function downloadField() {
  saveTextAsFile(editor.getText(), state.fileName);
  showToast(`Downloaded ${state.fileName}`);
}

function copyField() {
  copyToClipboard(editor.getText(), 'Copied', elements.input);
}

/* ---------- Shortcuts ---------- */

/** Presses a button the way a click would, so a shortcut does nothing while its button is disabled. */
function press(button) {
  if (!button.disabled && !button.hidden) button.click();
}

/* The one list of shortcuts: it drives the keys, the shortcuts window and the button tooltips. */
const SHORTCUTS = [
  { group: 'Change the JSON', label: 'Format', button: elements.formatButton, run: () => press(elements.formatButton),
    keys: [{ shift: true, option: true, key: 'F', code: 'KeyF' }, { command: true, key: 'Enter', code: 'Enter' }] },
  { group: 'Change the JSON', label: 'Minify', button: elements.minifyButton, run: () => press(elements.minifyButton),
    keys: [{ shift: true, option: true, key: 'M', code: 'KeyM' }] },
  { group: 'Change the JSON', label: 'Stringify', button: elements.stringifyButton, run: () => press(elements.stringifyButton),
    keys: [{ shift: true, option: true, key: 'S', code: 'KeyS' }] },
  { group: 'Change the JSON', label: 'Repair', button: elements.repairButton, run: () => press(elements.repairButton),
    keys: [{ shift: true, option: true, key: 'R', code: 'KeyR' }] },
  { group: 'Change the JSON', label: 'Undo the last change',
    keys: [{ command: true, key: 'Z' }] },
  { group: 'File', label: 'Open file', run: () => elements.fileInput.click(),
    keys: [{ command: true, key: 'O', code: 'KeyO' }] },
  { group: 'File', label: 'Download', button: elements.downloadButton, run: () => press(elements.downloadButton),
    keys: [{ command: true, key: 'S', code: 'KeyS' }] },
  { group: 'View', label: 'Switch Text / Tree', run: toggleView,
    keys: [{ shift: true, option: true, key: 'T', code: 'KeyT' }] },
  { group: 'View', label: 'Search the tree', run: searchTree, notWhileTyping: true,
    keys: [{ key: '/', character: '/' }] },
  { group: 'View', label: 'Wrap long lines', button: elements.wrapButton, run: () => press(elements.wrapButton),
    keys: [{ shift: true, option: true, key: 'W', code: 'KeyW' }] },
  { group: 'View', label: 'Show shortcuts', button: elements.shortcutsButton,
    run: () => elements.shortcutsDialog.showModal(), notWhileTyping: true,
    keys: [{ key: '?', character: '?' }] },
  // Shown in the shortcuts window only; tree-keyboard.js handles them while a key in the tree has focus
  { group: 'Tree', label: 'Next or previous key', keys: [{ key: '↓' }, { key: '↑' }] },
  { group: 'Tree', label: 'Open, or go into a branch', keys: [{ key: '→' }] },
  { group: 'Tree', label: 'Close, or go up to the branch', keys: [{ key: '←' }] },
  { group: 'Tree', label: 'First or last key', keys: [{ key: 'Home' }, { key: 'End' }] },
];

/* ---------- Events ---------- */

function bindEvents() {
  elements.input.addEventListener('input', handleTyping);
  elements.input.addEventListener('input', scheduleCursorPosition);
  // The field's own selectionchange isn't in every browser yet; the document's is.
  document.addEventListener('selectionchange', () => {
    if (document.activeElement === elements.input) scheduleCursorPosition();
  });
  elements.input.addEventListener('paste', handlePaste);

  elements.formatButton.addEventListener('click', () => formatOrMinify('format'));
  elements.minifyButton.addEventListener('click', () => formatOrMinify('minify'));
  elements.stringifyButton.addEventListener('click', () => applyAction('stringify'));
  elements.sortKeysButton.addEventListener('click', toggleSortKeys);
  elements.wrapButton.addEventListener('click', toggleWrapping);

  elements.fileInput.addEventListener('change', () => {
    openFile(elements.fileInput.files[0]);
    elements.fileInput.value = ''; // lets the same file be opened again
  });
  acceptDroppedFiles(elements.editorPane, openFile);
  elements.sampleButton.addEventListener('click', loadSample);
  elements.repairButton.hidden = !canRepair;
  elements.repairButton.addEventListener('click', repairInput);
  elements.errorRepairButton.addEventListener('click', repairInput);
  elements.errorShowButton.addEventListener('click', showErrorInInput);
  elements.clearButton.addEventListener('click', clearField);

  elements.textTab.addEventListener('click', () => showView('text'));
  elements.treeTab.addEventListener('click', () => showView('tree'));
  setUpTabKeys([elements.textTab, elements.treeTab], { onChoose: (tab) => tab.click() });
  elements.downloadButton.addEventListener('click', downloadField);
  elements.copyButton.addEventListener('click', copyField);
  elements.themeButton.addEventListener('click', toggleTheme);

  bindShortcuts(SHORTCUTS);
  setUpShortcutsDialog({
    dialog: elements.shortcutsDialog,
    list: getElement('shortcut-groups'),
    openButton: elements.shortcutsButton,
    closeButton: getElement('shortcuts-close-button'),
  }, SHORTCUTS);
}

/* ---------- Start ---------- */

function restorePreferences() {
  const savedIndent = loadSetting('indent');
  const indentChoices = [...elements.indentMenu.querySelectorAll('[data-value]')].map((item) => item.dataset.value);
  if (indentChoices.includes(savedIndent)) showIndent(savedIndent);
  elements.sortKeysButton.setAttribute('aria-pressed', String(loadSetting('sort') === '1'));
  setWrapping(loadSetting('wrap') === '1');
}

/** A reload keeps the field's text (for this tab only); a new tab starts with the sample. */
function loadInitialText() {
  const draft = loadDraft();
  editor.setText(draft?.trim() ? draft : formattedSample(), { undoable: false });
  refresh();
}

/* ---------- Phone layout ---------- */

// The same width as the phone styles in styles.css (wider screens, tablets included, keep two rows)
const PHONE_LAYOUT = window.matchMedia('(max-width: 640px)');

/**
 * On a phone, Download and Copy join the buttons above the field, where the thumb and eye already are,
 * and that whole group wraps onto at most three rows; what doesn't fit goes into ⋮ More.
 */
function setUpPhoneLayout() {
  const controls = getElement('controls');
  const resultButtons = getElement('result-buttons');
  const moreButton = getElement('more-button');
  const homeOfResultButtons = resultButtons.parentElement;

  function placeResultButtons() {
    if (PHONE_LAYOUT.matches) controls.insertBefore(resultButtons, moreButton);
    else homeOfResultButtons.append(resultButtons);
  }
  placeResultButtons();
  PHONE_LAYOUT.addEventListener('change', placeResultButtons);

  createToolbarOverflow({
    container: controls, moreButton, menu: getElement('more-menu'), maxRows: 3, phoneLayout: PHONE_LAYOUT,
  });
}

migrateOldSettings();
bindEvents();
restorePreferences();
createTextSizeControl({ button: getElement('text-size-button'), menu: getElement('text-size-menu') });
setUpPhoneLayout();
loadInitialText();
enableOfflineUse();
