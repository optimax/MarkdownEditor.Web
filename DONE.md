# DONE MarkdownEditor.Web

## Read-Only Mode Reveals Syntax [DONE]

In read-only mode, entering a syntax-rich span with the caret should NOT reveal the syntax like in the edit mode. Right now, in read-only mode, clicking on a header, reveals the leading `#`.

## Styling Inside Editor [DONE]

The content inside the editor seems to be styled with the styles applied directly to elements. Change it so that `mde-content-xxx` classes are used and the paragraph styles are applied consistently through a stylesheet that the host supplies.

Q1 (default stylesheet): I propose the editor ships its own default stylesheet (today's look,
as `mde-content-h1`, `mde-content-p`, `mde-content-code`, ... for paragraphs and runs) inside a
CSS cascade layer, so that any rule of the host's stylesheet wins over it without fighting
specificity, and a host may restyle only what it wants. Or must the host always supply the
whole stylesheet?

A: As proposed. Host only restyles what it wants.

Q2 (zoom): Ctrl+wheel zoom now multiplies every size in script. With a stylesheet, I propose
the content's base font size is scaled (a `--mde-zoom` variable) and the default stylesheet
gives sizes, margins and paddings in `em`, so they scale with it; a host rule in `px` would
then not zoom. The alternative is the CSS `zoom` property on the page, which scales anything
but changes the coordinates the caret and the selection are drawn with (riskier). Use em?

A: Yes, use them.

Q3 (themes): the `theme` option (light, dark, or an object of colors and sizes) would set
CSS variables (`--mde-heading-color`, ...) that the default stylesheet uses, and "dark" a
class (`mde-dark`) the stylesheet restyles. Keep the `theme` option this way, or drop it in
favour of the stylesheet alone?

A: Keep the theme.

## Custom Toolbar Buttons [DONE]

Make it possible for the host page/app to add custom buttons with SVG glyphs to the editor's toolbar, so that they appear seamlessly integrated with the editor, but clicking them allows the host app to react. 

Demonstrate that by having the demo page add Dark mode toggle and Read-Only toggle to the toolbar (remove the corresponding checkboxes from the top).

Also remove the "Show the Markdown" checkbox at the top of the demo since the editor has its own button to do that.

Make it possible for the host application to choose which of the editor's toolbar buttons/controls appear. 

## Paragraph Folding [DONE]

MaxPad has triangles in the gutter that open/close paragraphs (fold their content). Implement them in the Web editor.

## Scaling Editor Content [DONE]

Ctrl+Scroll Wheel changes the zoom like in MaxPad (nice!) but there are no corresponding controls in the toolbar: `+`, `-`, and the current zoom that would reset to 100% when clicked.

## Editor Document Alignment [DONE]

When the document is narrower than the editor, it currently is centered (via `margin: 0 auto` on the `vtv-page`  element). Presumably, when styling inside the editor (above) is accomplished, it will be possible to change the margin of the page via the stylesheet.

<!-- The tasks below are the findings of the review of 2026-11-11 that were not fixed with it
(the four bugs it fixed are on main, commit 4c41574). Highest priority first. -->

## Dropping a File Leaves the Page [DONE]

Nothing handles `dragover` or `drop` (the comment at `VirtualTextView.js` `_onBeforeInput`
says the clipboard events handle `insertFromDrop`, but there is no drop handler). A file
dropped onto the editor is opened by the browser in place of the page, and unsaved work is
lost. At least cancel the browser's own handling of a drop on the editor; dropping text and
pictures in is the separate, larger feature listed as not done.

## Backspace or Delete Before a Cell's Pipe Breaks the Table [DONE]

In `|x\\|y|` (the cell shows `x\`), Backspace after the `\` leaves `|x\|y|`: the backslash
left escapes the cell's own pipe, the header row has one cell fewer than the delimiter row,
and the whole table becomes a paragraph. Typing and pasting into a cell keep the cell's pipes
now (`cellText` in `commands.js`); taking text out of a cell (`backspace`, `deleteForward`,
`deleteSelection`, a cut) needs the same care: a backslash left in front of the cell's pipe
must not escape it.

## Cut, Copy and Paste on Right-Click [DONE]

A right-click shows the browser's menu for the page, with no Cut, Copy or Paste: the hidden
text area that has the keyboard takes no pointer events (`.vtv-input`), and the view draws its
own selection, so the browser has nothing to cut or copy. Editors usually move their hidden
text area under the pointer on `contextmenu`, holding the selected text.

## Mac Keys [DONE]

On a Mac, Cmd+Left and Cmd+Right go to the start and end of the line, Cmd+Up and Cmd+Down to
the start and end of the document, and Cmd+Backspace takes out the line before the caret.
None of these is handled: `_onKeyDown` in `VirtualTextView.js` moves by a character for
Cmd+Arrow, and Cmd+Backspace takes out one character.

## Clipboard Failures Not Told [DONE]

`_writeClipboard` in `VirtualTextView.js` wraps `navigator.clipboard.writeText` in a
`try/catch`, but it returns a promise: a refusal is an unhandled rejection, and
`clipboardunavailable` is never raised. (`paste()` awaits `readText` inside its `try`, so a
refused read is caught there.)

## The Element's Events When a Script Sets Its Value [DONE]

`<markdown-editor>` raises `input` and `change` when a script sets its `value` (and on a
form's reset), as the editor's `change` does. A native field raises neither when a script
sets its value; a page that saves on `change` saves what it has just loaded. Decide whether
the element should follow the native fields.

Decided (commit e679db5): it follows the native fields. `input` and `change` are the user's
changes only, not a value a script sets, a form's reset or a `src` file; `element.editor`'s
own `change` is still raised for every change. Say so if it should be the other way.

## Emphasis Parsing Slows Down on Long Paragraphs [DONE]

`processEmphasis` in `inlines.js` looks back over every opener for each closer: in one
paragraph of `*a_ ` repeated, 6 ms at 2,000 times, 21 ms at 4,000, 72 ms at 8,000 (each
doubling three to four times as slow). commonmark.js keeps an "openers bottom" per delimiter
kind so that a search is never done twice. Only very long pasted paragraphs are hit.

## Dark Toolbar for Any Way of Writing a Color [DONE]

`isDark` in `MarkdownEditor.js` understands only `#rrggbb`: a theme object whose background
is `#111`, `rgb(...)` or a color name gets the light toolbar and frame.

## A Picture's Description Shown With Its Escapes [DONE]

The projection gives a picture's `alt` as its source between the brackets
(`projection.js`, `Builder.inline`, `image`): `![a \] b](x)` has the alt `a \] b`, and
`![**b**](x)` has `**b**`. The alt (and the box drawn for a picture that cannot be loaded)
should be the description's plain text, its escapes taken off.

## Tests for Paste and the Clipboard [DONE]

No test covers pasting, copying or cutting (the clipboard events, `copiedText`, a paste into
a cell), nor `<markdown-editor>` beyond its `<template>` and a form's reset
(`test/element.test.js`).

## The Development Server's Folder Check [DONE]

`tools/serve.ps1` serves a path if it starts with the project's folder, so
`/../MarkdownEditor.Web2/...` would be served from a sibling folder of that name. It serves
only this machine; check against the folder with a path separator after it.

## Screen Readers and the Keyboard in the Toolbar [DONE]

A screen reader reads nothing of the document: the focused text area holds only `''` or a
non-breaking space (`_syncInput`), and the paragraphs drawn are not tied to it. The text at
and around the caret, and its changes, should reach assistive technology. The toolbar
(`role="toolbar"`) makes each of its about 28 buttons a Tab stop; a toolbar is one Tab stop
with the arrow keys moving between its buttons.

Done (commit b843518): the toolbar is one Tab stop, Left and Right (Home, End) go from button
to button, Escape goes back to the text, and Alt+F10 in the text goes to the toolbar; Escape
and then Tab leave the text (Tab alone indents, so the keyboard could not leave it); hidden
syntax is `aria-hidden`, so the paragraphs drawn read as the text they show.

Q (screen readers at the caret): the way editors such as Monaco reach a screen reader is to
keep the caret's text in the hidden text area -- the caret's paragraph (or a few around it),
as it is shown, the text area's own caret and selection where the view's are -- and to keep
it current at every move and edit, so that a screen reader reads the character, word or line
the caret goes over and what is typed. The risk is the keyboards of phones: they read that
text too, and may correct a word by replacing a stretch of it, which the editor does not
handle yet (it types at its own caret). A browser cannot tell that a screen reader runs. I
propose an option, `screenReader: 'auto' | 'on' | 'off'` ('auto', the default: on where there
is a mouse and a keyboard, off on touch screens), and a key to switch it. Or always on, or off
unless the page turns it on?

A: As proposed, with the default `auto`.

## AGENTS.md and the Other Files Copied From MarkdownTools [DONE]

`AGENTS.md`, `.gitignore` and `TO-DO-INSTRUCTIONS.md` are MarkdownTools' (WPF, .NET, xUnit,
`publish-locally.bat`, building in Release after each task). Which of their rules hold here
is the user's decision (`handoff.md`): say which, and they are adapted.

Q: I propose this. (1) `AGENTS.md` made this project's own: kept as they are, the source
being the authority and an unedited file round-tripping byte for byte (its section 3),
CommonMark with Markdig's reading as the reference (4), line endings (5), regression
discipline (8), the source rules -- line lengths, minimal changes, not clobbering others'
changes (9) -- and sessions, the handoff, git and authority (13 to 17); rewritten for the
web: the environment (plain ES modules, no build step, no dependencies, Chrome tried), the
tests (`tools/serve.ps1`, then `test/index.html`, `?suites=` and `?steps=`, every suite
passing), "build and verify" (no build: the test page, and the browser for what a user
sees), the things not to change without asking (no framework, build step or dependency;
the source-is-authority design; the keys); dropped, what is WPF's alone (STA tests, the
NuGet packages, tooltips through `MenuToolTips`, the ZIP's MarkdownTools root, the
third-party notices while nothing is redistributed). (2) `.gitignore` made a web one (editor
and OS files, `node_modules/`), with `.claude/` in it or not: your choice, since
`.claude/launch.json` is what starts the server for Claude's browser. (3)
`TO-DO-INSTRUCTIONS.md` without its "build in Release, run `publish-locally.bat`" step (this
time it was skipped: there is nothing to build), which becomes "run the test page, every
test passing". Do it this way?

A: Yes, and `.claude/` in it.

## [DONE] AltGr Characters Swallowed by the Ctrl+Alt Shortcuts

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

Done (commit 0019f52): `keyChord` gives a character typed with AltGr as the character alone,
which no keymap binds, so the browser types it (`typesWithAltGr`; section 4.7 of
`documents/implementation.md`). MaxPad's control does the same: AltGr and a letter are left
alone. The Ctrl+Alt keys stay for the layouts where AltGr types nothing with them. Tried
with key events made by a script, and a real Ctrl+Alt+L in the demo; not on a keyboard with
an AltGr layout. The other keys are asked for in the task "Keys for the Quote, the Code Block
and the Line Where AltGr Types".

## [DONE] Letter Shortcuts Follow the Key's Position, Not Its Letter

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

Done (commit 22c82b0): `keyChord` names a letter by what the key types; a letter's key that
types no ASCII character (a Cyrillic or a Greek layout, a Mac's Option and a letter) is the
letter of its place, and a digit's key the digit of its place, as before (section 4.7 of
`documents/implementation.md`). Tried with key events made by a script, not on such
keyboards.

## [DONE] Deleting a Selection Across Table Cells Destroys the Table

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

Done (commit a204759): a selection with an end in a cell and the other end out of that cell
is left alone by Delete, Backspace, Cut, Enter, Shift+Enter, typing and pasting
(`spansCells`, as MaxPad's
`SpansCells`: "a selection over more than one cell is not typed over, cut or deleted";
section 7.2 of `documents/implementation.md`). That covers a selection that starts or ends
outside the table; one from before a table to after it takes the table whole. Cut still
copies the selection, where MaxPad copies nothing: the view copies before it asks for the
cut.

## [DONE] Pasting a Clipboard With No Text Deletes the Selection

`_onPaste` (`src/view/VirtualTextView.js:2314`) passes on `getData('text/plain')`, which
is an empty string, not null, when the clipboard holds no text (a copied picture, a
file). The `paste` case of `_onEditCommand` (`src/markdown/controller.js:443`) raises
`pasteother` only for null, and otherwise inserts what it was given over the selection:
the selection is deleted, and `pasteother`, which section 8 of
`documents/implementation.md` says such a paste raises, never is.

Pass null when the clipboard has no `text/plain` type, or take an empty string as no text
in the controller; either way the selection stays and `pasteother` is raised. Add a test.

Finding 4 of `documents/claude-code-review-2026-12-01.md`.

Done (commit 40ea38d): the view gives null for a clipboard with no text, from a paste event
and from Ctrl+Shift+V's `readText`, and the controller takes any empty text for none: the
selection stays and `pasteother` is raised (sections 4.7 and 8 of
`documents/implementation.md`).

## [DONE] Edits at the End of a Setext or Closed ATX Heading Break It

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

Done (commit 8f27b5f): `textEnd` is where a heading's text ends, and `joinParagraphs` joins
there, so the underline and the closing `#`s stay with the heading (section 7.2 of
`documents/implementation.md`). Enter was wrong in the same way and is fixed with them:
at the end of a setext heading's text it put the new paragraph between the text and its
underline. A heading joined into the paragraph before it, or made a paragraph, now loses its
closing syntax with its hashes (`a`, blank, `# ¦Title #` gave `aTitle #`).

## [DONE] Enter at a Line Ending Inside a Paragraph Adds an Empty Paragraph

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

Done (commit bf4cf68): the break takes the place of the line ending the caret is at, with
the next line's prefix and a hard break's backslash or spaces (`breakRange`; section 7.2 of
`documents/implementation.md`), in a paragraph, a quote and a list item. Shift+Enter at
such a line ending was wrong the same way (its backslash became text and the paragraph two)
and now makes the line ending a hard break.

## [DONE] A Rule, Table or Code Block Inserted Into the Middle of a Block

`insertAfterBlock` (`src/markdown/blocks.js:231`) inserts after `p.lastLine`, the last
line of the caret's projected paragraph. In a block of code, an HTML block and a table, a
paragraph is one line or one row, not the block: the horizontal line command with the
caret on a line of fenced code puts the rule inside the code, and in a table's first body
row it splits the table, the last row becoming a paragraph. `insertTable` and
`insertCodeBlock` go through the same function.

Insert after the last line of the paragraph's block (`p.block.lastLine`) for paragraphs
of code, HTML, front matter and tables. Add tests.

Finding 7 of `documents/claude-code-review-2026-12-01.md`.

Done (commit 2476229): `insertAfterBlock` puts its block after the last line of the
paragraph's block (section 7.4 of `documents/implementation.md`), tested for code (fenced
and indented), a table, HTML and front matter, in a quote and in a list item. A fence that
nothing closes still takes what is put after it as code, as it takes all that follows.

## [DONE] A Test Suite That Fails to Load Is Skipped

The loop that imports the suites (`test/index.html:25`) swallows every import error whose
text has "Failed to fetch". Chrome says that of a suite file that is not there, and also
of a suite whose own import cannot be fetched (a source module renamed or removed). The
suite's tests are then never registered, and the page reports the other suites' tests
with 0 failed.

Count a suite that cannot be imported as a failure, shown in the page and in
`window.testResults`.

Finding 8 of `documents/claude-code-review-2026-12-01.md`.

Done (commit 1a62d47): a suite that cannot be loaded, for any reason, is a failed test of
its own, "the suite ... loads", in the page and in `window.testResults`, and the other
suites still run (section 13 of `documents/implementation.md`). Seen with
`?suites=parser,nosuchsuite`: 14 passed, 1 failed.

## [DONE] Delete in an Empty Paragraph Strips the Next Block's Marker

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

Done (commit b088f80): MaxPad was consulted (`MaxMark.Editing`, `DeleteAtEnd` in
`MarkdownViewController.Delete.cs`, in MarkdownTools at `D:\PROJECTS\MarkdownTools`): on a
blank paragraph it takes out the paragraph's line (`BlankLineRange`) and leaves the next
block alone, so this was a bug, and `deleteBlank` now does the same (section 7.2 of
`documents/implementation.md`). MaxPad's rule for the empty last line of the text came
with it: the line goes and the caret goes up to the end of the paragraph before it.

## [DONE] Entities in a Link's Address and Title Not Decoded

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

Done (commit ff20f12): read as commonmark.js's `unescapeString` reads them, in a link's,
a picture's and a definition's address and title (section 5.2 of
`documents/implementation.md`). Decided by Claude, for the user to overrule: the references
read are the numeric ones and six named ones, `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`
and `&nbsp;`; any other name stays as written, since a table of HTML's two thousand names
would be a file copied from someone else (`AGENTS.md`, section 8, rule 10). The limit is in
chapter 38 of `documents/user-manual.md`. A link or a picture written by a command has
`&amp;` for an ampersand that would be read as the start of a reference.

## [DONE] A Heading Made of a Paragraph With a Hard Break Keeps a Backslash

`rewrite` (`src/markdown/blocks.js:163`) joins the paragraph's lines with spaces, as they
are written. The backslash of a hard break, which is what Shift+Enter writes, is then
before a space, where it is text: `a\` over `b`, made a heading (Ctrl+1), gives `# a\ b`.

Drop a line's hard break, its backslash or its spaces at the end, when the lines are
joined. Add a test.

Finding 11 of `documents/claude-code-review-2026-12-01.md`.

Done (commit ddbfde9): a line's hard break goes when a heading's lines are joined, with its
backslash or its spaces, found by the inlines' `hardbreak` nodes, so a backslash that is
text or in a code span stays (section 7.4 of `documents/implementation.md`).

## [DONE] `RawMode.commit()` Scrolls the Raw View to the Top

`commit` (`src/markdown/rawView.js:246`) calls `exit()` and then `enter()`. Each loads
the paragraphs again, and `setParagraphs` sets the scroll position to 0; `enter` then
places the caret without scrolling. A page that calls `editor.raw.commit()` to save, with
the caret far down a long document, finds the view at the top and the caret out of sight.

Keep the place of the caret's line across the two calls, as `set rawMode` does with
`lineTopInView` and `scrollToLineAt`. Add a test.

Finding 12 of `documents/claude-code-review-2026-12-01.md`.

Done (commit ead3171): `commit()` puts the caret's line back where it was on the screen
(`lineTopInView`, `scrollToLineAt`), or, with the caret out of sight, the view where it was
scrolled to (section 9 of `documents/implementation.md`). Tested in a document of 400
paragraphs.

## [DONE] A `<markdown-editor>` Taken Out of the Page Is Never Destroyed

`MarkdownEditorElement` (`src/element.js:74`) has a `connectedCallback` and no
`disconnectedCallback`, so `MarkdownEditor.destroy()` is never called for an element that
leaves the page. The editor's listener on `matchMedia('(pointer: fine)')` keeps the whole
editor within reach: a page that adds and removes the element, as a single-page app does,
keeps one editor in memory for each. This is read from the code; memory was not measured.

Destroy the editor when the element is removed for good, checked after a microtask so
that a move within the page keeps it, and build it again from its value when the element
is connected again. Add tests: for a removal, a move and a return.

Finding 13 of `documents/claude-code-review-2026-12-01.md`.

Done (commit b1badb2): `disconnectedCallback` destroys the editor a microtask later, if
the element is still out of a page; its document is kept, is its `value` meanwhile, and is
a new editor's when it is put back (section 12 of `documents/implementation.md`, chapter
36.3 of `documents/user-manual.md`). The undo history and the caret are not kept across a
removal: a page that takes the element out and puts it back later, rather than moving it in
one call, starts with a new history. Tested for a move, a removal and a return; memory was
not measured.

## [DONE] The Server's Root Shows the Demo Holding "Not found: sample.md"

`tools/serve.ps1` (line 32) answers `/` with `demo/index.html` in place, so the page's
relative addresses are resolved against the root: `sample.md` is asked for at
`/sample.md`, which is not there. The demo (`demo/index.html:58`) loads the answer's text
without looking at `response.ok`, so the editor's document is "Not found: sample.md".
`http://localhost:8765/` is the address `serve.ps1` prints.

Answer `/` with a redirect to `/demo/index.html`, and have the demo check the response.

Finding 14 of `documents/claude-code-review-2026-12-01.md`.

Done (commit ccfe314): `/` is a redirect to `/demo/index.html`, and a folder asked for
without its last slash (`/demo`, which had the same fault) a redirect to the address with
it; the demo shows a message of its own when its sample cannot be loaded (section 13 of
`documents/implementation.md`). Seen in the browser: the root opens the demo with its
sample, `/demo` and `/test` go to their pages, a file that is not there is still a 404.

## [DONE] An Unknown Toolbar Item's Name Written as HTML

`_buildToolbar` (`src/MarkdownEditor.js:721`) puts a name that has no icon into its
button with `innerHTML`. The names come from the page's `toolbar` option and from the
words of the `toolbar` attribute of `<markdown-editor>`: `toolbar: ['<img/src=x>']` put
an `<img>` element into the toolbar, and markup with an event handler would run script
on a page that builds the attribute from text it does not control. A click on such a
button then throws "no command".

Write an unknown name with `textContent`, or leave out names that are neither commands
nor objects. Add a test.

Finding 15 of `documents/claude-code-review-2026-12-01.md`.

Done (commit 944c598): a name with no icon of the editor's is a button of its text
(`textContent`), and the icon and the label are looked up as the tables' own keys (section
11 of `documents/implementation.md`). A name that is no command is still shown, as a button
whose click throws `execute`'s error, which the manual documents; it is not left out, so
that a page's author sees a misspelt name.

## [DONE] A Literal U+2028 Becomes a Line Ending in the Raw View

`sourceOfRaw` (`src/markdown/rawView.js:52`) makes every line separator of the view's
text a line ending, the document's own among them: a document holding "one", U+2028 and
"two" comes back with a line ending there after any change made in the raw view. Looking
without changing leaves it alone. Keep the document's own U+2028 apart from the view's.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "A literal U+2028 becomes a
line ending in the raw view".

Done (commit ea99004): for a document that holds U+2028 itself, the raw view holds a
stand-in in its place, the first private-use character the source has not (`standInFor`;
section 9 of `documents/implementation.md`), which `sourceOfRaw` makes the character again.
It is shown as the browser shows a character with no glyph. What is copied or cut there has
the character itself. A line separator typed or pasted into the raw view is still a break,
and so a line ending in the document.

## [DONE] Typing in a Row's Missing Cell Goes Into the Cell Before It

`Projector.table` (`src/markdown/projection.js:436`) puts a cell the row does not have at
the line's end. In a row written `| c` under a header of two columns, with no closing
pipe, text typed in the second cell makes the row `| cx`. The text typed should make the
missing cell, the pipes the row lacks written with it.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "Typing in a row's missing
cell goes into the cell before it".

Done (commit 8fae1cb): text typed in a cell the row lacks makes the cell, with the pipes
the row lacked (`typeInMissingCell`; section 6.4 of `documents/implementation.md`). There
was more to it than the task said: where no pipe closes the row, the row's end is the end
of its last cell's text too, and the caret went to the cell the row lacks after every
character typed in the cell before it. That place is now the end of the text (`toView`),
and the view's caret says when it is in a cell the row lacks (the controller's
`_missingCell`). Backspace and a format do nothing in such a cell.

## [DONE] Backspace at the Start of a Quote Under a Paragraph Merges the Two

`unquote` (`src/markdown/commands.js:451`) takes the marker off and puts no blank line
before the line, where `removeItemMarker` puts one in for an item: `a` and `> b` on the
next line become one paragraph, `a` and `b`. Put the blank line in, so that the line
stays a paragraph of its own.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "Backspace at the start of a
quote under a paragraph merges the two".

Done (commit 6f4c156): a blank line goes before the line where it would be more of the
paragraph above it, written as a blank line of the quote that is left; `unquote` reads the
result to see whether one is needed (section 7.2 of `documents/implementation.md`). Found
on the way and made a task of its own: "Backspace at the Start of a Line Inside a Quote or
an Item Takes Its Hidden Prefix a Character at a Time".

## [DONE] Backspace at the Start of a Line Inside a Quote or an Item Takes Its Hidden Prefix a Character at a Time

Found by Claude on 2026-12-02, while working on the task "Backspace at the Start of a Quote
Under a Paragraph Merges the Two". In a paragraph of several lines, Backspace with the caret
at the start of a line after the first takes the character before it in the source
(`backspace`, `src/markdown/commands.js`), and in a quote or a list item that is the last
character of what the line starts with, which the view hides: `> a` over `> ¦b` becomes
`> a` over `>¦b`, and `- a` over `  ¦b` loses one space of its indentation. Nothing is seen to
happen, and it takes three presses to join the two lines. In a paragraph with nothing in
front of its lines one press joins them, and Delete at the end of the line above does so in
all of them (`deleteForward`: "a line ending inside a paragraph goes with what the next line
starts with").

Backspace there takes the line ending with what the line starts with, as Delete does from the
other side: `> a¦b`. A hard break there goes with its backslash or its spaces (MaxPad:
"Backspace, a hard break: the break goes with its backslash (or its two spaces)"). Add tests:
in a paragraph, a quote and a list item.

Done (commit dde804e): Backspace at the start of a line after the first takes the line
ending with what the line starts with, and a hard break with its backslash or its spaces
(`breakRange`; section 7.2 of `documents/implementation.md`). Delete at the end of the line
above does the same now: at a hard break it took the backslash first, the break still
there.

## [DONE] A Code Span's Padding Is Shown

`Builder.inline` (`src/markdown/projection.js:598`) shows everything between the
backticks. CommonMark takes one space off each end of a span that has one at both, so a
span written with double backticks and spaces round `` `tick` `` shows a space before and
after it. The two spaces could be syntax of the span: hidden as its backticks are, and
shown with them at the caret.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "A code span's padding is
shown".

Done (commit a68c85d): the parser gives a code span's content without its padding, as
CommonMark reads it (one space, or line ending, off each end of a content that has one at
both and is not all spaces), so the padding is the span's syntax: hidden with its backticks,
shown with them at the caret, taken off with them (section 5.2 of
`documents/implementation.md`). Found on the way and made a task of its own: "A Code Span
Over Two Lines of a Quote Shows the Quote's Marker".

## [DONE] A `src` That Cannot Be Loaded Is an Unhandled Rejection

`_load` (`src/element.js:120`) throws in a promise nothing catches, and the page is told
nothing. Two changes of `src` close together may also end with the first file, if its
answer comes last. Both are read from the code and were not tried: try them first. Then
tell the page of a file that could not be loaded, and let only the last `src` asked for
set the value.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "A `src` that cannot be loaded
is an unhandled rejection".

Done (commit 4c45a9f): both were tried first and seen: the rejection nothing caught, and
the first of two files being the document when its answer came last. The element now raises
`error` (`detail.src`, `detail.status`, `detail.error`) and keeps its document, raises
`load` (`detail.src`) when the file is its document, and takes only the answer to the last
`src` asked for (section 12 of `documents/implementation.md`, chapter 36.3 of
`documents/user-manual.md`). The two events are additions to the element's.

## [DONE] A Code Span Over Two Lines of a Quote Shows the Quote's Marker

Found by Claude on 2026-12-02, while working on the task "A Code Span's Padding Is Shown".
A code span may go over a line ending, and in a quote or a list item the next line starts
with the quote's marker or the item's indentation. `Builder.inline`
(`src/markdown/projection.js`) shows the whole stretch of the source between the span's
backticks, that prefix with it: a span opened on one line of a quote and closed on the next
shows `a > b` for its code, the `>` and its space as code.

What a line starts with stays hidden inside a code span, as it is anywhere else in the
paragraph, and the line ending shows as a space, which is how CommonMark reads it. Add a
test.

Done (commit 7f9f171): what a line after a paragraph's first starts with stays that
line's syntax whatever inline goes over it (`Builder.keep`; section 6.1 of
`documents/implementation.md`), so a code span and an HTML tag over a line ending no longer
show a quote's marker or an item's indentation; a line ending inside a code span is shown as
a space.

## [DONE] Keys for the Quote, the Code Block and the Line Where AltGr Types

Since commit 0019f52 a character typed with AltGr is typed, and Ctrl+Alt with the same key
is no shortcut on that layout (`documents/implementation.md`, section 4.7). A Polish
keyboard then has no key for the horizontal line (AltGr+L is ł) nor for the code block
(AltGr+C is ć), and a German one none for the quote (AltGr+Q is @): Windows types the
character for Ctrl+Alt as well, so the two cannot be told apart. The toolbar has all three,
and the headings have Ctrl+1 to Ctrl+6. MaxPad's own keys are Ctrl+Shift+Q, Ctrl+Shift+C and
Ctrl+Shift+L; section 11 of `documents/implementation.md` gives the first two as the
browser's own (Ctrl+Shift+C opens Chrome's developer tools), and says nothing of the third.

Q: Which keys should the three commands have besides Ctrl+Alt+Q, C and L? I propose
MaxPad's Ctrl+Shift+L for the horizontal line, Ctrl+Shift+. for the quote (GitHub's key for
it) and Ctrl+Shift+K for the code block (Typora's key for code fences), each tried in Chrome
first for a use of the browser's own, with the Ctrl+Alt keys kept for the layouts where they
work. Or other keys, or none, the toolbar being enough?

A: Follow the conventions of MaxMark and MarkPad, in that order, BUT avoid conflicts with
non-English characters, especially Polish, Spanish, and French.

Done (commit 4a3f8b2): MaxMark (`Documents/user-manual-maxmark.md`) and MarkPad
(`MarkPad/Documents/user-manual-markpad.md`, in `D:\PROJECTS\Delphi\Markdown`) agree on all
three: Ctrl+Shift+Q, Ctrl+Shift+C and Ctrl+Shift+L, none of which types a character on any
layout. The editor binds them and its toolbar says them; Ctrl+Alt+Q, C and L are gone,
being AltGr and a letter (section 11 of `documents/implementation.md`). What a browser does
with two of them is from the browsers' documentation, not from a key pressed in Chrome or
Firefox: Ctrl+Shift+C opens the developer tools, a key a page is given first, so the editor
has it while it has the focus; Ctrl+Shift+Q does nothing in Chrome since 2018 and quits
Firefox (it asks first), where the quote is the toolbar's. The user manual says both
(chapters 26 and 39). In the Claude desktop app's browser pane the three keys, pressed, do
their commands. Ctrl+Alt+0 to 6 for the headings are asked about in the task "Ctrl+Alt and a
Digit for the Headings on Spanish and French Keyboards".

## [DONE] A Partial Selection From the Start of a Heading's Text Takes Its Marker

Deleting or cutting a selection that starts at the beginning of a heading's or an item's
text also removes its `# ` or `- `, even when the selection takes only the first word:
`# Title here` with "Title " selected becomes `here`, a paragraph, and the first word of
an item deleted takes the bullet off. `selectedRange` (`src/markdown/commands.js:42`)
does this on purpose, and section 7.2 of `documents/implementation.md` gives it as the
rule. It is right for a copy, and for a selection of the whole text.

Section 5 of `documents/claude-code-review-2026-12-01.md`.

MaxPad was looked at since (2026-12-02; `Deletion` in
`MaxMark.Editing/MarkdownViewController.Commands.cs`, and `Documents/maxmark-editing.md` in
MarkdownTools): there the marker goes only with "a selection of a paragraph's whole text and
its end", one that starts at the start of the text and ends at the start of a later line. A
selection of a part of the text, the first word, leaves the `# ` or the `- ` where it is. So
this editor takes the marker more often than MaxPad does.

Q: Should a delete, a cut or typing over a selection that takes only a part of the text
leave the `# ` or `- ` in place, the marker going only when the whole text is selected or
the selection reaches into another paragraph? I propose to follow MaxPad, as above. Or does
the rule stay as it is?

A: As it is. Write a TO-DO entry for MaxMark to implement it the same way.

Done (commit c7c5cfc): the rule stays. It is stated with the decision in section 7.2 of
`documents/implementation.md` and in chapter 9.3 of `documents/user-manual.md`, which did
not have it, and a test of `test/commands.test.js` holds it. The entry for MaxMark was in
MarkdownTools' `TO-DO.md` already when this task was taken up, written the same day, not
committed there: "A Selection From the Start of a Paragraph's Text Takes Its Marker
(MaxMark)". It was read against this editor's `selectedRange` and `insertText`, and says
what they do; nothing was added to it.

## [DONE] A `<markdown-editor>` Taken Out of the Page Keeps Its History

The user, 2026-12-02: "keep the history instead." Since commit b1badb2 the element destroys
its editor a microtask after it leaves the page, if it is still out of one, and keeps only
its Markdown (`disconnectedCallback`, `_kept`, in `src/element.js`; section 12 of
`documents/implementation.md`). Put back later, it builds a new editor: the undo history,
the caret, the scroll position and what a script set on `element.editor` (a theme object,
the page's own toolbar buttons) are gone. A page that takes a view out and puts it back in
separate steps, as tab panels and routers do, loses them.

Keep the editor while the element is out of the page, with its history, its caret and what
was set on it, and `element.editor` the same object throughout. What made the first change
necessary must still hold: an element that is dropped for good has to be collectable. So
let go, while it is out of the page, of what keeps the editor within reach from outside the
element (the listener on `matchMedia('(pointer: fine)')`, and whatever else of the editor
or the view is registered on the document, the window or an observer), and take it up again
when the element is back. `_kept` and the building of a second editor then go, and with
them the `src` document's `_loadedSrc` and `_srcBase` if nothing else needs them.

Check that the view is right after the return (its layout, a size changed meanwhile, the
caret's blink, screen reader mode following the pointer again), and that an attribute
changed while the element was out is applied. Update the tests of
`test/element.test.js` ("an element taken out of the page gives up its editor..."), which
expect a new editor now, with the user's approval of that change being this task; add one
for undo after a return. Update section 12 of `documents/implementation.md` and chapter
36.3 of `documents/user-manual.md`. Memory was not measured for the first change: measure
it here if it can be, or say that it was not.

Done (commit 8d5a6ee): the element keeps its editor, the same object throughout, and the
editor lets go, while the element is out of a page, of what holds it from outside
(`MarkdownEditor.disconnect()`: the listener on `matchMedia('(pointer: fine)')` and the
view's observer of its size), taking it up again on the way back (`connect()`), where the
view is laid out whole for its size then and scrolled to where it was. `_kept`, `_loadedSrc`
and `_srcBase` are gone. The two methods are additions to the editor's and the view's, for
a page that takes out the element of an editor it made itself. Section 12 of
`documents/implementation.md` and chapter 36.3 of `documents/user-manual.md` say it.

Memory was measured, in Chrome (the Claude desktop app's browser pane), with weak references
and memory pressure, a page having no way to ask for a collection: of 25 editors of a
400-paragraph document whose hosts were dropped with nothing let go of, 25 were still in
memory after two rounds of pressure; of 25 let go of, none. With only the listener taken off
none of 20 stayed, with only the observer disconnected all 20 did: the listener is what held
them. Of 20 `<markdown-editor>` elements made and removed, one was left after the second
round.

Checked after a return: the layout (and in a narrower place), the scroll position, the
caret's blink, the focus (the view is without it once out of the page), screen reader mode,
an attribute changed and text typed while the element was out, and undo and redo. In the
element's demo, with real keys: text typed, the element out for 400 ms and back, more typed,
two undos.

## [DONE] A Toolbar Item Whose Name Is No Command Is Shown Disabled

The user, 2026-12-02: "Show them disabled." Since commit 944c598 a toolbar item's name that
has no icon is a button of its text (`_buildToolbar` in `src/MarkdownEditor.js`; section 11
of `documents/implementation.md`). That is right for a command with no icon, such as `h2`.
A name that is no command at all, a misspelt `bolld`, looks the same: an enabled button, its
name for a tooltip, whose click throws `execute`'s "no command" error into the console.

Show such a button disabled: its name as its text still, so that the page's author sees
which name is wrong, a tooltip that says the name is no command, and no click. It stays
disabled whatever `_refreshToolbar` does (a read-only document, the raw view), and the
keyboard's way through the toolbar steps over it as over any disabled control. The editor
needs a way to tell a command's name from another without running it: one list of the names
`execute` takes, which `execute` uses too, so that the two cannot differ. `execute(name)`
called by a page still throws for an unknown name.

Add a test (a misspelt name disabled and doing nothing, `h2` enabled and working), and
update section 11 of `documents/implementation.md` and the user manual where it speaks of
the toolbar's names.

Done (commit aa1162d): a name that is no command is a button that is off, its name for its
text and `"bolld" is not a command of the editor's` for its tooltip; it is none of the
buttons the toolbar's refresh turns on and off, so it stays off, and the keyboard steps over
it. The commands' names are one list, `COMMANDS`, which `execute` runs from and the toolbar
asks (`MarkdownEditor.isCommand(name)`, an addition, for a page too); `execute` still throws
for a name that is not in it (section 11 of `documents/implementation.md`, chapters 29 and
31.1 of `documents/user-manual.md`). One assertion of the earlier test of a toolbar item's
name changed with the behaviour: the tooltip of a name that is no command has the name in
it, and is no longer the name alone. Seen in the browser: `bolld` greyed between Bold and
`h2`.

## [DONE] Ctrl+Alt and a Digit for the Headings on Spanish and French Keyboards

The quote, the code block and the line left Ctrl+Alt+Q, C and L for MaxMark's and MarkPad's
keys (commit 4a3f8b2; the user: "avoid conflicts with non-English characters, especially
Polish, Spanish, and French"). One set of the editor's keys is still on Ctrl+Alt: Ctrl+Alt+0
to Ctrl+Alt+6, the headings' second keys beside Ctrl+0 to Ctrl+6, there "for a browser that
keeps Ctrl+digits" (section 11 of `documents/implementation.md`). They are neither MaxMark's
nor MarkPad's. AltGr and a digit types a character on a Spanish keyboard (1 to 6: `|`, `@`,
`#`, `~`, `€`, `¬`) and on a French one (0 and 2 to 6: `@`, `~`, `#`, `{`, `[`, `|`); on a
Polish one it types nothing. Nothing is swallowed: since commit 0019f52 the character is
typed, and Ctrl+Alt and that digit is then no key on that keyboard, Ctrl and the digit being
the key there.

Q: Do Ctrl+Alt+0 to Ctrl+Alt+6 go as well, so that the editor has no key on Ctrl+Alt at
all, or do they stay for the keyboards where they type nothing? I left them in place.

A: Remove them. (The user, 2026-12-02, in the session's conversation.)

Done (commit 1170eff): Ctrl+Alt+0 to 6 are removed, and no key of the editor's is on Ctrl
and Alt (section 11 of `documents/implementation.md`; `README.md`; chapters 11.1, 26 and 39
of `documents/user-manual.md`). The headings are on Ctrl+0 to 6, the toolbar's list, and
Ctrl+= and Ctrl+-, which is what a browser that keeps Ctrl and a digit for its tabs leaves.
Two tests that pressed Ctrl+Alt and a digit for a heading now expect nothing of it. The
view's rule that a character typed with AltGr is typing stays, for the keys a host binds,
and TinyPad, the view's demo, keeps its own Ctrl+Alt+1 to 3, as the WPF control's tutorial
has them: say if those should go too. Tried in the demo with real keys: Ctrl+Alt+2 does
nothing, Ctrl+2 makes a Heading 2.

## [DONE] Text Left by a Selection From the Start of an Item's Text Joins the Item Above

The user, 2026-12-02, asked for this entry when MaxMark took this editor's rule for a selection from the start of a paragraph's text (MarkdownTools commit `c486211`, its task "A Selection From the Start of a Paragraph's Text Takes Its Marker (MaxMark)"; `Deletion` in `MaxMark.Editing/MarkdownViewController.Commands.cs`, and the table of commands in `Documents/maxmark-editing.md`). Comparing the two found three things, which are this task and the two after it.

**The fault.** A selection from the start of a later paragraph's text, deleted, takes the marker and leaves the rest of the line right under the paragraph before, and CommonMark reads that line as a lazy continuation of it. Tried here on 2026-12-02 with `commands.js` as it is (`«...»` is the selection, `¦` the caret):

| Before | Now | What it is |
| --- | --- | --- |
| `- a` / `- «b »c` deleted | `- a` / `¦c` | one item, "a c" |
| `a` / `# «T»x` deleted | `a` / `¦x` | one paragraph, "a x" |
| `- a` / `- «b »c`, Shift+Enter | `- a\` / `  ¦c` | "c" a line of the item above, after a hard break |
| `- a` / `- «b »c`, Enter | `- a` / `- ¦c` | two items (to compare with MaxMark's) |

Delete, Backspace and `deleteSelection` give the first two rows alike. Text typed over the selection keeps the marker (`- a` / `- x¦c`) and is not part of this.

**What to do.** Where a deleted selection takes the marker and leaves text on the line, and the line before is a line of a paragraph, put a line ending in front of what is left, the caret at its start. Backspace at the start of a later item already sets it apart this way ("after another item a blank line goes before it", section 7.2 of `documents/how-the-editor-works.md`), and MaxMark does it for such a selection since `c486211`: `ContinuesTheLineBefore`, called from `Deletion`. Its conditions are the ones to take: there is a line before; what is left on the line is not blank; the line before is not blank and is a paragraph's (after a heading nothing is put in).

**What it should give**, from MaxMark's tests (`MaxMark.Editing.Tests/DeleteTests.cs`, `ASelectionFromTheStartOfTheText_TakesWhatIsInFrontOfIt`):

| Before | After |
| --- | --- |
| `- a` / `- «b »c` | `- a` / blank line / `¦c` |
| `a` / `# «T»x` | `a` / blank line / `¦x` |
| `# A` / `# «B »c` | `# A` / `¦c` (after a heading: nothing would continue it) |
| `> «q »r` | `¦r` (in a quote: the line leaves it) |
| `- [ ] «a »b` | `¦b` (after a task's box) |

Enter over such a selection, in MaxMark, "deletes it as Delete does, then makes its break" (`EnterOverASelectionFromTheStartOfTheText_TakesTheMarker_TypingDoesNot`, the same file): read what that test expects, and make Enter and Shift+Enter here give the same, or say in the document where and why this editor's differ.

**Where.** `selectedRange` and `deleteSelection` in `src/markdown/commands.js`, and what deletes a selection through them: Delete, Backspace, Cut, Enter and Shift+Enter over a selection. Copy takes the same range and stays as it is.

**Done when:**

- `test/commands.test.js` has the cases of the two tables above, with Delete, Backspace, Cut, Enter and Shift+Enter over the selection, and one of text typed over it (the marker stays);
- every suite passes, the random test too (`test/index.html?steps=150`): undo and redo take the line ending with the rest;
- section 7.2 of `documents/how-the-editor-works.md` and chapter 9.3 of `documents/user-manual.md` say what is left and where the caret is;
- it was tried with real keys in the demo.

Then do the task after the next one, which reports this.

Done (commit 63a6ba3): `deleteSelection` puts a line ending before the text that a selection from the start of a paragraph's text leaves on its line, when the line before is a line of a paragraph (`continuesTheLineBefore` in `src/markdown/commands.js`): `- a` / `- «b »c` is `- a`, an empty line, `¦c`, and `a` / `# «T»x` is `a`, an empty line, `¦x`, as MaxMark's tests expect; after a heading, code, a table or a blank line nothing is put in. Delete, Backspace, Cut, Enter and Shift+Enter over the selection all go through it. Enter then leaves `- a`, two empty lines, `¦c` (an empty paragraph before what is left, as Enter at the start of a paragraph makes), and Shift+Enter `- a`, an empty line, a line of a backslash, `¦c`: each is Delete and then its break, as in MaxMark.

Guessed, and said in section 7.2 of `documents/how-the-editor-works.md`: a range from the very start of the line (Shift+Home from inside the text, which takes the marker shown at the caret with it) is set apart too, which MaxMark's `Deletion` leaves as it is. Not done, and asked of the user instead: a selection of the marker alone (the task "A Selection of an Item's Marker Alone, Deleted, Leaves Its Text in the Item Above").

Tests: `test/commands.test.js` and `test/editor.test.js`; 126 passed, 0 failed, with `?steps=150`. Tried with real keys in the demo (the Claude desktop app's browser pane, Chrome): the first word of a second item selected and deleted, Ctrl+Z, and Shift+Home with Backspace. Not tried: Cut with a real clipboard, and any other browser.

## [DONE] MaxMark's and MarkPad's Rule for a Selection From the Start of a Paragraph's Text Is Described as It Was

Found with the task "Text Left by a Selection From the Start of an Item's Text Joins the Item Above". Do it after that task and the one after it: it reports what they change and find.

**What is out of date.**

- Section 7.2 of `documents/how-the-editor-works.md`, the paragraph after the table of commands: "MaxPad, until it does, takes the marker only with the paragraph's whole text and its end (its `Deletion`), and so does MarkPad (`Deletion` in `MarkPad.Editing.Controller.pas`)."
- `handoff.md`: "MaxMark is to follow: the task is in MarkdownTools' `TO-DO.md` ... Both were written in another session and are not committed there."

**What is so.** Since MarkdownTools commit `c486211` (2026-12-02) MaxMark takes the marker as this editor does, however little of the text the selection takes. MarkPad, as its source was on 2026-12-02, still takes it only with the paragraph's whole text and its end (`Deletion` in `MarkPad.Editing.Controller.pas`; `Tests.EditingDelete.pas`): check that this is still so before writing it.

**What to do.** Correct the two passages, naming MarkPad beside MaxMark (`implementation.md`, section 9). Say where the three editors differ once the two tasks above are done:

- what the first task leaves as a difference from MaxMark, which should be nothing (if Enter or Shift+Enter over the selection still differ, say how);
- what the second task found: that the selection cannot be made here, or that it can and what each editor does with it; if its question is still waiting for the user, say that it is being asked.

Look at chapter 9.3 of `documents/user-manual.md` too: it states the rule for writers, and should not say anything of MaxMark or MarkPad that is no longer so.

**Done when** the two passages, and the manual if it needed it, say what is true of MaxMark and of MarkPad. Only documents change, so no test is run for it.

Done (commit 34b304a): section 7.2 of `documents/how-the-editor-works.md` says that MaxMark has taken the rule since MarkdownTools' `c486211`, and that MarkPad has not: its `Deletion` (`MarkPad.Editing.Controller.pas`, read on 2026-12-02) takes the marker only with the paragraph's whole text and its end, so `# «Title »here` is `# ¦here` there. `handoff.md` no longer says that MaxMark is to follow: both of MarkdownTools' tasks are done there (`c486211`, and `b3b71b1` for Cut over a selection across cells).

Where the editors differ now, as the section says: a range from the very start of the line is set apart here and not in MaxMark; a selection of the marker alone is deleted as it is in both, and asked of the user; a selection that ends at the start of the next paragraph's text takes that paragraph's marker here and not in MaxMark or MarkPad, and is asked of the user; and, found while checking, a range that takes the whole of a bold construct at the start of the text takes the marker here (`# **«Bold»** x` is `¦ x`), where MaxMark's `Deletion` would not (what MaxMark leaves of that line was not tried). Enter and Shift+Enter over the selection are Delete and then the break in both, so the first task left no difference there.

Chapter 9.3 of the user manual names neither editor and needed no change. Only documents changed, and no test was run for it. Guessed: that the difference found with the bold construct needs no question of its own; say if it does.

## [DONE] Can a Selection End at the Start of the Next Paragraph's Text, and What Should It Take?

Found with the task above ("Text Left by a Selection From the Start of an Item's Text Joins the Item Above"), for the record and to check.

**The case.** A selection from the start of one paragraph's text to the start of the next paragraph's text, after that one's marker: `- «a` / `- »b`.

| Editor | Deleted, it leaves | Why |
| --- | --- | --- |
| This one | `¦b` | `selectedRange` takes the second item's marker too (tried 2026-12-02: `deleteSelection` gives `b`, and Copy takes `- a` / `- `) |
| MaxMark | `- ¦b` | it takes the lines before that paragraph whole and leaves the later paragraph's marker (the user's decision for MaxMark, 2026-09-24; `Deletion` and `InFrontOfALaterParagraph`) |
| MarkPad | `- ¦b` | as MaxMark: its `Deletion` takes the lines before the later line whole and puts the caret at the start of that line's text, and its test holds it (`Tests.EditingDelete.pas`: `- «a\n- »b` gives `- ¦b`; looked up 2026-12-02) |

**What to do.**

1. Find out whether a user can make this selection in the editor at all. Try, with real keys and the mouse in `demo/index.html`, on two items and on a paragraph before a heading: Shift+End and then Shift+Right; Shift+Down from the start of an item's text; Shift+Ctrl+Right; a drag that ends at the start of the next item's text; a double and a triple click with Shift. The view steps over hidden syntax, so the caret may never stop between a marker and its text from the left: say which of them ends there.
2. If none does: say so in section 7.2 of `documents/how-the-editor-works.md` (the case, what `selectedRange` would do with it, and that no key or click makes it), and the task is done.
3. If one does: do not change the rule. Put the question to the user here, as `TO-DO-INSTRUCTIONS.md` asks (the case with its example, the two outcomes in plain words, which one is recommended and why), mark this task `[QUESTION]`, and go on with the next task.

**Done when** the finding is in the document, and the question is asked or shown not to be needed. No source changes without the user's answer.

**Found (2026-12-02, with real keys in the demo): the selection can be made, with one key.** With the caret at the start of an item's text, Shift+Down selects to the start of the next item's text; so do Shift+End and then Shift+Right three times (to the next line's start, then over the two characters of its marker, which shows once the caret is on that line). The finding is in section 7.2 of `documents/how-the-editor-works.md`, and chapter 38 of the user manual lists it. Nothing in the source was changed.

**The situation.** To delete an item of a list, a writer puts the caret at the start of its text, presses Shift+Down and then Delete. The item goes, as meant, and so does the marker of the item after it:

```markdown
1. «one
2. »two
3. three
```

**Delete gives**

```markdown
¦two
3. three
```

"two" is no item any more. And since a list that starts at 3 cannot begin right under a paragraph, Markdown reads `3. three` as more of that paragraph: the rest of the list is one paragraph, "two 3. three". With bullets, `- «a` / `- »b` leaves `b`, a paragraph, where `- b` was meant.

Q: Should a selection that ends at the start of the next paragraph's text leave that paragraph's marker, as MaxMark and MarkPad do?

- Yes, as MaxMark and MarkPad: what is selected goes, and the next item stays an item: `2. ¦two` / `3. three`, and `- ¦b`. Cut and Copy take the same: the first item with its marker and its line ending, and nothing of the second.
- No, as it is now: the next item's marker goes too, and it becomes a paragraph.

Recommended: yes. Shift+Down and Delete is how a line is deleted, and the item after it should not change. It is what you decided for MaxMark on 2026-09-24, and MarkPad's tests hold the same.

A: Yes, keep it. (The user, 2026-12-02, in the session's conversation, where the question was put as "After Shift+Down and Delete on a list item, should the next item keep its marker?")

Done (commit a38d746): a selection from the start of a paragraph's text that ends in a later paragraph, in what its block puts in front of its text or at the start of that text, takes the lines before that paragraph whole and nothing of it (`wholeLinesBefore` in `src/markdown/commands.js`, asked by `selectedRange`). `- «a`, `- »b` deleted is `- ¦b`, and `1. «one`, `2. »two`, `3. three` is `2. ¦two`, `3. three`, the caret at the start of the next item's text (`linesDeleted`). Delete, Backspace, Cut, Enter and Shift+Enter over the selection follow it, and Copy takes `- a` with its line ending and nothing of the second item. Text typed or pasted over the selection replaces the selection only, as before.

Guessed, and said in section 7.2 of `documents/how-the-editor-works.md` as differences from MaxMark: a selection from the very start of the first paragraph's line, from the start of a paragraph with nothing in front of its text, and from an empty paragraph leaves the later paragraph its marker too (MaxMark's `Deletion` leaves those ranges as they are, by its source); where the later paragraph, come up right under a line of a paragraph, would not be what it was, a blank line goes before it (`x`, `1. «a`, `2. »b` is `x`, a blank line, `2. ¦b`: an item numbered 2 does not start a list under a paragraph); and a later paragraph with only its item's indentation in front of its text (an item's second paragraph) is taken as before, since it has no marker to keep and four spaces left in front of it would make it code. Say if any of the three should be as in MaxMark.

Checked: `test/index.html?steps=150`, 128 passed, 0 failed (Chrome, the Claude desktop app's browser pane), with a test of the rule in `test/commands.test.js` and one through the editor in `test/editor.test.js`. Tried with real keys in `demo/index.html`: Shift+Down from the start of a numbered item's text and Delete, and Ctrl+Z; the same on a heading, with Backspace; Shift+End, Shift+Right three times and Delete on a bullet; a numbered item right under a paragraph. Not tried: Cut with the real clipboard (the pane gives the page none), and any browser but Chrome. Section 7.2 of the document, chapters 9.3 and 38 of the user manual and `handoff.md` are brought up to date.

## [DONE] A Selection of an Item's Marker Alone, Deleted, Leaves Its Text in the Item Above

Found while doing "Text Left by a Selection From the Start of an Item's Text Joins the Item Above" (commit 63a6ba3), with real keys in the demo.

**The situation.** With the caret on a list item, the item's marker shows as text. Home puts the caret before the marker, Shift+Right twice selects the marker alone, and Delete takes it off:

```markdown
- one
«- »two
```

gives

```markdown
- one
¦two
```

Markdown reads `two` as more of the item above, so the result is one item, "one two", where the user took the marker off to make `two` a paragraph of its own. Backspace at the start of the item's text already avoids this: it takes the marker off and puts an empty line before `two`. It is the same with a heading's `# ` under a paragraph.

Q: When a selection of exactly the marker is deleted, should the editor put an empty line before the text that is left, as Backspace does?

- Yes: `two` becomes a paragraph of its own under the list, as with Backspace at the start of the item's text.
- No: it stays as it is now: the marker's characters are deleted like any other text, and the line joins the item above.

Recommended: yes. Someone who deletes the marker wants a paragraph, and the two ways of taking a marker off would then agree. MaxMark deletes such a selection as it is, as this editor does now, so "yes" would be one more difference from MaxMark, to be said in the documents; MarkPad was not tried.

Deleting a part of the marker (the `-` alone) stays plain editing of the syntax either way.

A: (Yes) (The user, 2026-12-02, written here in `TO-DO.md`, the `[QUESTION]` mark taken off.)

Done (commit f3c52d0): a selection of the whole of what a paragraph's block puts in front of its text, from the start of its line, and none of the text, deleted, leaves the text a paragraph of its own: `- one`, `«- »two` is `- one`, an empty line, `¦two`, and `a`, `«# »T` is `a`, an empty line, `¦T`. It is `continuesTheLineBefore` in `src/markdown/commands.js` that says so, as for a selection that takes the marker with some of the text: the empty line goes in only where the line above is a line of a paragraph, which the text would otherwise be more of. A task's marker counts with its box (`«- [ ] »b`). A part of the marker deleted, or the `- ` of an item inside another after its indentation, is plain editing of the syntax, as the task said. Delete, Backspace, Cut, Enter and Shift+Enter over the selection follow it; Copy takes the marker's characters as before.

Section 7.2 of `documents/how-the-editor-works.md` says that this is not as in MaxMark and MarkPad, which delete a range from its line's start as it is (read in their source: `Deletion` in `MaxMark.Editing/MarkdownViewController.Commands.cs` and in `MarkPad.Editing.Controller.pas`; not tried in them). Chapter 9.3 of the user manual describes it.

Checked: `test/index.html?steps=150`, 128 passed, 0 failed (Chrome, the Claude desktop app's browser pane), with the cases in `test/commands.test.js`. Tried with real keys in `demo/index.html`: Home, Shift+Right twice and Delete on the second of two items (its text a paragraph of its own), and Ctrl+Z (the items and the selection back). Not tried: Cut with the real clipboard, and any browser but Chrome.

## [DONE] A Selection From the Start of a Paragraph's Text Is Deleted as MaxMark Deletes It

A follow-on of "Can a Selection End at the Start of the Next Paragraph's Text, and What Should It Take?" (commit a38d746), whose notes named three things done differently from MaxMark and asked whether any should be as in MaxMark: a selection from the very start of a line, of a paragraph with nothing in front of its text or of an empty paragraph also left the later paragraph its marker; a blank line went before a later paragraph that, come up right under a line of a paragraph, would not have been what it was; and a later paragraph with only its item's indentation in front of its text was taken as before.

A: Do what MaxMark and MarkPad are doing. (The user, 2026-12-02, in the session's conversation.)

Done (commit f3c52d0): `deleteSelection` and `selectedRange` in `src/markdown/commands.js` hold the conditions of MaxMark's `Deletion` (`taken`, `beforeALaterText`). A selection that ends at the start of a later paragraph's text leaves that paragraph its marker only when it is from the start of the text of a paragraph or a heading, not from the very start of its line: `«- a`, `- »b`, `«a`, a blank line, `- »b`, and a selection from an empty paragraph are deleted as they are, the later marker with them. What comes up after lines taken whole is not looked at: `x`, `1. «a`, `2. »b` is `x`, `2. ¦b`, one paragraph, and `- «a`, a blank line, `  »b` is `  ¦b`, the indentation kept (four spaces of it, under an item numbered `10.`, make the paragraph code). Chapter 38 of the user manual lists both. Where lines go whole, the caret is at the start of the text of what comes up, also when the selection ended at the start of that line (`- «a`, `»- b` is `- ¦b`, as MaxMark's and MarkPad's; it was `¦- b`), and nothing is put in before lines that come up whole.

Where MaxMark and MarkPad differ, it is as MaxMark (`implementation.md`, section 1): MarkPad comes to `- ¦b` by deleting that selection as it is, the first item's marker staying, which in a numbered list leaves `1. ¦two` where MaxMark and this editor leave `2. ¦two` (read in its source; section 7.2 of `documents/how-the-editor-works.md` says so). Guessed: that the answer was for the three things named, and not for the two that are this editor's own by the user's word or from before: text left by a selection from the very start of the line, or of the marker alone, is still set apart (the task above; commit 63a6ba3). Say if those should be as in MaxMark too.

Checked: `test/index.html?steps=150`, 128 passed, 0 failed (Chrome, the Claude desktop app's browser pane). Tried with real keys in `demo/index.html`: Shift+Down from the start of a numbered item's text and Delete; the same right under a paragraph (one paragraph left); Shift+Home from inside an item's text and Delete (set apart). MaxMark's and MarkPad's behavior is read from their source and their tests, not tried in them.

## [DONE] The List Commands Take an Empty List Item for a Paragraph

Found while doing "List Indentation While Editing" (commit 9044b0e), with real keys in the demo.

With the caret on an item that has no text yet (`2. ` between `1. a` and `3. c`), the editor says the block is a paragraph: the status bar of the demo says "paragraph", and the toolbar's list button is not shown pressed. The list commands then treat it as one. Ctrl+Shift+7 on it rewrote `2. ` to `1. ` where it should take the item out of its list, as it does for an item with text, and Ctrl+Shift+8 on an empty bullet did nothing. An empty item inside another item is said to be of the outer item's kind.

**Where.** `itemOf` in `src/markdown/blocks.js` looks for the item from the block's parent up, and the block of an empty item's paragraph is the item itself (`emptyItem` in `projection.js`). Look at what else asks `itemOf`, and at what `setBlockType` writes for a paragraph with no text.

**Done when** `blockType` on an empty item is its list's type, the list command that made it takes it out of its list, the other list commands change its kind, tests hold both, and it is tried with real keys.

Done (commit b97bb5d): `itemOf` in `src/markdown/blocks.js` starts at the paragraph's block, which for an item with no text is the item itself. `blockType` on such an item is its list's type (`number`, `bullet`; an empty item of a list in an item has its own list's kind, not the outer item's), the toolbar shows the list's button pressed, and the demo's status bar says "number". The command of its own list takes it out of the list, an empty paragraph where it was, as Enter on an empty item does (`1. a`, `2. ¦`, `3. c` is `1. a`, an empty line, `¦`, `3. c`); another list's command changes its kind (`2. ` is `- `), the task command makes it `- [ ] `, and a heading's an empty heading. Nothing else asks `itemOf`: the editing commands go by the paragraph's `itemLine`, which an empty item had already.

Left as it is, and not asked for: a selection of several items with an empty one among them (`- «a`, `- `, `- b»`), taken out of its list, leaves one empty paragraph more than it should between them, each of the two paragraphs putting its own blank line before it. Before this change the command did nothing with such a selection. Say if it should be put right.

Checked: `test/index.html?steps=150`, 130 passed, 0 failed (Chrome, the Claude desktop app's browser pane), with a test in `test/commands.test.js`. Tried with real keys in `demo/index.html`: Enter at the end of a numbered item (the new item's block is "number", the Numbered list button pressed), Ctrl+Shift+8 (a bullet), Ctrl+Shift+8 again (out of the list), Ctrl+Z. Section 7.4 of `documents/how-the-editor-works.md` says it.

## [DONE] List Indentation While Editing

![pasted](<TO-DO.images/pasted.png>)

When inserting an item into a list, the indentation seems too deep while the items is still empty. As soon as something is typed in, the number 3 list item jumps and aligns with the other numbers. Otherwise it stays deeply indented even when the caret is not on it.

Done (commit 9044b0e): an item with nothing on its line was styled one list level deeper than the items beside it, `list.l2` in a list of `list.l1`. `placeOf` in `src/markdown/projection.js`, asked for the place of the item itself (`emptyItem`), counted the item's own list twice: once on the way up from the item, and once more for the item. So the empty item was drawn further in, a bullet with the next level's mark too, with the caret on it or not, and came back to its place when something was typed in it and its paragraph was a block of the item. The list is counted once now.

Checked: `test/index.html?steps=150`, 129 passed, 0 failed (Chrome, the Claude desktop app's browser pane), with a test in `test/projection.test.js` (numbered and bulleted items, an item of a list in an item, a list in a quote, and the markers). Tried with real keys in `demo/index.html`: Enter at the end of the second item of a numbered list, the new item's number in line with the others with the caret on it and after the caret left it; Enter at the end of a bullet of a list in an item. Section 6.3 of `documents/how-the-editor-works.md` says it. Found on the way, and a task of its own in `TO-DO.md`: the list commands take an empty item for a paragraph.

TODO: There still is a problem when the paragraph after 2 is plain.

Done (commit 70b08d2), for what the line above says: after Enter on an empty item in the middle of a list (Enter twice at the end of item 2), the empty paragraph that is left between the items was styled as the list's, `list.l1`, and drawn at the items' text; text typed in it ends the list, so it went to the margin with the first letter. An empty line between two items whose white space does not reach the text of the outermost item it is in is a plain empty paragraph now (style `blank`), at the margin, where what is typed in it stays (`listAround` in `src/markdown/projection.js`). One between two blocks of one item, or indented as the item's text, is still the list's. It is MaxMark's rule and MarkPad's (`ProjectBlankLinesIn` in `MaxMark.Projection/MarkdownProjection.cs` and in `MarkPad.Projection.pas`, from MaxMark's "BUG: List Persists" of 2026-10-28). Guessed: that this is the case meant by "when the paragraph after 2 is plain"; with Enter once at the end of the last item, a plain paragraph following the list, the new item was in line already.

Checked: `test/index.html?steps=150`, 131 passed, 0 failed (Chrome, the Claude desktop app's browser pane), with a test in `test/projection.test.js`. Tried with real keys in `demo/index.html`: Enter twice at the end of the second of three numbered items (an empty paragraph at the margin), then a letter typed (it stays there). Section 6.2 of `documents/how-the-editor-works.md` says it.

## [DONE] Save Icon

![pasted-2](<TO-DO.images/pasted-2.png>)

This icon has lost any resemblance to its prototype: a diskette. It needs to be square, not skinny and tall. Make it a pixel or two wider than tall, in fact.

Done (commit 8bb078c): the Save icon of WebMark's toolbar (`ICONS.save` in `demo/webmark/app.js`) is a diskette 18 units wide and 16 tall in the icons' square of 24, where it was 14 wide and 18 tall: its body with the cut corner, the shutter at the top and the label at the bottom. Drawn at the toolbar's 18 pixels with its stroke it measures 14.8 by 13.3 pixels, one and a half wider than tall (measured in the page: the drawing's box and the stroke's width).

Checked by looking at `demo/webmark.html` in the Claude desktop app's browser pane (Chrome), at 100%. No test draws the toolbar's icons, so none was run for it. Guessed: that the icon meant is WebMark's, the only Save icon there is (the editor's own toolbar has none, and the demo's "Download .md" is a button with words).

![pasted-3](<TO-DO.images/pasted-3.png>)

TODO: Now the icon is too wide. Make it square.

Done (commit de6183b), for what the line above says: the icon is a square, 16 by 16 units in the icons' square of 24 (`ICONS.save` in `demo/webmark/app.js`): 13.3 by 13.3 pixels as the toolbar draws it, stroke included (measured in the page). It keeps the height it had and loses two units of width; the shutter and the label are narrower to match.

Checked by looking at `demo/webmark.html` in the Claude desktop app's browser pane (Chrome), at 100%. No test draws the toolbar's icons, so none was run for it. Guessed: 16 by 16 and not 18 by 18, the height having drawn no remark.

## [IGNORE] Tab Tooltip

The tooltip does not give the full path of the file being edited. These are local files, so the path is essential.

**The situation.** WebMark is a page in a browser, and a browser never tells a page where a file is. When you open `C:\Work\Notes\plan.md`, the page is given the file's name, `plan.md`, its contents, and the right to save it, and nothing of `C:\Work\Notes`. That is so for the Open dialog, for a file dropped on the page, and in every browser; it is deliberate, so that a page cannot learn the layout of your disk. MaxMark and MarkPad are programs, and are given the path. So the tooltip cannot show the full path as things are: nothing was changed, and the tooltip still shows the name. (Looked up 2026-12-02: the File System Access API gives a name, and a path only relative to a folder the user has picked.)

**Q: What should the tooltip show, given that the full path is not to be had?**

- **A folder opened once, and paths from it:** a new File > Open Folder asks you for a folder once. A file in that folder then shows its path from the folder on, in the tab's tooltip, the status bar and Properties: `Notes\plan.md` under `Work`. The page knows the folder's name, not where the folder itself is, so `C:\` is never shown. Chrome and Edge only; a file from outside the folder shows its name.
- **You say where it is:** Properties gets a Location line that you type or paste once for a file, and the tooltip shows it with the name. It works in every browser, but it is as right as what was typed, and is forgotten when the tab is closed.
- **As it is, and saying why:** the tooltip shows the name and a line saying that a browser does not tell a page a file's folder.

**Recommended: a folder opened once.** It is the most a page can truly know, and it needs no typing. A full path would need WebMark to be a program of its own in place of a page (a desktop shell round it), which is a different project: say if that is what is wanted. Until this is answered the tooltip stays as it is.

## [DONE] Caret Behind Paragraph Mark

![pasted-4](<TO-DO.images/pasted-4.png>)

In an empty paragraph, caret is positioned to the right of the paragraph mark. It should be the opposite.

Done (commit 9d1e52c): the caret is drawn before the ¶ of an empty paragraph, as it is before the ¶ at the end of a paragraph with text. With the marks on, the end of a paragraph is a span holding a zero-width space, with the ¶ drawn before it by CSS, and the browser gives it two rectangles, the ¶ and the space; the caret took the last one's left, which is right of the ¶. It takes the left of the first rectangle on the end's last line now (`_eolRect` in `src/view/VirtualTextView.js`). The same mistake left the ¶ out of a selection that goes past a paragraph's end, which was drawn from right of the ¶: it is drawn over it now. This holds in the raw Markdown view too, which is the same view. A test in `test/view.test.js` holds both (it fails without the fix).

Checked in the demo, in the Claude desktop app's browser pane (Chrome): the marks on, Enter twice at the end of the quote, the caret seen left of the empty paragraph's ¶; a line break typed after a letter, the caret before the ¶ again; Shift+Up over paragraph ends, the ¶ highlighted. Tests: 132 passed, 0 failed, with `?steps=150` too. Not tried in another browser.

## [DONE] Ctrl+0 on an Empty List Item Makes One Empty Paragraph (MaxMark `ddd121c`)

MaxMark's "BUG: Alt+0 on a Bullet Item" (its `DONE.md`): Ctrl+0, or the list command toggled off, on an empty item made it two empty paragraphs; it is one now, where the item was, as Enter on the item leaves the list. Found with it: Ctrl+0 on an item right above an empty item made it a setext heading, the `- ` taken for its underline. Check both here and follow MaxMark.

Done (Claude, 2026-12-04), in `src/markdown/blocks.js`, as MaxMark's `ddd121c` and the rule of MaxMark's that it builds on:

- **Ctrl+0 made only a heading a paragraph here,** and did nothing on an item, a quote or code: it was `setHeadingLevel` 0. In MaxMark it makes any type an ordinary paragraph, each taken off by the command that put it on (its user, 2026-10-08: "Ctrl+0 on any paragraph type, not just headings, should change the type of the paragraph to normal Paragraph"). Now so here: `makeParagraph` (a new member of the editor and the controller, additive), for Ctrl+0, the Paragraph of the editor's list, the `paragraph` command of `execute` and the toolbar, and WebMark's Paragraph menu item and type box.
- **An item taken out of its list** (Ctrl+0, or its list's button again) is set apart by a blank line from a line of text above it, as written by the same edit, and now from one below it too: `two` over `3. three` was one paragraph, and `two` over an empty item `- ` a setext heading, its underline. MaxMark's `WriteLines`.
- **An empty item** is one empty paragraph where it was, the caret in it: its emptied line is a blank line of its own, so a blank line goes above it only where neither line next to it is blank, and where both are, its line goes. MaxMark's 15 cases are in the new test, with the paragraphs counted and the caret's paragraph checked. Several items with an empty one among them, taken out together, gave a blank line too many here, the one thing left of "The List Commands Take an Empty List Item for a Paragraph".
- **Not changed, and a task of its own now:** Ctrl+1 on an item makes `- # two` in MaxMark, a heading in its item, and `# two` here, out of the list ("A Heading Made of a List Item Stays in Its Item (MaxMark)" in `TO-DO.md`).
- `documents/how-the-editor-works.md` (sections 7.4, 11 and 13), the user manual (chapters 8, 11.1, 26 and 29) and `README.md` say so.

Checked: `test/index.html?steps=150`, 133 passed, 0 failed, no errors in the console (Chrome, the Claude desktop app's browser pane). In the demo, with real keys: Ctrl+0 on an item of a CRLF document took it out of its list, blank lines above and below, and Ctrl+Z put it back. Not tried: other browsers.

## [DONE] Ctrl+- Toggles a Bullet; Ctrl+Shift+= and Ctrl+Shift+- Change a Heading's Level (MaxMark `7dc9b0f`)

MaxMark's "Toggle Bullet" (the user's answer (a)): Ctrl+- toggles a bullet item, beside Ctrl+Shift+]; One Heading Level Deeper and Shallower move together to Ctrl+Shift+= and Ctrl+Shift+-; Ctrl+= is no key of MaxMark's now. Here Ctrl+= and Ctrl+- are the heading's level (`README.md`, the table of keys). Follow MaxMark, in the editor, TinyPad's and WebMark's menus and the documents.

Done (Claude, 2026-12-04), as MaxMark's `7dc9b0f`:

- **Ctrl+-** toggles a bullet item, as Ctrl+Shift+8 does (the toolbar's button, its tooltip and WebMark's Paragraph menu show both). **Ctrl+Shift+=** and **Ctrl+Shift+-** make the heading one level deeper and shallower. The = and - keys are still taken by where they are (`code`), whatever a layout types with them.
- **Ctrl+= is no key of the editor's,** as in MaxMark, and is left to the browser, whose zoom has it; so is Ctrl and the number pad's + and -, which were the pair's too here (MaxMark binds only the main keys). Guessed: let through rather than taken and ignored.
- `README.md`, the user manual (chapters 8, 11.1, 26 and 39) and `documents/how-the-editor-works.md` (sections 7.4 and 11) say so.
- **Tests:** the editor's key test presses Ctrl+Shift+= and Ctrl+Shift+-, Ctrl+- twice (a bullet, then a paragraph again), and Ctrl+= (nothing done, the event not prevented).

Checked: `test/index.html`, 133 passed, 0 failed (Chrome, the Claude desktop app's browser pane). Not tried by hand: the browser pane's tool sends none of these keys (it keeps the zoom keys), so they were pressed only as events made by the tests; nor in other browsers, where the page's taking Ctrl+- from the browser's zoom was not seen.

## [DONE] The Place Being Read Kept Across a Switch of Views (MaxMark `677a20e`)

MaxMark's "Source and Formatted Text Side by Side" (the user's answer (b)): switching between the formatted and the raw view with the caret out of sight keeps the line at the top of the window at the top, where it put the caret's line in the middle. Check what this editor's raw view does (`rawView.js`) and follow.

Done (Claude, 2026-12-04), as MaxMark's `677a20e`: switching between the formatted and the raw view with the caret out of sight keeps the line at the top of the window at the top (`_topLine` in `src/MarkdownEditor.js`: the position at the top of what can be seen, as an offset in the source, put back with `scrollToLineAt`). It put the caret's line in the middle, MaxMark's rule of 2026-09-28 until then. With the caret in sight its line stays where it was, as before. The other half of MaxMark's commit, a document opened again coming back where it was read, is not for a page, which knows a file by its name alone (the parent task's list).

- The user manual (chapter 23) and `documents/how-the-editor-works.md` (sections 9 and 13) say so.
- **Test:** `raw.test.js`, the views switched both ways in a document of 400 paragraphs scrolled to 3000 pixels, the caret in the first: the same line at the top, as far from the top. It fails with the old rule, which scrolled back to the caret.

Checked: `test/index.html`, 134 passed, 0 failed (Chrome, the Claude desktop app's browser pane). In the demo, by hand: the caret in the first paragraph, the page scrolled down with the wheel, Ctrl+Shift+R twice: the numbered list and the code at the top in both views. Not tried: other browsers.

## [DONE] `==text==` Is Highlight, `++text++` Underline (MaxMark `b4caa31`, `aefc27f`, `aa18b3c`)

MaxMark's "`==text==`: Underline or Highlight" (the user's answer (b): "as the others"), whose notes say that MarkPad and MarkdownEditor.Web follow: `==text==` is highlight, as Markdig's extension, Obsidian and Typora read it, and `++text++` underline; Ctrl+U writes `++`. "Old `==` Underlines After the Change" (answer (a)): the manual says how to underline the old marks again. The parser, the formatting, the stylesheet, the toolbar, TinyPad, WebMark, the tests and the documents.


Done (Claude, 2026-12-05), as MaxMark's `b4caa31`, `aefc27f` and `aa18b3c`:

- **Read and shown:** `==text==` is highlight, on a highlighter's yellow (MaxMark's and MarkPad's #FFF176; in the dark theme #6B6115, guessed: theirs is the same yellow in every look), and `++text++` underline, as Markdig's "marked" and "inserted", Obsidian and Typora read them (`inlines.js`: `+` a delimiter by `==`'s rules, two at a time, one `+` text, so `C++` stays text). The style is `highlight`, the class `mde-content-highlight`, its color `--mde-mark-background`.
- **Written:** Ctrl+U writes `++`; the new Highlight, `toggleInline('highlight')`, Ctrl+Shift+H (MaxMark's key, Typora's), writes `==`, with a button after Strikethrough in the editor's default toolbar and in WebMark's, and an item in WebMark's Format menu. The member and the command are additions; `DEFAULT_TOOLBAR` has one item more.
- **Old documents:** nothing converts them (MaxMark's answer (a) of "Old `==` Underlines After the Change"). The user manual says how: Replace `==` with `++` in the raw view.
- `implementation.md` (section 4), `README.md`, the user manual (chapters 8, 12.1, 26, 29 and 31.1, and Appendices A, B and D), `documents/how-the-editor-works.md` (sections 5.2, 6.3, 7.3, 10, 11 and 13) and the demo's sample say so.
- **Tests:** the parser's (`==`, `++`, nested, inside a word, `C++`, `++a+`), the projection's (the styles, the marks hidden), and the formats' (Ctrl+U and Highlight on and off).

Checked: `test/index.html?steps=150`, 135 passed, 0 failed (Chrome, the Claude desktop app's browser pane). In WebMark, by hand: the sample's underline and highlight drawn; a word double-clicked and Ctrl+Shift+H pressed, highlighted, and Ctrl+Z; in the raw view, Ctrl+H, `==` replaced with `++` by Replace All, and the formatted view showing the word underlined. Not tried: Ctrl+Shift+H in Firefox, whose key it is for the history window.

## [DONE] Paste Formatted Text as Markdown (MaxMark `08ba889`)

MaxMark's "Paste Formatted Text as Markdown" (answers A1 to A3) and "Paste Formatted Text: A Key for Plain Text, and Free or Pro": Paste turns what is copied from a web page, Word or a mail program (the clipboard's HTML) into Markdown: its headings, emphasis, links, lists and tables; Ctrl+Shift+V pastes the plain text. Here Paste reads the plain text only (the clipboard's `text/html` is there to read).


Done (Claude, 2026-12-05), as MaxMark's `08ba889`:

- **Paste** of text copied from a web page, Word, Google Docs or a mail program is Markdown: the paste's HTML (the paste event's `text/html`; for a page's Paste, the asynchronous clipboard's `read()`, where the browser allows it) is written with the document's own marks, in place of its text. `src/markdown/html.js` is new: MaxMark's `HtmlToMarkdown` (its tidying of Google Docs, Word's lists, addresses, scripts' links) and the HTML writer of its `EpubToMarkdown`, the HTML read by the browser's own `DOMParser` where MaxMark reads it with a reader of its own. HTML that says nothing plain text does not (VS Code's) is pasted as its text.
- **Ctrl+Shift+V** pastes the plain text (`paste({ plain: true })`; it was the view's key for a paste through the asynchronous clipboard already). WebMark's Edit menu and right-click menu have **Paste as Plain Text**.
- **Additions:** the paste's `editcommand` has `html` and `plain`; `paste()` takes `{ plain }`; `src/index.js` exports `htmlToMarkdown`, `markdownFromClipboard` and `markersOf`.
- The user manual (chapters 22, 26 and 39; chapter 38's limit gone), `README.md` and `documents/how-the-editor-works.md` (sections 2, 4.7, 7.7, which is new, 8 and 13) say so.
- **Tests:** `test/html.test.js` (new: MaxMark's cases, and the escaping) and the editor's (a paste with HTML, one with HTML of words alone, Paste, Paste as Plain Text and Ctrl+Shift+V through a clipboard given to the view).

Checked: `test/index.html?steps=150`, 145 passed, 0 failed (Chrome, the Claude desktop app's browser pane). **Not tried by hand:** a page copied and pasted with the real clipboard, which the browser pane does not give a page (Ctrl+A, Ctrl+C on the test page and Ctrl+V in WebMark pasted nothing); nor from Word, Google Docs or a mail program. Their HTML in the tests is MaxMark's, written after what they put on the clipboard.

## [DONE] Typewriter Scrolling (MaxMark `24f0ab6`)

MaxMark's "Typewriter Scrolling" (answers A1 and A2): View > Typewriter Scrolling holds the caret's line at the middle of the window. An option of the editor's, and WebMark's View menu.


Done (Claude, 2026-12-05), as MaxMark's `24f0ab6` (answers A1 (a), a command of its own):

- **The view's `typewriterScrolling`** (and the editor's option and property, off by default, as the WPF control's): typing, the keys that move the caret and a jump to a place (`select`, `setCaret`, `scrollIntoView`) hold the caret's line at the middle of the editor; the page has half the editor's height of room below the end, so that the last line comes to the middle too. A click and the wheel scroll as before; the next key brings the line back.
- **Found on the way:** a caret moved in a host's `batch` (the controller's `select`) was scrolled before the batch laid out the syntax it shows at the caret, which moved the line by a part of one: it is scrolled to again when the batch ends, and the middle is scrolled to again where laying out the paragraphs round it moved the line.
- **WebMark:** View > Type_writer Scrolling, after Center Document (MaxMark's is after Focus Mode, which WebMark has not), remembered with the other view settings.
- Pro in MaxMark; here as the parent task guessed, the web editor having no Pro.
- The user manual (chapters 25 and 27), `README.md` and `documents/how-the-editor-works.md` (sections 4.8, 11 and 13) say so.
- **Test:** the editor's (a jump, a key and typing at the middle, the last line too, the room below the end; off, a key leaving the line near the top).

Checked: `test/index.html`, 146 passed, 0 failed (Chrome, the Claude desktop app's browser pane). In WebMark, by hand: View > Typewriter Scrolling, a click in the first paragraph and Down twelve times: the caret's heading at the middle of the editor. Not tried: other browsers, a long document typed in.

## [DONE] Counts of the Selection's Words (MaxMark `85e2d78`)

MaxMark's "Counts of the Selection" (answers A1 and A2): the status bar counts the document's words, and while text is selected the selection's words and characters ("56 of 1,234 words"). WebMark counts the selection's characters and not its words.


Done (Claude, 2026-12-05), as MaxMark's `85e2d78` (answers A1 (a) and A2 (a)), in WebMark:

- **The status bar** says the document's words, "1,234 words", and while text is selected the selection's words and characters, "56 of 1,234 words (310 characters)"; it said "N characters · N words", and the selection's characters after the position, which no longer says them. "1 word", "1 character". The words are those of the text as it is shown (in the raw view, the Markdown's), counted as File > Properties counts them (`countsOf`); what is said is `countsSaid` in `demo/webmark/text.js`.
- **Speed:** as before, the document is counted a quarter of a second after it stops changing, and the selection 120 ms after it does; MaxMark counts on another thread, which a page would need a worker for, and the count of the 2,085-paragraph manual was quick enough on the page's own (WebMark's F1, 2026-12-02).
- **Off:** View > Wor_d Count, on to begin with, remembered (MaxMark's is in Tools > Options > View; WebMark has no Options).
- `documents/how-the-editor-works.md` (sections 11.1 and 13) says so.
- **Test:** `webmark.test.js`, what the status bar says (the selection's too, the singular).

Checked: `test/index.html`, 146 passed, 0 failed (Chrome, the Claude desktop app's browser pane). In WebMark, by hand: "174 words" for the sample, and a triple click on its first paragraph, "37 of 174 words (200 characters)". Not tried: View > Word Count clicked off (the switch is the same as the status bar's).

## [DONE] An `<img>` Alone Is a Picture at Its Own Size (MaxMark `d43e789`)

MaxMark's "A Picture's Own Size: An `<img>` Read and Shown" (the user's answer (b)): inline HTML that is one `img` element with a `src`, or an HTML block of one on one line, is shown as a picture, at the `width` and `height` it gives.


Done (Claude, 2026-12-05), as MaxMark's `d43e789` (its user's answer (b)):

- **Read:** `htmlImage` (`src/markdown/htmlImage.js`, new: MaxMark's `HtmlImage.Parse`) reads one `img` element with a `src` and nothing else but white space, its attributes in any case, quoted with either quote or not, their character references read (`decodeReferences`, new in `inlines.js`); `width` and `height` in pixels, "320" or "320px", a percentage none.
- **Shown:** inline HTML that is one is projected as a Markdown picture is, all syntax, the picture after its `<`; an HTML block of one on one line is a picture paragraph (kind `paragraph`, style `image`, centered), its line syntax shown with the caret on it. The view draws it at its width (its height in proportion), at its height (its width in proportion), or at both, kept in proportion where the text's width makes it narrower, never wider than the text. Any other HTML is shown as written.
- **Not here:** MaxMark's exports at that size; the web exports nothing.
- The user manual (chapter 18) and `documents/how-the-editor-works.md` (sections 4.1, 6.2 and 13) say so.
- **Tests:** `projection.test.js`, MaxMark's cases (what is an `img` alone, where its `src` is written, inline, as a block, other HTML as written).

Checked: `test/index.html?steps=150`, 147 passed, 0 failed (Chrome, the Claude desktop app's browser pane). In the demo, by script and seen: an `<img width="120">` in a line of text drawn 120 by 85 (its own 41 by 29), a block `<img height="60">` drawn 76 by 60 (34 by 27), and a Markdown picture at its own 325 by 141.

## [DONE] An `<img>`'s src Is a Picture's Address Everywhere (MaxMark `031bde8`)

MaxMark's "A Picture's Own Size: Its Address Everywhere": such a picture is listed, opened and followed as a picture of Markdown's is (WebMark's Images pane).


Done (Claude, 2026-12-05), with nothing to change: where the web follows a picture's address, an `img` element's `src` is one since "An `<img>` Alone Is a Picture at Its Own Size". The view resolves it as it resolves any picture's (`imageResolver`, the editor's `imageBase`), and WebMark's Images pane lists it (it reads the view's pictures). What else MaxMark's `031bde8` makes follow it (Rename and Delete Picture, Copy Picture, a picture cut or copied with its file, the addresses books and exports make relative) the web has none of.

Checked in WebMark, by hand: `<img src="/TO-DO.images/pasted-2.png" alt="Saved" width="64">` typed at the end of the sample, and View > Images listing "Saved /TO-DO.images/pasted-2.png". No code changed, so no test was run for it.

## [DONE] A Picture Resized by Dragging Its Handles (MaxMark `879e26b`)

MaxMark's "A Picture's Own Size: Resized by Dragging": a picture chosen has handles; dragging one writes its size as an `<img>` with `width` and `height`.


Done (Claude, 2026-12-05), as MaxMark's `879e26b`:

- **The view:** a picture clicked is chosen (`chosenPicture`) and has a frame with eight handles in the overlay; a drag of one draws the picture at the width it is dragged to (a side's and a corner's by how far across, the top's and the bottom's by the height, in proportion; no narrower than 8 pixels nor wider than the text), and when it is let go raises `pictureresize` (`position`, `width`) and draws the picture as the document says again. A key, a click elsewhere, a double click or Shift lets it go; not in a read-only document. MaxMark has the WPF control's handles for this; the web view had none.
- **The rewrite:** `resizePicture` in `blocks.js` (MaxMark's `ResizePictureAt`): `![text](cat.png "title")` is `<img src="cat.png" alt="text" title="title" width="120">`, an `img` has its `width` changed or given and its `height` taken away; the controller runs it for `pictureresize` (`resizePicture(position, width)`), one step of Undo, the picture still chosen.
- Pro in MaxMark (as a table's columns dragged are); here as the parent task guessed, the web editor having no Pro.
- **Not done:** cropping, which Beauty has and MaxMark did not do either.
- The user manual (chapter 18) and `documents/how-the-editor-works.md` (sections 4.7, 4.9, 7.4 and 13) say so.
- **Tests:** `commands.test.js`, MaxMark's cases and more (escaping, in a quote and a cell, the same width, no picture); `editor.test.js`, a click choosing the picture, its frame shown, a corner dragged 50 pixels writing the width, still chosen, Undo one step, a key letting it go.

Checked: `test/index.html?steps=150`, 149 passed, 0 failed (Chrome, the Claude desktop app's browser pane). In the demo, by hand with the mouse: a click on a picture showed its frame and handles, the bottom right handle dragged wrote `<img src="/TO-DO.images/pasted-2.png" alt="A floppy" title="Save" width="120">`, the picture drawn 120 by 85 and still chosen, and Ctrl+Z put the Markdown picture back. Not tried: a touch screen or a pen (the handles take the mouse's events only), other browsers.

## [DONE] Commands by Typing `/` (MaxMark `18134b1`)

MaxMark's "Commands by Typing `/`" (the user's answer: blocks in Free, every command in Pro): `/` typed at the start of a line or after white space opens a list of commands, narrowed by what is typed after it.

Done (Claude, 2026-12-05), as MaxMark's `18134b1` (its user's answer: the blocks in Free, every command in Pro; here all, as the parent task guessed):

- **Typing `/`** at the start of a line or after white space, in a paragraph or a heading, opens a list under the caret: Heading 1 to 6, Paragraph, Bullet List, Numbered List, Task List, Quote, Code Block, Horizontal Line, Table, Picture, then Bold to Superscript, Link, Raw Markdown, the paragraph marks, numbers and types, and the zoom, each with its key; 30 at most. Letters and digits typed after it narrow it (`/bul`, `/h2`); Up and Down, Enter or Tab, a click take one: the `/` and what followed it go, and the command runs there, one step of Undo (Picture and Link, which ask first, a step after it). Escape, typing past what matches, the caret moved away or the focus lost leave the text. After a letter or a digit, in code, HTML or a table, in the raw view and in a read-only document nothing opens.
- **The list** is a module of its own, `src/suggest.js` (`SuggestionList`): MaxMark builds it on its `@` and `[[` lists, which the web has none of. It never takes the focus.
- **Found on the way, and needed:** a heading's, a list's and a quote's command did nothing on an empty paragraph, so `/h2` alone on its line did nothing once it was taken out. They write their marker on the empty line now, as MaxMark's (`BlankAtCaret`, `WriteOnBlank`): `## `, `- `, `- [ ] `, `N. ` (the numbering of a list above carried on), `> `, with a line ending after it where the next line has text. The keys and the toolbar do so too.
- **Off:** the option and property `slashCommands` (MaxMark's Tools > Options > Editing); on by default. WebMark offers no switch, having no Options.
- **Guessed:** the list's commands beyond the blocks, and their other words (`also`) it is found by.
- The user manual (chapters 8.1, new, and 27), `README.md` and `documents/how-the-editor-works.md` (sections 2, 7.4, 11 and 13) say so.
- **Tests:** `editor.test.js` (`/h2` and Enter, one Undo, `/bul` and Tab, Escape, typing past what matches, after a letter, in code, off) and `commands.test.js` (an empty paragraph given its marker).

Checked: `test/index.html?steps=150`, 151 passed, 0 failed (Chrome, the Claude desktop app's browser pane). In the demo, by hand: `/`, `t` and `a` typed on a line of their own, the list under the caret showing Task List (Ctrl+Shift+9) marked and Table. The pane's tool typing `/ta` at once is one insertion, and opens nothing, as a paste of it does not.

## [DONE] Symbol Replacements as You Type (MaxMark `1b42d42`)

MaxMark's "Symbol Replacements as You Type": a space typed after `->` makes it an arrow, and so on (`<-`, `<->`, `=>`, `(c)`, `...`, the smileys). An option of the editor's.

Done (Claude, 2026-12-05), as MaxMark's `1b42d42`:

- **A space typed** after one of MaxMark's sequences makes it its symbol: `->` →, `<-` ←, `<->` ↔, `=>` ⇒, `<=>` ⇔, `<=` ≤, `>=` ≥, `!=` ≠, `~=` ≈, `+/-` ±, `--` —, `...` …, `(c)` ©, `(r)` ®, `(tm)` ™, `<3` ❤️ and the smileys (`src/markdown/symbols.js`, new: MaxMark's `SymbolReplacements`, its list and its rule). What is replaced is what was typed before the space, back to the white space before it, whole, or for a sequence of no letters or digits its end after a word ("Wait..." is "Wait…"); not inside something else (`x->y`, `|--|`, `-->`).
- **Never** where it begins a line or a paragraph's text (Markdown's `--`, `---`), in code, HTML or a code span (also while its closing backtick is not typed yet), in the raw view or a read-only document. An edit of its own, after the space's: Ctrl+Z right after takes it back.
- **Off:** the option and property `symbolReplacements`, on by default (MaxMark's Options > Auto-correct box). WebMark offers no switch, having no Options.
- The user manual (chapters 10.4, new, and 27), `README.md` and `documents/how-the-editor-works.md` (sections 2, 11 and 13) say so.
- **Test:** `editor.test.js` (MaxMark's sequences whole and after a word, none inside something else; typed in a paragraph, Ctrl+Z; at a line's start, in a code span and in code as typed; off).

Checked: `test/index.html?steps=150`, 152 passed, 0 failed (Chrome, the Claude desktop app's browser pane). Not tried by hand: the pane's tool types a run of text as one insertion, which a space in it does not ask about, so only the tests' typing, a character at a time, was tried.

## [DONE] A Selection From the Start of a Paragraph's Text Takes Only What It Selects (MaxMark `df06bf5`)

The situation. In `# Title here`, select "Title " and delete it. This editor leaves `here`, a paragraph: a selection that starts at the start of a heading's or an item's text takes the `# ` or the `- ` with it, however little of the text it takes (your answer of 2026-12-02 in this `TO-DO.md`: "As it is"). MaxMark took this rule from here on 2026-12-02 (`c486211`), and on 2026-12-03 you had it undone there: "Undo this change. Only take as much text as is actually selected." (`df06bf5`). MaxMark and MarkPad (its MP-238) leave `# here`, a heading: the marker goes only when the selection takes the paragraph's whole text and its end.

Q: Should this editor take only what is selected too?

- (a) Yes, as MaxMark and MarkPad: `# here` stays a heading, and an item's first word deleted leaves the item. The same for Delete, Backspace, Cut, Enter over a selection, and Copy.
- (b) No, as it is: the marker goes with any selection from the start of the text.

Recommended: (a). Your words in MaxMark's `TO-DO.md` say what you want a selection to take, and the three editors would do the same. Either way, a selection of the marker alone still takes the marker, and what it leaves stays a paragraph of its own (your "Yes" of 2026-12-02). Until you answer, nothing changes.

A: (a)

Done (Claude, 2026-12-05), as answered: (a), as MaxMark's `df06bf5` and MarkPad's MP-238.

- **The rule** (`taken` in `src/markdown/commands.js`): a selection from the start of a paragraph's or a heading's text takes what its block puts in front of it only when it takes the whole text and its end, ending at the start of a line after the paragraph's last (or in a later paragraph's marker, or at the start of its text, which keeps its marker as before). A selection of less takes only what it selects: `# «Title »here` is `# ¦here`; `- a`, `- «b »c` is `- a`, `- ¦c`; `- «a`, `- b»` is `- ¦`; `# **«Bold»** x` is `# ¦ x`. The same for Delete, Backspace, Cut, Enter and Shift+Enter over it, and for Copy, which copies what is selected (`Title `).
- **Kept, this editor's own:** a selection from the very start of a line takes the marker shown at the caret as text, and the text it leaves is set apart from a paragraph on the line above; so is the text a selection of the marker alone leaves (the user's "Yes" of 2026-12-02). MaxMark's and MarkPad's `Deletion` leave such a range as it is; MaxMark's setting apart went with its revert.
- The user manual (chapter 9.3) and `documents/how-the-editor-works.md` (section 7.2, and 13) say so, with the decision and its date.
- **Tests:** `commands.test.js`, the first test rewritten for the rule (MaxMark's cases: a heading, an item, a task, a quote, over two items, all of both texts, from inside the hashes, Enter, Copy), the second for selections from the start of the line, and two cases of the third and of Copy; `editor.test.js`, Delete and Backspace over "b " from the start of an item's text leaving `- a`, `- c`, and from the start of the line setting `c` apart.

Checked: `test/index.html?steps=150`, 152 passed, 0 failed (Chrome, the Claude desktop app's browser pane). Not tried by hand: the keys were pressed only as the tests' events.

## [DONE] A Tasks Pane (MaxMark `6ccc546`, `041a211`, `c64a20d`)

MaxMark's "A Tasks Pane" (its parts 1 and 3, the answer (a) of part 3): View > Tasks lists the document's task items; a task with a day after 🛫 is hidden until that day; a click on a task's box checks it and goes nowhere. WebMark's, beside its Links and Images panes.

Done (Claude, 2026-12-05), in WebMark, as MaxMark's `6ccc546`, `041a211` and `c64a20d`:

- **View > Tas_ks** shows a pane beside Links and Images (off to begin with, remembered) listing the task items of the document in front, the open ones first, then those done, each by its text as shown; none in the raw view. A click on a task's text goes to it; a click on its box checks it, or not, one step of Undo, and goes nowhere (MaxMark's `c64a20d`).
- **Hidden until a day:** a task with a start day after today, written as Obsidian's Tasks plugin writes one (`🛫 2026-12-10`, MaxMark's answer (a)), is left out until that day. **Hide Until...** on a task's right-click menu asks for the day (`2026-12-10`, `today`, `tomorrow`, a weekday's name, `next friday`, `in 3 days`; nothing takes it off; what is no day changes nothing and says so) and writes it at the end of the task's line, in place of one there, one step of Undo, the caret where it was.
- **Not here:** a book's or a folder's tasks (MaxMark's `e70592e`), WebMark having no books. **Guessed:** the words a day is read from (MaxMark reads its `@` dates, which WebMark has not), the pane's place and its access key, as MaxMark's.
- `demo/webmark/text.js` has `parseDay`, `taskStartOf`, `withTaskStart` and `dayOf`; `demo/webmark/app.js` the pane (`taskRow`, `toggleTask`, `hideUntil`); `demo/webmark.html` its section and look.
- `README.md`, the user manual (chapter 2) and `documents/how-the-editor-works.md` (sections 11.1 and 13) say so.
- **Test:** `webmark.test.js`, the start day read and written, and the days a user writes.

Checked: `test/index.html`, 153 passed, 0 failed (Chrome, the Claude desktop app's browser pane). In WebMark, by hand: View > Tasks listing the sample's two tasks, the open one first; a click on its box checking it in the text, the caret staying where it was; Ctrl+Z; Hide Until... from the task's right-click menu, "tomorrow" typed: `🛫 2026-12-06` written at the end of the task's line, and the pane listing only the task done.

## [DONE] Rows Pasted as a Table: Outside a Table (MaxMark `9855cca`)

MaxMark's "Rows Pasted as a Table: Outside a Table": text of rows of cells between tabs, as a spreadsheet copies them, is pasted as a table.

Done (Claude, 2026-12-05), as MaxMark's `9855cca` (its user's answer: through Paste, with Paste as Plain Text the alternative):

- **Pasted outside a table,** text whose every line has a tab between its cells (`rowsOf` in `src/markdown/commands.js`; one line of two cells too, as MaxMark guessed) is a pipe table (`pipeTable`, as Insert Table writes one: the first row its header, a pipe in a cell escaped), a blank line before and after it where the text has none, the caret at its end, one step of Undo (`pasteRowsAsTable`). Rows that come with HTML that says more (Excel's table) are pasted as that HTML's Markdown, which is a table too.
- **Not** in code or HTML, nor in a quote or a list item, where it is pasted as text (guessed: a table there would need the container's marks on its lines); nor with Paste as Plain Text.
- `src/index.js` exports `pipeTable` and `rowsOf`.
- The user manual (chapters 19.1 and 22), `README.md` and `documents/how-the-editor-works.md` (sections 4.7 and 13) say so.
- **Tests:** `commands.test.js` (the rows read, the table, pasted at the end of a paragraph, alone, between paragraphs, over a selection; in a quote and in code none) and `editor.test.js` (a paste of rows, one step of Undo).

Checked: `test/index.html?steps=150`, 156 passed, 0 failed (Chrome, the Claude desktop app's browser pane). Not tried: rows copied from a real spreadsheet, the pane giving a page no clipboard.

## [DONE] Rows Pasted as a Table: Into a Table (MaxMark `00a78e7`)

MaxMark's "Rows Pasted as a Table: Into a Table": rows pasted with the caret in a table fill its cells.

Done (Claude, 2026-12-05), as MaxMark's `00a78e7`:

- **Pasted with the caret in a table cell,** rows of cells between tabs fill its cells from that one, across and down (`fillCells` in `src/markdown/commands.js`): a cell the row lacks is made at its end, the cells past the table's last column are left out (as MaxMark guessed, rather than adding columns), and rows are added after the table where it has too few. One step of Undo; the caret at the end of the first cell filled.
- **Before the HTML,** which Excel puts on the clipboard too, so that its rows fill the cells rather than make a table of their own (the controller's paste). Paste as Plain Text pastes them as text.
- The user manual (chapter 19.1) and `documents/how-the-editor-works.md` (sections 4.7 and 13) say so.
- **Tests:** `commands.test.js` (from the caret's cell, rows added; the cells past the last column; a cell the row lacks) and `editor.test.js` (rows with HTML too, pasted in a table: its cells; Paste as Plain Text: the text).

Checked: `test/index.html?steps=150`, 156 passed, 0 failed (Chrome, the Claude desktop app's browser pane). Not tried: rows copied from Excel itself.

## [DONE] A CSV Opened Is a Document of One Table (MaxMark `a239087`)

MaxMark's "Rows Pasted as a Table: A CSV Opened": a `.csv` or a `.tsv` opened becomes a Markdown document of one table. WebMark's.

Done (Claude, 2026-12-05), in WebMark, as MaxMark's `a239087`:

- **A `.csv` or `.tsv` opened** (File > Open, whose dialog now offers them, or a drop) is a Markdown document of one table: `data.csv` becomes `data.md`, changed, its first row the header (`csvRows` and `tableFileKind` in `demo/webmark/text.js`; `pipeTable` of the editor's). Fields in quotes keep their commas, their doubled quotes and their line breaks (made spaces); a file whose first line has more semicolons than commas is read as separated by semicolons; a TSV, or a first line with tabs, by tabs.
- **Save** asks where to write the `.md`, as for a new document, and leaves the CSV as it is (the browser's save dialog asks before replacing a file there); **Reload from Disk** reads the CSV again; the CSV opened again goes to its tab.
- **Guessed,** as MaxMark: opening a CSV is free (the web has no Pro).
- `documents/how-the-editor-works.md` (sections 11.1 and 13) says so.
- **Test:** `webmark.test.js`, the rows of a CSV and a TSV (quotes, semicolons, tabs, a byte order mark, an empty line) and the names of such files.

Checked: `test/index.html?steps=150`, 156 passed, 0 failed (Chrome, the Claude desktop app's browser pane). In WebMark, by script: `people.csv` dropped on the documents opened as a changed `people.md`, a table of Name and Age with "Smith, J" in one cell, seen on the screen. Not tried: File > Open's dialog, Save and Reload from Disk of a CSV (the browser's own dialogs cannot be driven from here).

## [DONE] Markdown Flavor: Read by It (MaxMark `f798228`, `69fbe19`)

MaxMark's "Markdown Flavor: Read by It" (answer (a)) and "BUG: A CommonMark Document's Text Is Hidden": a document is read in the flavor its front matter names (`markdown: gfm` with GitHub's extensions alone, `commonmark` with none).

Done (Claude, 2026-12-05), as MaxMark's `f798228` and `69fbe19` (its user's answer (a)):

- **`markdown: gfm`** in the front matter reads and shows the document as GitHub does: pipe tables, task lists and `~~strikethrough~~`, nothing more (`==text==`, `++text++`, `~text~`, `x^2^` shown as typed). **`markdown: commonmark`** reads CommonMark alone: no table, a task's box text. Any other value, or none, is MaxMark's own, as before; any case, bare or quoted. The front matter is front matter in every flavor.
- **Where:** `flavorOf` in `src/markdown/parser.js` (the document's `flavor`); the table's start asks it; `parseInlines` takes the flavor's delimiters alone; the projection draws no task box in CommonMark. An edit that changes the flavor reads the whole document again (`reparseMarkdown`); one elsewhere reads its stretch with the document's flavor.
- **The CommonMark bug** MaxMark fixed (`69fbe19`, its inlines placed at their block's start) the web has not: its parser keeps every inline's place in every flavor.
- **Guessed,** as MaxMark: the names, and that GitHub's flavor is the GFM specification's extensions (not GitHub.com's footnotes, alerts or math). GitHub's extended autolinks (`www.example.com` with no `<>`) the web reads in no flavor, MaxMark's own included.
- The user manual (chapter 20) and `documents/how-the-editor-works.md` (sections 5, 7.6 and 13) say so.
- **Tests:** `parser.test.js` (the flavor read, and what each reads) and `incremental.test.js` (a GitHub-flavored document among its random edits, which read in part or anew must give a whole reading).

Checked: `test/index.html?steps=150`, 157 passed, 0 failed (Chrome, the Claude desktop app's browser pane).

## [DONE] Markdown Flavor: Written by It (MaxMark `a8d914b`)

MaxMark's "Markdown Flavor: Written by It": the commands that would write marks the document's flavor has not are off.

Done on 2026-12-05, as MaxMark's `a8d914b` (MarkPad's manual says the same of MarkPad). `MarkdownEditor` has `flavor` (the document's: 'gfm', 'commonmark' or 'maxmark') and `hasMarks(name)`; `toggleInline`, `setBlockType('task')` and `insertTable` do nothing for the marks the flavor has not (GitHub's: highlight, underline, sub, sup; CommonMark's: strike, table and task too). The toolbar shows those buttons disabled and the `/` list leaves them out. WebMark's toolbar, its Format, Insert, Paragraph and Table menus, and its paragraph type box (Task List) turn them off. A paste of HTML writes the flavor's marks alone (`markersOf` gives the flavor; the `Writer`): in CommonMark a table is a paragraph of each row, cells between ` | `. Rows between tabs make no table in CommonMark.

Tests: editor (the toolbar, the commands and the `/` list in each flavor), html (each flavor's marks, CommonMark's table), commands (rows as text in CommonMark). All suites pass with `?steps=150`. WebMark's menus, toolbar and type box looked at in the browser pane, in a CommonMark document. Tried in Chrome only.

## [DONE] Markdown Flavor: Shown and Chosen in Properties (MaxMark `aa59676`)

MaxMark's "Markdown Flavor: Chosen in Properties": File > Properties shows the document's flavor and changes it. WebMark's.

Done on 2026-12-05, as MaxMark's `aa59676` (MarkPad's manual says the same of MarkPad). WebMark's File > Properties shows the document's flavor as **Written in** (WebMark's own, GitHub's (gfm), CommonMark alone (commonmark)), and OK with another chosen writes it into the front matter: one step of Undo, with the selection kept on its text. It is off in a read-only document and in the raw view. The dialog now has Cancel beside OK. The writing is `withFlavor(yaml, flavor)` and `flavorEdit(source, flavor)` in `parser.js` (MaxMark's `MarkdownFlavors.WithFlavor` with its `FrontMatterSource.Edit`), exported with `flavorOf` from `src/index.js`.

Where it differs: MaxMark chooses the flavor beside its Properties' front matter box, which WebMark has never had; WebMark writes the line on OK alone. Also `flavorOf` now reads as MaxMark's does: the front matter as the parser reads it (part 1's regex found a "front matter" after a `---` rule), and a comment after the line, and names with digits.

Tests: parser (MaxMark's FlavorTests cases, the front matter's edges). All suites pass with `?steps=150`. The dialog was tried in the browser pane: GitHub's chosen adds the front matter in the document's CRLF, Undo takes it back, WebMark's own takes it out again. Tried in Chrome only.

## [DONE] A Formatting Bar Beside the Selection (MaxMark `8a5ed4c`)

MaxMark's "A Formatting Bar Beside the Selection": a selection let go with the mouse shows a small bar of formats just above the pointer.

Done on 2026-12-05, as MaxMark's `8a5ed4c` (MarkPad's the same, its MP-267). The editor has a formatting bar (`src/selectionBar.js`, the editor's `formatBar`): Bold, Italic, Link, Heading 2 and Bullet list, with the toolbar's icons and labels; Heading 2's icon is MaxMark's. It shows 12 pixels above where a selection made with the mouse was let go. It fades as the pointer goes away and is gone 160 pixels off. A key, a click in the text, the selection gone, the editor losing the focus or the wheel puts it away. It is not shown in the raw view or a read-only document. The `selectionBar` option and property, on by default as MaxMark's setting is, turn it off; WebMark has no Options dialog to offer it in, so it keeps it on.

Where it differs: MaxMark's bar shows in a read-only document with its commands off, and its popup may go past the window's right edge. A finger's drag scrolls rather than selects, so only the mouse (and a pen, through the mouse's events) shows it: tried with the mouse only.

Tests: editor (the bar's place, its buttons, Bold, the fading, what puts it away, where it is not shown). All suites pass. Tried in the browser pane with a real drag: the bar over the pointer, Italic run from it, faded at about 77 pixels away. Tried in Chrome only.

## [DONE] Shift+Enter at the End of a Paragraph Waits for What Is Typed Next (MaxMark `5dbea0a`)

MaxMark's "BUG: Press Shift+Enter at End of Para": at the end of a paragraph Shift+Enter wrote a backslash and a line ending, and the backslash showed. Now the break waits for what is typed next, as a format asked for in an empty paragraph waits; Backspace, Undo or a move of the caret drops it. Check what this editor does and follow.

Done on 2026-12-05, as MaxMark's `5dbea0a` (MarkPad's the same, its MP-270). This editor had the same bug: Shift+Enter at the end of a paragraph wrote `\` and a line ending, the paragraph showed "text\", and the caret was in a new empty paragraph.

Now the break waits for what is typed next. `commands.waitingBreak` says where: a caret with nothing after it in its paragraph but syntax or white space. The controller (`_waitBreak`, `_takeBreaks`, `_dropBreak`) shows the paragraph with a break for each Shift+Enter and the caret after them, and leaves the source untouched. Typing or a paste there writes the breaks, in the paragraph's quote and item, with what is typed, one step. Backspace or Undo takes them back; a move of the caret, Enter or any other command drops them first. A selection reaching the paragraph's end is taken out first, and then the break waits, as MaxMark's.

Tests: commands (where a break waits), editor (the whole flow; the view's check leaves out a waiting break's characters, as MaxMark's does). All suites pass with `?steps=150`. Tried by hand in WebMark in the browser pane: Shift+Enter at the end of a quote, then typing, wrote `\`, a line ending and `> `. Tried in Chrome only.

## [DONE] A Heading Made of a List Item Stays in Its Item (MaxMark)

Found with "Ctrl+0 on an Empty List Item Makes One Empty Paragraph" (Claude, 2026-12-04). Ctrl+1 on `- two` makes `- # two` in MaxMark, a heading in the item: "A list item's marker is part of the item, not of the paragraph, and stays where it is" (`MaxMark/Services/ParagraphService.cs`; its test `TheLevelOfAnItemAboveAnEmptyOne_LeavesTheEmptyOneAnItem`). Here it makes `# two`, taken out of the list, a blank line above it (`rewrite` in `src/markdown/blocks.js`). Follow MaxMark, and look at what a quote made of an item does there too.

Done on 2026-12-05, as MaxMark's `ParagraphService` (MarkPad's `MarkPad.Paragraphs` does the same). A list item's marker is part of the item and stays where it is:
- Ctrl+1 to Ctrl+6, or Ctrl+Shift+=, on `- two` make `- # two`, a heading in the item. A task keeps its box after the marker: `- [ ] # two`.
- Quote makes `- > two`. A task's box goes with the text into the quote, as MaxMark's.
- Ctrl+0 on `- # two` gives `- two`, and Ctrl+0 again takes the item out of its list. A quote in an item, unquoted, is a paragraph of the item again.

`blockTypeAt` now names a paragraph by what holds it nearest, as MaxMark's `TagOf` does: `- > two` is a quote, so the quote's command takes off the quote it put on. WebMark's type box says so too. An empty item made a heading stays an item (`- ## `), as MaxMark's code does: the old test that expected `## ` out of the list was mine, from the old rule, and now expects that.

Tests: commands (MaxMark's case of an item above an empty one, and the rest). All suites pass with `?steps=150`. Tried by hand in WebMark: Ctrl+2 on a numbered item gave `1. ## Numbered lists`, and Ctrl+0 gave it back. Tried in Chrome only.

## [DONE] Copy That Reads Right (MaxMark `7426d9d`)

MaxMark's "Copy That Reads Right" (the user's answer: Copy itself, Pro): in the formatted view, Copy puts on the clipboard the text as it reads, beside the Markdown. Read what MaxMark puts in each of the clipboard's formats before changing this editor's Copy, which other pages rely on.

The situation. Select `Some **bold** text` and copy it. This editor puts the Markdown on the clipboard as its plain text: pasted into a mail, Word or Notepad, it reads `Some **bold** text`, stars and all. MaxMark's Copy, since your answer there, puts three things: the text as it reads (`Some bold text`, a heading without `#`, an item after its bullet), the same as HTML, which mail and Word take with its bold, and the Markdown in a format of MaxMark's own, which MaxMark's Paste prefers, so that copying between its documents loses nothing. Pages that embed this editor may rely on its Copy giving Markdown as plain text.

Q: Should this editor's Copy do as MaxMark's does now?

- **(a) As MaxMark:** the plain text is the text as it reads, with HTML for mail and Word, and the Markdown in a format of the editor's own that its Paste prefers. Pasted into Notepad or a form field, it reads `Some bold text`. A page that needs the Markdown as plain text turns it back with an option.
- **(b) Markdown stays the plain text, and HTML is added:** mail and Word take the HTML, with bold; Notepad, a form field and another Markdown editor take the Markdown, as now.
- **(c) As it is.

Recommended: (a). It is your choice for MaxMark, so the two copy alike, and the option keeps a page that relies on Markdown whole. Until you answer, nothing changes.

A: (a)

Done on 2026-12-06, as MaxMark's `7426d9d` (MarkPad's the same, in its Pro). In the formatted view, Copy and Cut put three things on the clipboard: the text as it reads (`readableText`, `src/markdown/readable.js`), the same as HTML for mail and Word (`readableHtml`), and the Markdown, as `text/markdown`, and on the asynchronous clipboard as `web text/markdown` where Chrome keeps it. This editor's paste takes the Markdown before anything else. Where the clipboard does not give it back (Ctrl+C, then a page's Paste, which reads the asynchronous clipboard), a paste whose text is the text an editor of the page copied last takes that copy's Markdown. Paste as Plain Text takes the text as it reads. The raw view copies the Markdown as before.

The option of your answer: `copyMarkdown`, an option and a property of the editor, and `copy-markdown` on the element; off by default. On, Copy puts the Markdown on the clipboard as its text, as it did.

Where it differs from MaxMark: MaxMark's HTML is its web page export, with its stylesheet's classes, in a CF_HTML header that names the document's folder. Here it is plain elements with a few inline styles (a table's borders, a quote's bar, a task with its box and no bullet), as mail and Word take no stylesheet, and relative addresses are made whole from `imageBase` where a page gives one. A bullet reads `•` and a number `2.`, as MaxMark's.

Guessed, for you to overrule: the option's name, `copyMarkdown`; the type the Markdown goes on the clipboard as, `text/markdown`, Markdown's registered type.

Tests: html (the text and the HTML), editor (the copy events' three formats, a paste of them, `copyMarkdown`, the page's menu's Copy, Cut and Paste through a `ClipboardItem`). All suites pass with `?steps=150` (166). The HTML of the sample, rendered in the browser pane, reads as the view does. Not tried with the system clipboard: the browser pane refuses a page the clipboard (`writeText` too), and its Ctrl+C makes no copy event, so a paste into mail or Word was not tried. Tried in Chrome only.

## [DONE] Emoji by Name (MaxMark `33cbce1`)

MaxMark's "Emoji by Name" (answer (a)): `:` typed at the start of a line or after white space, and two letters or more of a name, open a list of emoji by name. Look first at where MaxMark's names come from, and whether they may be copied here (`AGENTS.md`, section 2.2; `implementation.md`, Rule 10).

The situation. In MaxMark, `:spar` lists ✨ sparkles, and Enter puts the emoji itself in the text. For that it carries a list of every emoji and its name, made from Unicode's own `emoji-test.txt` (version 18.0, 3,963 emoji, flags and skin tones among them), about 160 KB, under the Unicode License v3, which its `THIRD-PARTY-NOTICES.md` reproduces. This editor carries nothing of anyone else's, and `implementation.md` (Rule 10) says that you decide first, with a `THIRD-PARTY-NOTICES.md` beside it. A browser has no names of emoji of its own to use.

Q: Should the web editor carry Unicode's names of the emoji, for `:` and a name?

- **(a) Yes, MaxMark's list,** with a `THIRD-PARTY-NOTICES.md` giving the Unicode License: it is loaded only the first time `:` and two letters are typed, so a page that never uses it does not load it.
- **(b) Yes, the same list built into the editor's code,** loaded with the editor every time (about 160 KB more for every page).
- **(c) No:** the web editor has no emoji by name.

Recommended: (a). Every emoji by the names people search for, as in MaxMark, at no cost to a page that does not use them; the Unicode License only asks for its notice. Until you answer, nothing is done.

A: (a)

Done on 2026-12-06, as MaxMark's `33cbce1` (MarkPad's the same). `:` typed at the start of a line or after a space, and two letters or more of a name, open the list the `/` commands use, of the emoji whose names have a word starting so: the ones taken most on the page first, then the one of that very name, then those whose names start so, each in Unicode's order, thirty at most. Enter, Tab or a click puts the emoji itself in place of what was typed, one step of Undo. Escape, typing past what matches, or the caret moved leaves the text as typed; after a letter or a digit (`10:30`, `http://`) and in code, nothing opens. It works in the raw view too, as MaxMark's does.

The names are MaxMark's list as it is (`src/emoji.js`, about 160 KB, Unicode's `emoji-test.txt` 18.0, 3,963 emoji), imported the first time two letters of a name are typed: a page loads only the small `src/emojiNames.js` with the editor. `THIRD-PARTY-NOTICES.md` (new) reproduces the Unicode License v3, `package.json` ships it with `src`, and `implementation.md` (Rule 10) records your decision. The option `emojiSuggestions` (and property), on by default as MaxMark's setting; WebMark has no Options dialog to offer it in, and keeps it on.

Where it differs from MaxMark: the emoji taken most are remembered for the page only, where MaxMark keeps them in its settings. The keycap `#️⃣` is offered here; MaxMark's loader skips any line of `Emoji.txt` that begins with `#` as a comment, and so leaves that emoji out: a bug of MaxMark's, and of MarkPad's, whose loader (`TEmojiSuggestions.Load`) does the same; not fixed there.

Tests: editor (the ranking, the list, and typing `:` in the formatted and the raw view). All suites pass (168). Tried by hand in WebMark with keys typed one at a time: `:spar` listed 💖 sparkling heart, 🎇 sparkler, ✨ sparkles and ❇️ sparkle, and Down, Down, Enter put ✨ in the text; the page had loaded `emojiNames.js` but not `emoji.js` until then. Tried in Chrome only.

## [DONE] List Items Made Headings or Quotes Come Out of Their Lists (MaxMark `7f1f072`)

MaxMark's "BUGS: Headings and quotes in list items", which names this project's `f7ce672` and calls what it does bugs: Ctrl+1 on `- two` gives `# two`, out of the list, set apart by blank lines, one step of Undo; Quote gives `> two`; `- > two` is a bullet, not a quote; Ctrl+0 makes an ordinary paragraph at once, so that pressing it again does nothing (`- # two`, `> - two`, `- > two` and `> # two` are each `two`), and a paragraph taken out of the middle of a quote splits it. Read MaxMark's `ParagraphService` and its tests (MarkPad's `06ca13a` is the same).

Done on 2026-12-06, as MaxMark's `7f1f072` (MarkPad's `06ca13a` the same). It undoes this project's `f7ce672`, as your rule in MaxMark's TO-DO asks:
- **Ctrl+1 to Ctrl+6** (and Ctrl+=) on a list item take it out of its list: `- two` is `# two`, set apart from the items round it by blank lines, in one step. In a quote it stays in the quote: `> - two` and `- > two` are `> # two`.
- **Quote** on a list item takes it out of its list too: `- two` is `> two`, and so are `> - two` and `- > two`.
- **`- > two` is a bullet**: the type box says Bullet List, and Quote makes it `> two`.
- **Ctrl+0 makes an ordinary paragraph at once**: a block of code's fences, a heading's marker, a list item's marker and the quote round it, in one edit; `- # two`, `> - two`, `- > two` and `> # two` are each `two`, and Ctrl+0 again does nothing. A paragraph taken out of the middle of a quote splits it.
- **Taken from MaxMark with it**, as its cases have them (they were not so here before `f7ce672` either): a heading made a paragraph, and a paragraph out of a quote, are set apart from a line of text right above or below them (`text`, `## two`, `more` is `text`, a blank line, `two`, a blank line, `more`), and Ctrl+0 on a block of code sets it apart the same way and keeps an item's marker on its first line. The quote's own toggle off splits the quote the same way. The Code Fences toggle off is as it was (no setting apart), as MaxMark's commit leaves it.

Tests: commands (MaxMark's cases for headings, quotes, the type of `- > two`, and Ctrl+0 at once and again). All suites pass with `?steps=150` (168). Tried by hand in WebMark: Ctrl+1 on `2. count on by themselves` gave `# count on by themselves` out of the list, and Ctrl+0 then a paragraph. Tried in Chrome only.

## [DONE] F5 and Alt+Shift+D in WebMark (MaxMark `cfed45b`)

MaxMark's "Default Keys": F5 reloads the file from disk, and Date and Time is Alt+Shift+D, Word's key for the date. In WebMark, F5 is File > Reload from Disk in place of the browser's reload of the page; Insert > Date and Time gets Alt+Shift+D. (F6 turns MaxMark's comparison off: WebMark has none.)

Done on 2026-12-06, as MaxMark's `cfed45b` (MarkPad's `a737784` the same). In WebMark, F5 is File > Reload from Disk, in place of the browser's reload of the page (Ctrl+R still reloads it); with no file to read again, it does nothing. Insert > Date and Time is Alt+Shift+D, Word's key for the date. The menus show both keys. F6, which turns MaxMark's comparison off, has nothing to do here.

Tests: none of the suites drives WebMark's page; all suites pass (168). Tried by hand in WebMark: Alt+Shift+D put `2026-12-06 10:59` at the caret, and F5 on the sample, which has no file, left the page as it was. Reload from Disk of a file opened from the disk was not tried: the browser pane cannot pick a file. Tried in Chrome only.

## [DONE] Callouts, Part 1: Read and Shown (MaxMark `3ac9bc3`)

Obsidian's callouts (`> [!note] Title`) and GitHub's (`> [!NOTE]`), shown as a box of the kind's color with its icon and title. Read `MaxMark.Dom/Callouts.cs` first: which flavor reads which form.

Done on 2026-12-06, as MaxMark's `3ac9bc3` (MarkPad's `5125c87` the same). A quote whose first line begins with a callout's marker is a callout: Obsidian's form (`> [!tip] Its title`, a `+` or `-` fold mark, the title optional) in any quote, in MaxMark's flavor; GitHub's (`> [!NOTE]` alone, its five kinds) in a quote of the document's own, in GitHub's flavor; none in CommonMark's. The view draws it as a box in the kind's color, faint, with the quote's bar in that color, the kind's icon and the title bold in the color; with no title, the kind's name ("Note"). The marker shows while the caret is on the title's line, as a quote's `>` does. The kinds, their other names and their colors are Obsidian's, as MaxMark's are; a kind not known is a note. Everything else in a callout is as in a quote.

How: the parser reads the first line as a block of its own (`callout_title`, `src/markdown/callouts.js` for the kinds and the marker); the projection gives the title the kind's icon as its marker and every paragraph of the callout its kind and its place in the box in its style ID (`p.q1.ctip_`); the style provider and the stylesheet draw the box.

Where it differs from MaxMark: the icons are small SVG drawings of the same things, where MaxMark uses the glyphs of Windows' icon font. Code and HTML in a callout are in its box; a table in a callout is drawn outside it. MaxMark's Enter at the end of a title writes a blank line of the quote after the new paragraph at once (its `NewQuoteParagraph`); here the new empty paragraph is set apart from the text under it when something is typed in it, as any empty paragraph is, so the document ends the same.

Tests: parser (both forms, each flavor), projection (the style IDs, the title, the icon, a kind's other name, a kind not known), commands (Enter at the end of a title), incremental (a callout's document, and its marker typed and taken away). All suites pass with `?steps=150` (171). Looked at in the browser pane, in the light theme and the dark one: tip, note (no title), warning, bug, question, danger with a list and code, an example with a quote callout in it, and the marker shown with the caret on a title. Tried in Chrome only.

## [DONE] Callouts, Part 2: Made (MaxMark `1c37607`)

Paragraph > Callout and the type box's Callout make one or change its kind; Ctrl+0 and Quote take it off; an option says whether a callout is written as Obsidian or GitHub writes it (an option of the editor's with MaxMark's default, and a setting of WebMark's).

Done on 2026-12-06, as MaxMark's `1c37607` (MarkPad's `2227e68` the same). `editor.makeCallout(kind)` makes the paragraphs the selection reaches a callout of that kind, its marker on a line of its own above them with no title: a list item comes out of its list first, a quote becomes one as it is, an empty paragraph becomes the marker's line. In a callout it changes the kind, in capitals where it was. Ctrl+0 and Quote on the title take the callout off (the marker goes; a title-less marker line goes with its line); Quote on a whole callout makes ordinary paragraphs of it. `blockType` is `callout` in one (`- > [!tip] T` stays the item's), `setBlockType('callout')` makes a note, `calloutKind` says the kind. The option and property `githubCallouts`, off by default as MaxMark's, writes `[!TIP]` for `[!tip]`. The "/" list has `Callout: Tip` and the rest, last. In WebMark: Paragraph > Callout, a submenu of the kinds with the current one checked and "Written as GitHub Writes It" (kept in WebMark's settings), and the type box's Callout. Not in a CommonMark document. `CALLOUT_KINDS`, `calloutLook` and `calloutTitle` are exported, for a page's own menu.

As MaxMark's `IsQuote` is true in a callout, the Quote button and Paragraph > Quote show checked there. Where it differs from MaxMark: MaxMark keeps the form in Tools > Options; WebMark has no Options dialog, and keeps it at the end of the Callout submenu.

Guessed, for you to overrule: the option's name, `githubCallouts`; the "/" entries' names, `Callout: Note` and so on.

Tests: commands (MaxMark's cases: made from a paragraph, an item, a quote, an empty paragraph, in GitHub's form; the kind changed, by another of its names not; taken off by Ctrl+0 and by Quote; the type in and round a callout; the type box's Callout). All suites pass with `?steps=150` (172). Tried by hand in WebMark: Paragraph > Callout > Tip on the sample's first paragraph wrote `> [!tip]` above it, drew it as a tip, and the type box said Callout. Tried in Chrome only.

## [DONE] Callouts, Part 3: Folded (MaxMark `68e57a0`)

A callout written `-` shows folded and one written `+` open, and a click on the chevron after its title, or on its icon, folds it or opens it, without changing the file.

Done on 2026-12-06, as MaxMark's `68e57a0` (MarkPad's `a67b47c` the same). A callout written `-` shows folded, its title alone, and one written `+` open; a click on the chevron after its title, or on its icon, folds it or opens it, without changing the file. Collapse All and Expand All fold and open them too. A callout with no fold mark does not fold.

How: the view has folds of a host's own, as MaxMark's control has (`foldsNext`, `startsCollapsed` on a paragraph): such a paragraph folds the paragraphs it heads as a heading does, starts folded when a document is set where its host says, keeps its state when an edit replaces it, and has a chevron after its text and its marker clickable in place of a gutter mark. The projection gives a foldable callout's title the count of the callout's other paragraphs.

Where it differs from MaxMark: the chevron is drawn with CSS, where MaxMark's is a glyph of Windows' icon font. A folded callout's box ends under its title (the view says so with `vtv-folding`).

Tests: projection (a foldable callout's title, an inner callout's paragraphs among its own, `-` starting folded, none without a fold mark), view (a host's fold: collapsible, starting folded, no gutter mark, its chevron, a press on the chevron and on the icon, kept when replaced, Collapse All). All suites pass with `?steps=150` (174). Tried in the browser pane with the mouse: the `-` callout showed folded with its chevron to the right; a click on the chevron opened it with the caret where it was; a click on the `+` callout's icon folded it, the file unchanged. Tried in Chrome only.

## [DONE] Callouts, Part 4: Exported (MaxMark `a49e6d3`)

What `a49e6d3` does for the copy that reads right: a callout in the copy's HTML is a box of its color with its title, as the view shows it.

Done on 2026-12-06, as MaxMark's `a49e6d3` (MarkPad's `885a191` the same), for what the web has of it: the copy that reads right. In the copy's HTML, a callout is a box of its color, its bar at the left and its color faint behind it, its title bold in its color, and its text all of it, folded or not. As plain text, its title is a line and its text follows. Printing, PDF, STEAM and Pandoc, which MaxMark's commit also covers, WebMark has not.

Where it differs from MaxMark: MaxMark's export draws the icon too, a glyph of Windows' icon font; the copy here has no icon. The faint color is written as a color of its own (a tenth of the color over white), which Word takes, where a color with an alpha it may not.

Tests: html (two callouts' HTML, and the text as it reads). All suites pass (the html and editor suites run again after it, 64). Not pasted into mail or Word: the browser pane refuses a page the clipboard. Tried in Chrome only.

## [DONE] Footnotes, Part 1: Shown (MaxMark `d18836f`)

A reference shown as its note's number, raised, its note's text in a tooltip, and Ctrl+click going to the note; a note shown as its number and its text, once. Read which flavors read footnotes (`MaxMark.Dom/MarkdigMapper.cs`).

Done on 2026-12-06, as MaxMark's `d18836f` (MarkPad's `5cf2b14` the same). In MaxMark's flavor, `[^label]: Its text` is a footnote's note (its later paragraphs indented by four spaces) and `[^label]` in the text a reference to it, numbered 1, 2, 3 in the order of the first references, as Markdig numbers them. A reference shows as its note's number, raised, which says the note's text when the pointer rests on it, and Ctrl+click goes to the note. A note shows as its number, then its text, indented as a list item's; one no reference cites shows with no number. The syntax shows while the caret is in it; the raw view shows them as written. GitHub's and CommonMark's flavors read none, as MaxMark's.

How: the parser has a `footnote` container and a `footnote_ref` inline, and numbers the notes after reading the inlines; the projection gives a note's first paragraph its number as its marker, and a reference's `]` the note to draw; the view draws it as a raised number (`vtv-note`), whose Ctrl+click is a link to `#fn:label`, which the editor follows to the note.

Where it differs from MaxMark: the tooltip is the browser's own (the `title` of the number), which the 350-pixel rule of `AGENTS.md` cannot hold to; MaxMark's is its control's. A document with footnotes is read anew whole at every change, since a note's number depends on the whole document (measured nowhere yet: a long document of footnotes may type slower).

Tests: parser (notes, their numbers, an uncited one, a reference to no note, GitHub's flavor), projection (notes and references), editor (the number, its tooltip, Ctrl+click to the note), incremental (a document of footnotes). All suites pass with `?steps=150` (178). Looked at in the browser pane: three references (1, 2, 1), two numbered notes, a second paragraph and an uncited note. Tried in Chrome only.

## [DONE] Footnotes, Part 3: Inserted (MaxMark `d001a3e`)

Insert > Footnote (Ctrl+Alt+F in MaxMark and MarkPad) puts a reference at the caret and its note at the end of the document, where the caret goes. Check Ctrl+Alt+F against the keys that type an AltGr character before taking it.

Done on 2026-12-06, as MaxMark's `d001a3e` (MarkPad's `23b5bc0` the same). `editor.insertFootnote()` puts a reference at the caret (after a selection), labelled with the next number no note has, and its note, empty, at the end of the document, under the notes there or a blank line after the text, the caret in it; one step of Undo. Not in code, and only in MaxMark's flavor, the one with footnotes. "/" lists it as Footnote; WebMark has Insert > Footnote.

Where it differs from MaxMark: no key. MaxMark's and MarkPad's is Ctrl+Alt+F; Ctrl and Alt is AltGr, and you ruled out every Ctrl+Alt key here (2026-12-02); Ctrl+Alt+F types `[` on Hungarian and Czech keyboards.

Tests: commands (MaxMark's cases, a selection, not in code). The commands and editor suites pass (91). Not tried by hand. Tried in Chrome only.

## [DONE] Comments (MaxMark `2016c20`)

Obsidian's `%%...%%` and HTML's `<!-- -->` shown in a quieter look while editing, and left out of the copy that reads right.

Done on 2026-12-06, as MaxMark's `2016c20` (MarkPad's `13934cb` the same). Obsidian's comments, `%%like this%%` in a paragraph's text (across lines too) and as lines of their own (from a line that begins with `%%` to the one that closes it, blank lines and all, or to the end), in MaxMark's flavor; HTML's, `<!-- like this -->`, in every flavor. A comment shows in a quieter look, in italics; its delimiters show while the caret is on them. The copy that reads right leaves comments out, as MaxMark's printing and exports do.

How: the parser has a `comment_block` leaf and a `comment` inline; an HTML comment is the HTML it was, known as a comment by the projection; the projection gives a comment block's lines the style `comment` and an inline comment's text the format `comment`; `readable.js` leaves both out.

Where it differs from MaxMark: a block of comment's delimiter lines show one at a time with the caret on them, where a block of code's fences show together.

Tests: parser, projection, html (the copy), incremental (a document of comments, and `%%` typed and taken away). All suites pass with `?steps=150` (182). Looked at in the browser pane: an inline comment, an HTML one, a block of each. Tried in Chrome only.

## [DONE] A Link Previewed (MaxMark `a0d863f`)

Ctrl and the pointer on a link show what it leads to in a tooltip, which fades quickly when the pointer leaves.

Done on 2026-12-06, as MaxMark's `a0d863f` (MarkPad's `7b815e6` the same). Hold Ctrl and rest the pointer on a link: a tooltip shows what it leads to, for a link to a heading of the document the heading and the text of its part (GitHub's slugs, as MaxMark's; 400 characters at most, cut at a word). It fades away in 150 ms when the pointer leaves the link or Ctrl is let go. The tooltip is the view's own, no wider than 350 pixels (`AGENTS.md`, Rule 11), and the link's own title is put away while it shows. A page's own preview can be given to the view (`view.linkTip`).

Where it differs from MaxMark: a link to a Markdown file shows nothing here, where MaxMark shows the start of the file: a page reads no file of the computer. Ctrl+click on a link to a heading still goes nowhere in the editor (it raises `linkclick` for the page), as before; MaxMark goes to the heading. That is a difference older than this task.

Tests: editor (the slugs, a heading's part, the second of a name, the web, a cut; the tooltip with and without Ctrl, its width, the title, gone when the pointer leaves). The editor suite passes (53). Not tried with a real mouse and Ctrl key. Tried in Chrome only.

## [DONE] Footnotes, Part 4: Exported (MaxMark `8d0b9e4`)

What `8d0b9e4` does for the copy that reads right: the notes at the end of the copy's HTML, the references to them as numbers.

Done on 2026-12-06, as MaxMark's `8d0b9e4` (MarkPad's `edbf0e6` the same), for what the web has of it: the copy that reads right. In the copy's HTML, a reference is its note's number, raised, and the notes a reference cites go at the end, in the order of their numbers, after a line, as a numbered list; as plain text, the references are their numbers and the notes follow a blank line, each after its number. A note none cites stays where it is. Word, RTF, OpenDocument, the web page, the e-book, printing and PDF, which MaxMark's commit covers, WebMark has not.

Where it differs from MaxMark: the notes and their references are not linked both ways (`#fn:1`, `#fnref:1`) as Markdig's web page has them: a copy pasted into mail or Word has nowhere for them to lead.

Tests: html (the text and the HTML of three notes, one uncited). The html and editor suites pass (68). Not pasted into mail or Word: the browser pane refuses a page the clipboard. Tried in Chrome only.

## [DONE] Extract to a New Document (MaxMark `1088a28`)

WebMark: the selection moved into a file of its own and a link to it left in its place. Where the browser can save a file where the user picks (Chrome's save picker, starting in the document's folder), there; read first what link MaxMark leaves and how it names the file.

Done on 2026-12-06, as MaxMark's `1088a28` (MarkPad's `65b0673` the same). WebMark's Edit > Extract to New Document... writes the selection's Markdown to a new file and leaves a standard link to it in its place (`[Project Plan](Project%20Plan.md)`, as MaxMark writes it), one step of Undo; the new document opens in a tab.

Where it differs from MaxMark: MaxMark writes the file in the document's folder after asking its name. A page knows no folder: WebMark opens the browser's save dialog there (Chrome's `startIn`), with the name MaxMark would offer (the first heading's text, else the first line's), and the link is to the name chosen, as a file of the same folder: saved elsewhere, the link leads nowhere. The command is off until the document is a file of the computer, as MaxMark's is until it is saved, and in a browser with no save dialog of its own (Firefox, Safari). In a book MaxMark makes a chapter; WebMark has no books.

Tests: webmark (the name offered, a name a file can have, the link). The webmark suite passes (9); WebMark loads with no error in the console. Not tried: the save dialog, which the browser pane cannot be driven through. Tried in Chrome only.

## [DONE] Lists Folded (MaxMark `2002e12`)

An item with something under it folds and opens with a mark beside it, as a heading's part does, without changing the file.

Done on 2026-12-06, as MaxMark's `2002e12` (MarkPad's `4c57a38` the same). A list item with something under it folds as a heading's part does, without changing the file: a chevron after its first line, shown while the pointer is over that line or while it is folded, turns it; with the outline marks on, the gutter's triangle too; Collapse All and Expand All fold and open the items with the headings and the callouts. A document opens with its lists open. Built on the view's host folds (callouts, part 3): the projection gives an item's first paragraph the rest of the item to fold. Host folds now have the gutter's outline mark too, a callout's among them, as MaxMark's parts do.

Not taken from MaxMark, for now: Enter in a folded item's first line making the new item after what is folded (MaxMark's `NewItemAfterFolded`); here Enter splits the item as on an open one. And MaxMark gives the view the caret's place after an edit so that an edit among a list's paragraphs does not open a folded item on its way; here such an edit leaves the folds as they are handed on.

Tests: projection (what an item folds), view (a host fold with the gutter's mark). All suites pass with `?steps=150` (186). Looked at in the browser pane: a folded item with its chevron, an open one with none until pointed at. Tried in Chrome only.

## [DONE] Slides (MaxMark `222a27f`, `1238532`)

WebMark's View > Present as Slides: the document full screen (the browser's), a slide at a time, the slides parted by rules; a slide folds a list item as the view does. (MaxMark made its slides before its lists folded; here they come after, so that they are made once.)

Done on 2026-12-06, as MaxMark's `222a27f` and `1238532` (MarkPad's `9d292f4` and `f122e1d` the same). WebMark's View > Present as Slides (Shift+F5) shows the document full screen, a slide at a time from the one the caret is in, the slides parted by the top level's horizontal rules (no front matter, link definitions or comments; no empty slide; a rule in a list, a quote or a callout parts nothing); its number at the bottom right. MaxMark's keys, clicks and wheel go from one to the next; Escape goes back to the document as it was. Each slide is shown by an editor that only shows it, so a list item folds there as in the view.

Where it differs from MaxMark: a short slide shows at the top of the screen, not in its middle; MaxMark shows one too long at its start, as here. Shift+F5, a browser's reload past its cache, is WebMark's key for it while WebMark is in front.

Tests: webmark (the slides of a document). The webmark suite passes (10). Tried in the browser pane: Shift+F5 showed the sample's first slide, 1 / 2; Right the second; Escape back to the document. Tried in Chrome only.

## [DONE] A Quick Switcher (MaxMark `9bda3c0`)

WebMark: a box that finds a document by its name among the tabs as you type, and a heading in it. (MaxMark finds the recent files and the book or folder too: a page knows neither.)

Done on 2026-12-06, as MaxMark's `9bda3c0` (MarkPad's `35a54cd` the same). WebMark's File > Quick Switcher... (Ctrl+Shift+O) opens a box over the top of the page that finds a document by its name as you type, among the tabs (the one in front last): the letters typed, in their order, anywhere in the name, the best matches first, their letters in bold. `name#head` lists that document's headings, `#` alone the one in front's; Enter or a click goes there. Up and Down choose, Tab puts the document's name in the box, Shift+Enter makes a new document of the name typed (a tab whose heading is its name), Escape closes.

Where it differs from MaxMark: MaxMark lists its recent files and its book's or folder's documents too, which a page does not know; its new document is a file in the folder, WebMark's a tab not saved yet. Page Up and Page Down and Edit > Go Back are not there.

Tests: webmark (the matching). The webmark suite passes (11). Tried in the browser pane: Ctrl+Shift+O, `#co` listing "Code", Enter putting the caret at that heading. Tried in Chrome only.

## [DONE] Obsidian's Links and Pictures, Part 2: Pictures Read (MaxMark `48ad6f7`)

`![[picture.png|300]]` shown as a picture, found as a link's picture is (relative to `imageBase`), at its size.

Done on 2026-12-06, as MaxMark's `48ad6f7` (MarkPad's `fe83c31` the same). In MaxMark's flavor, Obsidian's picture, `![[picture.png]]`, is a picture, found as a link's picture is (from `imageBase`), at its own size, or at a width (`![[picture.png|300]]`) or a size (`|300x200]]`). Its syntax shows while the caret is in it. Only a file of a picture's extension (png, jpg, jpeg, gif, svg, webp, bmp, avif) is one; `![[Some note]]`, a note embedded, is text, as part 3 of Obsidian's links and pictures (notes embedded) is not taken.

Where it differs from MaxMark: MaxMark finds the picture's file as it finds a note's, in the document's folder or the folders under it; a page reads it from `imageBase`, as any picture.

Tests: projection (a picture at a width, at a size, at its own; a note no picture; none in GitHub's flavor). All suites pass with `?steps=150` (189). Not looked at in the browser with a real picture file. Tried in Chrome only.

## [DONE] Footnotes, Part 2: Listed (MaxMark `8427343`)

WebMark's View > Footnotes: a pane that lists the notes by their numbers and their text; a click goes to a note's first reference, Go to Note to the note. (MaxMark's pane sits under the documents.)

Done on 2026-12-06, as MaxMark's `8427343` (MarkPad's `f19c2f1` and `d42dfff` the same). WebMark's View > Footnotes shows a pane that lists the notes a reference cites, in the order of their numbers, each its number and its text; a click goes to the note's first reference, a double click to the note itself (MaxMark's Go to Note).

Where it differs from MaxMark: the pane is among WebMark's panes at the side, where MaxMark's goes under the documents (its new Bottom panel, which WebMark has not); Go to Note is a double click, where MaxMark's is on the pane's menu.

Tests: none of the suites drives WebMark's panes. Tried in the browser pane: View > Footnotes listed two notes, 1 and 2, in their numbers' order. Tried in Chrome only.

## [DONE] Obsidian's Links and Pictures, Part 1: Links Read and Followed (MaxMark `13c3af3`)

`[[Note]]`, `[[Note|text]]`, `[[Note#Heading]]` and `[[Note#^block]]` shown as links, and followed as Obsidian follows them: within the document by the editor; to another document, as a page is told of a link now (the `linkclick` event), and in WebMark to a tab of that name. Read `MaxMark.Dom/WikiLinks.cs` first.

The situation: in a note written in Obsidian, `[[Notes#Plan]]` links to the heading "Plan" of the file `Notes.md`, wherever it is in the vault. The editor can show it as MaxMark does ("Notes > Plan"), and Ctrl+click can go to a heading of the same document by itself (`[[#Plan]]`). It cannot open another file: it tells the page, with its `linkclick` event, whose `detail.href` is today a link's address as written (`[text](Notes.md#plan)` gives `Notes.md#plan`). A page that embeds the editor, and WebMark, need to know which note and which heading a link of Obsidian's names, to open it. What the event says is something pages will rely on.

Q: What should `linkclick` say for a link of Obsidian's to another note, `[[Notes#Plan]]`?

- (a) An address, and Obsidian's names beside it: `href` is `Notes.md#plan`, as a Markdown link to the file would have it (the note's name with `.md`, the heading's GitHub slug), and `detail.wiki` is `{ note: 'Notes', heading: 'Plan', block: null }` for a page that finds notes as Obsidian does. WebMark goes to the tab of that name, where one is open.
- (b) As written: `href` is `Notes#Plan`, what is between the brackets, and nothing more.
- (c) No event: only a link within the document is followed; one to another note does nothing.

Recommended: (a). A page that opens Markdown files by their addresses treats it as any link to a file, one that knows a vault has Obsidian's names, and the copy that reads right (Part 4) writes the same address. Until you answer, this part and Part 4 wait; Part 2 (pictures) goes on, as it reads `![[picture.png|300]]` alone.

A: (a)

Done on 2026-12-06, as MaxMark's `13c3af3` (MarkPad's `e17a955` the same). In MaxMark's flavor, `[[Note]]`, `[[Note|text]]`, `[[Note#Heading]]`, `[[Note#^block]]` and `[[#Heading]]` are links, shown as MaxMark shows them: the text given, else the note's name and its headings with " > " between them (the view's own, drawn with no source before the `#`); the brackets, the `#` and what is not shown appear while the caret is in the link. In a table's cell the bar before the text is `\|`. Ctrl+click on a link of this document goes to its heading (by its text, in capitals or not, or by its slug; `#Part#Section` the Section after the Part) or to its block (the paragraph whose text ends with `^block`). One to another note raises `linkclick` with `href` `Notes.md#plan` and `detail.wiki` `{ note: 'Notes', heading: 'Plan', block: null }`, as answered (a), and opens nothing. WebMark goes to the tab of that name and in it to the heading or the block, and says so where there is none. With Ctrl held over a link of this document, its heading's part or its block's text is previewed. Ctrl+K in one shows `[[Notes#Plan]]` as its address; another makes it a standard link of the text it shows, none leaves that text. WebMark's Copy Link Address copies `[[Notes#Plan]]`, and its Links pane lists the link once, as it shows. A copy that reads right writes what the link shows, " > " included; its address there is part 4's.

Guesses: a block's `href` is `Notes.md#^block` (the answer named a heading's); a note's name that ends with `.md`, `.markdown`, `.txt` or `.text` is given no second `.md`; WebMark finds the tab by the last part of a note's path, `.md` or not, in capitals or not.

Where it differs from MaxMark: a page opens no file, so another note is the page's to find (WebMark looks among its open tabs, not in a folder); the editor says nothing where this document has no such heading or block (MaxMark says so; WebMark does for another tab); a link to another note is not previewed (MaxMark reads its file); there is no Go Back.

Tests: projection (what each shows, the syntax at the caret, a cell's `\|`, no link across lines, in code or in GitHub's flavor, the address and Obsidian's names, a picture's description), editor (Ctrl+click to a heading and a block, the page told of another note, the " > " in its link, the preview, the address at the caret), html (the copy's text and HTML), commands (Ctrl+K in one). All suites pass with `?steps=150` (192). Tried in the browser pane, in WebMark: links shown as "sample > What it does"; Ctrl+click to this document's heading; Ctrl+click on the " > " to the sample.md tab at "What it does"; a note no tab has, said so; the preview of a heading's part with Ctrl held; the Links pane listing each link once. Tried in Chrome only.

## [DONE] Obsidian's Links and Pictures, Part 4: Exported (MaxMark `dd39c30`)

What `dd39c30` does for the copy that reads right: an Obsidian link in the copy's HTML is a link to its note's file, a picture one of its file at its size.

Done on 2026-12-06, as MaxMark's `dd39c30` (MarkPad's `bf51a61` the same), for the copy that reads right. A copy's HTML has an Obsidian link as a link to its note's file, as MaxMark's exports write it: `[[Notes#Plan]]` to `Notes.md#plan`, `[[#Plan]]` to `#plan`; `[[Notes#^summary]]` to `Notes.md` alone, as no file has an anchor of a block's; `[[#^summary]]`, and a heading with nothing to name it by, its text alone. A relative address is read from `imageBase`, as any link's. Its text is what it shows, " > " included (part 1). An Obsidian picture was copied at its size already (part 2), and is tested now.

Where it differs from MaxMark: MaxMark writes the note's file as it finds it, from the document's folder, and a link to a note it does not find as its text alone; a page finds no file, and takes the note's file to be its name with `.md`, beside the document, as `linkclick`'s address does (the user's answer (a) to part 1's question). The commit's printing, PDF and other exports, and its embedded notes' boxes, are not taken (see the parent task).

Tests: html (a heading of this document by its slug, a block the note's file alone, this document's block and a heading with no slug their text alone, read from the base; an Obsidian picture at its size). All suites pass (192). The browser pane refuses the clipboard, so the copy was not pasted into mail or Word. Tried in Chrome only.

## [DONE] Update to MaxMark's and MarkPad's Level

Its parts were tasks of their own, each done and moved above in this file.

The user, 2026-12-04: "Bring Markdown.Web up to date with the latest changes to MarkdownTools and Delphi/Markdown."

Read (Claude, 2026-12-04): MaxMark's commits after `c486211` and `b3b71b1`, the last of MaxMark's that this project's documents account for, up to `88a8b12`, MarkdownTools' `main` of the day; and MarkPad's commits since 2026-12-02, up to `11f2dea`, Delphi/Markdown's `main`. Each change that the editor or WebMark is to have is a task of its own below, in MaxMark's order, named with the MaxMark commits it follows. MarkPad's commits of these days are its ports of the same MaxMark commits (its MP-229 to MP-273) and work on its own window and tools; where its port differs from MaxMark's, the web follows MaxMark (`implementation.md`, section 1).

Guessed, for the user to overrule: the web editor has no Free and Pro, and takes what MaxMark gives in Pro. Where MaxMark has an option, the editor gets an option with MaxMark's default, and WebMark a menu item or a setting for it.

Not taken, and why:

- **MaxWrite and STEAM** (`6b18ab4`, `3080fd7` to `6a4ba42`, `03498e4`): the web has neither.
- **Exporting** (Pandoc, `318c148`, `674e524`; templates, `c0dcff7`; an SVG's size, `082cf2e`): WebMark exports nothing.
- **Bookmarks kept in the file** (`f413b29`, `b55f97a`): WebMark has no bookmarks, and a browser no NTFS streams.
- **Merge** (`6712632`, `bcf6ed1`), **Local History** (`40513f0`) and **the badge of Compare** (`7ce67d0`): each shows its result in Compare, which WebMark has not, and a page is never told that another program changed a file.
- **Notices centered over the text** (`2437c10`): WebMark shows no notices.
- **Options on by default** (`2b0bbff`): a page cannot close its window, and WebMark opens no document of the last time.
- **The Tasks pane of a book or a folder** (`e70592e`): WebMark has no books. **A place to read from when a document is opened again** (the second half of `677a20e`): a page knows a file by its name alone.
- **MaxMark's own files and settings** (`56472ba`, `f0285d7`, `5971272`, `f58ecde`).
- **Rules and bookkeeping:** the masters of `AGENTS.md` and `TO-DO-INSTRUCTIONS.md` (`3889c16`, `bd2ee5c`, `88a8b12`), which this project has already (`6075717`, `38b3fbd`); the proposal of plugins (`63bb0a5`), which the user deferred; MaxMark's manual on stylesheets (`f36b929`); its assessment (`9eeee53`: WebMark's outline marks the heading the caret is under already); its `TO-DO.md` and `DONE.md`.

Re-evaluate again to pick up any recent changes.

Read again (Claude, 2026-12-06): MaxMark's commits after `88a8b12` up to `5aa56ce`, MarkdownTools' `main` of the day, and MarkPad's after `11f2dea` up to `f19c2f1`, Delphi/Markdown's `main`. MarkPad's are again its ports of the same MaxMark commits, and work on its build. The tasks below "Emoji by Name" are the changes of these commits that the editor or WebMark is to have, in MaxMark's order. One of them undoes this project's `f7ce672`: the user called what it did bugs, in MaxMark's TO-DO.

Not taken from these commits, and why:

- **F6** (in `cfed45b`) and **one click ends a merge's view** (`861808b`): WebMark has no comparison. **Notices centered** (`ba43d1d`): WebMark shows no notices. **Printing in a stylesheet's print section** (`51a4350`): WebMark does not print.
- **Templates and today's note** (`0a06b5c`), **backlinks** (`c3a7588`, `11c6650`) and **notes embedded** (`f20adf6`, the third part of Obsidian's links and pictures): each reads the other files of the document's folder or book, and a page reads only the files the user picks.
- **Exporting a callout, a footnote and an Obsidian link** to printing, PDF, STEAM, Pandoc and the other exports (in `a49e6d3`, `8d0b9e4`, `dd39c30`): WebMark exports nothing. What these commits do for MaxMark's copy that reads right, its HTML, is taken, in the parts named "Exported" below.
- **MaxWrite** (`dae5beb`); **rules and bookkeeping** (`f26d278`, `154b10d`: MarkPad follows MaxMark; `57392db`, `4f32fb6`, `19eb30c`, `579b9b3`, `00a4044`, `5aa56ce`: MaxMark's own documents and handoff; `572f75d`, `1798864`: its `TO-DO.md` and `DONE.md`); MarkPad's build (`f5ceb64`, `25b6a58`, `35bc0b3`, `d25421d`).

Done on 2026-12-06, with its last parts, Obsidian's links (parts 1 and 4). Before it was closed, MarkdownTools' `main` and Delphi/Markdown's were looked at again: still `5aa56ce` and `f19c2f1`, the commits read, with nothing newer to take.

## [DONE] Indenting after a line break

![pasted-5](<TO-DO.images/pasted-5.png>)

The line on which the cursors is, is indented too much.

Done (Claude, 2026-12-12). With the caret on a line of a list item that goes on, the line's indentation shows as its syntax, and it pushed the line's text right by its width, while the item's own line hangs its marker where the drawn one was and keeps its text in place (MaxMark's rule, its user's of 2026-10-04). The same was so for the first line of an item's next paragraph. Now, in a list item, what the containers put at the start of a line (the item's indentation, and a quote's marker with it where the two are nested) hangs left of the text while it is shown, as the marker does: the projection records each line's containers' part (`prefixes`), `viewRunsOf` gives it `hang` at the start of a line of the view, and the view draws a run that hangs with a negative margin, never wider than the room left of the text. Recorded in `documents/how-the-editor-works.md`, sections 4.1, 4.5 and 6.4, and in the user manual, section 7.2.

- MaxMark and MarkPad have no rule of their own for this line, and were not tried.
- A line that goes on without a line break (a soft break, shown as a space) shows its indentation as spaces in the middle of the line, as before: a question of its own, "Indentation Shown After a Line Ending in a List Item", and a known limit in the manual, chapter 38.
- What the line has beyond its containers (an indented block of code's own four spaces, spaces typed beyond the item's indentation) shows in the text, as at the top level.
- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 198 passed. Tried in Chrome (the browser pane): a line after Shift+Enter in a numbered item, a bullet, a task, a nested item, an item's next paragraph, code in an item, a quote in an item and an item in a quote. Not tried in Firefox, Safari or on a phone.

## [DONE] Indentation Shown After a Line Ending in a List Item

Found with "Indenting after a line break" (Claude, 2026-12-12).

In a list item, a paragraph's text may go on to the next line of the Markdown without a line break, and the editor shows the two lines as one line:

```markdown
- first paragraph

  second paragraph
  soft line
```

is shown as "second paragraph soft line". With the caret on "soft", the indentation of that line of the Markdown (its two spaces) shows as syntax, and opens a gap in the middle of the shown line, "second paragraph    soft line", which closes when the caret leaves. A line after Shift+Enter now has its indentation hung left of the text, but this one has no line start to hang at.

What is to be decided: whether that indentation shows at all.

- (a) Shown, as now. By their rules MaxMark and MarkPad show it too (not tried in either).
- (b) Not shown in a list item, where it is only white space: no gap. A quote's `>` on such a line still shows, as now. MaxMark hides what such a line starts with already in a heading's text and in a code span that runs over the line ending.

Recommended: (b), because the spaces show nothing to read or edit, and only move the text under the caret. Until you answer: (a), as now.

The user, 2026-12-12: "Do (b)".

Done (Claude, 2026-12-12). In a list item, the white space a line starts with after a line ending that is no line break (a soft break, or one inside a code span) never shows, the caret on the line or not (`gapsOf` in `projection.js`, used by `viewRunsOf`), and the caret never rests in it (the controller's `_outOfGaps`): a click, a key or a command that puts it there takes it to the end, before the line's text, where typing goes after the indentation; a step left from there goes on before the space that the line ending is. Backspace before the text and Delete before the space already took the line ending and the indentation together. A quote's marker on such a line shows as before. Recorded in `documents/how-the-editor-works.md`, sections 6.4 and 8, and in the user manual, section 7.2, whose known limit in chapter 38 is taken off.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 200 passed. Tried in Chrome (the browser pane): the line keeps its place with the caret on it; Left, Right and Shift+Left beside the hidden indentation; a click before the line's text and a letter typed; Backspace, Delete and Undo. Not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad, which by their rules show this indentation.

## [DONE] Syntax at a Paragraph's Edges Counts as Text

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "verify that all relevant and applicable MarkdownTools nd Delphi\Markdown features are ported", then "Add them all").

MaxMark takes a caret with only syntax before it, or after it, as at the start or the end of the paragraph (`OnlySyntaxBefore` and `OnlySyntaxAfter`, in MarkdownTools' `MaxMark.Editing/MarkdownViewController.Enter.cs` and `.Delete.cs`; MarkPad has them in `MarkPad/Source/MarkPad.Editing.Controller.pas`). The web's `enter` skips only white space, and `textEnd` knows headings alone (`src/markdown/commands.js`), so the syntax counts as text and the document is damaged:

- A click at the end of `Some **bold**` puts the caret at `**bold¦**`. Enter gives `Some **bold`, an empty line and `**`, and what follows turns italic. The same in a list item.
- Home, then Enter on `- item` (`¦- item`) gives an empty line and `- - item`, a nested item, where MaxMark gives an empty item above. `1. a` and `2. b` break the same way.
- Delete at `**two¦**` deletes a `*` instead of joining the next paragraph, and Backspace at `**¦two**` deletes a `*` where MaxMark joins.

The first two were reproduced with real keys in `demo/editor.html`, the third with the commands. MaxMark's own cases are in `MaxMark.Editing.Tests` (EnterTests, DeleteTests).

Done (Claude, 2026-12-15). A caret with nothing but syntax before it is at the start of the paragraph's text, and one with nothing but syntax after it (or white space, for Enter) at its end, for Enter, Backspace and Delete (`onlySyntax` in `src/markdown/commands.js`: MaxMark's `OnlySyntaxBefore` and `OnlySyntaxAfter`, as they are). Enter at `Some **bold¦**` makes an empty paragraph after it, and in an item the new item goes after the text; Delete at `**two¦**` joins the next paragraph, the caret staying where it was; Backspace at `**¦two**` joins the paragraph before, or takes an item's marker off as at the start of its text. Enter in front of an item's text, or before its marker, where Home puts the caret, puts a new empty item before it, with the same marker and a task's box unchecked, the caret staying with the text (MaxMark's `EnterInListItem`): this settles "Enter at the Start of a Checked Task's Text Moves the Check" too. Recorded in `documents/how-the-editor-works.md`, section 7.2, and in the user manual, sections 10.1, 10.3, 13.2 and 14.

- As MaxMark's, by its source: text before the caret on the line above, or after it on the next line of the same paragraph, is text, and Backspace and Delete take the character there (`one` over `**¦two**`, one paragraph, loses a `*`).
- Not changed: inside an item's marker shown at the caret (`-¦ item`), Backspace still takes a character of the marker, as before; by its source MaxMark takes the marker off there (its `OnlySyntaxBefore` holds inside the marker too). No task asks for it.
- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 202 passed. Tried in Chrome (the browser pane), with real clicks and keys: a click at the end of "Some bold", then Enter; a click in an item, Home, then Enter. Not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] Enter at the Start of a Checked Task's Text Moves the Check

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`- [x] ¦done`, Enter, gives `- [x] ` and `- [ ] done`: the check stays on the empty item, and the text loses it. MaxMark gives `- [ ] ` and `- [x] done` (MaxMark's EnterTests). In the web, `enterInItem` (`src/markdown/commands.js`). MarkPad was not checked.

Done (Claude, 2026-12-15), by the change of "Syntax at a Paragraph's Edges Counts as Text", in the same commit: Enter in front of an item's text puts a new empty item before it, a task's box unchecked, and the task keeps its check (`- [x] ¦done` gives `- [ ] ` and `- [x] ¦done`, as MaxMark's `EnterInListItem`). Its test is in `test/commands.test.js`; the tests run and what was tried are that task's.

## [DONE] Tab on an Empty Item Under Another Loses It

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`- a`, then `- ¦`: Tab gives `- a` and `  - `, which Markdown reads as a setext heading. `a` becomes a Heading 2, and the item is gone. MaxMark puts a blank line before the nested item and takes it out at the first key typed in it (`IsEmptyUnderText` and `TypeIntoNestedEmptyItem`, `MaxMark.Editing/MarkdownViewController.Levels.cs`; MarkPad's `FEmptyItemNestedAt` and `IsEmptyUnderText`). The web's `tab` (`src/markdown/commands.js`) has no such rule.

Done (Claude, 2026-12-15), as MaxMark's rule: Tab on an empty item whose item above ends with a paragraph, with no blank line between, nests it and puts a blank line before it (`isEmptyUnderText` in `src/markdown/commands.js`), of the containers before its marker (`>` in a quote). The result of `tab` says where (`nested`), and the controller keeps it with the document's version (`_nested`): the first text typed into the item, with the caret at the end of its line and nothing else changed since, takes the blank line out (`typeIntoNestedEmptyItem`), and Shift+Tab right after takes it with the indentation. Recorded in `documents/how-the-editor-works.md`, sections 7.2 and 8, and in the user manual, section 13.3.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 204 passed. Tried in Chrome (the browser pane) with real keys: `- Fruit`, `- `, Tab, then "Apples" typed. Not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] Formats on Nested Formats Write Broken Markdown

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`toggleInline` (`src/markdown/formatting.js`) writes Markdown that no longer says what was meant when formats nest or overlap. MaxMark's results are its InlineFormattingTests 74 and 111 to 116 (`MaxMark.Editing.Tests`; `MaxMark.Editing/MarkdownViewController.Formatting.cs`, `ClearInline`; MarkPad's `ClearInline` in `MarkPad.Editing.Controller.pas`):

- `**foo «bar** baz»` made bold gives `**foo **bar**** **baz**`.
- `***«x»***` with italic taken off gives `****x****`.
- `**_«x»_**` with bold taken off gives `**_**x**_**`.
- `**a *«b» c* d**` with bold taken off gives `**a ***b **c* d**`.
- `**a __«b»__ c**` with bold taken off gives `**a **b** c**`.
- ``«a `b` c»`` made code keeps the inner code span, where MaxMark gives `` `a b c` ``.
- Bold at `&am¦p;` goes inside the character reference.

Done (Claude, 2026-12-15): `src/markdown/formatting.js` is now a port of MaxMark's `InlineFormatting` as it is (MarkdownTools' `MaxMark.Editing/InlineFormatting.cs`), in place of this editor's own rule, its exports kept (`toggleInline`, `isInline`, and `takeOffInline`, MaxMark's `TakeOffAll`, for Clear Formatting). Every case of MaxMark's `InlineFormattingTests` is in `test/commands.test.js` as it is, with its random test (whatever the source and the selection, only delimiters come and go): all pass but one, left out, a bare address (`htt«p://au»to.com`), which MaxMark's parser reads as a link, the task "Two Readings Where the Parser Differs From Markdig". Recorded in `documents/how-the-editor-works.md`, sections 7.3 and 15, and in the user manual, section 12.3.

- Besides the cases of this task, the selection afterwards is on the text, without white space at its ends, as MaxMark's (`a« foo »b` made bold selects `foo`), and code with a run of two backticks in it is written between one (`` `a``b` ``), where it was between three.
- Where the web's DOM differs from MaxMark's: its parser reads text in pieces, so the word at the caret is looked for in the run of text nodes round it; a character reference is part of a text node, so `&am¦p;` is found by its pattern.
- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 206 passed. Tried in Chrome (the browser pane) with real keys: Ctrl+I, then Ctrl+B, on `***both***` selected. Not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] Enter Never Leaves a Table

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

The web's `enter` (`src/markdown/commands.js`) always adds a row in a table, so Enter never leaves one. MaxMark's rule (the user, 2026-09-22; `EnterInCell`, `MaxMark.Editing/MarkdownViewController.Enter.cs`; EnterTests 438 to 453; MarkPad's `EnterInCell` and `IsBlankRow`):

- In the last cell of the last row, Enter leaves the table: the caret goes to an empty paragraph after it, inside the quote or the item the table is in.
- In a blank last row of the body, the row goes, and an empty paragraph after the table takes its place, as Enter on an empty item leaves a list.
- Elsewhere, Enter adds a row of empty cells under the caret's, as now.

MaxMark's `Documents/maxmark-editing.md`, row "Enter / a table cell", still says that a row is appended in the last row: its code and tests are the rule.

Done (Claude, 2026-12-15), as MaxMark's `EnterInCell` (`enterInCell` in `src/markdown/commands.js`): in the last cell of the last row (of the header, in a table with nothing else), anywhere in the cell, Enter leaves the table, the caret in an empty paragraph after it; in a quote or an item, a blank line of it and a new line of it, as MaxMark writes them (`> | c | d¦ |` gives `>`, `> ¦`, where a quote's own paragraph gives `>¦`, as in MaxMark too). In a blank last row of the body the row goes and the table is left. Anywhere else a row under the caret's, as before. Every case of MaxMark's EnterTests for tables is in `test/commands.test.js`, and one in `test/editor.test.js` that leaving is one step of Undo. Recorded in `documents/how-the-editor-works.md`, section 7.2, and in the user manual, section 19.2.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 208 passed. Tried in Chrome (the browser pane) with real keys: Enter in the last cell of a table, then "after" typed. Not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] Enter on a Folded List Item Takes Its Children

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Enter at the end of a folded item `- a` (with `  - b` folded under it) gives `- a`, `- ¦` and `  - b`: the new item takes over the folded children, which now belong to it. MaxMark puts the new item after the folded part (`NewItemAfterFolded`, `MaxMark.Editing/MarkdownViewController.Enter.cs`; ListFoldTests; MarkPad's `NewItemAfterFolded`). Reproduced with real keys. `src/markdown/commands.js` knows nothing of folding, and Backspace does not step over what is folded either (MaxMark's `SeenBefore`).

Done (Claude, 2026-12-15), as MaxMark's `NewItemAfterFolded` and `SeenBefore`. Enter in the first line of a list item folded in the view makes the new item after what is folded, with the text after the caret; the item keeps the rest of its line, still folded; an item folded under an empty first line is no empty item. The controller asks the view whether the caret's item is folded (`_foldedEnd`) and gives `commands.enter` where what is folded ends; the result's `fold` goes into the history's step, and `_keepFolded` folds the item again after the edit and after Undo and Redo (the view keeps a fold across a replacement only where the item's text is unchanged). Backspace on an empty paragraph after a folded item takes the caret to the end of the paragraph seen above (`isFolded`, the view's). MaxMark does it as two edits in one step of Undo, so that its view keeps the fold; here one edit, and the fold set again. Every case of MaxMark's `ListFoldTests` is in `test/editor.test.js`. Recorded in `documents/how-the-editor-works.md`, sections 7.2 and 8, and in the user manual, section 13.3.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 209 passed. Tried in Chrome (the browser pane) with real keys: Enter at the end of a folded item, then "Milk" typed. The item was folded by the view's `setCollapsed`, not by a click on its chevron. Not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] A Fence Typed Above a Block of Code

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Typing ```` ``` ```` on a line above a block of code, then Enter, opens a block that the next block's opening fence closes: the text between turns into code. MaxMark's Enter closes the fence just typed (`_fenceTypedAt`, `MaxMark.Editing/MarkdownViewController.Enter.cs`; MarkPad's `FFenceTypedAt`). Nothing in `src/` does it.

Done (Claude, 2026-12-15), as MaxMark's `_fenceTypedAt`: after each keystroke the controller notes the document's version if the caret is on an opening fence that the typing made, or went on typing, its language (`_noteTypedFence`, with `commands.atOpeningFence`); Enter at the end of that fence, nothing else changed since, makes its block with its own closing fence (`fenceTyped` of `commands.enter`), whatever closes it in the source. With it, Enter on the opening fence of a block elsewhere breaks the line at the caret, as MaxMark's `NewLine`, where it added a line after the fence: one of the items of "Small Differences From MaxMark's Editing Rules", which says so. MaxMark's EnterTests for fences are in `test/commands.test.js`, its typed-fence cases in `test/editor.test.js`. Recorded in `documents/how-the-editor-works.md`, sections 7.2 and 8, and in the user manual, section 16.2.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 211 passed. Tried in Chrome (the browser pane) with real keys: Enter after a paragraph above a block of code, ```` ``` ```` typed, Enter, a line of code typed. Not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] Enter on an Empty Last Item Before a Blank Line Leaves Two Empty Paragraphs

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`- a`, `- ¦`, a blank line and `after`: Enter leaves the list with two empty paragraphs where MaxMark leaves one (`ExitListItem`, `MaxMark.Editing/MarkdownViewController.Enter.cs`; EnterTests 94, 95 and 97; MarkPad's `ExitListItem`).

Done (Claude, 2026-12-15), as MaxMark's `ExitListItem` (`exitItem` in `src/markdown/commands.js`): in a list of more items, the empty item and the line ending before it go, and an empty paragraph after what is left of the list takes its place, one more than the blank lines there; the only item, an empty paragraph where it was, as before. With it, every case of MaxMark's EnterTests of a document before and after (66; those of its line endings and of a fence typed are elsewhere) is in `test/commands.test.js` as it is, and all give MaxMark's result. Recorded in `documents/how-the-editor-works.md`, section 7.2.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 212 passed. Not tried by hand (a change of the command alone, on the path the earlier tries with real keys took); not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] Tab and Shift+Tab at the Start of a Setext Heading

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

At the start of a setext heading (`Title` over `===`), Tab types a tab and Shift+Tab does nothing. MaxMark makes it an ATX heading one level deeper, or shallower (`MaxMark.Editing/MarkdownViewController.Levels.cs`). The web's `tab` (`src/markdown/commands.js`) asks for a marker's start, which a setext heading has not. MarkPad was not checked.

Done (Claude, 2026-12-15), as MaxMark's `ChangeHeadingLevel` (`setextLevel` in `src/markdown/commands.js`): Tab or Shift+Tab at the start of a setext heading of one line of text makes it an ATX heading one level deeper or shallower, its underline gone, in the containers it is in; one of several lines, and past Heading 1 or 6, nothing, and no tab typed. MaxMark's LevelTests cases are in `test/commands.test.js`. Recorded in `documents/how-the-editor-works.md`, section 7.2, and in the user manual, section 11.3.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 213 passed. Not tried by hand (a change of the command alone); not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] Backspace After Leading Spaces Takes One Space

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`a`, a blank line and `   ¦b`: Backspace joins the paragraphs, spaces and all; in a quote, `>   ¦b` loses its `>`. MaxMark takes one space, and Ctrl+Backspace all of them (`IndentationBefore`, `MaxMark.Editing/MarkdownViewController.Delete.cs`; MarkPad's `IndentationBefore`). In the web, `backspace` (`src/markdown/commands.js`).

Done (Claude, 2026-12-15), as MaxMark's `IndentationBefore` (`indentationBefore` in `src/markdown/commands.js`): Backspace at the start of a paragraph's or a heading's text with spaces before it, at the start of its line or after a quote's marker and its space, takes one space, and Ctrl+Backspace all; only then does the paragraph join the one before. In a list item the white space is the item's, as before. MaxMark's DeleteTests cases are in `test/commands.test.js`. Recorded in `documents/how-the-editor-works.md`, section 7.2, and in the user manual, section 10.3.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 214 passed. Not tried by hand (a change of the command alone); not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] Lines of Code, HTML and Front Matter Joined

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Delete at the end of a line of code (`ab¦` over `cd`), of HTML or of front matter does nothing, and so does Backspace at the start of a line of HTML. MaxMark joins the lines (`MaxMark.Editing/MarkdownViewController.Delete.cs`). The web's `deleteForward` and `backspace` (`src/markdown/commands.js`) give nothing for a paragraph that is not text. MarkPad was not checked.

Done (Claude, 2026-12-15), as MaxMark's `CanJoin` and `BackspaceAtStart` (`canJoin` and `backspaceAtLineStart` in `src/markdown/commands.js`): Delete at the end of a line of code, HTML or front matter joins the next line of the same block, and Backspace at the start of one joins it to the line above, what the containers put in front of the line going and the code's own indentation kept; never a fence. Where nothing can join, Backspace takes the caret to the end of the paragraph before: at a closing fence, at the first line of code (an item of "Small Differences From MaxMark's Editing Rules", which says so), at a rule. Cases from MaxMark's DeleteTests are in `test/commands.test.js`. Recorded in `documents/how-the-editor-works.md`, section 7.2, and in the user manual, section 16.2. `canJoin` does not look at quotes yet: that is "No Join Across Quote Depths".

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 215 passed. Not tried by hand (a change of the commands alone); not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] No Join Across Quote Depths

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Backspace at the start of `b` after `> a` and a blank line gives `> ab`; Delete at `a¦` over `> b` gives `ab`. MaxMark joins only paragraphs of the same quote depth: Backspace there only moves the caret, and Delete does nothing (`CanJoin`, `MaxMark.Editing/MarkdownViewController.Delete.cs`; MarkPad's `CanJoin`).

Done (Claude, 2026-12-15), as MaxMark's `CanJoin` (`canJoin` in `src/markdown/commands.js`, with `quoteDepth`): paragraphs and headings join only at the same quote depth. Backspace at the start of a paragraph after one of another depth takes the caret to its end, and Delete at the end of a paragraph before one does nothing. With it, Backspace after a rule moves the caret to the rule's end where it deleted the rule: an item of "Small Differences From MaxMark's Editing Rules", which says so. Tests in `test/commands.test.js`. Recorded in `documents/how-the-editor-works.md`, section 7.2, and in the user manual, section 10.3.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 216 passed. Not tried by hand (a change of the commands alone); not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] Backspace on a Nested Empty Item Loses Both Markers

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`- - ¦`, Backspace, gives `  `: both markers go. MaxMark gives `- ` (`TryRemoveEmptyItem`, `MaxMark.Editing/MarkdownViewController.Delete.cs`; MarkPad's `TryRemoveEmptyItem`).

Done (Claude, 2026-12-15), as the first branch of MaxMark's `TryRemoveEmptyItem` (`removeNestedEmptyItem` in `src/markdown/commands.js`): Backspace in an empty item that starts on the line of the item it is in (`- - ¦`) takes only its own marker, to the end of the line, and leaves the outer item, empty (`- ¦`), in a quote and a numbered item too. Its other branch, an empty item of its own leaving the list as Enter does (`ExitListItem`), gives what this editor's marker removal gives already in MaxMark's cases, and was left as it is. Tests in `test/commands.test.js`. Recorded in `documents/how-the-editor-works.md`, section 7.2.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 217 passed. Not tried by hand (a change of the command alone); not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] Tab Into a Nested Ordered List Keeps the Item's Own Number

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`1. a`, `   1. x`, `   2. y`, `2. ¦b`: Tab gives `   2. b`, where MaxMark gives `   3. b`, the next number of the list it joins (MaxMark's LevelTests). In the web, `tab` (`src/markdown/commands.js`). MarkPad was not checked.

Done (Claude, 2026-12-15), as MaxMark's `ChangeItemLevel` (`indentItem` in `src/markdown/commands.js`): an ordered item put by Tab into the item above is numbered on from the ordered list that item ends with (`3.` after `1.` and `2.`), and 1 when that item ends with anything else. Tests in `test/commands.test.js`. Recorded in `documents/how-the-editor-works.md`, section 7.2, and in the user manual, section 13.3.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 217 passed. Not tried by hand (a change of the command alone); not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] A Format Waits on an Empty Paragraph

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Ctrl+B (or any inline format) on an empty paragraph, item or heading does nothing in the web (`toggleInline`, `src/markdown/formatting.js`). In MaxMark the format waits there and applies to what is typed next (2026-11-12; `MaxMark.Editing/MarkdownViewController.Pending.cs`; MarkPad's `FPending`).

Done (Claude, 2026-12-15), as MaxMark's `Pending.cs` (`_togglePending`, `_pendingNow`, `_withPending` in `src/markdown/controller.js`): a format asked for with the caret on a line of no text (an empty paragraph, heading, item or cell), where the toggle finds nothing to do, waits, and the toolbar shows it on; asked for again, it is taken back; strikethrough and subscript take each other's place. Text typed there goes in with the delimiters round it, the outermost first, the caret before the closing ones; white space alone goes in as it is, the formats waiting after it; the delimiters' own characters alone go in as they are. Moving the caret, or any edit but typing, drops them (the controller keeps them with the caret's place and the document's version). `formatting.js` exports `delimitersOf` for it. Tests in `test/editor.test.js`. Recorded in `documents/how-the-editor-works.md`, sections 7.3 and 8, and in the user manual, section 12.2.

- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 218 passed. Tried in Chrome (the browser pane) with real keys: Ctrl+B on an empty paragraph (Bold shown pressed), then "Bold text" typed. Not tried in Firefox, Safari or on a phone, nor in MaxMark or MarkPad.

## [DONE] Clear Formatting (Ctrl+Space)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Format > Clear Formatting, Ctrl+Space, takes every inline format off the selection (`MaxMark/MaxMarkCommands.cs`; `ClearInline`, `MaxMark.Editing/MarkdownViewController.Formatting.cs`; MarkPad's `MarkPad.Commands.pas` and `ClearInline`). The web has no such command or key, in the editor or WebMark. Ctrl+Space switches the input method in some languages' keyboards: check what a browser lets a page take.

Done (Claude, 2026-12-15), as MaxMark's `ClearInline` (`clearInline` in `src/markdown/controller.js`, with `formatting.takeOffInline`, its `TakeOffAll`): Clear Formatting takes bold, italic, underline, highlight, strikethrough, subscript and superscript off the selected text, one step of Undo, the selection on the same text; code spans and links stay. The editor's `clearInline()` (an addition to its API) and Ctrl+Space, MaxMark's and MarkPad's key; WebMark's Format > Clear Formatting. Not in the `/` list, which works at a caret, where Clear Formatting has nothing to do. Recorded in `README.md` (members and keys), `documents/how-the-editor-works.md`, section 11, and in the user manual, chapters 12.1, 26 and 29.

- Ctrl+Space switches the input method on some keyboards (Chinese, Japanese, Korean ones on Windows), which then keeps the key, as in MaxMark: the menu item does the same there.
- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 220 passed. Tried in Chrome (the browser pane) with real keys: Ctrl+Space on a selection with bold, italic and code; WebMark's Format menu shows the item. Not tried in Firefox, Safari or on a phone, nor with an input method.

## [DONE] Overwrite Mode (Insert)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

In MaxMark, the Insert key switches overwrite on and off: what is typed replaces the character after the caret (MaxMark's manual, "Writing"; MarkdownTools' `OptimaxTools.RichText/VirtualTextView.Overwrite.cs` and `VirtualTextView.Input.cs`; MarkPad's `MarkPad.Main.pas`). Nothing of it is in the web.

Done (Claude, 2026-12-15), as MaxMark's and MarkPad's overwrite mode (the WPF control's `Overwrite`, `OverwrittenEnd`): Insert alone turns it on and off, in the view (`overwrite`, 'overwritechange'; Ctrl+Insert and Shift+Insert left to the browser). Text typed with no selection first selects as many characters after the caret as it has, in its paragraph and short of a line break, and goes in over them, through the controller as any typing over a selection; at a paragraph's end, or before a line break, it goes in as ever, and a selection is replaced as ever. The caret is a block over the character it would replace, seen through. The editor has `overwrite` and 'overwritechange' (additions to its API); WebMark keeps one mode for all its tabs and says "Overwrite" in its status bar, as MaxMark does. Recorded in `README.md`, `documents/how-the-editor-works.md`, sections 4.7 and 11, and in the user manual, chapters 9.1, 26, 27 and 30.

- Undo takes back a character typed over at a time (each is a step that removes a character, which the history does not join to the next).
- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 221 passed. Tried in Chrome (the browser pane) with real keys: Insert, "THAT" typed over "this", Insert again; the block caret over a character and at the paragraph's end. Not tried in Firefox, Safari or on a phone, nor with an input method, nor WebMark's status bar by hand.

## [DONE] Auto-correct of Typos

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark corrects 28 common typos as you type ("teh" to "the"), in the writer's capitals, when a space, punctuation, Enter or Tab follows, with a list in Options that the user can change (MarkdownTools' `OptimaxTools.Documents/AutoCorrections.cs`; `MaxMark/Services/DocumentPage.cs`; MarkPad's `MarkPad.AutoCorrections.pas` and `MarkPad.Pages.pas`). The web has the symbols as you type (`src/markdown/symbols.js`), the same list as theirs, but no Auto-correct: an option of the editor's, with MaxMark's default, and WebMark's Options to change the list.

Done (Claude, 2026-12-15), as MaxMark's `AutoCorrections` and the WPF control's `AutoCorrect` (`src/markdown/autoCorrect.js`, MaxMark's 28 corrections and its rules of capitals; `_autoCorrection` in `src/markdown/controller.js`): a typo is put right as a character that ends a word is typed after it (white space, punctuation but an apostrophe), in the writer's capitals, in the text of a paragraph, a heading or a cell and not in code or a code span; with the character, one step, which Ctrl+Z takes back whole, as MaxMark's manual says. Enter, Shift+Enter and Tab put it right first, a step of its own. The editor's options and properties `autoCorrect` (on by default, as MaxMark's) and `autoCorrections` (the list, a page's own), additions to its API. Guessed: WebMark has no Options dialog where MaxMark changes the list, and uses the default; a page can set its own. Recorded in `README.md`, `documents/how-the-editor-works.md`, sections 2 and 11, and in the user manual, chapters 10.4 and 27.

- Text put in at once (a paste, or the browser pane's type action, which sends a whole string as one input) is not corrected: only a character typed.
- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 222 passed. Tried in Chrome (the browser pane) with real keys pressed one at a time: "teh" and Space gave "the ". Not tried in Firefox, Safari or on a phone, nor with an input method.

## [DONE] Dates by Typing `@`

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

In MaxMark, `@` opens a list of dates read from what follows it, "today", "next friday", "in 3 days", "end of month", "nov 9", "tomorrow at 5pm", and Enter writes the date chosen (MarkdownTools' `MaxMark/Services/DateSuggestions.cs` and `NaturalDates.cs`; MarkPad's `MarkPad.NaturalDates.pas` and `MarkPad.MomentFormat.pas`, its manual's dates). The web's lists (`src/suggest.js`, for `/` and `:`) are built as MaxMark's are, and could carry it.

Done (Claude, 2026-12-15), as MaxMark's `DateSuggestions` and `NaturalDates` (`src/naturalDates.js`, a port of its parser and its phrases; `_openDates`, `_showDates` and `_takeDate` in `src/MarkdownEditor.js`, beside the emoji list): an "@" typed where an address's is not opens, once a day is said after it in English, a list of the dates the words could mean, each with its date; Enter, Tab or a click puts the date in place of what was typed, one step of Undo. In either view, not in code. The option and property `dateSuggestions` (on by default), an addition to the editor's API. Recorded in `README.md`, `documents/how-the-editor-works.md`, sections 2 and 11, and in the user manual, chapters 10.6 and 27.

- Guessed: the formats are MaxMark's defaults (`yyyy-MM-dd`, `HH:mm`), fixed; MaxMark's Options choose others, which nothing here offers. MaxMark's last resort, a date as the computer's language writes it (12/25), is left out, so that nothing depends on the language (`AGENTS.md`, section 6). The list opens once something is typed after the "@" (MaxMark's opens at once, but takes nothing with Enter until then).
- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 224 passed; the readings of MaxMark's manual with a fixed date. Tried in Chrome (the browser pane) with real keys: `@next fr`, the list, Enter. Not tried in the raw view by hand, nor in Firefox, Safari or on a phone.

## [DONE] Links by Typing `[[`

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

In MaxMark, `[[` opens a list of documents and their headings, and `[[#` this document's headings; Enter writes a standard link, `[text](Name.md#slug)` (MaxMark's manual, "Links"; MarkdownTools' `OptimaxTools.Documents/LinkSuggestions.cs` and `MaxMark/Services/MarkdownLinkSuggestions.cs`; MarkPad's `MarkPad.LinkSuggestions.pas`). In the editor, `[[#` with this document's headings applies as it is; other documents only through the page: WebMark's open tabs, which would need a way for a page to give the list its documents.

Done (Claude, 2026-12-15), as MaxMark's `LinkSuggestions` where a browser allows (`_openLinks`, `_showLinks`, `_linkItems` and `_takeLink` in `src/MarkdownEditor.js`): "[[" opens a list of the documents a page names (the option `linkDocuments`, `[{ name, headings }]` or a function; WebMark gives its other open tabs), "#" lists the headings of the one named, or "[[#" this document's own (the editor's new `headings` property), "|" gives the link its own text; Enter, Tab or a click writes a standard link (`[Plan](Notes.md#plan)`), one step of Undo; the closing "]]" takes what is named in full and leaves anything else as typed. The option and property `linkSuggestions` (on by default). Recorded in `README.md`, `documents/how-the-editor-works.md`, section 11, and in the user manual, chapters 17.7 and 27.

- Not taken, as a page has no folder: MaxMark's folders (`sub/`, `../`) and its new document for a title no document has. The matching of a name is "contains", those starting so first; guessed, as MaxMark's manual says only "type some of a name".
- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 225 passed. Not tried by hand, in the editor or in WebMark; not tried in Firefox, Safari or on a phone.

## [DONE] Table of Contents (`[TOC]`)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Insert > Table of Contents puts `[TOC]` on a line of its own (typing it does the same), shown as the list of the document's headings, each a link to its heading, which cannot be typed in (MaxMark's manual, "Table of contents"; `MaxMark/MaxMarkCommands.cs`; MarkPad's `MarkPad.Commands.pas` and `MarkPad.Main.pas`). It is one of the blocks of MaxMark's `/` list, which the web's lacks; the web has no table of contents at all.

Done (Claude, 2026-12-15), as MaxMark's table of contents where it applies: `[TOC]`, `[TOC n]` or `[TOC n-m]` alone on a line at the top level is drawn as the list of the document's headings of those levels, each on a line of its own, set in by its level, in the links' color; Ctrl+click on a line goes to its heading; the list follows edits of the headings; a heading just above it, with only empty paragraphs between, is its own title and is not listed; with the caret on its line `[TOC]` shows, to edit. The projection marks the paragraph (`textBlock`, `toc`), the controller draws the list as a `before` of its first run and draws it again when the headings change (`_tocLines`, `_refreshTocs`), and the view draws it (`_tocElement`) and does not collapse its paragraph. Insert: `insertToc()` (`[TOC 2]` under a title, as MaxMark), the `/` list and WebMark's Insert > Table of Contents. Recorded in `README.md`, `documents/how-the-editor-works.md`, section 11, and in the user manual, chapters 20 and 29.

- Not taken: MaxMark's paragraph type "Table of Contents" in the type box, its stylesheet's `tableOfContents`, keys that walk the list a line at a time, Copy of its lines, and the list in an export. Guessed: the empty list says "Table of contents: no headings".
- Tests: every suite, with `?steps=150` and on the minified modules (`?minified`), 226 passed. Tried in Chrome (the browser pane): the list drawn and in the links' color, an edit of a heading followed, a Ctrl+click on a line (a mouse event made by a script; a real Ctrl+click at the line's place was not followed then, before the link took its present form, and was not tried again). Not tried in Firefox, Safari or on a phone.

## [DONE] Small Differences From MaxMark's Editing Rules

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Each was seen with the commands, against MaxMark's tests or its code; MarkPad was not checked for these. Done so far (Claude, 2026-12-15), as MaxMark's:

- Enter in the middle of an opening fence's text breaks the line at the caret (MaxMark's `NewLine`), with the task "A Fence Typed Above a Block of Code".
- Backspace at the start of the first line of code, just after the fence, moves the caret to the fence's end (`BackspaceAtStart`), with "Lines of Code, HTML and Front Matter Joined".
- Backspace at the start of a paragraph after a thematic break moves the caret to its end (`CanJoin`), with "No Join Across Quote Depths".
- Leaving a quote with Enter takes the `>` blank lines the first Enter made (MaxMark's `ExitQuote`): `> quote`, Enter twice, is `> quote`, a blank line, the caret; in the middle of a quote, the quote is split there.
- Shift+Enter on a fence breaks the line at the caret (MaxMark's `SoftBreak`, its `NewLine`), where at the end of a fence nothing closes it made the block, as Enter does.

Left: two rules of Backspace where this editor differs from MaxMark, and where its own way may be better. Each is a question of its own.

1. Backspace at the start of a quoted paragraph of more than one line.

```markdown
> one
> two
```

With the caret before "one", Backspace: this editor takes the whole paragraph out of the quote ("one two", one paragraph). MaxMark takes off only the first line's `>`: "one" leaves the quote, and "two" stays in it, a paragraph of its own. Which should the editor do?

- (a) As MaxMark: only the first line leaves the quote, and the paragraph is split in two.
- (b) As now: the whole paragraph leaves the quote, recorded as a difference from MaxMark.

Recommended: (b), since MaxMark's way splits a paragraph the user only meant to take out of the quote. Until you answer, (b), as now.

A: (b)

2. Backspace at the start of the text of a list's first item, right under a paragraph.

```markdown
text
- item
```

With the caret before "item", Backspace: this editor takes the marker off and puts a blank line before "item", which stays a paragraph of its own. MaxMark takes the marker off and nothing else, and Markdown then reads "item" as more of the paragraph above: "text item". Which should the editor do?

- (a) As MaxMark: "item" joins the paragraph above.
- (b) As now: "item" stays a paragraph of its own, recorded as a difference from MaxMark.

Recommended: (b), since MaxMark's way changes the paragraph above, which the user did not touch. Until you answer, (b), as now.

A2: (a)

Done (Claude, 2026-12-15), at the user's answers:

- 1, Backspace at the start of a quoted paragraph of several lines: (b), kept as this editor does it, the whole paragraph out of the quote; recorded as a difference from MaxMark in `documents/how-the-editor-works.md`, section 15.
- 2, Backspace at the start of a list's first item right under a paragraph: (a), as MaxMark's `TryRemoveListMarker`: the first item of a list in no item loses its marker and nothing else, and joins the paragraph above; after another item, or first in a list in an item, the blank line goes before it as before (`removeItemMarker` in `src/markdown/commands.js`).

Tests: a test of its own in `test/commands.test.js` (under a paragraph, in a quote, after a blank line, after another item, first in an item). Every suite passed (227), with `?steps=150` and `?minified`. Tried in Chrome with a real Backspace: `text`, `- ¦item` became `text`, `¦item`. Not tried in Firefox, Safari or on a phone.

## [DONE] Two Readings Where the Parser Differs From Markdig

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Markdig's reading is the reference (`implementation.md`, section 4); the web's parser follows commonmark.js, and here the two differ:

- `intro`, a blank line and `- ¦`, then Enter: MaxMark keeps `- ` as text, as Markdig reads it (its test `AnEmptyItemAfterAParagraph_IsText_AsMarkdigReadsIt`); the web reads an empty item, as commonmark.js does. Checked (Claude, 2026-12-15): the CommonMark specification reads it as an empty list item ("A list may start or end with an empty list item", its example of `*` alone, and `-` alone between two items). The specification is the authority there (`implementation.md`, section 4), and the web keeps its reading; recorded as a difference from MaxMark and MarkPad in `documents/how-the-editor-works.md`, section 15.
- A bare address: the question below.

A web address written without angle brackets, as in this line:

```markdown
See http://example.com for more.
```

is plain text in this editor, as CommonMark reads it. MaxMark and MarkPad read it as a link, as GitHub does (GitHub's "autolinks" extension, which Markdig has): it is drawn as a link, Ctrl+click follows it, and a format put on part of it goes round all of it. The extensions this editor takes (`implementation.md`, section 4) do not include it. Should the editor read bare addresses as links?

- (a) Yes, in every document, as MaxMark does: `http://`, `https://` and `www.` addresses, and e-mail addresses, are links.
- (b) Only in a document written as GitHub's (`markdown: gfm` in its front matter), as GitHub reads them; elsewhere text, as now.
- (c) No: they stay text everywhere, recorded as a difference from MaxMark.

Recommended: (a), since MaxMark and MarkPad do, and documents written in them would read the same here. Until you answer, (c), as now.

A: (a)

Done (Claude, 2026-12-15), at the user's answer (a): an address written out is a link, as Markdig's autolinks extension reads it, in MaxMark's flavor and GitHub's; not in CommonMark's, which takes no extension, as MaxMark's `MarkdigMapper` builds its pipelines (`parseBareAutolink`, `bareContext`, `barePrefix`, `bareEnd`, `validDomain` and `bareStart` in `src/markdown/inlines.js`, ported from MarkPad's `MatchBareAutolink`, its port of Markdig's `AutoLinkParser`). It is an `autolink` node, `bare`, its content all of it; the projection, the formatting (an address kept whole), `linkAt` and Ctrl+click take it as they take `<...>`.

The question said e-mail addresses alone would be links too: Markdig's extension reads only those written with `mailto:`, and `team@example.com` stays text, as in MaxMark and MarkPad.

The other reading, `intro`, a blank line, `- `, stays an empty item, as the CommonMark specification reads it (recorded in `documents/how-the-editor-works.md`, section 15).

Tests: in `test/parser.test.js` (the schemes, `www.`, the punctuation and emphasis at its end, parentheses, the cases of none, GitHub's flavor and CommonMark's), and MaxMark's formatting case `a htt«p://au»to.com b` in `test/commands.test.js`, left out until now. Every suite passed (228), with `?steps=150` and `?minified`. A first version searched the whole rest of a paragraph after each run of text, and the emphasis timing test took 15 s; it searches the run alone now. Seen in Chrome: `http://example.com`, `www.example.org` and `mailto:a@b.cd` in a paragraph drawn as links, with their addresses. Not tried in Firefox, Safari or on a phone.

## [DONE] Front Matter Hidden, Made and Edited

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark keeps front matter and does not show it (MaxMark's manual, "Front matter"; MarkPad has the same items):

- View > YAML Front Matter shows it at the top of the document, to edit as text.
- File > Properties shows it in a box of its own; what is left there is the document's front matter, and emptied, the document has none.
- Paragraph > Front Matter adds front matter to a document that has none, and goes to it.

The web shows front matter always, in a code font, and has no command to make it; WebMark's Properties shows the document's details and its flavor, but no front matter box. No decision of the user's on showing it is recorded: the editor's default would be MaxMark's (hidden), as an option, which changes what pages that embed the editor show. Ask before changing the default.

Front matter, the lines of YAML between `---` at the top of a document, is shown in this editor, always, in a code font. MaxMark and MarkPad hide it, and show it only with View > YAML Front Matter; they edit it in File > Properties, and Paragraph > Front Matter adds it to a document that has none. Hiding it by default would change what every page that embeds the editor shows. Which should the editor do?

- (a) As MaxMark: hidden by default, with an option to show it; WebMark gets View > YAML Front Matter, a front matter box in its Properties, and Paragraph > Front Matter.
- (b) Shown by default in the editor, as now, with an option to hide it; WebMark hides it, as MaxMark does, with View > YAML Front Matter to show it, and gets the Properties box and Paragraph > Front Matter.
- (c) Shown always, as now; only Paragraph > Front Matter and WebMark's Properties box added.

Recommended: (b), since a page that embeds the editor keeps what it shows, and WebMark, which follows MaxMark, behaves as MaxMark does. Until you answer, the editor shows front matter, as now.

A: (a)

Done (Claude, 2026-12-15), at the user's answer (a), as MaxMark's:

- The view folds away paragraphs whose style hides them (`foldHiddenParagraphs`, the WPF control's `FoldHiddenParagraphs`): no room, the caret keys step over them, and a caret put there goes on to the next paragraph that shows (`_skipHidden`, `_leaveFolded`). The controller takes the source selection with the view (`_showSelection`), so that typing never goes into hidden front matter.
- The style provider hides front matter (`hideFrontMatter`) while the editor's new `showFrontMatter` is off, its default (option, property, and the element's `front-matter` attribute). The raw view shows it always.
- New editor members: `hasFrontMatter`, `frontMatter` (its YAML; set, the document's, one step of Undo), `editFrontMatter()` (MaxMark's Paragraph > Front Matter). New in `parser.js` and exported: `frontMatterOf`, `frontMatterEdit` (MaxMark's `FrontMatterSource`), `flavorIn`; `flavorEdit` is written on them.
- WebMark: View > YAML Front Matter (remembered, for every tab; off in a document with none), Paragraph > Front Matter, the front matter box in File > Properties (Written in rewrites its `markdown:` line, and a line typed there chooses it; emptied, none), and Find leaving hidden front matter out.

This changes what every page that embeds the editor shows: front matter is hidden unless the page asks for it (recorded in `documents/how-the-editor-works.md`, section 11, and the manual, chapter 20). Also in this change: the extension lists in `implementation.md`, section 4, and the manual's Markdown reference name the addresses written out as links of the task before.

Tests: `test/parser.test.js` (MaxMark's `FrontMatterSourceTests` cases, `flavorIn`) and `test/editor.test.js` (hidden by default, the caret and the keys stepping over it, shown and hidden again, Paragraph > Front Matter, a page's front matter, the option). Every suite passed (230), with `?steps=150` and `?minified`. Tried in Chrome: the tour in WebMark opens with its front matter hidden; View > YAML Front Matter shows it and hides it; Properties' box with a flavor chosen and a line typed, OK, Ctrl+Z; Paragraph > Front Matter in a new document, the title typed; Find not finding the hidden title; Ctrl+Home, Up and Backspace at the text's start in the editor demo. The fold scan costs 0.13 ms an edit in 10,000 paragraphs. Not tried in Firefox, Safari or on a phone.

## [DONE] Table Column Widths

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark gives a table's columns widths in proportion to the dashes of the delimiter row (`|---|-----|-|`), and dragging the line between two columns writes them (MaxMark's manual, "Tables"; MarkPad has the same). The web's table is an HTML `<table>` laid out by the browser (`src/view/VirtualTextView.js`), which reads nothing of the delimiter row.

Done (Claude, 2026-12-15), as MaxMark's:

- A table spans the text, its columns sharing it as the cells of its delimiter row are long, colons and all (MaxMark's `Proportions`): the parser keeps the lengths (`delimiterWidths`), the projection gives the table object its `proportions` (also in the paragraphs' key), and the view draws them with a `<colgroup>` and a fixed layout. Until now the browser laid the table out at its content's width: this changes how every table looks.
- The line between two columns can be dragged (the view's `columnResizing`, which the editor turns on): a double arrow over it, a blue line that follows the pointer and snaps magenta at 1:1 to 4:1, Escape dropping it; let go, the view raises `tablecolumnsresize`, and the controller writes the delimiter row again (`resizeColumns` and `reducedLengths` in `src/markdown/blocks.js`, MaxMark's `ResizeColumns` and `ReducedLengths`), one step of Undo, the scroll position kept.
- Unlike MaxMark's, a delimiter row with no pipe before its first cell is resized too: the cells are found by their places in the parse, not by the pipes.

Tests: MaxMark's `ResizeColumns_GivesEachCellItsShare` cases in `test/commands.test.js`, with a row in a quote and the caret after it; the columns drawn and a `tablecolumnsresize` written, and undone, in `test/editor.test.js`. Every suite passed (232), with `?steps=150` and `?minified`. Tried in Chrome with a real mouse: the double arrow over the line, a drag writing `|-------|---|-----|`, the columns following, Ctrl+Z. The magenta snap was not seen in a screenshot (a drag cannot be paused there), only worked out as MaxMark's is. Not tried in Firefox, Safari or on a phone, nor by touch.

## [DONE] The Raw View's Marks Colored

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's raw Markdown view colors the syntax, by its stylesheet (MaxMark's manual, "WYSIWYG and raw Markdown"; MarkPad has the same). The web's raw view shows the source with nothing hidden or styled (`documents/how-the-editor-works.md`, sections 9 and 10). `handoff.md`, next steps, names it too.

Done (Claude, 2026-12-15), as MaxMark's: MaxMark's raw view draws each line in the look of the kind of block it begins (its `RawView.Kinds`, `RawView.StyleOf` and `RawModeService.Restyle`), which its raw stylesheet sets; its built-in dark raw look makes the headings bold (Heading 1 in Arial at 24 of 15, Heading 2 at 18), a block of code #BBABFF, its fences #FFAF00 and front matter #F47C00, and its light one sets nothing, so that every line looks the same there. The same here:

- Each raw paragraph's style ID is its kind (`rawKinds`, `rawStyleOf` in `src/markdown/rawView.js`), read on entering the view and again 150 ms after the text last changes (`restyle`: MaxMark reads it at once; here a burst of typing reads the document once), set with no step of Undo and no change of the editor's `version`.
- The raw look (`RawStyleProvider`) gives each line its kind's classes with `raw-` (`mde-content-raw-h1`, `mde-content-raw-code-block`...), and the stylesheet the dark theme's looks above; a page restyles them.

The task's text said the raw view colors the syntax: what MaxMark colors is each line by its kind, not the marks inside a line (its `RawView` says "nothing is styled"), and that is what was ported.

Tests: `test/raw.test.js` (each line's kind, the classes, code's color in the dark theme, a line's look following what is typed with no step of Undo and no change of `version`, back with Undo). Every suite passed (233), with `?steps=150` and `?minified`. Seen in WebMark's dark theme: the tour's front matter orange, its headings bold and larger. Not tried in Firefox, Safari or on a phone.

## [DONE] Focus Mode (Ctrl+Shift+D)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's View > Focus Mode, Ctrl+Shift+D, makes the paragraph being written stand out and fades the rest (MaxMark's manual, "Zoom, width and the window"; `MaxMark/MaxMarkCommands.cs`; MarkPad's `MarkPad.Commands.pas`). The web has none. Chrome's Ctrl+Shift+D (bookmark all tabs) is not one it keeps from a page.

Done (Claude, 2026-12-15), as MaxMark's (the WPF control's `FocusMode`): the view's `focusMode` fades every paragraph but the caret's, or those the selection touches, to 0.3 (`vtv-faded`), a table's row as its cells all are, applied as the overlay is drawn, so that a caret moved lays nothing out again. The editor's `focusMode` (option and property, off by default); WebMark's View > Focus Mode on MaxMark's Ctrl+Shift+D, remembered (Chrome lets a page take that key, its Bookmark All Tabs).

Tests: `test/editor.test.js` (off by default, the caret's paragraph, a selection's, a table's row, off again). Every suite passed (234), with `?steps=150` and `?minified`. Tried in WebMark with the real keys: Ctrl+Shift+D faded all but the caret's paragraph, and again took it away. Not tried in Firefox, Safari or on a phone.

## [DONE] Obsidian's Embedded Notes (`![[Note]]`)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark shows a note embedded alone on its line, `![[Notes]]`, as the note's text in a box under its name; `![[Notes#Plan]]` shows the part under that heading, and `![[Notes#^summary]]` the paragraph that ends with `^summary` (MaxMark's manual, "Links", Obsidian's embedded notes; MarkPad has the same). The web reads Obsidian's links and pictures (`src/markdown/wikiLinks.js`), but not an embedded note. In a browser only through the page, which knows the other documents: WebMark's open tabs.

Done (Claude, 2026-12-15), as MaxMark's: `![[Notes]]`, `![[Notes#Plan]]` and `![[Notes#^summary]]` alone on their line, at the top level, in MaxMark's flavor, show the note's text, the heading's part or the block in a box under the note's name, which Ctrl+click follows; front matter and comments left out, the first 50 paragraphs and how many more. A page gives the notes by name (`readNote`, a new option and property; `refreshEmbeds()` draws them again); WebMark gives its other open tabs, and draws a tab's embeds again as it comes to the front. With no such note, the box is its name alone.

Differences from MaxMark, for what a page cannot do or where the view draws the box as a picture of the note: the caret does not go through the box's lines and Copy does not copy them; a note embedded in the note shows as its `![[...]]` (MaxMark's four deep); printing and the exports are other tasks. In passing: the table of contents' list stayed drawn only while the caret was off its line; both now go through one place (`_viewRuns`), and stay.

Tests: `test/editor.test.js` (a heading's part, all of a note, a block, a note not given, the cases that are no embed, drawn again after the note changed, Ctrl+click relayed with the note and the heading). Every suite passed (235), with `?steps=150` and `?minified`. Tried in WebMark: `![[tour#Text]]` typed in a new tab showed the tour's Text part in a box; Ctrl+click on its name went to the tour's tab, at the heading. Not tried in Firefox, Safari or on a phone.

## [DONE] Vim Keys, Part 1: Modes and Motions

From "Vim Keys" (Claude, 2026-12-15). Vim's keys on and off (WebMark's Tools > Vim Keys, remembered), Normal and Insert modes (i, a, I, A, o, O, Escape and Ctrl+[), the block caret, the mode in the status bar, and the motions with their counts: h j k l and the arrows, w W b B e E, 0 ^ $ g_, gg G and a number, { }, f t F T ; ,, %, H M L, + - _ and Enter, Ctrl+F Ctrl+D Ctrl+B Ctrl+U, zz zt zb. A line is a line on the screen, as MaxMark's Options have it at first.

Done (Claude, 2026-12-15), as MaxMark's (its `VirtualTextView.Vim.cs`): `src/view/vim.js`, a module of its own that the view gives its keys (after the page's and the keymap's) and the text typed (in Normal mode, commands, not typed). The view's `vimKeys`, `vimMode`, `vimStatus` and `vimstatuschange`, and the editor's the same (option and properties); WebMark's new Tools menu has Vim Keys, for every tab, remembered, its mode in the status bar (the menu's key is L, as T and O are Table's and Format's).

Normal mode: the motions with a count (h j k l, the arrows, Space, Backspace, w W b B e E, 0 ^ $ g_, gg G and a number, { }, f t F T ; ,, %, H M L, + - _ and Enter, Ctrl+F Ctrl+D Ctrl+B Ctrl+U where the page has not taken them, zz zt zb), a command not yet whole shown, one that is no command named; i a I A o O to Insert mode, Escape and Ctrl+[ back. The caret is a block in Normal mode. A line is a line on the screen, as MaxMark's Options have it at first (WebMark has no Options to change it); o and O open a paragraph after or before the line of the text. The keys of Parts 2 to 4 are named in the status as no command yet.

Tests: `test/editor.test.js` (the motions and their counts, the status, A o O I and Escape, a key typed as text, off). Every suite passed (236), with `?steps=150` and `?minified`. Tried in WebMark with real keys: Tools > Vim Keys, gg, j, w w, i, typing, Escape, the status bar's "-- NORMAL --". Not tried in Firefox, Safari or on a phone, nor with an input method.

## [DONE] Vim Keys, Part 2: Operators and Changes

From "Vim Keys" (Claude, 2026-12-15). d, c and y with a motion or a text object (iw aw ip ap, i" a", i( a( and the like) and a count either side, dd cc yy, D C Y s S x X r ~, p P (the clipboard the one register, whole lines below or above), J, u and Ctrl+R (the document's own Undo and Redo), . (the last change again), and R (Replace mode).

Done (Claude, 2026-12-15), as MaxMark's (`VimOperator`, `VimOperateOnSelection`, `VimObject`, `VimPaste`, `VimJoin`, `VimRepeatChange` in its `VirtualTextView.Vim.cs`), in `src/view/vim.js`: d, c and y with a motion or a text object (iw aw iW aW, ip ap, the quotes, the brackets) and a count either side; dd cc yy and D C Y s S x X; r and ~; p and P; J; u and Ctrl+R (the view's undo and redo); .; R (Replace mode, the view's overwrite mode until Escape).

The clipboard is the one register, as MaxMark's: what is yanked or deleted goes onto it as the text reads (its Markdown kept as the page's last copy, which a paste of the same text takes back), and p pastes what it has. A browser may ask once before a page reads the clipboard; where it cannot, p pastes what Vim yanked or deleted last, in any tab of the page (a difference forced by the browser, in `documents/user-manual.md`, chapter 26). The paste is done once the clipboard has been read, a moment after the key.

Tests: `test/editor.test.js` (MaxMark's commands on a line of words, the text objects, cw and cc with typing, dd 2dd dj, yy p P, yw P, J, x . u Ctrl+R, R, an insertion again by .), with a clipboard of the test's own. Every suite passed (237), with `?steps=150` and `?minified`. Tried in WebMark with real keys: dd (a line on the screen), u, yy j p. Not tried in Firefox, Safari or on a phone.

## [DONE] Vim Keys, Part 3: Characters and Lines Selected

From "Vim Keys" (Claude, 2026-12-15). v and V (characters and whole lines), the motions moving the selection's end (in V, the cursor, the lines selected whole), o for the other end, the operators, p, J and the text objects on what is selected, Escape back to Normal mode.

Done (Claude, 2026-12-15), as MaxMark's (its `VimToNormal`, `VimMoveInVisual`, `VimAfterVisualMove`, `VimVisualRange` and the Visual cases of `VimRun` and `VimSimple`), in `src/view/vim.js`: v selects the character at the caret and the motions move the selection's end; V selects whole lines (on the screen) from where it was pressed to a cursor the motions move; one from the other the same stretch the other way, the same again back to Normal mode. On what is selected (and on a selection the mouse made in Normal mode): d x X D, y Y, c s S C (V's and D X S C Y's whole lines), o the other end, p and P what the clipboard has in its place, J the lines joined, a text object selected (ip and ap going to V). Escape leaves it, the caret on the last character selected, or on V's cursor; the arrows, Home and End move as the motions do.

The task's first form held the block (Ctrl+V) too: the block needs a selection the view does not draw yet, and was made a part of its own, "Vim Keys, Part 4: Blocks", search and the ":" line becoming Part 5 (`documents/how-the-editor-works.md`, section 15, "Vim keys, in parts").

Tests: `test/editor.test.js` (v and its status, w, o, d; viw y; Escape; V d, Vjd; viw p; VjJ; vw c). Every suite passed (238), with `?steps=150` and `?minified`. Tried in WebMark with real keys: V, j, d (two lines on the screen), u. Not tried in Firefox, Safari or on a phone.

## [DONE] Vim Keys, Part 4: Blocks

From "Vim Keys" (Claude, 2026-12-15). Ctrl+V or Ctrl+Q, a block: the same columns of several lines, drawn by the view; d y c, I and A typed on every line, r ~ u U, o and O for the other corners, $ to the lines' ends (MaxMark's `VirtualTextView.VimBlock.cs`).

Done (Claude, 2026-12-15), as MaxMark's (its `VirtualTextView.VimBlock.cs`), in `src/view/vim.js`: Ctrl+V, or Ctrl+Q where the page's Ctrl+V pastes, selects a block, the same columns of several lines of the text, which the view draws in the selection's color (`blockRanges`, in its overlay); the motions move its cursor (j and k by the lines, the column kept; $ to the lines' ends); d x y c s (D C to the ends, X Y S whole lines) take its part of each line, yanked as a block; c, I and A type at the column of the first line, and Escape types the same in the others (a line too short for A filled out with spaces); r ~ u U change its characters; o and O go to its other corners.

Differences from MaxMark: a block yanked is pasted as its lines, not as a block; a block's change is one step of Undo for each line (MaxMark groups them). Not tried with real keys in WebMark (only by the tests), nor in Firefox, Safari or on a phone.

Tests: `test/editor.test.js` (the block drawn and its status; d, y, I, $A, r, U, c). Every suite passed (239), with `?steps=150` and `?minified`.

## [DONE] Vim Keys, Part 5: Search and the Command Line

From "Vim Keys" (Claude, 2026-12-15). / and ? with n N, * and # (WebMark's Find), the ":" line (:w :q :wq :x :wa :qa :e :tabnew :tabn :tabp :noh :help, a number, :q! asking about unsaved changes), :s with Vim's patterns and its flags and ranges (MaxMark's `VimSubstitute.cs`), ZZ ZQ gt gT.

Done (Claude, 2026-12-15), as MaxMark's (its `VimShared`, `VimRunLine`, `VirtualTextView.VimSubstitute.cs` and `VimPattern.cs`), in `src/view/vim.js` and a new module, `src/view/vimPattern.js`: `/`, `?` and `:` open a line in the status (Enter does it, Backspace takes a key back, Escape leaves it), and `:` with something selected starts as `:'<,'>`. A range alone goes to its line (a number, `$`, `.`, `+` and `-`, `'<` `'>`). `:s` (and `:substitute`, `:&`, `:&&`) reads its delimiter, its pattern (Vim's, written as JavaScript reads it; empty, the last looked for, which `*` and `#` make the word whole), its replacement, its flags (`g` `i` `I` `n` `e`; `c` refused) and a count, and its range (`%`, numbers, `.`, `$`, `'<,'>`, `+` and `-`). What a page does comes as three new events, additions to the public API, which the editor relays and a page that does it prevents: `vimsearch`, `vimcommand` and `vimsubstitute`. WebMark answers them as MaxMark's window does: its Find for `/` `?` `n` `N` `*` `#` (the match selected, the find bar up or not); its own commands for `:w` `:wa` `:q` `:q!` (asking about unsaved changes) `:wq` `:x` `:qa` `:wqa` `:e` `:tabnew` `:tabn` `:tabp` `:noh` `:help`, and for `ZZ` `ZQ` `gt` `gT`, done once the key is done with, as MarkPad's; and `:s` in the text as it is shown, as Replace All replaces, one step of Undo (`lineMatches`, in `demo/webmark/text.js`).

Differences from MaxMark: `:qa` closes every tab, as a page cannot close the browser's window. Where a page does not search, the status says "No search here" (MaxMark's window always searches). `\<` and `\>` take the letters of any script, as MaxMark's .NET does, but `\w` and `\d` are JavaScript's, ASCII as Vim's own, where .NET's take any script. As in MaxMark and MarkPad, `*` and `#` ask for the whole word but WebMark's Find looks for it as text, as their windows do: kept so. On the way I put right the documentation comments of `vimKeys`, `vimMode` and `vimStatus`, which still said the operators and the Visual modes were to come, and named only two modes.

Tried in WebMark with real keys: `/whole` and Enter (the match selected, the find bar not opened), `:s/whole \(\w\+\)/entire \1 (\0)/` and `u`, `:%s/the/X/gn` ("45 matches on 21 lines"), `:noh`, `:tabnew`, `gT`, `gt`, `:q`, `:6`, `:s/^/X /` and `u`. Not tried with real keys: `:w`, `:x`, `:wa`, `:qa` and `:e`, which call WebMark's Save, Close Tab and Open as their menu items do, and `:help`; nor in Firefox, Safari or on a phone.

Tests: `test/editor.test.js` (the line, the ranges gone to, the page's commands and searches, `:s` with its ranges, flags, messages and delimiters; Vim's patterns and replacements, MaxMark's cases), `test/webmark.test.js` (`lineMatches`). Every suite passed (242), with `?steps=150` and `?minified`.

## [DONE] Vim Keys

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Tools > Vim Keys gives normal, insert and visual modes, with motions, operators, blocks and `:s` substitutions (MaxMark's manual, "Vim keys"; MarkdownTools' `OptimaxTools.RichText/VirtualTextView.Vim.cs`, `VimBlock.cs`, `VimSubstitute.cs`; MarkPad's `MarkPad.Commands.pas`). Nothing of it is in the web, nor in its documents. Ctrl+W and Ctrl+T are the browser's, and a page cannot take them. A large task: split it into parts when it is taken up.

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "Vim keys, in parts", defines them.

Waiting (Claude, 2026-12-15) for its parts: "Vim Keys, Part 1: Modes and Motions" to "Vim Keys, Part 5: Search and the Command Line" (Part 3 of the four first defined split in two, its blocks Part 4, 2026-12-15).

Done (Claude, 2026-12-15): its five parts have landed, the last "Vim Keys, Part 5: Search and the Command Line", and `documents/how-the-editor-works.md`, section 15, "Vim keys, in parts", marks each done.

## [DONE] The `/` List With Every Command

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's `/` list holds the blocks, and in Pro every command of the main menu by name, `/bold` (MarkdownTools' `MaxMark/Services/CommandSuggestions.cs`). The web's `/` list is the editor's own (`SLASH_COMMANDS`): a page cannot add to it, so WebMark's Find, Save and Go To are not offered. It needs an addition to the public API, for a page to give the list its commands.

Done (Claude, 2026-12-15), as MaxMark's (its `CommandSuggestions`, which its window gives every command of its menus): a new option and property of the editor, `pageCommands`, an addition to the public API: the page's commands, `[{ label, detail, also, run(editor), enabled() }]` or a function giving them as "/" is typed. With them the "/" list holds the blocks first (Heading 1 to 6, Paragraph, the lists, Quote, Code Block, Horizontal Line, Table of Contents, Table, Picture) and then the page's commands in their order, in place of the editor's other commands, as MaxMark's is its blocks and then its menus; one of a block's name, or whose `enabled()` says false, is left out. Taken, the "/" and what followed it are taken out, the keyboard put back in the text, and the command run, so that one that moves the keyboard (Find) keeps it where it puts it. WebMark gives every command of its menus, by its name, with the menu it is in and its key beside it, but the special characters (as MaxMark leaves its own lists of things out) and the items that are the editor's blocks under WebMark's own names (as MaxMark lists each command once).

Guessed: a page that gives its commands gives all it wants listed after the blocks (the editor's Bold, Italic and the rest are WebMark's Format menu's there); without `pageCommands`, the list is the editor's own, as before. The commands' names are the menus' (WebMark's "Zoom in", "Inline code"). On the way I wrapped nine lines of my own from "Vim Keys, Part 5" (b06db37) that ran past 125 characters, and took out a constant in `vimPattern.js` for two of them; nothing else changed there.

Tried in WebMark with real keys: "/" then "sa" (Save, Save As, Save All, each with "File" and its key), "/" then "fin" and Enter (the "/fin" taken out, the find bar open, the keyboard in its box). Not tried in Firefox, Safari or on a phone.

Tests: `test/editor.test.js` (the blocks first, then the page's, not the editor's others, a block once; found by other words, with its detail; one not enabled not listed; Enter: the "/" out, the keyboard back in the text, the command run; none given, the editor's own). Every suite passed (243), with `?steps=150` and `?minified`.

## [DONE] Keyboard Shortcuts the User Can Change

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Tools > Keyboard Shortcuts assigns a command's key, resets it, saves and loads a set (MaxMark's manual, "Keyboard shortcuts"; MarkPad's `MarkPad.ShortcutService.pas`). WebMark's Help > Keyboard Shortcuts only lists the keys. In a browser it can be kept in `localStorage`; the view's `keymap` could carry it.

Done (Claude, 2026-12-15), as MaxMark's (its OptimaxTools.Keyboard: `ShortcutKey`, `ShortcutAssignments` and `KeyboardShortcutsDialog`), in WebMark: **Tools > Keyboard Shortcuts...** lists every command of the menus with its keys; a command selected, keys pressed in the box (which says what command has them now) and Assign gives them to it, taking them from the one that had them; Remove, Reset, Reset All to Defaults; Save As... and Load... a file of every command's keys, in MaxMark's format (`{ "keyboardShortcuts": 1, "commands": { ... } }`, WebMark's commands known by their menu paths); Changed only, and a changed command's keys in bold with its own under Default. OK keeps what was changed in the browser (the `keys` setting: only what differs from the defaults), and the menus and the toolbar's tooltips show the keys as they are now; Help > Keyboard Shortcuts lists them. The model is a new module, `demo/webmark/shortcuts.js`, a port of MaxMark's `ShortcutKey` and `ShortcutAssignments` with no page in it. The page's key handler now runs whatever command has a key; a key the editor answers itself (Ctrl+B) is left to it while it is still its own command's, and a key that was a command's and is no one's now does nothing.

Differences from MaxMark: Ctrl and Alt with a character cannot be a shortcut (AltGr's, as this project's keys never are), where MaxMark's Ctrl+Alt+Shift+X can; the browser's own keys (Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab) never reach the page, so none of them can be pressed in the box. Guessed: a command's id is its menu path ("Format > Bold"), so a file of MaxMark's, whose ids are its commands' names, gives WebMark nothing; the Insert menu's special characters are commands too (the em dash has Ctrl+M), the context menu's items are not (they are the main menus' again). The editor's own `keymap` is left as it is: the keys are WebMark's to give, as MaxMark's window gives its own.

Tried in WebMark with real keys: the dialog opened from Tools; F9 pressed in the box ("Now: no command") and assigned to Format > Bold; Ctrl+I pressed ("Now: Format > Italic") and assigned to it, taken from Italic; Changed only (the two, in bold, with their own keys); OK; Ctrl+I and F9 then toggled bold on a word; the Format menu showed "Ctrl+B, F9, Ctrl+I". With the keys as they were: Ctrl+B (the editor's) and F8 (WebMark's) as ever, and every toolbar tooltip as before. Not tried: Save As... and Load..., which open the browser's own file dialogs; Firefox, Safari, a phone, a Mac.

Tests: `test/webmark.test.js` (keys written and read back, which can be shortcuts, a key event's; each command's keys, Assign, Remove, Reset, Reset All, what is kept, a copy, a file of them: MaxMark's cases). Every suite passed (245), and with `?minified`; the long random test was not needed (nothing of the editor changed).

## [DONE] Go Back and Go Forward (Alt+Left, Alt+Right)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Go Back and Go Forward return to where a link, a heading of the Outline or Go To was followed from, across documents (MaxMark's manual, "Links"; `MaxMark/MaxMarkCommands.cs`; MarkPad's `MarkPad.Commands.pas`). WebMark keeps no such history. Alt+Left and Alt+Right are the browser's Back and Forward, which a page with the focus can take.

Done (Claude, 2026-12-15), as MaxMark's (its `NavigationHistory`, `LinkService.Followed`, `Here` and `GoTo`, and its window's `GoBack`, `GoForward` and `Return`): WebMark's **Edit > Go Back** (Alt+Left) and **Go Forward** (Alt+Right), and the toolbar's two arrows after Undo and Redo, as MaxMark's. One history for the window (`NavigationHistory`, in `demo/webmark/text.js`), each step a tab and where the user was in it. A step is made by a link followed to a place of the document, by an Obsidian link to another note's tab, and by a choice of the quick switcher (another tab, a heading, a new document), as MaxMark makes them; Go Back to a tab that was closed opens its file again where it had one, and says so where it had none. Off in the raw view, as MaxMark's.

For it the editor gained (additions to the public API): `place` (the selection and the scroll) and `goToPlace(place)`, and the event `linkfollowed`, with where the user was, after a link was followed to a place of the document. And a gap the audit had not listed: a standard link to a heading of the document, `[the table](#a-table)`, was followed nowhere (the user manual listed it as a limit); it now goes to the heading, at the top of the view, as MaxMark's `GoToHeading` does, after `linkclick` (a page can still take it). A footnote's note and an Obsidian link of the document now put their place at the top of the view too, as MaxMark's `GoToPlace` does (they were only scrolled into view). `linkPreview.js` gained `headingOfLink`, which the preview and the following share.

Differences: the task's text named Go To and the Outline among the steps; MaxMark makes none for them, and neither does WebMark. Alt+Left and Alt+Right are the browser's Back and Forward: WebMark's keys take them first, so they never leave the page now. On a Mac, Option+Left (a word left) is now Go Back in WebMark; not tried on a Mac (the keys can be changed in Tools > Keyboard Shortcuts). The shortcuts' names are now MaxMark's ("Alt+Left", "Ctrl+Esc"), so that the menu says Go Back's key as MaxMark's does: a change to `shortcuts.js` of "Keyboard Shortcuts the User Can Change" (5d68178).

Tried in WebMark with real keys: Alt+Left after the tour's `#a-table` link was followed (the link's click sent as the view sends it, as the hidden browser pane drew no text that far down), the selection as it was, the page not left; Alt+Right to the heading again; a new tab, the quick switcher to the tour, Alt+Left to the new tab; that tab closed, Alt+Left: "The document you came from is closed, and it had no file to open again." Not tried: going back to a closed tab with a file (the browser's file dialogs); Firefox, Safari, a phone, a Mac.

Tests: `test/editor.test.js` (`#plan` and `#plan-1` followed, scrolled to, `linkfollowed` with where it was; none for a heading the document has not; a note, an Obsidian link; a page that takes the link; `place` and `goToPlace`), `test/webmark.test.js` (`NavigationHistory`; the shortcuts' names). Every suite passed (247), and with `?minified`; the long random test was not needed (nothing of the parser, projection, commands or controller changed).

## [DONE] Generate Internal Link

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Generate Internal Link, on the text's right-click menu and the Outline's, copies a link to the heading of the part the caret is in, with the selected text, or else the heading's, as its text (MaxMark's manual, "Links"; MarkPad has the same item). WebMark has no such command; the editor has the headings' slugs it follows.

Done (Claude, 2026-12-15), as MaxMark's (its `LinkService.CopyLinkToCaret` and `CopyLinkToHeading`, `HeadingSlug.MarkdownLink` and the status bar's "Link copied"): the editor's `internalLink(paragraph)` (an addition to the public API) gives a Markdown link to the heading of the part the caret is in, the heading it is on or the last one before it, its text the selected text as it reads (in one paragraph) or else the heading's, its brackets escaped, its address the heading's slug as GitHub counts it (a second of a name "-1"); given a heading's paragraph of the view, a link to that heading; null in the raw view, before the first heading, or for a heading with no letters or digits. WebMark puts it on the clipboard from its right-click menu of the text (**Generate Internal Link**) and from the Outline's right-click menu (new, with that one item) for the heading right-clicked, and its status bar says "Link copied", the link its tooltip, until the caret moves or the document changes (a new state span of the status bar, as MaxMark's); where there is no heading, a message says why.

Differences: MaxMark tells the two failures apart (no heading before the caret; a heading of no letters); WebMark's text menu says both in one message, as the editor gives a link or none.

Tried in WebMark: the text's right-click menu, Generate Internal Link: the hidden browser pane refused the clipboard, and WebMark said so (as it does for Edit > Copy there); with the clipboard stood in for in the page, the Outline's right-click menu on "Quotes and callouts" copied `[Quotes and callouts](#quotes-and-callouts)` and the status bar said "Link copied", which a step of the caret took away. Not tried with a clipboard the browser lets the page write, nor in Firefox, Safari or on a phone.

Tests: `test/editor.test.js` (the caret's part, the selection's text, the second of a name, none before the first heading or for a heading of no letters, a heading given, not in the raw view). Every suite passed (248), and with `?minified`.

## [DONE] Copy Picture

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Copy Picture, on a picture's menu, puts the picture itself on the clipboard (MaxMark's manual, "Pictures"; MarkPad has the same item). WebMark has none. A page can write a PNG to the clipboard (`navigator.clipboard.write`, Chrome); other formats and other browsers to check.

Done (Claude, 2026-12-15), as MaxMark's (its `InsertService.CopyPicture` and its picture's right-click menu, `ShowPictureMenu`): in WebMark, a right click on a picture chooses it (its handles) and selects it, and the menu is the picture's, as MaxMark's: Cut, Copy and **Copy Picture**, which puts the picture itself on the clipboard as PNG (an SVG drawn at twice its size, as MaxMark's), and the status bar says "Picture copied". A picture of another site that does not let a page read it cannot be copied, and is said so; where the browser does not let the page write the clipboard, that is said too.

Differences from MaxMark: MaxMark puts a bitmap on the clipboard beside the PNG; a page can give only PNG. Rename, Relink and Delete Picture, the other items of MaxMark's picture menu, are of a picture's file, which a page has not: left out. Copy Picture is MaxMark Pro's; WebMark has no editions.

Tried in WebMark: a right click on the tour's picture (`logo.svg`) showed Cut, Copy and Copy Picture with the picture chosen; Copy Picture, the clipboard stood in for in the page (the hidden browser pane refuses the clipboard), gave a 640 by 144 PNG for the 320 by 72 SVG, and the status bar said "Picture copied". Not tried: pasting it into another program; a picture of another site; Firefox, Safari, a phone.

No automated test: it is the page's drawing on a canvas and its clipboard, which the suites cannot exercise without automating the browser's UI. Every suite passed (248) on the minified modules; nothing of the editor changed.

## [DONE] A Link to Another Document Opens It in WebMark

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

In MaxMark, following a standard link to another Markdown file, `[x](notes.md)` or `[x](notes.md#plan)`, opens it in a tab of its own (MaxMark's manual, "Links"; MarkPad has the same). WebMark handles only Obsidian's `[[Notes]]` (`linkclick` with `detail.wiki`, `demo/webmark/app.js`); a standard link is opened by the editor with `window.open` (`src/MarkdownEditor.js`), in a browser tab. WebMark could go to the open tab of that name, as it does for `[[Notes]]`.

Done (Claude, 2026-12-15), as MaxMark's (its `LinkService.Follow` and `OpenDocument`, which open another Markdown file in a tab of its own and go to its heading): a standard link to another Markdown file, `[x](notes.md)` or `[x](notes.md#plan)` (WebMark's `markdownFileOf`: a relative address of a `.md`, `.markdown`, `.mdown` or `.mkd` file, its `%20` a space), followed by Ctrl+click goes in WebMark to the tab of that name, its folders aside, `.md` or not, in capitals or not, as `[[Notes]]` already did, and in it to the heading, at the top of the view; a step Go Back comes back from. Where no tab has that name, or the tab no such heading, a message says so. For the heading, the editor gained `goToHeading(slug)` (an addition to the public API): the caret to the heading a slug names, as following `#slug` goes, with no event.

Differences from MaxMark: a page opens no file by itself, so a document that is not open in a tab is not opened (MaxMark opens the file); the message says so.

Tried in WebMark with real keys: a tab "Notes.md" made by the quick switcher (Shift+Enter), Alt+Left back to the tour; the link `Notes.md#notes` followed from the tour (its click sent as the view sends it), to the Notes tab and its heading; Alt+Left back to the tour; a link to `docs/Other%20one.md`: "There is no tab called "Other one.md"...". Not tried: Firefox, Safari, a phone.

Tests: `test/editor.test.js` (`goToHeading`), `test/webmark.test.js` (`markdownFileOf`). Every suite passed (249), and with `?minified`; the long random test was not needed.

## [DONE] Previews of Links to Other Documents

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Ctrl+hover preview of a link shows the beginning of another document, or its section (MarkdownTools' `MaxMark/Services/LinkService.Previews.cs`). The web's preview (`src/markdown/linkPreview.js`) shows links within the document only, and nothing for other files. WebMark could give it its open tabs.

Done (Claude, 2026-12-15), as MaxMark's (its `LinkService.TipOf` and `WikiPreview`, which read the file): with Ctrl over a link to another document, the tooltip shows what it leads to, where the page gives that document by its name (`readNote`, which embedded notes already used; WebMark gives its open tabs, as they are now): a Markdown file's link, `[x](notes.md)` (a relative address of a `.md`, `.markdown`, `.txt` or `.text` file, as MaxMark's `IsMarkdownFile`), its beginning as it reads (no front matter, no comment) or, `[x](notes.md#plan)`, its heading's part; an Obsidian link to another note, `[[Notes]]`, `[[Notes#Plan]]` or `[[Notes#^end]]`, the note's beginning, its heading's part or its block. Nothing for a document the page does not give. `linkPreview` takes a fourth argument, the documents by name; `documentOfLink` is new beside it.

Differences from MaxMark: a page reads no file, so a document is previewed only where the page gives it (WebMark: an open tab); MaxMark reads the file from the disk.

Tried in WebMark: a tab "Plans.md" made with the quick switcher and a line typed in it; from the tour, the tooltips of `Plans.md`, `Plans.md#plans` and `[[Plans]]` (asked of the view as its Ctrl hover asks) gave its text as it was. Not tried: the tooltip drawn under a real pointer with Ctrl held (the hidden browser pane); Firefox, Safari, a phone.

Tests: `test/editor.test.js` (a file's beginning and its heading's part, an Obsidian link's note, heading and block, none where nothing is given, the editor's tooltip from `readNote`). Every suite passed (250), and with `?minified`; the long random test was not needed.

## [DONE] F9 for the Outline

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's View > Outline is F9 (`MaxMark/MaxMarkCommands.cs`; MarkPad's `MarkPad.Commands.pas`). WebMark's View > Outline has no key. F9 is Firefox's Reader view and Edge's Immersive Reader: check whether a page may take it.

Done (Claude, 2026-12-15), as MaxMark's (its `ShowOutlinePanel`, F9): WebMark's View > Outline is F9, a key of the page's that Tools > Keyboard Shortcuts lists and can change.

Checked: Chrome gives a page F9, and it hides and shows the Outline there (tried with real keys; the setting kept, and back as it was). Not checked: Firefox, where F9 is Reader View, and Edge, where it is Immersive Reader: whether they let a page take it was not tried, as neither is here. Nor Safari, nor a phone.

No automated test (a key of a menu item, which the shortcuts' tests cover as keys go). Every suite passed (250) on the minified modules.

## [DONE] The Outline's Commands, Part 1: Section Commands

From "The Outline's Commands" (Claude, 2026-12-15). The editor's commands on a heading's section, as changes of the Markdown, each one step of Undo: Promote and Demote with its section, Move Up and Move Down, Select, Copy, Cut and Delete Section, Copy Heading Text (MaxMark's rules: not a top-level heading promoted, nor a section with a Heading 6 demoted, nor a heading in a quote or a list moved); WebMark's Outline gets a right-click menu with them, Go to Heading and Generate Internal Link (their keys come with Part 2, when the pane takes the keyboard).

Done (Claude, 2026-12-15), as MaxMark's (its `ParagraphService.Outline`: `SetLevels`, `MoveParagraphs`, `SectionsMarkdown`, `DeleteSections`, and its outline panel's menu): the editor's commands on a heading's section, by its paragraph of the view (additions to the public API): `promoteSection`, `demoteSection` (every heading of the section a level up or down, as the Paragraph menu writes a level; not a Heading 1 promoted, nor a section with a Heading 6 demoted), `moveSection(p, by)` (before the section of its level above, or after the one below, under the same heading; the section's lines moved whole, each part ending with a blank line, the document's end keeping one line ending, the caret with its text; not a heading in a quote or a list), `selectSection` and `deleteSection`, one step of Undo each (blocks.js's `sectionOf`, `stepSection`, `moveSection`, `sectionRange`, `deleteSection`; the controller's `sectionCommand`). WebMark's Outline has MaxMark's right-click menu: Go to Heading, Generate Internal Link, Promote, Demote, Move Up, Move Down, Select Section, Copy Section (the selection left as it was), Cut Section, Delete Section, Copy Heading Text.

Differences: the keys (Alt+Shift+Left, Right, Up, Down) come with Part 2, when the Outline takes the keyboard; until then the menu shows none. Several sections at once (MaxMark's multiselect) are Part 2's too.

Tried in WebMark: the Outline's right-click menu on "Quotes and callouts", its items as MaxMark's; Demote made it a Heading 4 and Ctrl+Z took it back. Not tried: Firefox, Safari, a phone.

Tests: `test/commands.test.js` (the section, Demote and Promote, what cannot be, Move Up and Down with the caret, under the same heading only, not in a quote, Delete Section), `test/editor.test.js` (the editor's methods, one step of Undo each, Select Section, read-only). Every suite passed (252), with `?steps=150` and `?minified`.

## [DONE] The Outline's Commands, Part 2: The Outline as an Outliner

From "The Outline's Commands" (Claude, 2026-12-15). WebMark's Outline takes the keyboard (Up, Down, Enter, Part 1's keys: Alt+Shift+Left, Right, Up and Down); several headings selected (Ctrl+click, Shift+click, Shift+Up and Down) for Promote, Demote, Copy, Cut and Delete, and Select when they follow one another; Edit Headline (F2, a second click).

Done (Claude, 2026-12-15), as MaxMark's outline panel: WebMark's Outline takes the keyboard. A click picks a heading and goes to it, the keyboard staying in the pane; Up and Down go from heading to heading, the text with them, Home and End too, Enter to the text; Ctrl+click picks several, Shift+click and Shift+Up and Down a run. Alt+Shift+Left and Right Promote and Demote, Alt+Shift+Up and Down Move, Ctrl+C and Ctrl+X Copy and Cut Section; the right-click menu shows those keys and acts on the headings picked: Promote, Demote, Copy, Cut and Delete take them all, apart or not (several copied as their Markdown, one after another, MaxMark's `SectionsMarkdown`), Select when they follow one another, Move one. Edit Headline (F2, or a second click on the heading picked, not a double click) edits its text in its row, Enter or a click elsewhere putting in only what changed, as typed, one step of Undo; Escape leaves it. The editor's section commands take a list of headings (`sectionsMarkdown` new), blocks.js's `deleteSection` keeping what is between sections apart as MaxMark's `DeleteSections` does.

Guessed: Ctrl+Z and Ctrl+Y in the Outline undo and redo the document (MaxMark's window-wide keys; WebMark's are the editor's, which the Outline does not hold otherwise). Part 2 was split in two (2026-12-15): dragging, folding the tree and the counts are "The Outline's Commands, Part 3: The Outline's Tree".

Tried in WebMark with real keys: a click on "Quotes and callouts" (picked, the keyboard in the Outline), Down to "Code" (the caret there), Alt+Shift+Right (### to ####), F2, End, " blocks", Enter ("#### Code blocks", the keyboard back in the Outline), Shift+Up (both picked), Alt+Shift+Left (both promoted). Not tried: Ctrl+C with a real clipboard (the hidden pane refuses it), Firefox, Safari, a phone.

Tests: `test/commands.test.js` (several demoted, one inside another's section once, Copy Sections apart, Delete Sections apart, not of a heading in a quote), `test/editor.test.js` (several selected, a section once, their Markdown). Every suite passed (252), with `?steps=150` and `?minified`.

## [DONE] The Outline's Commands, Part 3: The Outline's Tree

From "The Outline's Commands" (Claude, 2026-12-15). A heading dragged in WebMark's Outline moves its section (a line where it will go, Escape leaving it); Expand All, Collapse All, Fold and Unfold Current Level in the tree; beside each heading how many are under it, and its paragraph's number.

Done (Claude, 2026-12-15), as MaxMark's outline panel: WebMark's Outline is a tree. Each heading with headings under it has an arrow that closes and opens it; Expand All and Collapse All are in the pane's caption and its right-click menu, with Fold and Unfold Current Level (that heading's level and deeper); the document is left as it is, and the arrow keys go through the headings in sight. Beside a heading are its paragraph's number, while the paragraph numbers are shown, and how many headings are right under it. A heading dragged moves its whole section: a line shows where it will go, before the heading below it or at the end, and letting go puts it there, its headings keeping their levels (the editor's new `moveSectionTo`, blocks.js's `moveSectionBefore`, MaxMark's `MoveParagraphs`); Escape while dragging leaves it.

Guessed: a heading is kept closed by its level and its text, so that a change elsewhere leaves it closed (MaxMark keeps its tree's items). Not of MaxMark's: the Outline's font, colors and room set in Options > Outline (WebMark has no options dialog).

Tried in WebMark: Collapse All (only the top heading in sight), Expand All, the numbers and counts beside the headings; a drag of "Code" above "Quotes and callouts", by the pointer events sent from the page (the line shown, the section moved). The browser tool's own drag did not move it: a drag with a real mouse was not tried. Not tried: Firefox, Safari, a phone.

Tests: `test/commands.test.js` (a section moved before another heading, to the end, not into itself). Every suite passed (252), with `?steps=150` and `?minified`.

## [DONE] The Outline's Commands

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's outline is an outliner: Promote and Demote a heading with its section, move a section up and down or drag it, Select, Copy, Cut and Delete Section, Fold Current Level (MaxMark's manual, "The outline"; MarkPad has the same items). WebMark's Outline pane lists the headings and goes to them. A large task: split it into parts when it is taken up.

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "The Outline's commands, in parts", defines them.

Waiting (Claude, 2026-12-15) for its parts: "The Outline's Commands, Part 1: Section Commands" to "The Outline's Commands, Part 3: The Outline's Tree" (Part 2 split in two, 2026-12-15).

Done (Claude, 2026-12-15): its three parts have landed, the last "The Outline's Commands, Part 3: The Outline's Tree", and `documents/how-the-editor-works.md`, section 15, "The Outline's commands, in parts", marks each done.

## [DONE] Backlinks Across Open Tabs

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's View > Backlinks lists the other documents that link to the one being read, as Obsidian's backlinks do (MaxMark's manual, "The outline", the backlinks panel; MarkPad's `MarkPad.Backlinks.pas`). In WebMark, only among its open tabs.

Done (Claude, 2026-12-15), as MaxMark's View > Backlinks (as Obsidian's): WebMark's View > Backlinks shows a pane that lists, for the tab in front, the other open tabs' links to it under Linked mentions (a Markdown link whose address is its file, an Obsidian link, an embed) and the places that name it without a link under Unlinked mentions (its name without the extension, a whole word, any capitals, outside links and code), each by its tab's name with its line (`backlinksOf`, in `demo/webmark/text.js`). A click goes there, a step Go Back comes back from; Link makes an unlinked mention a link to this document in that tab, one step of Undo there, this tab staying in front. Off at first, remembered.

Differences from MaxMark: the documents are WebMark's open tabs, by their names (a page reads no folder), not the files of the book or folder; MaxMark's "first 1,000 documents" limit does not arise. The access key of Back_links is L, which View's Collapse All has too (every letter of the word is taken in that menu).

Tried in WebMark: a tab "Plans" with "Read the tour first." typed in it; on the tour, View > Backlinks (by a click on the menu) listed it under Unlinked mentions; Link (clicked from the page, as the hidden pane drew it below its frame) made it "Read the [tour](tour.md) first." in Plans, the tour still in front, and the pane listed it under Linked mentions. Not tried: Firefox, Safari, a phone.

Tests: `test/webmark.test.js` (`backlinksOf`). Every suite passed (253) on the minified modules; nothing of the editor changed.

## [DONE] The Text Menu, Part 1: Joining and Breaking

From "The Text Menu" (Claude, 2026-12-15). Join Paragraphs, Wrap at Column, Convert Soft Line Breaks to Paragraph Breaks, Delete and Insert Empty Paragraphs, and Convert Case on the word at the caret where nothing is selected (MaxMark's manual, "The Text menu").

Done (Claude, 2026-12-15), as MaxMark's (its `MarkdownViewController.Breaks.cs` and `Blank.cs`): a new module, `src/markdown/textCommands.js`, of pure functions, run by the controller's `textCommand` and the editor's new methods (additions to the public API): `joinParagraphs` (the paragraphs the selection touches, or the caret's and the next, a space for each break, what is in front of the second going; only paragraphs and headings with text, of one block or as deep in quotes, MaxMark's `CanJoin`), `wrapAtColumn(column)` (at the last space within the column, not inside a construct, each break what Enter makes there), `deleteEmptyParagraphs` and `insertEmptyParagraphs` (in the selection or the whole document; not inside a list, a quote or a table, nor after front matter), `convertSoftLineBreaks` (each line ending a paragraph break, a hard break's spaces or backslash gone, a quote's blank line, a lazy line given the quote's markers; not in code spans). WebMark's Text menu has them (Wrap at Column asks for the column, 80 at first, the last given offered next), and its Convert Case works on the word at the caret where nothing is selected, as MaxMark's.

Guessed: Wrap at Column counts a line's characters in the text as it is shown (MaxMark's: the text the user sees), and breaks a word longer than the column after it.

Tried in WebMark: Join Paragraphs on the tour's first paragraph, whose next is a callout's (nothing joined, as MaxMark's rule has it); Convert Case to UPPERCASE with the caret in "whole" ("WHOLE"). Not tried: Wrap at Column and the others by hand (the tests cover them); Firefox, Safari, a phone.

Tests: `test/commands.test.js`. Every suite passed (254), with `?steps=150` and `?minified`.

## [DONE] The Text Menu, Part 2: White Space

From "The Text Menu" (Claude, 2026-12-15). Remove Redundant White Space and the Blank Operations: Trim Trailing, Leading, and Leading and Trailing Space, EOL to Space, Trim Both and EOL to Space, TAB to Space, Space to TAB (All) and (Leading), the Markdown's own syntax and code spans left as they are (MaxMark's manual, "The Text menu").

Done (Claude, 2026-12-15), as MaxMark's (its `MarkdownViewController.Blank.cs` and `.WhiteSpace.cs`, `BlankOperations.cs` and `RedundantWhiteSpace.cs`): `textCommands.js` gains `blankOperation(state, selection, operation)` and `eolToSpace(state, selection, trim)`, the editor `blankOperation(operation)` and `eolToSpace(trim)` (additions to the public API), and WebMark's Text menu has Remove Redundant White Space and a Blank Operations submenu with MaxMark's eight items. Each works on each line of the text the paragraphs show (a line ends where the source's does and at a hard break), of the paragraphs the selection touches or of the whole document: paragraphs, headings, cells, blank lines, and code lines but for Remove Redundant White Space. Only spaces and tabs of the source change; the Markdown's own syntax (a hard break's spaces, a list's indent, a quote's markers) and code spans and pictures, which are words, stay. Tab stops every four columns; Space to TAB makes a tab of a run of two spaces or more that reaches a stop, and of spaces before a tab, as MaxMark's. EOL to Space makes each line ending of a paragraph or a heading a space, with a hard break's spaces or backslash and the next line's quote markers or indent, and joins the paragraphs as Join Paragraphs does (a paragraph and a list item after it too, as MaxMark's `CanJoin`).

Tried in WebMark: Remove Redundant White Space on "one  two   three", a list item and two lines ("one two three", the item's marker kept), then Blank Operations > EOL to Space (every line and paragraph joined) and Undo. Not tried: the other Blank Operations by hand (the tests cover them); Firefox, Safari, a phone.

Tests: `test/commands.test.js`. Every suite passed (255), with `?steps=150` and `?minified`.

## [DONE] The Text Menu, Part 3: Order and Prefixes

From "The Text Menu" (Claude, 2026-12-15). Remove Duplicate Paragraphs, Reverse Paragraph Order, Sort Paragraphs Ascending and Descending, Add and Remove Prefix and Suffix, each paragraph moved with its own Markdown and what is between them left where it is (MaxMark's manual, "The Text menu").

Done (Claude, 2026-12-15), as MaxMark's (its `MarkdownViewController.Order.cs` and `.Affixes.cs`, `ParagraphOrder.cs`): `textCommands.js` gains `removeDuplicateParagraphs`, `reverseParagraphOrder`, `sortParagraphs(descending, locales)` and `affix(text, atEnd, add)`, the editor methods of their names (additions to the public API). The paragraphs and headings with text move, or go, each with its lines of the source, and what is between them stays where it is (blank lines, code, rules, cells, empty paragraphs); where the document would then read otherwise, checked by reading it again, a blank line goes between paragraphs that were not side by side, unless they are items of one kind of list; a numbered item takes the number of the place it goes to; a selection then covers what it touched, and the caret stays on its text. Sort uses `Intl.Collator` for the language given, the browser's if none (MaxMark's: the culture's order of words). A prefix goes after the paragraph's quote markers, item marker and box, or hashes, a suffix at its end; Remove Prefix also takes one that made the paragraph's syntax ("- "); the caret's paragraph alone with no selection, as MaxMark's. WebMark's Text menu now has MaxMark's items in MaxMark's order, with its separators and access keys, and asks for an affix as MaxMark does, offering the last one given.

Tried in WebMark: Text > Sort > Sort Paragraphs in Ascending Order on "pear", "Apple" and a list of two items (the items moved with their markers, a blank line before "pear", the caret on "pear"); Text > Add Prefix... with "x " (put in front of the caret's paragraph), and Undo. Not tried: Remove Duplicate Paragraphs and Reverse by hand (the tests cover them); Firefox, Safari, a phone.

Tests: `test/commands.test.js`. Every suite passed (256), with `?steps=150` and `?minified`.

## [DONE] The Text Menu

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Text menu (MaxMark's manual, "The Text menu"; MarkPad has the same items): Join Paragraphs, Wrap at Column, Delete and Insert Empty Paragraphs, Remove Redundant White Space, the blank operations, Remove Duplicate, Reverse and Sort Paragraphs, Add and Remove Prefix and Suffix, Convert Soft Line Breaks to Paragraph Breaks. WebMark has Convert Case and EOL Conversion alone, and its Convert Case needs a selection, where MaxMark's also works on the word at the caret. Each is a pure function of the source and the selection, as the editor's commands are.

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "The Text menu, in parts", defines them.

Done (Claude, 2026-12-15): its three parts landed, each in `DONE.md` under its own title ("The Text Menu, Part 1: Joining and Breaking", "Part 2: White Space", "Part 3: Order and Prefixes"); WebMark's Text menu is now MaxMark's, item for item, in its order.

## [DONE] Recovery, AutoSave and Recent Documents, Part 1: Recovering Unsaved Changes

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). Every two minutes, and when the page is hidden, each tab's unsaved changes kept in the browser's storage with its file's name and handle; saving or closing a document takes its copy away, and so does leaving the page properly; the next visit offers what a page that did not close properly left: Yes opens each in a tab, unsaved; No lets them go (MaxMark's manual, "Recovering unsaved changes").

Done (Claude, 2026-12-15), as MaxMark's `RecoveryService` (MarkPad's `MarkPad.Recovery` and `MarkPad.RecoveryStore`): a new module of WebMark's, `demo/webmark/recovery.js` (`openDatabase`, `RecoveryStore`), keeps the copies in IndexedDB, each page a session holding a Web Lock while it is open. Every two minutes, when the page is hidden, and at an error nobody expected, each document's unsaved changes not copied since are copied, with its file's name and handle; saving or closing a document takes its copy away; leaving the page properly ends the session. The next page offers the copies of a page that did not close properly, in MaxMark's words: Yes opens each in a tab, unsaved, with its file's handle; No lets them go.

Where the browser differs from MaxMark: a page that leaves properly cannot count on the browser finishing the deletion of its copies, so it also writes its session down as ended in `localStorage`, at once, and the next page takes those copies away (found by trying: without it, a reloaded page's copy was offered). Copies are also kept when the page is hidden, since a browser may end a hidden page without a word. WebMark has no Options dialog, so the two minutes are fixed (MaxMark's Options set them, from one minute to an hour, or turn this off). The About box no longer says the Text menu is left out, and says AutoSave, recent documents and outside changes are.

Tried in WebMark: a change copied (its name, text and address in the store); a copy left by a page that "crashed" (a session with no lock) offered at the next load, and the reloaded page's own copy not offered; Yes opened it in a tab, unsaved, copied again under the new page; closing that tab with Don't Save took the copy away. Not tried: a real crash of the browser, a file with a handle recovered and saved (Save asks the browser for leave to write), Firefox and Safari (no handles there: a recovered document has no file), a phone.

Tests: `test/webmark.test.js`. Every suite passed (257), and with `?minified`.

## [DONE] Recovery, AutoSave and Recent Documents, Part 2: AutoSave

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). File > AutoSave, off at first, remembered: a document with a file saved by itself ten seconds after typing stops, at a change of tab, when the page is left and when its tab is closed; not a document with no file, a read-only one, one in the raw view, one made from a CSV until saved once, nor one whose file the page may not write yet; a failure said once (MaxMark's manual, "AutoSave").

Done (Claude, 2026-12-15), as MaxMark's `AutoSaveService` (MarkPad's `MarkPad.AutoSave`): File > AutoSave, after Save All as in MaxMark's menu, off at first and remembered (`autoSave`), off where the browser saves no file into itself. The document in front is saved by itself once still for ten seconds (`Stillness` in `text.js`, MaxMark's `Tick`), when another tab comes to the front, when the page is hidden or loses the focus, and when its tab is closed, instead of asking; only when saving asks nothing (MaxMark's `CanSaveUnasked`); a failure is said once and that document left until saved by hand.

Where the browser differs from MaxMark: the browser lets a page write a file it opened only after asking, and asks only at a click or a key, so AutoSave leaves such a file until the user has saved it once (`files.mayWrite`); leaving the page still asks about unsaved changes, since a page cannot finish writing a file as it closes; WebMark has no Options, so the ten seconds are fixed. Guessed: a recovered document is not saved by itself until saved by hand (its file may have changed since; MaxMark's manual says a recovered document has no saved text to merge from). Fixed on the way: Save marked as saved what was typed while the file was being written; a save now counts only the text as it was when the writing began, by Save as by AutoSave.

Tried in WebMark, on a copy of its page with stand-ins for the browser's file pickers (this browser pane has no File System Access, where WebMark turns AutoSave off) and a stand-in file that records what is written: AutoSave turned on from the File menu; a change saved after ten seconds, not at four; a change saved at once when another tab came to the front; a document with no file not saved; a failing file said once ("AutoSave could not save b.md: ...") and not tried again; a tab closed with unsaved changes saved instead of asking. The copy was deleted and the settings put back. Not tried: a real file in Chrome or Edge (the browser asking for leave to write), Firefox and Safari (AutoSave off there), a phone.

Tests: `test/webmark.test.js`. Every suite passed (258), and with `?minified`.

## [DONE] Recovery, AutoSave and Recent Documents, Part 4: Files Changed by Another Program

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). Each open file looked at when the page is shown or focused again and every few seconds while it is in front; Tools > Read changed files again without asking, on at first: a document with no unsaved changes read again, Reloaded in the status bar and a notice; one with changes asks, Read Again or Keep Mine; Save asks before writing over changes made outside; a file deleted or moved said so (MaxMark's manual, "When another program changes the file").

Done (Claude, 2026-12-15), as MaxMark's `ExternalChanges` and `DocumentService.CheckExternalChange` (MarkPad's `MarkPad.FileWatch`): each document's file is looked at every two seconds and when the page is shown or focused again (`files.stampOf`: its time and length, gone where deleted or moved), against its stamp as last read or written. A change where nothing is lost is read again at once with Tools > Read changed files again without asking (on at first), even behind another tab: Reloaded in the status bar, and MaxMark's notice, pale yellow, fading three seconds after the page has the focus, a tab behind saying it when it comes to the front. Anything else waits until the page has the focus and the document is in front: a deleted file said once; a change asked about in MaxMark's two-answer words (Merge is Part 5's); a change not read again is kept, Save asking first ("Save over those changes?") and AutoSave leaving the document, until read again or saved over.

Where the browser differs: a page is never told that a file changed, so it looks every two seconds (MaxMark is told by Windows); a recovered document's file is compared with the stamp its copy kept. A CSV opened is watched too, as MaxMark watches the file a document was made from. WebMark has no Options, so the three seconds of the notice are fixed (MaxMark's `AlertFadeSeconds`, 3 at first).

Tried in WebMark, with a stand-in file whose time and text were changed as another program would (the pane has no real file pickers, and `document.hasFocus` stood in for the pane, which is out of sight): a document with no unsaved changes read again, Reloaded and the notice, which faded; one with changes asked, No kept its text, a later change not asked about, Save asked "Save over those changes?" and Yes wrote it; the file deleted, said once, the document left open; a document behind another tab read again, its notice shown when its tab came to the front. Not tried: a real file changed by another program in Chrome or Edge, Firefox and Safari (no handles there: nothing is watched), a phone.

Tests: `test/webmark.test.js`. Every suite passed (259), and with `?minified`.

## [DONE] Table Commands, Part 1: Rows, Columns and Alignment

From "Table Commands" (Claude, 2026-12-15). Insert Table Row Above and Below, Insert Table Column Left and Right, Align Column Left, Center, Right and by Style, Delete Row (Ctrl+Shift+Backspace), Delete Column and Delete Table, in WebMark's Table menu and its right-click Table submenu (MaxMark's manual, "Tables"; its `TableService`).

Done (Claude, 2026-12-15), as MaxMark's `TableService`: a new module, `src/markdown/tables.js`, of pure functions on the caret's table taken as its lines (MaxMark's `Spot`, `PipeAt`, `InsertCell`, `DeleteCell`, `Delimiter`, `AlignmentOf`): `insertRow` (above or below; nothing above the header, below the header after the delimiter), `insertColumn` (left or right), `deleteColumn` (never the last), `alignColumn` (left, center, right, or '' by style; only the delimiter cell, as long as it was), `deleteRows` (the rows the selection reaches into, never the header), `deleteTable`; the controller's `tableCommand` and `tableInfo`, and the editor's `tableInfo`, `insertTableRow(above)`, `insertTableColumn(right)`, `alignTableColumn(alignment)`, `deleteTableRows()`, `deleteTableColumn()` and `deleteTable()` (additions to the public API). WebMark's Table menu has them in MaxMark's order, with its separators and access keys, the alignment of the caret's column checked, and so does the right-click menu's Table submenu, for the cell clicked.

Delete Row's Ctrl+Shift+Backspace, where Delete Row does nothing, goes on to the text (the word before the caret), as a disabled command's key does in MaxMark (WPF passes it on); WebMark's keys otherwise swallow a disabled command's key, so the item is marked `fallsThrough`, and only it.

Tried in WebMark: the Table menu on a table (its items, Align Column by Style checked); Insert Table Row Below (the caret in the new row); Align Column Center (`:-:`, the header centered, the item checked); Ctrl+Shift+Backspace in the new row (deleted) and at the end of the document (the period before the caret deleted, by the editor); the right-click Table submenu on a cell, and Delete Table from it, then Undo. Not tried: Firefox, Safari, a phone.

Tests: `test/commands.test.js`. Every suite passed (260), with `?steps=150` and `?minified`.

## [DONE] Table Commands, Part 2: Converting

From "Table Commands" (Claude, 2026-12-15). Convert Text to Table... and Convert Table to Text (MaxMark's manual, "Tables").

Done (Claude, 2026-12-15), as MaxMark's `ConvertTextToTable` and `ConvertTableToText` (its `TextToConvert`, `TableToConvert`, `CellText`): `tables.js` gains `convertTextToTable(columns)` and `convertTableToText`, with `canConvertTextToTable` and `canConvertTableToText`; the editor has `convertTextToTable(columns)`, `convertTableToText()` and `tableConversions` (additions to the public API); WebMark's Table menu has Convert Text to Table... (asking for the columns, 3 at first, as Insert Table asks) and Convert Table to Text after Insert Table, as MaxMark's, and so does the right-click Table submenu. The paragraphs and headings of the document's own become cells row by row, the first row the header, a short last row filled; back, each cell a paragraph, an empty cell none, so the one undoes the other.

Guessed: "a selection that ends at the start of a paragraph does not reach into it" is read as one ending at or before the start of its text (the view keeps no place before a paragraph's hidden marks, where MaxMark's index 0 is).

Tried in WebMark: four paragraphs selected, Table > Convert Text to Table... with 2 columns (a table of a header and a row, the caret in its first cell), then Table > Convert Table to Text (the very text there was). Not tried: Firefox, Safari, a phone.

Tests: `test/commands.test.js`. Every suite passed (261), with `?steps=150` and `?minified`.

## [DONE] Table Commands, Part 3: Selecting

From "Table Commands" (Claude, 2026-12-15). Select Table, Select Table Row and Select Table Column, a click beside a row or above a column selecting it, and what such a selection does (MaxMark's manual, "Tables").

Done (Claude, 2026-12-15), as MaxMark's `SelectTable`, `VirtualTextView.ColumnSelection.cs` and `ReplaceSelectedTable`: the view gains `selectTable`, `selectTableRow`, `selectTableColumn` and `selectedTableColumn`. A column is a selection of its own: its cells drawn whole, no caret, Copy one cell to a line, Delete, Backspace, Cut and Shift+Delete emptying them as one edit (the new 'emptyCells' command, done by the controller), any other key, typing, Paste or a press letting it go. A press just left of a row selects the row, and one just above a column the column, the pointer an arrow there. `tables.js` gains `selectedTable`, `replaceSelectedTable` (a whole table typed over, or taken away by Backspace, Delete and Cut, as one step) and `emptyCells`; the editor has `selectTable()`, `selectTableRow()` and `selectTableColumn()` (additions to the public API); WebMark's Table menu and its right-click submenu have the three items in MaxMark's place.

Changed on the way: the formatting bar no longer shows over a column selected, which has no text to format (the view's `hasSelection` is true for it, as MaxMark's `HasSelection` is).

Tried in WebMark, with real presses and keys: Select Table Column from the editor (the column drawn selected); a press just left of a row (the pointer an arrow; the row selected); a press just above a column (the column selected); Delete (its cells emptied, the header's too, the column still selected, no formatting bar); typing "Total" (into the column's first cell, the selection let go). Not tried: Select Table typed over by hand (the tests do it); Firefox, Safari, a phone, a touch screen.

Tests: `test/commands.test.js` and `test/editor.test.js`. Every suite passed (263), with `?steps=150` and `?minified`.

## [DONE] Table Commands

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already as a limit (`documents/user-manual.md`, chapter 38; WebMark's About box), and in `handoff.md`, next steps.

MaxMark's Table menu (MaxMark's manual, "Tables"; MarkPad has the same items): Convert Text to Table and Convert Table to Text, Insert Table Row Above and Below, Insert Table Column Left and Right, Delete Row (Ctrl+Shift+Backspace), Delete Column and Delete Table, Align Column Left, Center and Right, Select Table, Row and Column, and a click beside a row or above a column selecting it. WebMark has Insert Table alone.

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "Table commands, in parts", defines them.

Done (Claude, 2026-12-15): its three parts landed, each in `DONE.md` under its own title ("Table Commands, Part 1: Rows, Columns and Alignment", "Part 2: Converting", "Part 3: Selecting"); WebMark's Table menu is now MaxMark's, item for item.

## [DONE] Highlighted Code, Part 1: The Built-In Languages

From "Highlighted Code" (Claude, 2026-12-15). A fenced block's code in the colors of its language, as MaxMark's `CodeHighlighter` does it, with MaxMark's fifteen languages and its colors, light and dark (MaxMark's manual, "Highlighted code").

Done (Claude, 2026-12-15), as MaxMark's `Highlighting` (its `CodeHighlighter`, `CodeLanguage`, `CodeLanguages`, its own since its `d476083`, so ported, with nothing of another highlighter's): two new modules, `src/markdown/highlighting.js` (the engine, `highlighterFor`, `languageNameIn`) and `src/markdown/codeLanguages.js` (MaxMark's fifteen language files, as they are). The projection gives a fenced block's code lines runs of their tokens, a span carried down the block; the view's style `token-` and the name, the stylesheet's class `mde-content-token-` and the name. The colors are MaxMark's: Visual Studio's light theme's, and in the dark theme those of MaxMark's built-in dark stylesheet for keyword, string, comment, number and function.

Where the browser differs: a JavaScript regular expression cannot be stopped, so MaxMark's twentieth of a second for each pattern is not kept; the built-in patterns are quick, and languages of the user's own (Part 2) will be trusted to be.

Found, not changed (MaxMark's own, ported as it is): in the dark theme the tokens MaxMark's dark stylesheet leaves at their light colors are hard to read on the dark block: operator (black), property and variable (navy), tag (dark red). MaxMark's dark theme has the same. Whether to give them dark colors is for the user to decide.

Also fixed: WebMark's About box said "Find in Files and regular expressions, the recent documents", a slip of the table commands' change; it is a sentence again, without highlighted code.

Tried in WebMark: a C# block (a comment, keywords, types, a function, a string, a block comment over two lines, a number) and a Python block, in the dark theme and the light. Not tried: Firefox, Safari, a phone.

Tests: `test/projection.test.js`, and `test/incremental.test.js` with a document of block comments and their pieces. Every suite passed (264), with `?steps=150` and `?minified`.

## [DONE] Regular Expressions and Find in Files, Part 1: Regular Expressions

From "Regular Expressions and Find in Files" (Claude, 2026-12-15). The find bar's Regular expression switch, and the replacement's `$1`, `${name}`, `$&` and `$$` (MaxMark's manual, "Regular expressions").

Done (Claude, 2026-12-15), as MaxMark's find bar: a Regular expression switch (`.*`, beside Whole word, remembered as `regex`). `text.js`'s `findIn` takes `regex` (with `patternOf`), a match within the shown text of one paragraph, `^` and `$` its ends, a match of nothing passed over; a pattern that is none is said in the find bar ("Not a regular expression", the reason in its tooltip); `regexReplacement` expands each match's replacement as .NET's does: `$1` (the most digits that name a group), `${name}`, `$&`, `$$`. Replace and Replace All put in each match's own.

Where the browser differs: patterns are JavaScript's regular expressions (with Unicode mode where a pattern is one so, else without, as .NET takes `\-`); MaxMark gives up a pattern that takes more than a second over a paragraph, and a browser's cannot be stopped. `findIn`'s results carry the match now: the test that compared them whole compares their places.

Tried in WebMark, with real keys: Ctrl+H, the `.*` switch, "(" typed (said not to be a pattern), the date pattern finished (two matches), `$3-$1-$2` in the replacement and Replace All ("2026-10-7 and 2025-3-12", "2 replaced"). Not tried: Firefox, Safari, a phone.

Tests: `test/webmark.test.js`. Every suite passed (265), and with `?minified`.

## [DONE] Regular Expressions and Find in Files, Part 2: Find in Files

From "Regular Expressions and Find in Files" (Claude, 2026-12-15). Search > Find in Files... (Ctrl+Shift+F) over the open tabs, and the Find Results pane (MaxMark's manual, "Finding and replacing").

Done (Claude, 2026-12-15), as MaxMark's Search > Find in Files and its Find Results pane, over the open tabs (a page has no folder of files: MaxMark's first choice of where, the documents open in tabs, as they are, unsaved changes and all): Search > Find in Files... (Ctrl+Shift+F) asks for the term, with Match case, Whole word and Regular expression starting from the find bar's and kept there; `text.js`'s `findInDocuments` searches each tab's Markdown line by line, as the raw view shows it (1,000 matches at most), a pattern that is none said before anything is searched. The Find Results pane (View > Find Results, which the search turns on) lists each tab with its count, and under it each match, its line with the match in bold; a click brings its tab to the front with the match selected; its bin clears the results, its X closes the pane.

Not ported: MaxMark's square button that stops a search going on (a folder's search takes time; open tabs are searched at once), and a book's chapters and a folder's files (none in a page).

Tried in WebMark: two tabs, Ctrl+Shift+F, "table" and Enter (the pane shown: "tour.md (4)" and "Untitled 1 (2)", each match in bold); a click on a tour.md match from the other tab (tour.md brought to the front, "table" selected); the bin (the results cleared). Not tried: Firefox, Safari, a phone.

Tests: `test/webmark.test.js`. Every suite passed (266), and with `?minified`.

## [DONE] Regular Expressions and Find in Files

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark's Find and Replace takes regular expressions, and Find in Files (Ctrl+Shift+F) searches every document (MaxMark's manual, "Finding and replacing"; MarkPad has the same). WebMark's Find has neither; in a browser, Find in Files would search its open tabs.

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "Regular expressions and Find in Files, in parts", defines them.

Done (Claude, 2026-12-15): its two parts landed, each in `DONE.md` under its own title ("Regular Expressions and Find in Files, Part 1: Regular Expressions" and "Part 2: Find in Files").

## [DONE] Exporting, Printing and PDF

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark exports a web page, RTF or Word, and prints (MaxMark's manual, "Exporting as a web page, RTF or Word"; MarkPad's Export As, Export as PDF and Print Preview). In a browser: a web page as a download, and printing through the browser's own, with a stylesheet for print.

Done (Claude, 2026-12-15), as the task's text asked for a browser, after MaxMark's: File > Export As... writes a web page (`htmlPage`, `pageTitleOf` and `PAGE_CSS` in `text.js`: the editor's `readableHtml`, now exported from `src/index.js`, of the Markdown with "\n" line endings, every character escaped; its look in it; its title the front matter's `title:`, else its first heading, else its name), where the user says (`files.pickSave`'s kind `page`) or as a download. File > Print... (Ctrl+P) prints through the browser's own print, whose dialog is the preview and saves a PDF (MaxMark's and MarkPad's Print Preview and Export as PDF): the document is put whole in a page of its own for printing, the view laying out only what is in sight, or in the raw view its Markdown as text, and only that prints, black on white.

Not done here: RTF, Word and e-books (a new task, "Exporting RTF, Word and E-Books", asks whether they are wanted), Pandoc's kinds, a template for pages, and links made relative to where a page is saved (a page knows no folder; pictures relative to the tour's address are made whole).

Found on the way: the document's own line endings (CRLF) made `readableHtml` read its front matter as text and a fence to the end; it is given "\n" ones, as the editor's copy gives it.

Tried in WebMark, with a stand-in for the download link (no file written) and for `window.print` (no dialog): File > Export As on the tour (tour.html, "A tour of WebMark" its title, no front matter, its headings, tables, pictures and footnote); Ctrl+P (the whole document in the print area, hidden on the screen). Not tried: a real print, a PDF saved, the file picker of Chrome or Edge, Firefox and Safari, a phone.

Tests: `test/webmark.test.js`. Every suite passed (267), and with `?minified`.

## [DONE] Comparing, Part 1: Compare with Saved Version

From "Comparing" (Claude, 2026-12-15). Compare > Compare with Saved Version (F7), the marks in the text, the status bar's count, Next and Previous Difference (Alt+Down, Alt+Up), each tab its own (MaxMark's manual, "Comparing with the saved version").

Done (Claude, 2026-12-15), as MaxMark's Compare with Saved Version: `src/markdown/diff.js` ports MaxMark's own `SequenceDiff` and `TextDiff` (Myers' algorithm; a changed paragraph paired with the old one most like it; words). The editor gains `compareWith(markdown, label)`, `comparison` and `nextDifference(by)` (additions to the public API), compared again at every change and at a switch of views (the raw view compares lines); the view gains `setDiffMarks`: an added or changed paragraph on light green, its new words on a stronger green, and what was there before drawn on red before the paragraph after it, its words gone on a stronger red, where the caret never goes. WebMark's Compare menu (between Tools and Window, as MaxMark's) has Compare with Saved Version (F7), Turn Comparison Off, Next and Previous Difference (Alt+Down, Alt+Up); the status bar says what differs; the text as opened or saved last is kept (`savedText`), and saving or reading again compares with the new one.

Where it differs from MaxMark: the old paragraphs on red show the Markdown they are written as, not formatted; the colors are fixed (MaxMark's stylesheet can set them). Off for a document with no file, as MaxMark's.

Tried in WebMark, with a stand-in file: a paragraph changed and one replaced, F7 (the marks, "Compared with the saved version: 2 changed"), Alt+Down (to the first difference). Not tried: the raw view's comparison by hand (the code compares its lines), Firefox, Safari, a phone.

Tests: `test/commands.test.js` and `test/editor.test.js`. Every suite passed (269), with `?steps=150` and `?minified`.

## [DONE] Comparing, Part 2: Compare with a File or Another Tab

From "Comparing" (Claude, 2026-12-15). Compare > Compare with File... and Compare with Document, in the same marks (MaxMark's manual, "Comparing with another file").

Done (Claude, 2026-12-15), as MaxMark's Compare with File and Compare with Open Document: WebMark's Compare menu gains Compare with File... (a Markdown file picked, not opened, read again when the page comes back if written since; one deleted said in the status bar not to be readable, the marks as they were) and Compare with Open Document (a submenu of the other tabs; that tab as it is whenever this one comes to the front). Each tab is compared with one thing at a time (`compared`); saving compares with the saved version again only where that is what it was compared with.

Not here: MaxMark's Compare with Earlier Version and Restore Compared Version (a page keeps no earlier versions of a file); the About box says so.

Tried in WebMark: two tabs, Compare > Compare with Open Document > tour.md ("Compared with tour.md: 1 changed, 1 added", the marks). Not tried: Compare with File by hand (the browser pane's file picker; the code uses Open's), Firefox, Safari, a phone.

Tests: no new automated test (WebMark's menu and its state); every suite passed (269), with `?minified`.

## [DONE] Comparing

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark compares a document with its saved version, another file, another open document or an earlier version, with F6, F7, Alt+Up and Alt+Down (MaxMark's manual, "Comparing with the saved version"; MarkPad has the same items). In WebMark: with the file as it was opened or saved last, and with another open tab.

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "Comparing, in parts", defines them. Earlier versions (MaxMark's Alt+Up and Alt+Down through the versions it keeps of a file) have no counterpart in a page, which keeps no versions.

Done (Claude, 2026-12-15): its two parts landed, each in `DONE.md` under its own title ("Comparing, Part 1: Compare with Saved Version" and "Part 2: Compare with a File or Another Tab").

## [DONE] Recovery, AutoSave and Recent Documents, Part 5: Merge

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). The third answer to a file changed by another program while its document has changes of its own: Merge keeps both, and shows what the merge changed as a comparison against the text before it (MaxMark's manual, "When another program changes the file"); after "Comparing", whose comparison it shows.

Done (Claude, 2026-12-15), as MaxMark's Merge (its `MergeWithFile` and `TextMerge`): `diff.js` gains `mergeTexts` (diff3's way: lines, then words where both changed the same lines, both kept where both changed the same words, the same change once), exported from `src/index.js` with `lineChanges` and `within`. WebMark's question about a file changed outside, for a document with unsaved changes whose saved text is known, has MaxMark's three answers and words: Merge (first), Read Again, Keep Mine. Merge is one step of Undo; the file's text is the saved one after it, so Save writes over it without asking; the merge is shown against the text before it (Compare), with a notice.

Tried in WebMark, with a stand-in file: the first paragraph changed here, the last outside; the question with its three answers; Merge (both changes in the text, compared with "your text before the merge"). Not tried: a real file changed by another program, Firefox, Safari, a phone.

Tests: `test/commands.test.js`. Every suite passed (270), with `?minified`.

## [DONE] Bookmarks

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark's Insert > Bookmark (Ctrl+Shift+F5) marks a place in a document, and View > Bookmarks lists them to go back to, each kept with the words of its line so that it is found again after another program's edits (MaxMark's manual, "The outline", the bookmarks panel; MarkPad has the same items). In WebMark, for a document's life in the page, or kept in the browser's storage by the file's name.

Done (Claude, 2026-12-16), as MaxMark's `SourceBookmarks`, `BookmarkService` and `BookmarkStream` and its control's paragraph marks (MarkPad's `TSourceBookmarks`, `TBookmarkService` and `TBookmarkStream` the same):

- `src/markdown/bookmarks.js`: `SourceBookmarks`, names at places in the source (offsets with "\n" line endings), their own whatever their case, in the order of their places, moved with each edit as MaxMark's `Edited` moves them; `keptBookmarks` and `placedBookmarks`, what MaxMark's stream keeps of them (its JSON) and how it finds them again by the words of their lines.
- The controller says what each edit took and gave (`sourceedit`, MaxMark's `SourceEdited`), the raw view's text taken back included; the view draws a ribbon beside marked paragraphs (`setParagraphMarks`, `paragraphMarks`, `paragraphMarkLabel`), as MaxMark's control; the editor has `bookmarks`, marks their paragraphs, none in the raw view, and a document loaded has none.
- WebMark: View > Bookmarks (a pane, its +, − and Clear All, which asks; a right click renames or deletes), Insert > Bookmark... (Ctrl+Shift+F5), MaxMark's name rules and offered name; bookmarks kept through Reload from Disk by their lines. The About box now leaves out "bookmarks kept with a file".
- Guessed: in WebMark bookmarks last while the tab is open (the task left that or the browser's storage open): keeping them is the new task "Bookmarks Kept Between Visits", a question. Clear All's button is the bin, as Find Results' clear, in place of MaxMark's lines struck out. View's access key B is Previous Tab's too, as in MaxMark (WebMark's menus take the first).
- Also: README and the manual's chapter 29 now list `compareWith`, `comparison` and `nextDifference`, which "Comparing" had left out of them.
- Tests: 273 (3 new: MaxMark's `SourceBookmarksTests` and `BookmarkStreamTests` cases, and the editor's), all passing, with `?steps=150` and `?minified`.
- Tried in WebMark in Chrome (the browser pane): Ctrl+Shift+F5 opens New Bookmark (no reload), the name offered from the text, two bookmarks listed with their text, their ribbons between the paragraph numbers and the text, a click on one going to it, an edit before them moving them, a ribbon's name on the pointer, Rename refusing two words, Delete, and Clear All asking. Not tried: Reload from Disk with a real file (the pane opens no file with a handle; `keptBookmarks` and `placedBookmarks` are tested on their own), Firefox, Safari, a phone.

## [DONE] Ctrl+Insert, Shift+Insert and the Formatting Bar by Touch

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Not tried in the audit: Ctrl+Insert (Copy) and Shift+Insert (Paste), which MaxMark and MarkPad have, and which the web neither handles nor documents (they probably work through Chrome's own keys); and the formatting bar after a selection made with a finger or a pen, which MaxMark shows and the web shows after a mouse's only (`src/MarkdownEditor.js`). Try them, and make them work where they do not.

Done (Claude, 2026-12-16):

- **Ctrl+Insert and Shift+Insert** (Windows' own Copy and Paste, MaxMark's and MarkPad's): the view leaves them to the browser, as it does Ctrl+C and Ctrl+V; Chrome and Firefox make them Copy and Paste on Windows and Linux, and the view takes the copy and paste events that follow as Ctrl+C's and Ctrl+V's. Shift+Delete, the third, the view already handled (Cut). Nothing in the source changed: a test now checks that the view does not take them (nor turn on overwrite mode, as Insert alone does) and that it answers the copy and paste they give; the manual's chapter 26 and the README's keys list them.
- **The formatting bar after a pen's selection**: the view selects with the mouse events a browser sends after a pen's pointer events, and the bar follows the same events, so a pen's selection gets it as a mouse's does; a test now draws a selection with those events. Nothing changed in the source.
- **A finger**: drawn over the text it moves the page, as on any web page, and a tap puts the caret; nothing selects with a finger, so the bar never shows for one. Recorded in the manual's chapter 38 and in `documents/how-the-editor-works.md`; how a finger should select is a question of its own: the new task "Selecting With a Finger".
- Not tried: the browser's own mapping of Ctrl+Insert and Shift+Insert (key presses sent to the browser pane run no copy or paste, not even Ctrl+C's), a real pen, a touch screen, Firefox, Safari. Tests: 274 (1 new), all passing, and on the minified modules.

## [DONE] Recovery, AutoSave and Recent Documents, Part 3: Recent Documents

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). File > Open Recent, Reopen All Recent Files, Clear Recent Files, and Tools > Reopen last document at startup, where the browser keeps a file's handle (MaxMark's manual, "Opening and saving").

Question (Claude, 2026-12-15): what should WebMark do at start with the documents of the last visit, when Chrome will not let it read their files without asking?

MaxMark opens the documents you had open when it last closed. WebMark can keep each file's handle in the browser, but on a new visit Chrome lets a page read a file again only after asking you, and it may ask only right after a click or a key (unless you once chose "Allow on every visit" for the site). So when WebMark starts, it may be unable to read the last documents' files by itself. Files Chrome already lets it read open at once in every choice below; the question is about the others.

- (a) A bar at the top of the page: "Reopen the 3 documents of your last visit", with a button. One click asks Chrome, and opens them.
- (b) Their tabs open at once, each empty but for its file's name and a button "Read the file", which asks Chrome and reads it.
- (c) Their tabs open at once, with the text they had at the end of the last visit (kept in the browser), and the file read again, asking Chrome, at a click on a bar in the tab or at the first Save.

Recommended: (a). It takes one click for all of them, never shows a text that may be out of date, and comes closest to MaxMark, whose documents open as their files hold them. Assumed until you answer: (a).

A: (a)

Done (Claude, 2026-12-16), after the answer (a): WebMark's recent documents, as MaxMark's (`documents/how-the-editor-works.md`, section 11.1, "Recent documents"; the user manual, chapter 2).

- **File > Open Recent**: the files opened last, newest first, fifteen at most (MaxMark's number at first), a file opened, saved under a new name or whose tab is closed put first; by their files' handles, kept in the browser's storage (`demo/webmark/recent.js`, a store `places` in WebMark's database, whose version is now 2), so only in Chrome and Edge; elsewhere the menu says "(none)". Reopen All Recent Files (the oldest first, the newest in front, those gone taken off in MaxMark's one message) and Clear Recent Files, as MaxMark's. A file whose handle the browser does not let the page read asks it at the menu's click.
- **Tools > Reopen last document at startup** (on at first, as MaxMark's): the tabs with a file, where each was (its selection and how far it was scrolled) and which was in front, kept whenever the page is hidden or left; opened again at the next visit, at once where the browser lets the page read them, and otherwise from the answer's bar at the top of the page ("Reopen the 3 documents of your last visit", Reopen, X), one click asking the browser for all of them.
- Guessed: the tour gives its place to the documents reopened, unless it has been changed, as an empty document gives its place to a file opened (MaxMark opens no new document when it reopens the last ones). A document made from a CSV is not among the last ones until it is saved, as MaxMark's (its file is the `.md` it will be saved as). The menu lists names, not paths, which a page does not know: two files of one name in different folders are two items of one name.
- Tried in the browser pane, which has no file pickers (it is WebMark in Firefox there): WebMark loaded into a frame with stand-in pickers handing it files of the page's own storage (real handles), and the browser's permission given or asked by stand-ins: Open put both files on the list; a page left and opened again reopened both at once, the one in front in front with its selection and scroll as they were, the tour gone; with files the browser would ask about, the bar ("Reopen the 2 documents of your last visit"), whose Reopen asked for both and opened them; the tab behind came back to its place; a closed tab went first; Reopen All with a file deleted said "notes.md no longer exists, and is taken off the list."; Clear left "(none)"; Reopen last document at startup off opened nothing. Not tried: Chrome's own prompts (whether one prompt restores all of the last visit's files, as Chrome's "Allow on every visit" prompt does, or asks for each), Edge, Firefox. Tests: 277 (3 new), all passing, and on the minified modules.

## [DONE] Recovery, AutoSave and Recent Documents

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark recovers unsaved changes after a crash, saves by itself (AutoSave), lists recent documents, reopens the last ones and notices a file that another program changed (MaxMark's manual, "Recovering unsaved changes", "AutoSave", "When another program changes the file"; MarkPad's `MarkPad.AutoSave.pas`). In WebMark: unsaved changes can be kept in the browser's storage; the rest only where Chrome's File System Access keeps a file's handle, and a page is never told that a file changed. WebMark's About box and `documents/how-the-editor-works.md`, section 11.1, say what it leaves out now.

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "Recovery, AutoSave and recent documents, in parts", defines them; Part 5 after "Comparing".

Waiting (Claude, 2026-12-15) for its parts: Parts 1, 2, 4 and 5 are done; "Part 3: Recent Documents" waits for the answer to its question.

Done (Claude, 2026-12-16): its five parts, each a task of its own above, as `documents/how-the-editor-works.md`, section 15, "Recovery, AutoSave and recent documents, in parts", defines them.

## [DONE] Highlighted Code, Part 2: Languages of the User's Own

From "Highlighted Code" (Claude, 2026-12-15). Languages of the user's own, in MaxMark's JSON form, one of a built-in's name taking its place (MaxMark's manual, "Your own languages").

Question (Claude, 2026-12-15): what should WebMark offer in place of MaxMark's languages folder?

MaxMark reads languages of your own from a folder of JSON files, and its Styles > Code Languages menu has Open Languages Folder and Save Built-In Language (a built-in language saved into the folder, to start one of your own from). A web page has no such folder. A page will be able to give the editor languages through an option, in MaxMark's JSON form, whatever you choose here; the question is what WebMark itself offers.

- (a) Styles > Code Languages > Add Language File... picks a JSON file, which WebMark keeps in the browser's storage and lists, each with Remove; Save Built-In Language downloads one of the built-in languages as a JSON file to start from.
- (b) Nothing in WebMark: languages of your own only for pages, through the editor's option.
- (c) A dialog in WebMark where a language's JSON is pasted, kept in the browser's storage.

Recommended: (a). It comes closest to MaxMark's folder and menu, files are where a language is written, and a downloaded built-in is the same start MaxMark gives. WebMark has no Styles menu yet: Code Languages would begin it, and the task "Stylesheets" would add to it. Assumed until you answer: (a), not begun.

A: (a)

Done (Claude, 2026-12-16), after the answer (a): languages of one's own for highlighted code, as MaxMark's (`documents/how-the-editor-works.md`, section 11, "Languages of a page's own for code", and section 11.1, "Styles > Code Languages"; the user manual, chapter 16.3).

- **The editor**: the option and property `codeLanguages`, a list of languages in MaxMark's JSON form, each a file's text (its comments and trailing commas allowed, as MaxMark's JSON reader allows them) or the object it is; a page's language first, one of a built-in's name taking its place, aliases and all, as MaxMark's `CodeLanguages`. Setting it shows the code again, the selection and the history kept; one that is no language throws, in MaxMark's words, and the languages stay as they were. `parseCodeLanguage` and `builtInLanguageFiles()` are exported (`src/markdown/highlighting.js`); the projection and the document state carry the languages (`languages`), so an edit read again in part highlights as a whole reading does.
- **WebMark**: Styles > Code Languages (MaxMark's menu, between Text and Tools; St_yles, as S is Search's): Add Language File... (several at once), kept in the browser and listed in the order of their files' names, as MaxMark reads its folder, each with Remove; Save Built-In Language, each built-in language saved as its file, as MaxMark's (`csharp.json`), or downloaded where the browser saves no file in place.
- Guessed: a file added with the name of one kept already asks, and takes its place, as a file of MaxMark's folder would (two files are two only by their names). A file that is no language is said as MaxMark says one of its folder ("This file is no language, and is left out:", its name and why). MaxMark's Open Languages Folder has no counterpart.
- Tried in the browser pane, WebMark in a frame with stand-in pickers handing it files of the page's own storage: a document's block in the language added colored at once, the bad file refused ("bad.json: A language needs a name."), the language kept for the next visit, a file of the same name asked about and replaced, Remove, and C# saved as `csharp.json` in MaxMark's form; the menu seen. Tests: 279 (2 new), all passing, with `?steps=150` and on the minified modules. Not tried: Firefox, Safari, Edge.

## [DONE] Highlighted Code

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already as a limit, and in `handoff.md`, next steps.

MaxMark colors a block of code by its language, with languages of the user's own (MaxMark's manual, "Highlighted code"; MarkPad has the same). The web shows code in one color. Anything taken from another highlighter is a dependency, which the user decides first (`implementation.md`, sections 2 and 8).

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "Highlighted code, in parts", defines them. MaxMark's highlighter is its own (its `d476083`), so it is ported, with nothing taken from another highlighter.

Waiting (Claude, 2026-12-15) for its parts: Part 1 is done; "Highlighted Code, Part 2: Languages of the User's Own" waits for the answer to its question.

Done (Claude, 2026-12-16): its two parts, each a task of its own above, as `documents/how-the-editor-works.md`, section 15, "Highlighted code, in parts", defines them.

## [DONE] Exporting RTF, Word and E-Books

From "Exporting, Printing and PDF" (Claude, 2026-12-15), which did what its text asked for a browser: a web page, and printing through the browser's own (whose dialog saves a PDF). MaxMark's Export As also writes RTF, Word (`.docx`) and an e-book (`.epub`), and through Pandoc more (MaxMark's manual, "Exporting as a web page, RTF or Word").

Question (Claude, 2026-12-15): should WebMark export as RTF, Word and an e-book too?

A browser can make these files itself, with no library: RTF is text, and Word and e-book files are zip archives of XML, which a small writer of our own (no compression) can put together. That is a fair amount of work, about as much as the web page and printing together, three times over. Pandoc's kinds cannot be done in a page (Pandoc is a program).

- (a) Yes, all three: RTF, Word and an e-book, each with its pictures, as MaxMark's.
- (b) Only RTF and Word, which mail and office programs take; no e-book.
- (c) None: the web page and printing are enough for a page, and Word opens a web page.

Recommended: (c) for now. A web page opens in Word and in every office program, and printing gives a PDF, so most of what the three give is there already; (a) or (b) can come later as their own task. Assumed until you answer: (c), nothing begun.

A: (c)

Done (Claude, 2026-12-16), after the answer (c): nothing built. The decision is recorded in `documents/how-the-editor-works.md`, section 11.1, "File > Export As...", and the user manual says it (chapter 2, of Export As, and chapter 38): a web page and the browser's printing are what is exported; RTF, Word and e-books are not. A change to documents alone: no tests run.

## [DONE] Pictures Pasted or Dropped

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already as a limit (`documents/user-manual.md`, chapter 38).

MaxMark puts in a picture pasted or dropped on a document (MaxMark's manual, "Documents and files", "Pictures"; MarkPad has the same). In a browser a pasted picture has no file: a page would have to say where it goes (a `data:` address, or an event the page answers with an address). Dragging text is not one of MaxMark's (its `Documents/maxmark-editing.md`: the control has none), though chapter 38 lists it among the web's limits.

Question 1 (Claude, 2026-12-16): what should the editor do with a picture pasted or dropped on it?

You paste a screenshot (Ctrl+V), or drop a picture file on the text. MaxMark saves it as a file beside the document (`notes.images/pasted.png`) and writes `![](notes.images/pasted.png)` at the caret. The editor on a web page has the picture, but no place of its own to keep it: today it refuses both, and tells the page nothing.

- (a) The page says where pictures go: it gives the editor a function (an option, `savePicture`) that keeps the picture where the page keeps its files (its server, say) and answers with its address; the editor writes the picture there, at the caret or where it was dropped, one step of Undo. A page that gives none: refused, as now.
- (b) The picture written into the Markdown itself, as a `data:` address: no help from the page, but a screenshot is tens of thousands of characters on one line of the file, and not every Markdown program shows it.
- (c) (a), and (b) for a page that gives no function.

Recommended: (a). Where its files live is the page's to say (most pages upload them), the Markdown stays readable, and no page finds `data:` addresses in its documents unasked. Assumed until you answer: (a), nothing begun.

A: (a) but the function is a callback that receives the bytes and can decide whatever it wants to do with it. It's up to the page to upload or save to storage, or whatever.

Question 2 (Claude, 2026-12-16): where should WebMark keep a picture pasted or dropped on a document?

WebMark can write the file it opened (in Chrome and Edge), but not the folder the file is in, unless you pick that folder once and let the page edit it, which Chrome asks you about.

- (a) In a folder beside the document, as MaxMark's: `notes.images/pasted.png`. The first time, WebMark asks you to pick the document's folder, and remembers it. In Chrome and Edge, for a document that has a file; elsewhere, refused.
- (b) In the Markdown, as a `data:` address, in every browser and in a document with no file; its file grows by the picture's size and a third.
- (c) (a) where it can, and (b) elsewhere.

Recommended: (a). It is MaxMark's own way, the file stays Markdown that other programs show, and the picture is a file you can see beside the document. Assumed until you answer: (a), nothing begun.

A: (a)

Done (Claude, 2026-12-16), after the answers (a), with a callback, and (a): `documents/how-the-editor-works.md`, section 11, "Pictures pasted or dropped", and section 11.1, its WebMark bullet; the user manual, chapters 2, 27, 33 and 38.

- **The editor**: `savePicture`, an option and a property: an async function given each picture pasted (a paste with pictures and no text) or dropped (files that are all pictures), `{ bytes, type, name, kind }`, which does with it what the page will and answers with its address, or `{ address, text, url }`, or null. The pictures are put in at the caret, or where they were dropped, one after another, one step of Undo, as `![text](address)`, in the raw view too; a URL given is where the picture is shown from while the document is open. Without it, as before: a paste of a picture does nothing, and a drop is refused.
- **WebMark**: the picture written into the document's pictures' folder, as MaxMark's (`notes.md` has `notes.images`): a picture of the clipboard as `pasted.png`, `pasted-2.png`..., a file dropped by its own name; the first time WebMark asks for the document's folder and remembers it (in the browser's storage, with the twenty picked last), and a document never saved is asked to be saved first, in MaxMark's words; Chrome and Edge only, elsewhere refused and said so. The picture shows from its bytes while the document is open.
- Guessed: a picture of the clipboard is told from a file by the name Chrome gives it ("image.png"), as a page is given no other sign; a picture copied as files in Explorer is saved by its name. Undo takes the picture out of the text and leaves its file (MaxMark's deletes the file it saved): a page is told nothing of an undo, so the editor cannot say. Pictures already in a document still do not show in WebMark (a page cannot load a file by its address), only those pasted or dropped while it is open.
- Tried in the browser pane, WebMark in a frame with stand-in pickers and the page's own storage as the disk: a paste asked for the folder once, wrote `notes.images/pasted.png` and `pasted-2.png` and showed both; a drop put `![shot](notes.images/shot.png)` where it was dropped, and opened no tab; the next visit wrote `pasted-3.png` without asking; an unsaved document asked to be saved first, and No left it. Not tried: Chrome's real folder picker and its prompts, a real screenshot, a real drag from Explorer, Firefox, Safari. Tests: 280 (1 new), all passing, with `?steps=150` and on the minified modules.

## [DONE] Stylesheets

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark's stylesheets set the look of a document, its fonts and its styles, with Document Styles and the user's own stylesheets (MaxMark's manual, "Stylesheets"; MarkPad has the same). The web has its themes and the page's CSS. A format for them that a page loads is the user's to decide.

Question (Claude, 2026-12-16): should the editor read MaxMark's stylesheets, and what should WebMark offer for them?

MaxMark's look is a stylesheet in JSON (`document-style.json`: fonts, sizes, colors and room for each kind of paragraph, for the formatted and the raw view, as shown and as printed), which Styles > Document Styles... edits in a dialog and Styles > Stylesheets loads and saves; MarkPad reads the same files. The editor on the web takes its look from a theme (`'light'`, `'dark'`, or an object of values such as `fontFamily` and `headingColor`) and from the page's own CSS.

- (a) The editor reads MaxMark's stylesheet JSON (an option and a property, `stylesheet`), so that a page and WebMark use the same files as MaxMark and MarkPad; WebMark gets Styles > Stylesheets (Load Document Stylesheet..., Save Document Stylesheet As..., Save Built-In Stylesheet...), kept in the browser for each theme. The Document Styles dialog would be a task of its own after it.
- (b) No new format: the page's CSS stays the editor's stylesheet; WebMark gets Styles > Load CSS... and Save CSS As..., kept in the browser.
- (c) Nothing: the themes and the page's CSS are enough for a page, and WebMark leaves stylesheets out, as now.

Recommended: (a). One stylesheet then works in all three editors, as MaxMark's and MarkPad's already share theirs, and the view's paragraph styles are already the WPF control's. It is a large task, to be split in parts. Assumed until you answer: (c), nothing begun.

A: This is a web component - don't introduce local dependencies. Everything must be negotiated between the component and its host page. The host page provides the stylesheet that covers the editor.

Done (Claude, 2026-12-16), after the answer: nothing built. The editor's look stays its stylesheet in the page, which the page's own CSS covers (as decided on 2026-11-03); MaxMark's and MarkPad's stylesheet files are not read, and WebMark offers none. The decision is recorded in `documents/how-the-editor-works.md`, sections 10 and 15, and the user manual says it (chapter 35). WebMark's About box already lists stylesheets among what it leaves out. A change to documents alone: no tests run.

## [DONE] Bookmarks Kept Between Visits

From "Bookmarks" (Claude, 2026-12-16), which made them in WebMark for as long as a tab is open, and kept them through Reload from Disk. MaxMark and MarkPad keep a file's bookmarks with the file, in a stream of its own that other programs do not see, so that opening the file again brings them back (MaxMark's manual, "The bookmarks panel"; MaxMark's did not keep them until its user asked, on 2026-12-03).

Question (Claude, 2026-12-16): should WebMark keep a document's bookmarks between visits, and how should it know the file again?

Say you mark "Costs" in `plan.md`, close the page, and open `plan.md` again tomorrow: today the bookmark is gone. A page cannot write MaxMark's stream, nor anything beside a file. It can keep the bookmarks in the browser's own storage, and find them again by the words of their lines when the file is opened, as MaxMark finds them in its stream.

- (a) Kept in the browser, by the file itself where Chrome or Edge give the page a handle to it (File > Open there), and by its name elsewhere (Firefox, a dropped file).
- (b) Kept in the browser, by the file's name alone, in every browser: two files of one name in different folders share their bookmarks.
- (c) Not kept: they last while the tab is open, as now.

Recommended: (a). It comes closest to MaxMark's, whose bookmarks are the file's own, and a name alone mixes up files of one name. Either way they stay in that browser, on that computer. Assumed until you answer: (c), as now, nothing begun.

A: No bookmarks. Document this as a known difference with the other editors.

Done (Claude, 2026-12-16), after the answer: nothing built. Read as (c): WebMark's bookmarks last while the tab is open (and through Reload from Disk), as they did, and are not kept between visits. The known difference from MaxMark and MarkPad, which keep them beside the file, is recorded in `documents/how-the-editor-works.md`, sections 11.1 and 15, and in the user manual, chapters 2 and 38. A change to documents alone: no tests run.

## [DONE] Selecting With a Finger

From "Ctrl+Insert, Shift+Insert and the Formatting Bar by Touch" (Claude, 2026-12-16). In MaxMark and MarkPad a finger drawn over the text selects it, as the mouse does, and the formatting bar shows beside it (MaxMark's `SelectionBar`: "a selection made with the mouse, a pen or a finger"). In the editor on the web a finger drawn over the text moves the page, as on any web page, and a tap puts the caret: nothing selects with a finger, so the bar never shows for one (`documents/user-manual.md`, chapter 38).

Question (Claude, 2026-12-16): how should a finger select text in the editor on a touch screen?

- (a) As the text boxes of phones and tablets do: a long press selects the word under the finger, with two handles to drag its ends, and the formatting bar beside it; a finger drawn over the text still moves the page.
- (b) As MaxMark's: a finger drawn over the text selects, as the mouse does; the page moves by its scroll bar, or two fingers.
- (c) Nothing: a finger puts the caret and moves the page, and the keyboard selects, as now.

Recommended: (a). It is what people do on a phone or a tablet, in every text box, and a finger still moves the page; (b) would surprise them there. Neither can be tried in the browser pane here, which has no touch: it needs a touch screen. Assumed until you answer: (c), as now, nothing begun.

A: (a)

Done (Claude, 2026-12-16), after the answer (a): `documents/how-the-editor-works.md`, section 4, "A finger's selection", and section 11, "The formatting bar"; the user manual, chapters 8.2 and 38.

- **A long press** of a finger on the text (half a second, the finger still) selects the word under it, as the text boxes of phones and tablets do, with a handle under either end of it; the formatting bar shows over the selection, or under its end's handle where there is no room above. A finger drawn over the text still moves the page, and a tap still puts the caret.
- **A handle dragged** moves its end of the selection, the other end staying; the bar goes while it is dragged and comes back when it is let go.
- The browser's own answer to a long press is stopped: its menu, its selection of the text, its callout, and any mouse event it sends after.
- Guessed: half a second for a long press, and 10 pixels a finger may move and still press (phones' own are about so); the handles' look (a stem and a dot in the caret's color, as Android's are drawn). The view raises `touchselect` and `touchhandle`, which the editor answers with its bar; a page may listen to them too.
- Tried only by the events a browser sends for a finger (pointer events of the kind `touch`), in the browser pane, and by a test: the word selected, the handles, the bar over or under it, a handle dragged to the end of the next words, a moved finger selecting nothing, a tap putting the caret. Not tried: a touch screen, a phone, a tablet, the soft keyboard (focusing the text on a long press shows it on a phone), Safari on iOS. Tests: 281 (1 new), all passing, with `?steps=150` and on the minified modules.

## [DONE] Recent Files in the Quick Switcher

From "Recovery, AutoSave and Recent Documents, Part 3: Recent Documents" (Claude, 2026-12-16; the user: "Add and process"). MaxMark's File > Quick Switcher... lists the documents open in tabs, then the files opened recently, then the Markdown files of the book or the folder (MaxMark's manual, "File > Quick Switcher..."). WebMark's lists only its tabs: now that it keeps the recent files, it can list them too, after the tabs, a file chosen opened as File > Open Recent opens it.

Done (Claude, 2026-12-16): WebMark's File > Quick Switcher... lists, after the open tabs (each now said to be "open", as MaxMark's are), the recent files that are not open in a tab, each once (`documents/how-the-editor-works.md`, section 11.1, "File > Quick Switcher..."; the user manual, chapter 2). One chosen opens as File > Open Recent opens it, and Go Back comes back from it; Tab puts its name in the box; Shift+Enter opens one of the name typed. MaxMark's folder beside a recent file, and the Markdown files of the folder of the document in front, a page does not know.

- Tried in the browser pane, WebMark in a frame with stand-in pickers and files of the page's own storage: two of three files opened and closed were listed after the tabs, the last closed first; "bn" found "beta notes", and Enter opened it. Tests: 281, all passing, and on the minified modules (no test of its own: the switcher is WebMark's page, which the tests do not load).

## [DONE] Insert > Image From File... in WebMark

From "Pictures Pasted or Dropped" (Claude, 2026-12-16; the user: "Add and process"). MaxMark's Insert > Image From File... picks a picture, copies it into the document's pictures' folder and puts it in, pointing at the copy; a document never saved is asked to be saved first (MaxMark's manual, "Pictures"). WebMark keeps pictures pasted or dropped so now: the same, from a file picked, through the editor's `savePicture`.

Done (Claude, 2026-12-16): WebMark's Insert > Image From File... (`documents/how-the-editor-works.md`, section 11.1; the user manual, chapters 2, 29 and 33), before Insert > Image..., which asks for an address (MaxMark's Image File Reference...). A picture picked (MaxMark's kinds: PNG, JPEG, GIF, BMP, TIFF, WebP, SVG) is copied into the document's pictures' folder by its own name, as one dropped is, and put in at the caret; a document never saved is asked to be saved first, and the folder asked for the first time, as for pictures pasted.

- The editor's new `insertPictures(files)` hands pictures a page has to `savePicture`, their `kind` `'insert'`, and puts them in as pasted ones are.
- Not as MaxMark's: a picture picked from the pictures' folder itself is copied as another (`shot-2.png`), where MaxMark points at it as it is (a page is given the picture's bytes, not where it is).
- Tried in the browser pane, WebMark in a frame with stand-in pickers: `shots/cat photo.png` picked, the folder asked for, `notes.images/cat photo.png` written and `![cat photo](<notes.images/cat photo.png>)` put in at the caret. Tests: 281 (the `savePicture` test now covers `insertPictures`), all passing, and on the minified modules.

## [DONE] A Document's Own Pictures Shown From Its Folder

From "Pictures Pasted or Dropped" (Claude, 2026-12-16; the user: "Add and process"). MaxMark shows the pictures a document points at on the disk, `notes.images/shot.png`. WebMark shows only those pasted or dropped while the document is open, as a page cannot load a file by its address; where it has the document's folder (picked for pictures, and remembered), it can read the others from it and show them.

Done (Claude, 2026-12-16): `documents/how-the-editor-works.md`, section 11, "Pictures a page shows", and section 11.1, "A document's own pictures"; the user manual, chapters 2, 27, 29 and 33.

- **The editor**: `loadPicture`, an option and a property, an async function given a picture's address as the Markdown has it, which answers with a URL to show it from (or null, for the address to be loaded as ever); asked once for each address, the pictures drawn again as it answers. `refreshPictures()` asks again for those it gave nothing for.
- **WebMark** reads a picture relative to the document (`notes.images/cat%201.png`) from the document's folder and shows it from its bytes, where it has the folder and the browser lets it read it; until then a bar at the top of the page, "The pictures of notes.md are in its folder, which WebMark may not read yet.", whose Show Pictures asks the browser for a folder kept from before, or for the folder to be picked (and remembers it, with the folders picked for pictures pasted); its X leaves them.
- Guessed: the bar, as the one of the last visit's documents, since a browser lets a page read a folder only after a click (MaxMark shows them with nothing asked); the folder asked for reading only, which a picture pasted later asks for writing too. A picture above the document's folder (`../shared/x.png`) is not read. The pictures' URLs are let go only with the page.
- Tried in the browser pane, WebMark in a frame with stand-in pickers and permissions: the bar, Show Pictures picking the folder and the picture shown; the next visit, a folder the browser lets the page read shown at once, with no bar; one it asks about, the bar, and the browser asked to let it read, no folder picked. Tests: 282 (1 new), all passing, and on the minified modules. Not tried: Chrome's real prompts, Edge.

## [DONE] BUG: Enter at End of List

Pressing Enter at the and of a list, just before a heading, instead of inserting a new list item, jumps the caret randomly and causes a scroll. Desktop editors don't suffer from this bug.

The bug was noted in SheepDog editing TO-DO of STEAM project (trying to add a paragraph after the paragraph ending with "assume clearing `>= L` and per-level style tracking.".

Done (2026-12-17):

- **The cause**, in the view, not in Enter: where an edit changed how many paragraphs there are, the view worked out the tops of the paragraphs again from the edited one, but left that one's own top 0 (`_ensureTops` kept the tops before it, not its own). Every paragraph from there on was then counted from the top of the document, and the caret's line, deep in a long one, was scrolled to there; the caret was drawn where the view thought the line was. In a short document the view's next layout hid it, so it showed only some way down a document: the end of a list before a heading, a paragraph before a code block (the STEAM TO-DO), any Enter, Backspace that joins two paragraphs, a paste of paragraphs or an Undo. Under a table it was worse, the table's first row being the paragraph counted from. The Markdown itself was always right.
- **The fix**: `_ensureTops` (`src/view/VirtualTextView.js`) keeps the top of the first paragraph that may have moved too; TinyPad and every edit of the Markdown editor go through it. `documents/how-the-editor-works.md`, section 4.4, says so.
- **SheepDog** has a copy of the editor of its own (`SheepDog/.../editor/view/VirtualTextView.js`), which keeps the bug until it is copied from here again: not changed here, being another project.
- Tried in the browser pane, with the pane in sight, in the editor's demo with the user manual (2,579 paragraphs): Enter at the end of the list before "25. Zoom", at the end of the paragraph under that chapter's table, Backspace after it and Undo, each with the view staying where it was and the caret in sight; before the fix, each scrolled to the top. Also tried in WebMark's tour (a list before a heading, the heading folded or not), where the document is short and nothing went wrong before either.
- Tests: 283 (1 new: a paragraph added deep in a long document by the view's own Enter and by a host's edit in a batch, the view not scrolled away, the caret in sight, each paragraph's top the one above it and its height; it fails without the fix), all passing, with `?steps=150` and on the minified modules. The formatting bar's test ("12 pixels above where it was let go") failed by a pixel in the pane at a zoom of 108%, without the fix too: its two positions were rounded apart; it now allows a pixel.
- Not tried: Firefox, Safari, Edge, a phone.

## [DONE] Heading Up/Down

Clicking Up/Down keys in a heading that is word-wrapped is ignored: the cursor does not move up and down into the wrapped heading lines, treating the whole heading as a single line. This works correctly in a normal paragraph that is word-wrapped: the caret moves up and down one-line-at-a-time, as it should.

Done (2026-12-17):

- **The cause**, in the view's hit test (`_hit`, `src/view/VirtualTextView.js`), which finds the line under a point: it took every character whose rectangle overlapped the nearest one's by more than a pixel to be on its line. A heading's line height is 1.25 (`src/markdown/stylesheet.js`), and Segoe UI's letters stand 1.33 high, so in a wrapped heading the letters of one line overlap those of the next: in a 32-pixel Heading 1 the lines are 40 pixels apart and the letters 42.6 high. Down from the first line then hit two lines at once, found no other line of the heading, and went to the next paragraph; Up from the last did the same; End and Home could take the next line's end or start. A paragraph's 1.45 is more than its letters, which is why it worked there.
- **The fix**: a function of the view's, `onSameLine`, by which two rectangles are on one line when they overlap by more than half the shorter, the rule the selection's rectangles were already merged by (`mergeLines`), is now used by the hit test too, and for where the selection is drawn over a paragraph's end. It is in the view, so TinyPad, clicks, Home, End and Page Up and Down have it as well. `documents/how-the-editor-works.md`, section 4.6, says so.
- **SheepDog**'s own copy of the editor (`SheepDog/.../editor/view/VirtualTextView.js`) keeps the bug until it is copied from here again: not changed here, being another project.
- Tests: `view.test.js` has a new test, "Up, Down and End in a wrapped heading whose lines stand closer than its letters are high" (a 32-pixel heading with a line height of 1, so that its lines overlap in any font: Down a line at a time, Up back, End on the first line, Up from it to the paragraph above). It fails without the fix ("Down 1: still in the heading: expected 1, got 2"). Every suite passes with `?steps=150` (283, before the minified copy was made again, which the staleness test then asked for), and on the minified modules (284).
- Tried in the browser pane (Chrome), in `demo/editor.html`: a wrapped Heading 2 and Heading 1, with the keys pressed: Down to its second and third lines, Up back, End at the end of the second line; a selection over three of its lines drawn as three. The pane was not in sight (the session was not open in a window), which does not matter for a hit test.
- Not tried: Firefox, Safari, Edge, a phone, a Mac.

## [DONE] BUG: Caret off The Top Edge

Pressing Up repeatedly runs the caret off the top edge of the editor - it disappears.

Done (2026-12-18):

- **The cause**: WebMark folds the front matter away (its style hides it, `foldHiddenParagraphs`), and the tour begins with it. Up on the first line that shows went to the document's start (`_vertical`, `src/view/VirtualTextView.js`), the `---` of the front matter, where the caret has no place to be drawn. Up and Down step over what is folded between paragraphs, and Ctrl+Home over a paragraph its style hides, but this case had been left out, and so had a table's edges: out of a table whose next paragraph was folded away, Up and Down did not move at all.
- **The fix**, as MaxMark's `SkipFolded` (MarkdownTools' `VirtualTextView.Outline.cs`, which every arrow key's target goes through, back first for Up): Up on the first line that shows goes to its start, and out of a table to the next paragraph that shows (`_shownFrom`). `documents/how-the-editor-works.md`, section 4.8, says so.
- **Found on the way, and fixed with it**: the hit test failed on a picture not loaded yet, 0 pixels high (the first Up through the tour, before its pictures had loaded, raised "Cannot read properties of undefined (reading 'image')"). On a line of its own it had failed before too; beside text only since "Heading Up/Down" (f711b79), whose `onSameLine` put a 0-pixel rectangle on no line. It now takes an overlap of half the shorter at least, not more than half, so that such a picture is on the line it lies in and on its own (section 4.6).
- **SheepDog**'s own copy of the editor keeps both until it is copied from here again: not changed here, being another project.
- Tests: `view.test.js` has two new tests, "Up on the first line that shows, under paragraphs folded away, and out of a table at their edge" and "a picture not loaded yet, 0 pixels high: Up and Down to its line and over it". Without the fix the first fails ("expected {paragraph 3, index 0}, got {paragraph 0, index 0}") and the second throws; with the view from before f711b79 the second throws too. Every suite passes with `?steps=150` (286) and on the minified modules (286).
- Tried in the browser pane (Chrome), in WebMark's tour, with the keys pressed: from the end, Up a hundred times: the caret at the start of "A tour of WebMark", drawn; Up again: there still; Down, then Up: back on the heading. The pane was not in sight (the session was not open in a window), which does not matter for these moves.
- Not tried: Firefox, Safari, Edge, a phone, a Mac.

## [DONE] BUG: Code Unreadable in the Dark Theme

![dark-code-tokens](TO-DO.images/dark-code-tokens.png)

Highlighted code is partly unreadable in the dark theme, as in the picture (an XML block, in SheepDog's Dark). The dark theme gives colors to five kinds of token only, MaxPad's built-in dark ones (keyword, string, comment, number, function: `src/markdown/stylesheet.js`), and the other eight keep the light theme's colors on the dark code background: `tag` dark red (#800000), `property` and `variable` navy (#001080), `operator` black, and `type`, `constant`, `attribute` and `preprocessor` too dark as well. Give the dark theme a readable color for each kind of token.

MaxMark's and MarkPad's built-in dark stylesheets have the same gap (MarkdownTools' task "BUG: Code Unreadable in the Dark Stylesheet (MaxMark)", Delphi.Markdown's "BUG: Code Unreadable in the Dark Stylesheet (MarkPad)"), and their colors are the ones this theme follows, so the three should get the same colors. SheepDog works around it in its own stylesheet (SheepDog's commit 6208e52) with Visual Studio's dark theme's: type #4ec9b0, constant #4fc1ff, preprocessor #9b9b9b, attribute #9cdcfe, tag #569cd6, property and variable #9cdcfe, operator in the text's color.

Added by Claude at the user's request, 2026-12-17, from SheepDog's task "BUG: Code Syntax Unreadable".

Done (2026-12-18):

- **The colors**, MaxMark's and MarkPad's, so that the three are the same: their tasks were done first (MaxMark's `58d6440`, MarkPad's `f972855`), with Visual Studio's dark theme's colors, as SheepDog has them. In the dark theme (`src/markdown/stylesheet.js`): type #4ec9b0, constant #4fc1ff, preprocessor #9b9b9b, attribute, property and variable #9cdcfe, tag #569cd6, and an operator in the code's own color (`inherit`, where MaxMark says its code's #E0E0E0). The five that had colors keep them; the light theme is as it was. The user manual ("Highlighted code") and `documents/how-the-editor-works.md` (Highlighted code, in parts) say so.
- Tests: `editor.test.js` has a new test, "highlighted code in the dark theme: every kind of token in a color that reads on the code, 3:1 at least, an operator in the code's own", as MaxMark's `StylesheetServiceTests` checks its dark look: each of the 13 kinds against the code's background (#2a2c30). Without the fix it fails: tag 1.28, property and variable 1.08, operator 1.50, constant 2.72, attribute 2.89. The 3:1 is MaxMark's guess, WCAG's least for large text. Every suite passes (287), and on the minified modules (287).
- Seen in the browser pane (Chrome), in `demo/editor.html` in the dark theme: an XML block (the declaration, a comment, tags, attributes, values, an entity) and a C# one (a `#region`, keywords, types, numbers, a string, a comment), every token readable.
- **SheepDog** has its own workaround in its own stylesheet (its `6208e52`), in the same colors; its copy of the editor gets these when it is copied from here again.
- Not tried: Firefox, Safari, Edge, a phone, a Mac.

## [DONE] BUG: Copy and Paste Loses Formatting

The bug has already been fixed in MarkPad and MaxMark. Fix it here.

Done (2026-12-18):

- **As MaxMark and MarkPad fixed it** (MaxMark's `616c901`, MarkPad's `5522e45`, their user's answer (c), "A choice in Tools > Options: Copy gives other programs the Markdown, or the text as it reads", and "Default is copy as markdown"): Copy in the formatted view gave programs that take plain text, Notepad++ among them, the text as it reads, `bold`, and the Markdown's marks were lost there. Its plain text is now the Markdown, `**bold**`; mail and Word still take it formatted, from its HTML, and a paste in the editor still takes its Markdown.
- **The choice**: a new option and property of the editor, `copyTextAsItReads` (off by default), and `copy-text-as-it-reads` of the element, give the text as it reads again. WebMark has it in **Tools > Copy gives programs that take plain text**: The Markdown (to begin with) or The text as it reads, MaxMark's words, for every tab, remembered; no access key, as the two items above it from MaxMark's Options have none. `copyMarkdown` is as it was: the Markdown alone, without the HTML.
- Guessed, for you to overrule: the option's name, `copyTextAsItReads`, after MaxMark's setting `CopyTextAsItReads`; the choice in WebMark's Tools menu, which has no Options dialog.
- Paste as Plain Text (Ctrl+Shift+V) pastes the plain text, now the Markdown of a copy from the editor, which is read as Markdown as any pasted text is: so it keeps the formats of a copy from here, as MaxMark's does.
- Tests: `editor.test.js`'s clipboard tests now expect the Markdown as the text, and the text as it reads with `copyTextAsItReads` (the copy events, and the page's menu through a `ClipboardItem`, Paste as Plain Text in both ways); `element.test.js`'s attributes test has `copy-text-as-it-reads`. All 287 tests pass with `?steps=150`, and on the minified modules (`?minified`).
- Tried in the browser pane (Chrome), in WebMark: the Tools menu's new submenu, its check on The Markdown; The text as it reads chosen, kept, and a copy of the tour's **bold text** giving `bold text`, its HTML and its Markdown; The Markdown chosen again, `**bold text**`. Not tried: a paste into Notepad++ or Word from the system clipboard (the browser pane gives a page no clipboard), Firefox, Safari, Edge, a phone, a Mac.
- SheepDog's own copy of the editor gives the text as it reads until it is copied from here again.

## [DONE] Support Tables

The following table does not seem to be supported:

| Shared Path (`libraries\Native.UI.Shared\`) | Extracted From (`libraries\Native.UI.Windows\src\`) | Notes | |---|---|---|
| `Core\Component.cs` | `Core\Component.cs` | Two-tree `Owner` + `Link<T>` hub |
| `Core\Enums.cs` | `Core\Enums.cs` | Add `KeyModifiers.Primary`, `PlatformKind`, `ThemePreset` |
| `Core\Actions.cs` | `Core\Actions.cs` | `Action`, `ActionList`, `KeyGesture` |
| `Core\RelayCommand.cs` | `Core\RelayCommand.cs` | Zero-reflection command |
| `Drawing\Geometry.cs` | `Drawing\Geometry.cs` | `Color`, `Point`, `Size`, `Rect`, `PointF`, `SizeF`, `RectF`, `Padding`, `Matrix3x2` |
| `Drawing\SvgParser.cs` | Split pure XML/path parser out of `Drawing\SvgDocument.cs` | Keeps SVG rendering over public `Canvas` API |
| `Drawing\Themes.cs` | `Drawing\Themes.cs` | `ThemePalette` + `MacLight`/`MacDark`/`AdwaitaLight`/`AdwaitaDark` presets |
| `Layout\LayoutEngine.cs` | `Layout\LayoutEngine.cs` | `DpiScale`, `DockAnchorLayout`, `FlowLayout`, `GridLayout`, `SplitLayout` |
| `Layout\WpfLayouts.cs` | `Layout\WpfLayouts.cs` | `StackLayout`, `WrapLayout`, `DockPanelLayout`, `BorderLayout`, `ViewboxLayout` |
| `Data\MvvmBinding.cs` | `Data\MvvmBinding.cs` | `ObservableValue<T>`, `Observable*`, `ObservableList<T>`, `DataBinder` |
| `Data\GridModel.cs` | Split pure model out of `Data\DataBindingAndGrid.cs` | `BindingSource`, `IBindingList`, `DataColumn`, `GridModel` |
| `Animation\Animations.cs` | `Animation\Animations.cs` | `Easing`, `Interpolate`, `Float/Color/RectAnimation`, `Storyboard` |
| `Editing\TextDocument.cs` | `Editing\TextDocument.cs` | Line buffer, undo/redo, selections |
| `Editing\SyntaxHighlighting.cs` | `Editing\SyntaxHighlighting.cs` | Token styles and line cache |
| `Editing\LanguageLexers.cs` | `Editing\LanguageLexers.cs` | C#, Pascal, XML/Nuiform, JSON, Markdown lexers |
| `Editing\FoldingAndMarkers.cs` | `Editing\FoldingAndMarkers.cs` | Folding regions, bookmarks, diagnostics |
| `Design\NuiformMarkup.cs` | `Design\NuiformMarkup.cs` | `.nuiform` v2.1 XML parser + `Framework` root attribute |
| `Design\NuiformCodeGen.cs` | `Design\NuiformCodeGen.cs` | Parameterized by `NuiformTargetFramework` (`Windows` / `Multiplatform`) |
| `Design\CodeBehindSync.cs` | `Design\CodeBehindSync.cs` | Dual-file C# & Pascal event stub synchronizer |

Done (2026-12-18):

- **The cause, in the editor**: a code span that ends in a backslash, as a path in code does (`` `libraries\Native.UI.Shared\` ``), ran on in a table row over the pipes after it, so the header row had a cell too few and the table was none; in a body row the cells ran together. The parser's row splitter (`rowOf`, `src/markdown/parser.js`) took the backslash for an escape of the backtick after it, but a backslash escapes nothing in a code span (CommonMark), and Markdig, MaxMark's and MarkPad's reading, closes the span there. Fixed: the table shows, its paths in code, as Markdig reads it (MaxMark itself was not run).
- **The cause, in the text above**: its header row and its delimiter row (`|---|---|---|`) are not on lines of their own. Between them is an invisible U+2028 (Line Separator), not a line break, and CommonMark and Markdig take only a line feed or a carriage return for one, so the table as written here is no table in this editor, MaxMark, MarkPad or GitHub, fixed or not. The formatted view draws a U+2028 as a line break, which hides that; the raw view shows it as a small box, as MaxMark's does. With a line break in its place, it is a table. Left as it is, as the user's text.
- Tests: `parser.test.js`'s tables test has the table's own paths in code (its header and a row), a code span of a backslash alone, an escaped backtick outside a code span (no code span, its pipes cells' edges) and a code span's pipe (text, as Markdig's). It fails without the fix ("got paragraph"). All 287 tests pass with `?steps=150`, and on the minified modules (`?minified`).
- Seen in the browser pane (Chrome), in `demo/editor.html`: the whole table, the U+2028 made a line break, is a table of 19 rows under its header, its paths in code; as written here, a paragraph, as Markdig reads it. Not tried: Firefox, Safari, Edge, a phone, a Mac.
- SheepDog's own copy of the editor has the bug until it is copied from here again.

## [DONE] BUG: Deleting a Paragraph

Create a document with three paragraphs; select the middle one. Press Del. Instead of the paragraph being deleted, it remains (but empty) AND a new paragraph is inserted below it. Expected: The paragraph is removed compketely. This is specific to the Web editor. MaxMark and MarkPad work correctly.

Done (2026-12-19):

- **The cause**: Shift+End stopped at the end of the paragraph's text. Delete then took the text alone, and the blank lines before and after it were left, which show as two empty paragraphs (`First paragraph.\n\n\n\nThird paragraph.`). MaxMark and MarkPad have a rule this editor lacked: on a paragraph's last line, Shift+End selects on past the paragraph's end, to the next paragraph's start, as a word processor selects the ¶ (MaxMark's `3ab6f07`, your rule of 2026-09-23, `ExtendPastLineEnd`; MarkPad's the same). Delete over such a selection already took the paragraph whole, its blank line with it.
- **The fix**, in the view (`src/view/VirtualTextView.js`): Shift+End on a paragraph's last line goes on to the start of the next paragraph that shows (`_selectPastLineEnd`). It stops as theirs does: at the end of the last paragraph, of a table cell or before one, and before a line break that ends the line. Hidden syntax after the text (a closing `**`) counts as the end. Paragraphs folded away after it are stepped over, as Shift+Right steps over them. The caret is drawn just after the selected end, on the paragraph's own line, until it moves (`_caretDrawnAt`), as MaxMark's `29ad989` and MarkPad's draw it. The highlight already showed the end's cell. Delete now leaves `First paragraph.\n\nThird paragraph.`, the caret at the start of `Third`; a list item's marker and a heading's `#` go with their text.
- **Not changed**: a triple click still selects a paragraph's text without its end, as MaxMark's and MarkPad's do by their source, and Delete after it still leaves the empty lines, in all three. `TO-DO.md` asks what it should do ("Delete After a Triple Click"). A drag from the paragraph's start into the next one, Shift+Down, and a drag from the end of the paragraph before already deleted it whole.
- **Guessed**: on a Mac, Cmd+Shift+Right stays as it was, to the end of the line only, as a Mac's own text fields do; End (Fn+Right) with Shift takes the end there too.
- **Tests**: `view.test.js` has MaxMark's cases (the end taken, Delete taking the paragraph, the caret drawn after the end until it moves; End alone, the last paragraph, a wrapped line, a line break, hidden text after the end, a table's cells), and one where the paragraph after it is folded away. `editor.test.js` has Shift+End and Delete on your three paragraphs, a list item, a heading and a paragraph that ends in bold, each with one undo. All 290 tests pass with `?steps=150`, and on the minified modules (`?minified`).
- **Tried** in the browser pane (Chrome), in `demo/editor.html`, with real keys: a click in the middle paragraph, Home, Shift+End (the paragraph and its end highlighted, the caret after the end), Delete (`First paragraph.`, `Third paragraph.`). Not tried: Firefox, Safari, Edge, a phone, a Mac.
- `documents/how-the-editor-works.md` (section 4.8, a sentence of section 8 on Shift+Right, the test table), `documents/user-manual.md` (section 9.1) and `README.md` (the keys) say so. SheepDog's own copy of the editor has the bug until it is copied from here again.

## [DONE] Delete After a Triple Click

Found with "BUG: Deleting a Paragraph" (in `DONE.md`): a paragraph selected with Shift+End is now deleted whole, as in MaxMark and MarkPad. A triple click selects a paragraph differently: its text only, without its end. Delete after it leaves the paragraph's place empty: of `First`, `Second`, `Third`, a triple click on `Second` and Delete leave `First`, two empty paragraphs, `Third`. MaxMark and MarkPad do the same, by their source (their triple click selects the paragraph "without its end"); they were not tried. If you selected the paragraph with a triple click when you found the bug, this is the part that is not fixed.

What should a triple click and then Delete do?

- **(a)** The triple click selects the paragraph with its end, as Word's does and as Shift+End now does: Delete and Ctrl+X take it whole. Text typed over it replaces its text and keeps the paragraph, as in Word.
- **(b)** The triple click stays as it is, but Delete and Ctrl+X over the whole text of a paragraph, however it was selected (a drag too), take the whole paragraph. Text typed over it replaces its text.
- **(c)** Leave it as it is, as MaxMark and MarkPad do.

I recommend (a): the highlight then shows that the end is selected, as after Shift+End, and a paragraph whose text you drag over and delete stays, empty, as in a word processor. MaxMark and MarkPad would need the same change to stay alike. Until you answer, it stays as it is, (c).

A: (a)

Done (2026-12-19):

- **A triple click** now selects the paragraph with its end, where Shift+End would: from its start to the start of the next paragraph that shows, the end's cell highlighted and the caret drawn just after it (`src/view/VirtualTextView.js`: `_pastParagraphEnd`, shared with Shift+End). In the last paragraph, in a table's cell and in the paragraph just before a table it selects the text alone, as Shift+End stops there.
- **Delete, Backspace and Ctrl+X** after it take the whole paragraph, its blank line with it: `First paragraph.`, `Third paragraph.` is left of your three.
- **Typed or pasted over it**, the paragraph's text alone is replaced and the paragraph stays what it was, as in Word: `- one`, `- two`, `- three` with `two` triple-clicked and `X` typed is `- one`, `- X`, `- three`; a heading keeps its `#` (and its closing `##`, or a setext heading its underline), a quote its `>`. The view gives the selection back the paragraph's end before it types, and tells the Markdown controller so, which leaves the block's marker out too (`paragraphTextOf`, `src/markdown/commands.js`). Without that, typing over a triple-clicked item replaced its marker too, and the line became more of the item above (as it did before this change).
- **Guessed**: this applies to the selection the triple click made, as long as it is unchanged. The same range made with the keys (Shift+End from a paragraph's start, Shift+Down) is still typed over as it is, as MaxMark and MarkPad type over Shift+End's selection: what follows joins what is typed. A drag after the triple click extends it as before, by whole paragraphs, and is typed over as it is.
- **MaxMark and MarkPad differ** now: their triple click selects the text alone, and Delete after it leaves the paragraph's lines, empty (by their source, not tried). They would need the same change to stay alike; nothing was changed there.
- **Tests**: `view.test.js` (the paragraph and its end, the caret after it, Delete, typing over, the last paragraph, the same range made with the keys) and `editor.test.js` (Delete and one undo; typed over: a paragraph, an item, an ATX and a setext heading, a quote; pasted over an item; before a table and in a cell, the text alone). All 292 tests pass with `?steps=150`, and on the minified modules (`?minified`).
- **Tried** in the browser pane (Chrome), in `demo/editor.html`, with real triple clicks: the middle paragraph selected with its end, `New` typed over it (`First paragraph.`, `New`, `Third paragraph.`), then a triple click and Delete (`First paragraph.`, `Third paragraph.`); an item, an ATX heading and a setext heading typed over, each keeping its kind; the last paragraph, its text alone. Not tried: Firefox, Safari, Edge, a phone, a Mac.
- `documents/how-the-editor-works.md` (sections 4.7 and 4.8, the commands table of section 7.2, the test table), `documents/user-manual.md` (sections 9.1 and 9.2) and `handoff.md` say so. SheepDog's own copy of the editor gets it when it is copied from here again.

## [DONE] BUG: No Letters Typed With Google Input Tools

(The user, 2026-12-29, by way of the session that found it in Optimax Journal, which uses a copy of the editor: with the Chrome extension Google Input Tools on, its editor took no letters, only Enter, the arrows and Del. Then: the fix in MarkdownEditor.Web itself, for every page that uses it.)

Done on 2026-12-29. Text that a script writes into the editor's text area is typed.

- **The cause**: the extension takes the key, writes its letter into the text area that has the focus, and sends an `input` event of its own; the browser sends no `beforeinput`, from which alone the view took text, and the view wiped the letter out.
- **The fix**, in `src/view/VirtualTextView.js`: the view remembers what it gave the text area, and at an `input` event that is not the browser's works out what was put in and which characters before the caret were replaced, and types that as a letter is typed. The browser's own events are handled as they were. In Vim's Insert mode, "." repeats what was left of the letters replaced (`src/view/vim.js`).
- **Guessed**: a write that changes the text after the caret, or the paragraph before the caret's, is no typing and is put back; Undo of a letter replaced brings the old one back selected, as it does after any text typed over.
- **A limit**: out of screen reader mode (a touch screen, or a page that turns it off) the text area holds no text, so that a script finds no letters before the caret to replace, and what it writes is only added.
- **Tests**, in `editor.test.js`: the extension's sequence of events, in the middle of a line, over a selection and over paragraphs, letters replaced, hidden syntax beside the caret, waiting formats, overwrite mode, a table's cell, read-only, Vim's keys, the raw view and Undo, and the browser's own typing once only after it. The suites `editor`, `view`, `raw`, `element`, `webmark` and `minified` pass, 167 tests, on the modules and on the minified ones (`?minified`).
- **Tried** in the browser pane (Chrome), in `demo/editor.html`, with real keys and a script in the page that does what the extension does: letters, one replaced, a letter over a selection, Enter, a letter of the browser's own after them, and Undo back to the beginning.
- **Not tried**: the extension itself, another such extension, Firefox, Safari, Edge, a phone, a Mac.
- `documents/how-the-editor-works.md` (section 4.7), `documents/user-manual.md` (chapter 38) and `handoff.md` say so. Journal's copy of the editor gets it when it is copied from here again, and its own workaround can then go.

## A License: the MIT License [DONE]

The owner's answer in WebLingo's `TO-DO.md` ("WebLingo Forum: MarkdownEditor.Web in the Post
Form", A2 (a)): MarkdownEditor.Web under the MIT License, a `LICENSE` at its root. WebLingo
Forum, in WebLingo's repository, which is MIT's and may become public, carries a copy of the
editor's `src/`, and its licence with it. Added by Claude, from a WebLingo session, 2026-11-25.

2026-11-27 (Claude): done (`a655862`), at the user's A5 (a) in WebLingo's `TO-DO.md`:
`LICENSE`, the MIT License's text, its copyright "The MarkdownEditor.Web Authors";
`"license": "MIT"` in `package.json`; and the README's "License" and `handoff.md` saying so.
Merged into `main`, not pushed. No test run: none reads what changed.
