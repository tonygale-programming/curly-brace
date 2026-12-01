/**
 * The status row under the field: a chip that says whether the JSON is valid, then figures about it,
 * then where the cursor is ("Ln 12, Col 5"), as code editors show it, and a calm note when the text
 * holds a secret. Where an error is lives in the error card, with its "Show in input" button.
 */
import { describeStructure } from './json-engine.js';
import { describeSecrets } from './secret-detector.js';

/** @param elements { chip, label, stats, cursorPosition, secretNote, secretNoteText } */
export function createStatusBar({ chip, label, stats, cursorPosition, secretNote, secretNoteText }) {
  function setChip(status, text) {
    chip.classList.toggle('is-valid', status === 'valid');
    chip.classList.toggle('is-invalid', status === 'invalid');
    label.textContent = text;
  }

  function showWaiting() {
    setChip('waiting', 'Waiting for input');
    stats.textContent = '';
  }

  /**
   * The size is the field's text; the counts describe data (for Stringify's output, the JSON inside).
   * For JSON Lines, data is the list of records: the counts add up the records, without the list.
   */
  function showValid(text, data, { isJsonLines = false } = {}) {
    setChip('valid', isJsonLines ? 'Valid JSON Lines' : 'Valid JSON');
    const structure = describeStructure(data);
    stats.innerHTML = isJsonLines
      ? buildStatsHtml(text, { ...structure, valueCount: structure.valueCount - 1, maxDepth: structure.maxDepth - 1 }, data.length)
      : buildStatsHtml(text, structure);
  }

  function showInvalid({ isJsonLines = false } = {}) {
    setChip('invalid', isJsonLines ? 'Invalid JSON Lines' : 'Invalid JSON');
    stats.textContent = '';
  }

  /** @param kinds what findSecrets found, for example ['a JWT']; none hides the note */
  function showSecrets(kinds) {
    secretNote.hidden = kinds.length === 0;
    secretNoteText.textContent = describeSecrets(kinds);
  }

  /** Shows the cursor's 1-based line and column, or hides them with null. */
  function showCursor(location) {
    cursorPosition.hidden = location === null;
    if (location) cursorPosition.innerHTML = `Ln <b>${location.line}</b>, Col <b>${location.column}</b>`;
  }

  return { showWaiting, showValid, showInvalid, showCursor, showSecrets };
}

/** @param [recordCount] the number of records, for JSON Lines */
function buildStatsHtml(text, structure, recordCount) {
  const { valueCount, maxDepth, preservedNumberCount } = structure;
  const items = [
    `<b>${formatBytes(byteLength(text))}</b>`,
    ...(recordCount === undefined ? [] : [`<b>${recordCount.toLocaleString()}</b> records`]),
    `<b>${valueCount.toLocaleString()}</b> ${valueCount === 1 ? 'value' : 'values'}`,
    `Depth <b>${maxDepth}</b>`,
  ];
  let html = items.map((item) => `<span>${item}</span>`).join('');

  if (preservedNumberCount > 0) {
    const noun = preservedNumberCount === 1 ? 'number' : 'numbers';
    html += `<span title="Plain JSON.parse would round these. Curly Brace keeps them exactly as written.">`
      + `<b>${preservedNumberCount.toLocaleString()}</b> ${noun} kept exact</span>`;
  }
  return html;
}

function byteLength(text) {
  return new TextEncoder().encode(text).length;
}

function formatBytes(bytes) {
  const kilobyte = 1024;
  const megabyte = kilobyte * 1024;
  if (bytes < kilobyte) return `${bytes} B`;
  if (bytes < megabyte) return `${(bytes / kilobyte).toFixed(1)} KB`;
  return `${(bytes / megabyte).toFixed(2)} MB`;
}
