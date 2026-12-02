/**
 * Search in the tree: which keys and values contain the search text, and which branches lead to them.
 *
 * It searches the parsed data rather than the drawn tree, because the tree only draws a branch's
 * children the first time it opens; a match deep inside a closed branch must still be found.
 */
import { isPrimitive, getNumberText } from './json-engine.js';

// Drawing tens of thousands of rows would freeze the tab, and nobody reads that many matches
export const MATCH_LIMIT = 1000;

/** The text a value is searched by: a string's own text (without quotes), a number as written, true, false, null. */
function searchableText(value) {
  if (value === null) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return String(value);
  return getNumberText(value);
}

/**
 * Finds the keys and values that contain the query, ignoring case. Array positions are not searched.
 *
 * @returns {{ needle: string, shownKeys: WeakMap<object, string[]>, matchCount: number, isLimited: boolean }}
 *   needle: the query as searched (trimmed, lower case), for marking matches.
 *   shownKeys: for each object or array on the way to a match, the keys to show in it. An object or array
 *   whose own key matches, with no match inside, has no entry, so it shows all its contents when opened.
 *   isLimited: true when the search stopped at MATCH_LIMIT matches.
 */
export function findMatches(data, query) {
  const needle = query.trim().toLowerCase();
  const shownKeys = new WeakMap();
  let matchCount = 0;
  const contains = (text) => text.toLowerCase().includes(needle);

  /** Returns true if this object or array has a match anywhere inside it. */
  function searchInside(container) {
    const isArray = Array.isArray(container);
    const keysToShow = [];
    for (const key of Object.keys(container)) {
      if (matchCount >= MATCH_LIMIT) break;
      const value = container[key];
      const keyMatches = !isArray && contains(key);
      if (isPrimitive(value)) {
        if (keyMatches || contains(searchableText(value))) {
          matchCount++;
          keysToShow.push(key);
        }
        continue;
      }
      if (keyMatches) matchCount++;
      const hasMatchInside = searchInside(value);
      if (keyMatches || hasMatchInside) keysToShow.push(key);
    }
    if (keysToShow.length > 0) shownKeys.set(container, keysToShow);
    return keysToShow.length > 0;
  }

  if (needle && isPrimitive(data)) matchCount = contains(searchableText(data)) ? 1 : 0;
  else if (needle) searchInside(data);
  return { needle, shownKeys, matchCount, isLimited: matchCount >= MATCH_LIMIT };
}
