/**
 * JSON Lines: several JSON values, one per line, as logs and data exports write them.
 *
 * Two layouts count: one record per line (the standard form, which Minify writes), and records
 * separated by blank lines (what Format writes, each record indented). Text that is one JSON value
 * never gets here; this only looks at text that is not valid JSON as a whole.
 */
import { readJson, stringifyJson, repairJson, isPrimitive } from './json-engine.js';

/** Each non-blank line is a record. */
function splitIntoLines(text) {
  const pieces = [];
  let start = 0;
  for (const line of text.split('\n')) {
    if (line.trim()) pieces.push({ text: line, start });
    start += line.length + 1;
  }
  return pieces;
}

/** Each run of non-blank lines is a record. */
function splitAtBlankLines(text) {
  const pieces = [];
  let start = 0;
  let blockStart = null;
  let blockEnd = 0;
  for (const line of text.split('\n')) {
    if (line.trim()) {
      blockStart ??= start;
      blockEnd = start + line.length;
    } else if (blockStart !== null) {
      pieces.push({ text: text.slice(blockStart, blockEnd), start: blockStart });
      blockStart = null;
    }
    start += line.length + 1;
  }
  if (blockStart !== null) pieces.push({ text: text.slice(blockStart, blockEnd), start: blockStart });
  return pieces;
}

const LAYOUTS = [splitIntoLines, splitAtBlankLines];

/** Reads pieces until the first one that is not valid JSON. */
function readPieces(pieces) {
  const records = [];
  for (const [index, piece] of pieces.entries()) {
    const { data, error } = readJson(piece.text);
    if (error) return { records: null, failedIndex: index, error };
    records.push(data);
  }
  return { records, failedIndex: -1, error: null };
}

/**
 * The layout the text was meant to have, even with a broken record: two or more pieces,
 * the first of them a JSON object or array. Null when the text doesn't look like JSON Lines.
 */
function findIntendedLayout(text) {
  for (const split of LAYOUTS) {
    const pieces = split(text);
    if (pieces.length < 2) continue;
    const first = readJson(pieces[0].text);
    if (!first.error && !isPrimitive(first.data)) return pieces;
  }
  return null;
}

/**
 * @returns null when the text is not JSON Lines;
 *   { records, error: null } when every record is valid JSON;
 *   { records: null, error: { position, message, repairable } } at the first broken record,
 *   with the position counted in the whole text.
 */
export function readJsonLines(text) {
  for (const split of LAYOUTS) {
    const pieces = split(text);
    if (pieces.length < 2) continue;
    const { records } = readPieces(pieces);
    if (records) return { records, error: null };
  }

  const pieces = findIntendedLayout(text);
  if (!pieces) return null;
  const { failedIndex, error } = readPieces(pieces);
  return {
    records: null,
    error: { ...error, position: pieces[failedIndex].start + error.position },
  };
}

/**
 * One record per line when minified (indent left out); with an indent, each record formatted
 * and separated from the next by a blank line, so it still reads back as JSON Lines.
 */
export function writeJsonLines(records, indent) {
  if (indent === undefined) return records.map((record) => stringifyJson(record)).join('\n');
  return records.map((record) => stringifyJson(record, indent)).join('\n\n');
}

/**
 * Repairs each broken record on its own and keeps the layout, rather than turning the records
 * into one array as repairing the whole text would. Throws when a record is too broken to repair.
 */
export function repairJsonLines(text) {
  const pieces = findIntendedLayout(text);
  if (!pieces) return repairJson(text);

  let repaired = '';
  let copiedUpTo = 0;
  for (const piece of pieces) {
    if (!readJson(piece.text).error) continue;
    let repairedPiece;
    try {
      repairedPiece = repairJson(piece.text);
    } catch (error) {
      // Point at the place in the whole text, not in the record
      if (typeof error.position === 'number') error.position += piece.start;
      throw error;
    }
    repaired += text.slice(copiedUpTo, piece.start) + repairedPiece;
    copiedUpTo = piece.start + piece.text.length;
  }
  return repaired + text.slice(copiedUpTo);
}
