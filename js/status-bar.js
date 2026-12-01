/**
 * The status row under the field: a chip that says whether the JSON is valid, then figures about it,
 * then where the cursor is ("Ln 12, Col 5"), as code editors show it.
 * Where an error is lives in the error card, with its "Show in input" button.
 */
import { describeStructure } from './json-engine.js';

/** @param elements { chip, label, stats, cursorPosition } */
export function createStatusBar({ chip, label, stats, cursorPosition }) {
  function setChip(status, text) {
    chip.classList.toggle('is-valid', status === 'valid');
    chip.classList.toggle('is-invalid', status === 'invalid');
    label.textContent = text;
  }

  function showWaiting() {
    setChip('waiting', 'Waiting for input');
    stats.textContent = '';
  }

  /** The size is the field's text; the counts describe data (for Stringify's output, the JSON inside). */
  function showValid(text, data) {
    setChip('valid', 'Valid JSON');
    stats.innerHTML = buildStatsHtml(text, describeStructure(data));
  }

  function showInvalid() {
    setChip('invalid', 'Invalid JSON');
    stats.textContent = '';
  }

  /** Shows the cursor's 1-based line and column, or hides them with null. */
  function showCursor(location) {
    cursorPosition.hidden = location === null;
    if (location) cursorPosition.innerHTML = `Ln <b>${location.line}</b>, Col <b>${location.column}</b>`;
  }

  return { showWaiting, showValid, showInvalid, showCursor };
}

function buildStatsHtml(text, structure) {
  const { valueCount, maxDepth, preservedNumberCount } = structure;
  const items = [
    `<b>${formatBytes(byteLength(text))}</b>`,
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
