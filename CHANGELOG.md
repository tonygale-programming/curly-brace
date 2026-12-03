# Changelog

What changed in Curly Brace (called Brace until 17 November 2026), day by day. Newest first. Each day lists what people using the site would notice,
then changes behind the scenes. Release versions match the `?v=` value in `index.html`.

## 3 December 2026

Releases `2026-12-03.1` to `2026-12-03.6`.

**New**
- **Keyboard navigation in the tree**: ↓ and ↑ move to the next or previous key, → opens a branch (and
  then goes into it), ← closes it (or goes up to the branch it is in), Home and End go to the first and
  last key, and Enter opens or closes. Moving selects the key, so Copy path and Copy value work right
  away. ↓ in the search box goes to the first match. ← and → also switch between Text and Tree. The keys
  are listed in the shortcuts window. The tree is now one Tab stop instead of one per key, and screen
  readers hear it as a tree, with each key's level, whether it is open, and its value.
- **Text size**: a menu beside Indent (the Aa button) sets the code text to Small, Normal, Large or
  Extra large: the field, its line numbers and the tree; the buttons stay as they are. It is remembered
  in this browser and applied before the page draws, so the text never jumps. On a phone it is in ⋮ More.
- **Remembers Format or Minify**: pasting JSON into the empty field, or opening a file, now does
  whichever of Format and Minify was pressed last, instead of always formatting. Someone who always
  minifies presses Minify once; it is remembered in this browser like the indent. Stringify and the
  Indent menu don't change it.

**Changed**
- In the menus (Indent, Text size, ⋮ More), the check that marks the current choice, or a toggle that
  is on, now sits on the right of its label instead of the left. In ⋮, Sort keys and Wrap keep their
  own icon on the left, so every label lines up.

**Fixed**
- On a small phone (320 × 568), ⋮ More ran off the bottom of the screen, so its last items (Repair,
  Clear) couldn't be reached. Menus now end above the bottom of the screen and scroll.
- In ⋮ More, Indent and Text size next to each other showed two dividers between them; they now
  share one.
- Tree keys, after a code review: ↓ from the search box skipped a match hidden in a closed branch,
  which could leave the tree out of the Tab order; it now goes to the first match you can see.
  Shift+↓ in the search box selects text again. Holding ↓ in a tree with 100,000 items no longer lags
  (about 20 ms a step, was 75 ms). Screen readers now hear each row as one tree item, key and value,
  without the drawn ▸ arrow.
- The error card's code line kept its 12px text but took the line height of the chosen Text size;
  it stays at 12px on 20px lines now.

**Behind the scenes**
- `js/text-size.js` runs the Text size menu; the code's size lives in four CSS variables
  (`--code-font-size`, `--code-line-height`, `--tree-line-height`, `--gutter-width`).
- A menu that mixes buttons and choices (⋮ More) opens on its first item, not on a ticked choice.
- `js/tree-keyboard.js` handles the arrow keys in the tree and between Text · Tree; it walks the tree
  in the page itself, so search results and closed branches need nothing special. The rows (a branch's
  `<summary>`, or a leaf) are the treeitems that take focus; the Tab stop and the selected row are
  remembered rather than searched for.

## 2 December 2026

Releases `2026-12-02.1` to `2026-12-02.5`.

**New**
- **Search in the tree**: a search box at the top of the tree view shows only the keys and values that
  contain the text (ignoring case), with the branches that lead to them opened and the text marked in
  yellow. It counts the matches ("2 matches", "No matches"), stops drawing at 1,000, and finds matches
  inside branches that were never opened. `/` opens the tree and jumps to the box; Escape or × clears it.
  The search stays while the JSON changes, so a log can be edited and searched again.
- **A phone layout** for screens 640px wide and less; tablets and wider screens keep the two rows
  (release `.3` used it up to 860px, `.4` brought the tablet look back):
  - The logo and the header buttons share one row, with the tagline below.
  - Download and Copy move up from the status row and join the other buttons above the field.
  - All those buttons form one group of at most three rows. What doesn't fit goes into a ⋮ More menu
    at its end, the least used first (Sample, Clear, Repair, Stringify, Sort keys, Wrap, Indent,
    Open file, Minify), and comes back when there is room. Format, Text · Tree, Expand all, Download
    and Copy always stay.
  - ⋮ shows each button's current state (Sort keys and Wrap get a check, Indent its three choices)
    and greys out what can't be used yet. Shortcuts work as before.

**Changed**
- **Indent** opens the same kind of menu as the tree's levels instead of the browser's own dropdown,
  so it looks the same in every browser. A check marks the current choice, and the menu opens on it.

**Behind the scenes**
- `js/tree-search.js` finds the matches in the parsed data, so it doesn't depend on what the tree has drawn.
- `js/toolbar-overflow.js` fits the group into three rows and builds ⋮ More from the buttons that moved.
- `js/popup-menu.js` runs all the menus: placing them under their button, the arrow keys, and closing
  when focus leaves. The browser's popover does the rest (Escape, a click outside).

## 1 December 2026

Releases `2026-12-01.1` to `2026-12-01.4`.

**New**
- **Expand to a level** in the tree: the ▾ beside Expand all opens a small menu of 1 level, 2 levels,
  3 levels and All levels. Level 1 shows only the top-level keys, so JSON Lines read as one row per record.
  The menu works with the arrow keys, Enter and Escape.
- **JSON Lines**: text with one JSON record per line, as in logs and `.jsonl` files, is valid
  ("Valid JSON Lines", with the number of records). Format indents each record and leaves a blank line
  between them; Minify puts each back on one line; Sort keys sorts each record; the tree lists the records.
  A broken record shows its own line in the error card, and Repair fixes only the broken records instead
  of turning everything into one array. Stringify is off, since one string can't hold several records.
- **Secret note**: when the field holds an AWS access key, a GitHub token, a private key or a JWT, the status
  row says so, for example "Contains a GitHub token. It stays on this device."
- The installed-app icons (home screen, dock) now match the tab icon: the yellow circle with its outline.

**Fixed**
- In the tree, a click in the middle of a short key such as `$` or `0` opened or closed the node
  instead of selecting the key: the turned arrow covered it.
- After Stringify, the tree view showed one long string, so Expand all did nothing. The tree now shows
  the JSON inside, as Format reads it; the field keeps the stringified text.
- When the tree has nothing to open (a single value such as `42` or `"text"`), Expand all is disabled
  instead of changing its label and doing nothing.
- After Stringify, the status row counted the one string ("1 values, Depth 1"). It now counts the
  JSON inside, like the tree; the size is still the field's text. A single value reads "1 value".

**Behind the scenes**
- The design system artifact is re-synced with the live app: tokens, IBM Plex, the 21 Lucide icons,
  and every component preview made from the running page's markup.
- `npm run icons` in `tests/browser` redraws the installed-app icons from `icons/icon.svg`.
- IBM Plex is now the font for good (free under the SIL Open Font License); Roboto is dropped.

## 30 November 2026

Releases `2026-11-30.1` to `2026-11-30.3`.

**Fixed**
- With Wrap on, line numbers from 10 up broke into one digit per row and overlapped the lines below.
  They now stay on one row.

**New**
- **Wrap** (next to Text · Tree, or `⇧⌥W`) wraps long lines to the width of the field, so long strings
  no longer push the text far to the right. Each line keeps its number at its first row. The choice is
  remembered, like the theme. Very large input (over 200,000 characters, already shown without colours)
  wraps without line numbers, to keep typing fast.
- The status row shows where the cursor is, as code editors do: `Ln 12, Col 5`. It follows the cursor
  as you type, click or move with the arrow keys, and is hidden in the tree view and while the field is empty.

## 18 November 2026

Release `2026-11-18.1`.

**Fixed**
- Pressing Format, Minify, Sort keys, Sample or Repair with the keyboard now keeps focus on that button.
  Before, focus jumped into the field.

## 17 November 2026

Release `2026-11-17.1`.

**Renamed**
- The app is now called **Curly Brace**: the page title, the logo `{Curly Brace}`, the installed app's name,
  and the download name `curly-brace.json`. Saved settings (theme, indent, sort keys) carry over.

**Safer**
- The JSON in the field is now kept for this tab only: it survives a reload, but is gone when the tab closes.
  Before, it stayed in the browser indefinitely. The old saved copy is deleted on the first visit.

**Fixed**
- Shortcuts no longer change the JSON behind the open shortcuts window.
- Selecting all the text and pasting over it now formats the pasted JSON, like pasting into an empty field.
- Sort keys gives the same order on every computer (by character code, like `jq -S`: capitals first).
- Right after a release, the offline copy could be saved from the browser's cache and break offline use.
  It is now always fetched fresh.
- Files over 10 MB are refused with a message, instead of freezing the tab.

**Faster**
- Typing no longer redraws every line number on each key press, only when the number of lines changes.

**Behind the scenes**
- `js/main.js` is split: `files.js` (opening and dropping files), `tree-panel.js` (the tree's controls),
  `sort-memory.js` (the key order before sorting). Unused exports and a stale comment are gone.
- Tests are now in the repo: unit tests (`tests/unit`, plain Node) and browser tests (`tests/browser`,
  installed Chrome). A GitHub Action runs them and `release.py --check` on every push.
- `scripts/release.py --check` verifies a release before pushing, and the script refuses to go back a version.
- The link-preview image has its source in `scripts/preview-image.html`.

## 15 November 2026

Releases `2026-11-15.1` to `2026-11-15.3`.

**Moved**
- The project is renamed from `brace` to `curly-brace`. The site is now at
  https://tonygale-programming.github.io/curly-brace/ and the code at https://github.com/tonygale-programming/curly-brace.
  The old address no longer works, because GitHub Pages does not redirect after a rename.
- Link previews, the canonical address and the GitHub link in the header point to the new address.

**Improved**
- New browser-tab icon by Tony: a yellow circle with a 2px black outline and braces, easy to spot among tabs.

## 13 November 2026

Releases `2026-11-13.1` to `2026-11-13.12`.

**New**
- **Keyboard shortcuts** that browsers leave free: `⇧⌥F` Format (or `⌘Enter`), `⇧⌥M` Minify, `⇧⌥S` Stringify,
  `⇧⌥R` Repair, `⇧⌥T` Text / Tree, `⌘O` Open file, `⌘S` Download, `?` the list.
  On Windows and Linux: `Shift+Alt` and `Ctrl`.
- The shortcuts list is grouped (Change the JSON, File, View), and button tooltips name their shortcut.
- A click outside the shortcuts list closes it.

**Fixed**
- Pressing Stringify again kept adding backslashes. It now gives the same result, and the button is
  disabled while the field is already a stringified JSON.
- Turning Sort keys off now brings back the original key order (unless the JSON was edited since sorting).

**Improved**
- New app icon by Tony: black Lucide braces on a yellow circle, for the browser tab and the installed app
  (a full square on iPhone and iPad, which round icons themselves).
- The link-preview image shown in chats and social networks uses the new look.
- In tree view, Format, Minify, Stringify and Indent are disabled, because they only change the text, which
  the tree hides. Sort keys stays on, since it reorders the tree too.
- Messages at the bottom are plain text, without buttons. ⌘Z undoes Repair, Clear and Sample like any other change.
- Copy path and Copy value are borderless, and so is the theme button, like the other header links.
- The error's line and column are no longer repeated under the field; the error card and its
  Show in input button cover it.
- The focused Text · Tree pill shows only the yellow ring, without underlining the label.
- The tagline stays visible at every width.
- No separator lines between button groups; the gaps are enough.

**Behind the scenes**
- New `keyboard.js`: one list of shortcuts drives the keys, the list and the tooltips.

## 12 November 2026

Releases `2026-11-12.2` and `2026-11-12.3`.

**Polish after review** (`2026-11-12.3`)
- Icons are 16px with a 1.5px line; buttons have 12px on the left, 8px between icon and label, 16px on the right.
- Keyboard focus is a 1.5px yellow ring with a 1.5px gap around the control (around the whole Text · Tree pill).
- In dark mode the yellow is a deep olive (`#664C00`) with white text.
- The status chip shows a small dot instead of an icon.
- One **Expand all / Collapse all** button instead of two.
- The logo uses Lucide's braces: `{brace}`.
- Removed the privacy line from the header and the "Indent" label next to its dropdown.

**New look** (from the [Brace design system](https://claude.ai/artifact/G2fKVhvYDpQxE6Rzz2rTHh))
- **One field** instead of two panes: paste, then Format, Minify or Stringify change the text in place.
  `Ctrl/⌘ + Z` goes back.
- Grey page, white field with a black outline, rounded pill buttons, Lucide icons, yellow for the main
  action (Format) and for anything selected.
- Line numbers and coloured JSON right in the field you type in; the line with an error is marked.
- One theme button (moon / sun) instead of Auto / Light / Dark. A first visit follows the system setting.
- The status chip says Valid or Invalid with an icon, not by colour alone.

**New**
- Pasting into an empty field formats it straight away.
- Format and Minify undo a Stringify.
- Changing Indent or Sort keys applies at once.
- **Download** saves the JSON as a file.
- **Undo** button after Clear, Sample and Repair.
- **Copy value** next to Copy path in the tree.
- The error's line and column in the status row jump to the error when pressed.
- Drop a file anywhere on the page.
- **Shortcuts** list (press `?`).
- Buttons that can't do anything right now are disabled, instead of explaining after the click.
- Clearer error for keys without quotes: `write "notes" instead of notes`.

**Behind the scenes**
- New modules: `editor.js`, `error-card.js`, `status-bar.js`, `download.js`; `result-panel.js` removed.
- `CHANGELOG.md` (this file).
- Created the Brace design system from the Figma draft: colours, Roboto type, spacing, rounded
  pill controls, a two-column screen layout and the states the draft did not show yet.
- Added `CLAUDE.md` so future Claude sessions know the project's rules.

## 10 November 2026

**Behind the scenes**
- Added `ROADMAP.md`: small UX ideas (including a Download button), later phases, rules for
  choosing ideas, and the ideas we decided against.

## 9 November 2026

Releases `2026-11-09.1` to `2026-11-09.5`.

**New**
- **Stringify**: turns the JSON into one escaped string, ready to paste into code.
- **Works offline** and can be installed as an app.
- **Private by design**: the page loads nothing from other sites, and its security policy stops it from
  sending data anywhere. A note in the header says so and links to how anyone can check it.
- **Theme switch**: Auto, Light or Dark.
- **Repair**: fixes trailing commas, single quotes, comments, missing quotes and more, with Undo.
- **Exact numbers**: big IDs and values like `129.0` stay exactly as written.
- **Duplicate keys** with different values are reported as an error.

**Fixed**
- The page could look half unstyled for a few minutes after an update, because browsers mixed a new
  page with an old stylesheet. Every file now carries a release version.
- The Indent dropdown's arrow sat against its border.

**Improved**
- All spacing and sizes follow a 4px scale, and every control is the same height, so rows line up.
- Link previews in chats and social networks show a proper title and image.

**Behind the scenes**
- The code was split into small modules with full, descriptive names, and code style rules were written down.
- Both libraries and the fonts are served from the site itself.
- `scripts/release.py` prepares each release.
- Competitor research and a plan for how Brace can stand out: safe for secrets, instant, and good with
  messy real-world JSON.
- MIT license.

## 8 November 2026

**New**
- First version of Brace: format, minify, validate with the exact line and column of each error,
  tree view with copyable paths, open or drop a file, light and dark colours.
- Published on GitHub Pages at https://tonygale-programming.github.io/brace/.
