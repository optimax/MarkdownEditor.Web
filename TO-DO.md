---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## AltGr Characters Swallowed by the Ctrl+Alt Shortcuts

On Windows a character typed with AltGr arrives as a keydown with `ctrlKey` and `altKey`
set, and `keyChord` names the key by its place, so AltGr+L is the chord `Ctrl+Alt+L`: the
command bound to it runs and the character is never typed. Polish AltGr+L (ł) inserts a
horizontal line and AltGr+C (ć) toggles a code block; German AltGr+Q (@) makes a quote;
French AltGr+0 (@) makes a heading a paragraph. The bindings are in `_bindKeys`
(`src/MarkdownEditor.js:617`, and lines 622 to 624), the lookup in `_onKeyDown`
(`src/view/VirtualTextView.js:2138`).

Take a keydown as typing, with no lookup in the keymap, when
`getModifierState('AltGraph')` is set, or when Ctrl and Alt are both down and `key` is a
printable character that is not the key's own letter or digit. If Ctrl+Alt+Q and AltGr+Q
cannot be told apart on such a layout, the quote, the code block, the line and the heading
levels need other keys as well: these are MaxPad's keys (`AGENTS.md`, section 12), so
propose the keys and ask before changing them. The review tried this with keydown events
made by a script only: try it on a real keyboard with an AltGr layout, or say that it was
not tried. Design it together with the task "Letter Shortcuts Follow the Key's Position,
Not Its Letter", which changes `keyChord` too.

Finding 1 of `documents/claude-code-review-2026-12-01.md`.

## Letter Shortcuts Follow the Key's Position, Not Its Letter

`keyChord` (`src/view/VirtualTextView.js:99`) replaces `event.key` with the letter of
`event.code` for every `KeyX` code, and a code is the key's place on a US keyboard. On
QWERTZ (German, Czech) Ctrl+Z is read as `Ctrl+Y`, so it redoes and Ctrl+Y undoes; on
AZERTY Ctrl+A is read as `Ctrl+Q` and Ctrl+Z as `Ctrl+W`, so neither Select All nor Undo
runs; on Dvorak every letter shortcut is another letter's.

Use `event.key` when it is a Latin letter, and fall back to `event.code` only when it is
not (a Cyrillic or a Greek layout, where the place is the only way to tell the key). Add
tests with the `key` and the `code` those layouts give. Related: the task "AltGr
Characters Swallowed by the Ctrl+Alt Shortcuts", which changes the same lookup.

Finding 2 of `documents/claude-code-review-2026-12-01.md`.

## Deleting a Selection Across Table Cells Destroys the Table

`deleteSelection` (`src/markdown/commands.js:98`) uses `cellEdit` only when both ends of
the selection are in the same cell; otherwise it removes the source between them, pipes
and delimiter row included. `insertText` (line 110) calls `cellEdit` over the whole range
whenever the selection starts in a cell, with the same result. The view lets such a
selection be made, by a drag or by Shift and an arrow. In a table of `| a | b |`, its
delimiter row and `| c | d |`, Delete with `a` to `b` selected leaves `|  |` for a header,
and the whole table becomes one paragraph of pipes.

Keep such an edit inside the cells (each cell's text cleared, its pipes kept), or refuse
it as the view's own `_edit` does ("no edit reaches across a table's cells"). Cover
Delete, Backspace, typing, cut and paste over such a selection, and consider a selection
that starts or ends outside the table too.

Finding 3 of `documents/claude-code-review-2026-12-01.md`.

## Pasting a Clipboard With No Text Deletes the Selection

`_onPaste` (`src/view/VirtualTextView.js:2314`) passes on `getData('text/plain')`, which
is an empty string, not null, when the clipboard holds no text (a copied picture, a
file). The `paste` case of `_onEditCommand` (`src/markdown/controller.js:443`) raises
`pasteother` only for null, and otherwise inserts what it was given over the selection:
the selection is deleted, and `pasteother`, which section 8 of
`documents/implementation.md` says such a paste raises, never is.

Pass null when the clipboard has no `text/plain` type, or take an empty string as no text
in the controller; either way the selection stays and `pasteother` is raised. Add a test.

Finding 4 of `documents/claude-code-review-2026-12-01.md`.

## Edits at the End of a Setext or Closed ATX Heading Break It

A heading's projected paragraph ends after its trailing syntax: a setext heading's
underline, an ATX heading's closing `#`s. `joinWithPrevious`
(`src/markdown/commands.js:485`) joins at `previous.end`, which is after that syntax, and
`deleteForward` (lines 495 to 504) takes the hidden line ending before the underline for
the next character to delete. With `Title` over `===`, End and then Delete gives
`Title===`; Backspace at the start of the paragraph under the heading puts its text after
the `===`; and Backspace at `b` under `# Title #` gives `# Title #b`.

Use the end of the heading's text (its last line of content, `block.contentEnd`) as the
paragraph's end in both places, and keep the underline after the joined text. Add tests
for both kinds of heading and both keys. Related: the task "Delete in an Empty Paragraph
Strips the Next Block's Marker", which changes `deleteForward` too.

Finding 5 of `documents/claude-code-review-2026-12-01.md`.

## Enter at a Line Ending Inside a Paragraph Adds an Empty Paragraph

`split` (`src/markdown/commands.js:229`) trims only spaces and tabs around the caret.
Where the paragraph's source goes on to a new line, its own line ending stays beside the
two that `split` puts in: Enter at the end of the first line of a paragraph of two lines,
or at the start of the second, gives two blank lines, which the view shows as three
paragraphs, the middle one empty. Section 7.2 of `documents/implementation.md` has two.
In a quote, `> a` and `> b` get two `>` lines between them.

When the caret is at a line's end or start inside the paragraph, take that line ending,
and what the next line starts with, into the range that is replaced. Add tests: in a
paragraph, in a quote and in a list item.

Finding 6 of `documents/claude-code-review-2026-12-01.md`.

## A Rule, Table or Code Block Inserted Into the Middle of a Block

`insertAfterBlock` (`src/markdown/blocks.js:231`) inserts after `p.lastLine`, the last
line of the caret's projected paragraph. In a block of code, an HTML block and a table, a
paragraph is one line or one row, not the block: the horizontal line command with the
caret on a line of fenced code puts the rule inside the code, and in a table's first body
row it splits the table, the last row becoming a paragraph. `insertTable` and
`insertCodeBlock` go through the same function.

Insert after the last line of the paragraph's block (`p.block.lastLine`) for paragraphs
of code, HTML, front matter and tables. Add tests.

Finding 7 of `documents/claude-code-review-2026-12-01.md`.

## A Test Suite That Fails to Load Is Skipped

The loop that imports the suites (`test/index.html:25`) swallows every import error whose
text has "Failed to fetch". Chrome says that of a suite file that is not there, and also
of a suite whose own import cannot be fetched (a source module renamed or removed). The
suite's tests are then never registered, and the page reports the other suites' tests
with 0 failed.

Count a suite that cannot be imported as a failure, shown in the page and in
`window.testResults`.

Finding 8 of `documents/claude-code-review-2026-12-01.md`.

## Delete in an Empty Paragraph Strips the Next Block's Marker

With the caret in an empty paragraph, `deleteForward` (`src/markdown/commands.js:514`)
removes everything up to the next paragraph's `contentStart`, which takes the next
block's `# ` or `- ` with it: `a`, an empty paragraph and `# b` become `a` and `b`, the
heading lost. Backspace from the other side only removes the empty paragraph.

Whether this is a bug depends on the rule: section 7.2 of `documents/implementation.md`
says of Delete at a paragraph's end "the next joins it", which can be read to cover it.
Check what MaxPad does first, and follow it; if MaxPad cannot be consulted, ask. The fix
proposed: when the caret's paragraph is empty, take out its line and leave the next block
as it is. Related: the task "Edits at the End of a Setext or Closed ATX Heading Break
It", which changes `deleteForward` too.

Finding 9 of `documents/claude-code-review-2026-12-01.md`.

## Entities in a Link's Address and Title Not Decoded

`unescape` (`src/markdown/inlines.js:33`), which `parseLinkDestination` and
`parseLinkTitle` use, takes away backslash escapes only. CommonMark also reads entity and
numeric character references there: `[a](http://x.test/?a=1&amp;b=2)` is read with
`&amp;` in its address, and Ctrl+click opens that address as it is. A picture's address
is read the same way.

Decode the references in both functions, as commonmark.js's `unescapeString` does. The
parser has no table of named entities (an entity in the text is shown as it is written),
so say which references are decoded: the numeric ones and `&amp;`, `&lt;`, `&gt;` and
`&quot;` at the least. Add tests.

Finding 10 of `documents/claude-code-review-2026-12-01.md`.

## A Heading Made of a Paragraph With a Hard Break Keeps a Backslash

`rewrite` (`src/markdown/blocks.js:163`) joins the paragraph's lines with spaces, as they
are written. The backslash of a hard break, which is what Shift+Enter writes, is then
before a space, where it is text: `a\` over `b`, made a heading (Ctrl+1), gives `# a\ b`.

Drop a line's hard break, its backslash or its spaces at the end, when the lines are
joined. Add a test.

Finding 11 of `documents/claude-code-review-2026-12-01.md`.

## `RawMode.commit()` Scrolls the Raw View to the Top

`commit` (`src/markdown/rawView.js:246`) calls `exit()` and then `enter()`. Each loads
the paragraphs again, and `setParagraphs` sets the scroll position to 0; `enter` then
places the caret without scrolling. A page that calls `editor.raw.commit()` to save, with
the caret far down a long document, finds the view at the top and the caret out of sight.

Keep the place of the caret's line across the two calls, as `set rawMode` does with
`lineTopInView` and `scrollToLineAt`. Add a test.

Finding 12 of `documents/claude-code-review-2026-12-01.md`.

## A `<markdown-editor>` Taken Out of the Page Is Never Destroyed

`MarkdownEditorElement` (`src/element.js:74`) has a `connectedCallback` and no
`disconnectedCallback`, so `MarkdownEditor.destroy()` is never called for an element that
leaves the page. The editor's listener on `matchMedia('(pointer: fine)')` keeps the whole
editor within reach: a page that adds and removes the element, as a single-page app does,
keeps one editor in memory for each. This is read from the code; memory was not measured.

Destroy the editor when the element is removed for good, checked after a microtask so
that a move within the page keeps it, and build it again from its value when the element
is connected again. Add tests: for a removal, a move and a return.

Finding 13 of `documents/claude-code-review-2026-12-01.md`.

## The Server's Root Shows the Demo Holding "Not found: sample.md"

`tools/serve.ps1` (line 32) answers `/` with `demo/index.html` in place, so the page's
relative addresses are resolved against the root: `sample.md` is asked for at
`/sample.md`, which is not there. The demo (`demo/index.html:58`) loads the answer's text
without looking at `response.ok`, so the editor's document is "Not found: sample.md".
`http://localhost:8765/` is the address `serve.ps1` prints.

Answer `/` with a redirect to `/demo/index.html`, and have the demo check the response.

Finding 14 of `documents/claude-code-review-2026-12-01.md`.

## An Unknown Toolbar Item's Name Written as HTML

`_buildToolbar` (`src/MarkdownEditor.js:721`) puts a name that has no icon into its
button with `innerHTML`. The names come from the page's `toolbar` option and from the
words of the `toolbar` attribute of `<markdown-editor>`: `toolbar: ['<img/src=x>']` put
an `<img>` element into the toolbar, and markup with an event handler would run script
on a page that builds the attribute from text it does not control. A click on such a
button then throws "no command".

Write an unknown name with `textContent`, or leave out names that are neither commands
nor objects. Add a test.

Finding 15 of `documents/claude-code-review-2026-12-01.md`.

## A Literal U+2028 Becomes a Line Ending in the Raw View

`sourceOfRaw` (`src/markdown/rawView.js:52`) makes every line separator of the view's
text a line ending, the document's own among them: a document holding "one", U+2028 and
"two" comes back with a line ending there after any change made in the raw view. Looking
without changing leaves it alone. Keep the document's own U+2028 apart from the view's.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "A literal U+2028 becomes a
line ending in the raw view".

## Typing in a Row's Missing Cell Goes Into the Cell Before It

`Projector.table` (`src/markdown/projection.js:436`) puts a cell the row does not have at
the line's end. In a row written `| c` under a header of two columns, with no closing
pipe, text typed in the second cell makes the row `| cx`. The text typed should make the
missing cell, the pipes the row lacks written with it.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "Typing in a row's missing
cell goes into the cell before it".

## Backspace at the Start of a Quote Under a Paragraph Merges the Two

`unquote` (`src/markdown/commands.js:451`) takes the marker off and puts no blank line
before the line, where `removeItemMarker` puts one in for an item: `a` and `> b` on the
next line become one paragraph, `a` and `b`. Put the blank line in, so that the line
stays a paragraph of its own.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "Backspace at the start of a
quote under a paragraph merges the two".

## A Code Span's Padding Is Shown

`Builder.inline` (`src/markdown/projection.js:598`) shows everything between the
backticks. CommonMark takes one space off each end of a span that has one at both, so a
span written with double backticks and spaces round `` `tick` `` shows a space before and
after it. The two spaces could be syntax of the span: hidden as its backticks are, and
shown with them at the caret.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "A code span's padding is
shown".

## A `src` That Cannot Be Loaded Is an Unhandled Rejection

`_load` (`src/element.js:120`) throws in a promise nothing catches, and the page is told
nothing. Two changes of `src` close together may also end with the first file, if its
answer comes last. Both are read from the code and were not tried: try them first. Then
tell the page of a file that could not be loaded, and let only the last `src` asked for
set the value.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "A `src` that cannot be loaded
is an unhandled rejection".

## [QUESTION] A Partial Selection From the Start of a Heading's Text Takes Its Marker

Deleting or cutting a selection that starts at the beginning of a heading's or an item's
text also removes its `# ` or `- `, even when the selection takes only the first word:
`# Title here` with "Title " selected becomes `here`, a paragraph, and the first word of
an item deleted takes the bullet off. `selectedRange` (`src/markdown/commands.js:42`)
does this on purpose, and section 7.2 of `documents/implementation.md` gives it as the
rule. It is right for a copy, and for a selection of the whole text.

Section 5 of `documents/claude-code-review-2026-12-01.md`.

**Q: Should a delete, a cut or typing over a selection that takes only a part of the text
leave the `# ` or `- ` in place, the marker going only when the whole text is selected or
the selection reaches into another paragraph? Or does the rule stay as it is?**

# END-OF-TO-DO

