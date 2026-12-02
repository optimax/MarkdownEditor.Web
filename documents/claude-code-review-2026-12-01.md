# MarkdownEditor.Web — Code Review, 2026-12-01

A review of the whole source tree by Claude Code, at commit `c757685` on `main`. The
working tree was clean, so there was no change to review: the scope is everything in
`src/`, with `test/`, `demo/` and `tools/` read for what they do to the checks of the
source.

The review changed nothing. Its findings are numbered here, so that another document can
refer to one by this document's path and the finding's number.

------

## 1. Method

- Every file of `src/` was read whole, layer by layer: the parser and the inlines, the
  projection, the commands, the formats, the blocks, the controller and the history, the
  raw view, the component, the element, and the view.
- `documents/how-the-editor-works.md` (sections 7.2 and 11) and chapter 38 of
  `documents/user-manual.md` were read for the behaviour that is meant and the limits that
  are known, so that neither is reported as a bug. Mixed line endings, for one, are a
  known limit and are not a finding.
- The tests were run first, for a baseline: `test/index.html`, 89 passed and 0 failed, in
  Chrome (the Claude desktop app's browser pane).
- Each candidate was then tried in that browser, against the real modules or a live
  editor, by a script run on the test page. A finding marked **reproduced** was seen
  there. One marked **plausible** holds by reasoning, with something in it not seen; the
  finding says what.

Not tried: Firefox, Safari, a Mac, a phone, an input method, a screen reader, and a real
keyboard with an AltGr layout (finding 1).

------

## 2. Summary

Nine findings are worth fixing before the editor is relied on (**important**); six are
small (**minor**).

| # | Finding | Where | Weight | Checked |
| --- | --- | --- | --- | --- |
| 1 | Ctrl+Alt shortcuts swallow characters typed with AltGr | `src/MarkdownEditor.js:617` | important | plausible |
| 2 | Letter shortcuts follow the key's position, not its letter | `src/view/VirtualTextView.js:99` | important | reproduced |
| 3 | Deleting a selection across table cells destroys the table | `src/markdown/commands.js:98` | important | reproduced |
| 4 | Pasting a clipboard with no text deletes the selection | `src/view/VirtualTextView.js:2314` | important | reproduced |
| 5 | Edits at the end of a setext or closed ATX heading break it | `src/markdown/commands.js:485` | important | reproduced |
| 6 | Enter at a line ending inside a paragraph adds an empty paragraph | `src/markdown/commands.js:229` | important | reproduced |
| 7 | A rule, table or code block is inserted into the middle of a block | `src/markdown/blocks.js:231` | important | reproduced |
| 8 | A test suite that fails to load is skipped, and the run stays green | `test/index.html:25` | important | reproduced |
| 9 | Delete in an empty paragraph strips the next block's marker | `src/markdown/commands.js:514` | important | plausible |
| 10 | Entities in a link's address and title are not decoded | `src/markdown/inlines.js:33` | minor | reproduced |
| 11 | A heading made of a paragraph with a hard break keeps a backslash | `src/markdown/blocks.js:163` | minor | reproduced |
| 12 | `RawMode.commit()` scrolls the raw view to the top | `src/markdown/rawView.js:246` | minor | reproduced |
| 13 | A `<markdown-editor>` taken out of the page is never destroyed | `src/element.js:74` | minor | plausible |
| 14 | The server's root shows the demo holding "Not found: sample.md" | `tools/serve.ps1:32` | minor | reproduced |
| 15 | An unknown toolbar item's name is written as HTML | `src/MarkdownEditor.js:721` | minor | reproduced |

Section 4 has five lesser findings more, and section 5 a question of design.

------

## 3. Findings

### Finding 1 — Ctrl+Alt shortcuts swallow characters typed with AltGr

**Where:** the bindings in `_bindKeys`, `src/MarkdownEditor.js:617` (Ctrl+Alt+0 to 6) and
lines 622 to 624 (Ctrl+Alt+Q, C and L); the lookup in `_onKeyDown`,
`src/view/VirtualTextView.js:2138`.

**What happens.** On Windows a character typed with AltGr reaches a page as a keydown
with both `ctrlKey` and `altKey` set. `keyChord` names the key by where it is, so AltGr+L
is the chord `Ctrl+Alt+L`: the command bound to it runs, the event is cancelled, and the
character is never typed.

| Layout | Keys | Should type | The editor does |
| --- | --- | --- | --- |
| Polish | AltGr+L | ł | inserts a horizontal line |
| Polish | AltGr+C | ć | toggles a code block |
| German | AltGr+Q | @ | makes the paragraph a quote |
| French | AltGr+0 | @ | makes a heading a paragraph |

By the same rule, and from the layouts' tables rather than a trial: German AltGr+0 (`}`),
and French AltGr+3 to AltGr+6 (`#`, `{`, `[` and the pipe).

**Checked:** plausible. The four rows above were reproduced with keydown events that
carry `ctrlKey` and `altKey`, which is how Windows browsers report AltGr. Nothing was
typed on a real keyboard with such a layout.

**Fix.** Take a keydown as typing, with no lookup in the keymap, when
`getModifierState('AltGraph')` is set, or when Ctrl and Alt are both down and `key` is a
printable character that is not the key's own letter or digit. On these layouts
Ctrl+Alt+Q and AltGr+Q cannot be told apart, so the quote, the code block, the line and
the heading levels need keys that are not Ctrl+Alt as well.

### Finding 2 — Letter shortcuts follow the key's position, not its letter

**Where:** `keyChord`, `src/view/VirtualTextView.js:99`.

**What happens.** `keyChord` replaces `event.key` with the letter of `event.code` for
every `KeyX` code, and a code is the key's place on a US keyboard, whatever the layout
types with it.

- **QWERTZ** (German, Czech and others): the key labelled Z has the code `KeyY`, so
  Ctrl+Z is read as `Ctrl+Y`. In a live editor that key redid a step that had been
  undone, and pressed first it undid nothing. Ctrl+Y undoes.
- **AZERTY** (French): Ctrl+A is read as `Ctrl+Q` and Ctrl+Z as `Ctrl+W`, so neither
  Select All nor Undo runs.
- **Dvorak:** every letter shortcut is another letter's.

**Checked:** reproduced, with events that have the `key` and the `code` those layouts
give.

**Fix.** Use `event.key` when it is a Latin letter, and fall back to `event.code` only
when it is not: a Cyrillic or a Greek layout, where the position is the only way to tell
the key.

### Finding 3 — Deleting a selection across table cells destroys the table

**Where:** `deleteSelection`, `src/markdown/commands.js:98`, and `insertText`, line 110.

**What happens.** `deleteSelection` uses `cellEdit` only when both ends of the selection
are in the same cell. Otherwise it removes the source between them as it is, pipes and
delimiter row included. `insertText` calls `cellEdit` over the whole range whenever the
selection starts in a cell, with the same result. The view lets such a selection be made,
by a drag or by Shift and an arrow.

```text
| a | b |
| --- | --- |
| c | d |
```

With the selection from `a` into `b`, Delete gives:

```text
|  |
| --- | --- |
| c | d |
```

The header no longer has the delimiter row's two cells, so nothing of it is a table: the
view shows one paragraph of pipes. A selection from `b` to `c` leaves the single line
`| a |  | d |`.

**Checked:** reproduced, by the command and through the view's Delete key.

**Fix.** Keep such an edit inside the cells (each cell's text cleared, its pipes kept),
or refuse it as the view's own `_edit` does ("no edit reaches across a table's cells").

### Finding 4 — Pasting a clipboard with no text deletes the selection

**Where:** `_onPaste`, `src/view/VirtualTextView.js:2314`, and the `paste` case of
`_onEditCommand`, `src/markdown/controller.js:443`.

**What happens.** `_onPaste` passes on `getData('text/plain')`, which is an empty string,
not null, when the clipboard holds no text: a copied picture, a file. The controller
raises `pasteother` only for null, and otherwise inserts what it was given over the
selection. So the selection is deleted, and `pasteother`, which section 8 of
`documents/how-the-editor-works.md` says a paste with no text raises, never is.

With "keep this text" and `this` selected, a paste event whose clipboard holds only an
image file left "keep  text", and `pasteother` was raised 0 times.

**Checked:** reproduced.

**Fix.** Pass null when the clipboard has no `text/plain` type, or take an empty string
as no text in the controller; either way leave the selection alone.

### Finding 5 — Edits at the end of a setext or closed ATX heading break it

**Where:** `joinWithPrevious`, `src/markdown/commands.js:485`, and `deleteForward`, lines
495 to 504.

**What happens.** A heading's projected paragraph ends after its trailing syntax: a
setext heading's underline, an ATX heading's closing `#`s. `joinWithPrevious` joins at
`previous.end`, which is after that syntax. `deleteForward` takes the hidden line ending
before the underline for the next character to delete.

```text
Title
===

body
```

End and then Delete, the caret at the end of "Title", gives a plain paragraph:

```text
Title===

body
```

Backspace at the start of "body" gives a plain paragraph too:

```text
Title
===body
```

And in `# Title #`, a blank line, `b`, Backspace at `b` gives `# Title #b`, a heading
whose text is now "Title #b".

**Checked:** reproduced, the first through the view's End and Delete keys.

**Fix.** Use the end of the heading's text (its last line of content, `block.contentEnd`)
as the paragraph's end in both places, and keep the underline after the joined text.

### Finding 6 — Enter at a line ending inside a paragraph adds an empty paragraph

**Where:** `split`, `src/markdown/commands.js:229`.

**What happens.** `split` trims only spaces and tabs around the caret. Where the
paragraph's source goes on to a new line, its own line ending stays beside the two that
`split` puts in, so there are two blank lines, and the second is an empty paragraph.

```text
first line
second line
```

Enter with the caret before "second", or at the end of "first line", gives:

```text
first line


second line
```

The view shows three paragraphs, the middle one empty. Section 7.2 of
`documents/how-the-editor-works.md` has two for Enter in the middle: `ab`, a blank line, `cd`.
In a quote, `> a` and `> b` get two `>` lines between them.

**Checked:** reproduced, by the command and through the view's Enter key.

**Fix.** When the caret is at a line's end or start inside the paragraph, take that line
ending, and what the next line starts with, into the range that is replaced.

### Finding 7 — A rule, table or code block is inserted into the middle of a block

**Where:** `insertAfterBlock`, `src/markdown/blocks.js:231`.

**What happens.** The block is inserted after `p.lastLine`, the last line of the caret's
projected paragraph. In a block of code, an HTML block and a table, a paragraph is one
line or one row, not the block.

````text
```
one
two
three
```
````

With the caret on "one", the horizontal line command (Ctrl+Alt+L) gives code that holds
the rule:

````text
```
one

---


two
three
```
````

In a table with two body rows, the caret in the first, the rule splits the table, and
the last row becomes a paragraph of text. `insertTable` and `insertCodeBlock` go through
the same function.

**Checked:** reproduced, for the rule in code and in a table and for the table in code.

**Fix.** Insert after the last line of the paragraph's block (`p.block.lastLine`) for
paragraphs of code, HTML, front matter and tables.

### Finding 8 — A test suite that fails to load is skipped, and the run stays green

**Where:** the loop that imports the suites, `test/index.html:25`.

**What happens.** The loop swallows every import error whose text has "Failed to fetch".
Chrome says that of a suite file that is not there, and also of a suite whose own import
cannot be fetched: a source module renamed or removed. The suite's tests are then never
registered, and the page reports the tests of the other suites, with 0 failed.

`import('/test/nosuchsuite.test.js')` on the test page gave "TypeError: Failed to fetch
dynamically imported module", which the page's check lets through.

**Checked:** reproduced.

**Fix.** Count a suite that cannot be imported as a failure, shown in the page and in
`window.testResults`.

### Finding 9 — Delete in an empty paragraph strips the next block's marker

**Where:** `deleteForward`, `src/markdown/commands.js:514`.

**What happens.** With the caret in an empty paragraph, `deleteForward` removes
everything up to the next paragraph's `contentStart`, which takes the next block's `# `
or `- ` with it. Backspace from the other side only removes the empty paragraph.

```text
a


# b
```

Delete on the third line, the empty paragraph, gives:

```text
a

b
```

The heading is lost. With `- b` in its place the bullet is lost the same way.

**Checked:** plausible. The behaviour was reproduced; whether it is a bug depends on the
rule. Section 7.2 of `documents/how-the-editor-works.md` says of Delete at a paragraph's end
"the next joins it", which can be read to cover this, so check MaxPad's behaviour first.

**Fix.** When the caret's paragraph is empty, take out its line and leave the next block
as it is.

### Finding 10 — Entities in a link's address and title are not decoded

**Where:** `unescape`, `src/markdown/inlines.js:33`, which `parseLinkDestination` and
`parseLinkTitle` use.

**What happens.** `unescape` takes away backslash escapes only. CommonMark also reads
entity and numeric character references in a link's destination and its title.

```text
[a](http://x.test/?a=1&amp;b=2)
```

This is read with the destination `http://x.test/?a=1&amp;b=2`, and Ctrl+click opens that
address as it is, where CommonMark gives `http://x.test/?a=1&b=2`. A picture's address
is read the same way.

**Checked:** reproduced.

**Fix.** Decode the references in both functions, as commonmark.js's `unescapeString`
does.

### Finding 11 — A heading made of a paragraph with a hard break keeps a backslash

**Where:** `rewrite`, `src/markdown/blocks.js:163`.

**What happens.** `rewrite` joins the paragraph's lines with spaces, as they are written.
The backslash of a hard break, which is what Shift+Enter writes, is then before a space,
where it is text.

```text
a\
b
```

Ctrl+1 gives a heading that reads "a", a backslash, "b":

```text
# a\ b
```

**Checked:** reproduced.

**Fix.** Drop a line's hard break, its backslash or its spaces at the end, when the lines
are joined.

### Finding 12 — `RawMode.commit()` scrolls the raw view to the top

**Where:** `commit`, `src/markdown/rawView.js:246`.

**What happens.** `commit` calls `exit()` and then `enter()`. Each loads the paragraphs
again, and `setParagraphs` sets the scroll position to 0; `enter` then places the caret
without scrolling. Only the editor's `rawMode` setter puts the caret's line back where it
was.

In the raw view of a document of 400 paragraphs, the caret in the last one and the view
scrolled to 17839 px, one character was typed and `editor.raw.commit()` called, as a page
that saves would. The view was then at 0 px, the caret still in the last paragraph, out
of sight.

**Checked:** reproduced.

**Fix.** Keep the place of the caret's line across the two calls, as `set rawMode` does
with `lineTopInView` and `scrollToLineAt`.

### Finding 13 — A `<markdown-editor>` taken out of the page is never destroyed

**Where:** `MarkdownEditorElement`, `src/element.js:74`: it has a `connectedCallback` and
no `disconnectedCallback`.

**What happens.** `MarkdownEditor.destroy()` is never called for an element that leaves
the page. The editor's listener on `matchMedia('(pointer: fine)')` keeps the whole editor
within reach, so the editor, its view and its document stay in memory. A page that adds
and removes the element as the user goes about, as a single-page app does, keeps one
editor for each.

**Checked:** plausible. Read from the code; memory was not measured.

**Fix.** Destroy the editor when the element is removed for good, checked after a
microtask so that a move within the page keeps it, and build it again from its value
when the element is connected again.

### Finding 14 — The server's root shows the demo holding "Not found: sample.md"

**Where:** `tools/serve.ps1:32`, and the demo's `fetch`, `demo/index.html:58`.

**What happens.** `serve.ps1` answers `/` with `demo/index.html` in place, so the page's
relative addresses are resolved against the root: `sample.md` is asked for at
`/sample.md`, which is not there. The demo loads the answer's text without looking at
`response.ok`, so the editor's document is "Not found: sample.md".
`http://localhost:8765/` is the address `serve.ps1` prints, and the one a launch
configuration for the port opens.

**Checked:** reproduced.

**Fix.** Answer `/` with a redirect to `/demo/index.html`, and have the demo check the
response.

### Finding 15 — An unknown toolbar item's name is written as HTML

**Where:** `_buildToolbar`, `src/MarkdownEditor.js:721`.

**What happens.** A name with no icon is put into its button by `innerHTML`. The names
come from the page's `toolbar` option, and from the words of the `toolbar` attribute of
`<markdown-editor>`. A click on such a button then throws "no command".

`new MarkdownEditor(element, { toolbar: ['<img/src=x>'] })` put an `<img>` element into
the toolbar. Markup with an event handler would run script on a page that builds the
attribute from text it does not control.

**Checked:** reproduced, for the element made of the name; no script was run.

**Fix.** Write an unknown name with `textContent`, or leave out names that are neither
commands nor objects.

------

## 4. Lesser findings

Each was seen in the browser, except where it says otherwise.

- **A literal U+2028 becomes a line ending in the raw view.** `sourceOfRaw`,
  `src/markdown/rawView.js:52`, makes every line separator of the view's text a line
  ending, the document's own among them. A document holding "one", U+2028, "two" came
  back with a line ending there after any change made in the raw view. Looking without
  changing leaves it alone.
- **Typing in a row's missing cell goes into the cell before it.** `Projector.table`,
  `src/markdown/projection.js:436`, puts a cell the row does not have at the line's end.
  In a row written `| c` under a header of two columns, with no closing pipe, text typed
  in the second cell made the row `| cx`.
- **Backspace at the start of a quote under a paragraph merges the two.** `unquote`,
  `src/markdown/commands.js:451`, takes the marker off and puts no blank line before the
  line, as `removeItemMarker` does for an item. `a` and `> b` on the next line became
  one paragraph, `a` and `b`.
- **A code span's padding is shown.** `Builder.inline`,
  `src/markdown/projection.js:598`, shows everything between the backticks. CommonMark
  takes one space off each end of a span that has one at both, so a span written with
  double backticks and spaces round `` `tick` `` shows a space before and after it. The
  two spaces could be syntax of the span, hidden as its backticks are.
- **A `src` that cannot be loaded is an unhandled rejection.** `_load`,
  `src/element.js:120`, throws in a promise nothing catches, and the page is told nothing.
  Two changes of `src` close together may also end with the first file, if its answer
  comes last. Read from the code, not tried.

------

## 5. A question of design

Deleting or cutting a selection that starts at the beginning of a heading's or an item's
text also removes its `# ` or `- `, even when the selection takes only the first word:
`# Title here` with "Title " selected becomes `here`, a paragraph, and the first word of
an item deleted takes the bullet off. `selectedRange`, `src/markdown/commands.js:42`,
does this on purpose, and section 7.2 of `documents/how-the-editor-works.md` gives it as the
rule. It is right for a copy, and for a selection of the whole text. For a part of the
text it is a surprise, so it is put here as a question and not as a finding.

------

## 6. Looked for and not found

- **HTML made of the document.** The document's text reaches the page only as
  `textContent`, a picture's address and description as properties of an `<img>`, and a
  link's title as a `title` property. A link is opened only when its address begins with
  `http:`, `https:` or `mailto:`, in a new tab with `noopener`. Finding 15 is about the
  page's own toolbar names, not the document.
- **The incremental reading.** `reparseMarkdown` and `reproject` were read for a change
  whose effect could reach outside the lines read again, and none was found; the suite
  that compares them with a whole reading after random changes passed.
- **The parser against CommonMark.** The block and inline algorithms follow
  commonmark.js closely. Beyond the deviations the code itself states (a tab taken whole,
  an entity shown as it is written), the only ones found are finding 10 and the code
  span's padding in section 4. No reference parser was run beside it.
