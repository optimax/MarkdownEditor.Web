# MarkdownEditor.Web — Handoff

## Objective

A WYSIWYG Markdown editor for web pages, as a plain JavaScript component (no framework, no build step, no dependencies), analogous to MaxPad in MarkdownTools and to MarkPad, MaxPad's port to Delphi (`Delphi/Markdown`), and built on a browser version of their `VirtualTextView` (`TRichTextEditor` in MarkPad). The user's request, 2026-11-03: "create an analogous WYSIWYG markdown editor but for the Web, as a pure JavaScript plug-in component. It needs to have the basic functionality of the VirtualTextView and be pluggable into web pages."

**How it works is in [`documents/how-the-editor-works.md`](documents/how-the-editor-works.md).** The
user, 2026-11-03: "Keep this document in sync as changes are implemented." Every change to
how the editor works updates that document in the same commit.

**What it does is in [`documents/user-manual.md`](documents/user-manual.md)** (2026-11-04,
the user: "Write a comprehensive user manual, with lots of examples, including a getting
started section"): getting started, Part I for writers, Part II for the pages that embed it,
appendices. A change to what a user sees or a page uses updates it too; its chapter 38
lists the known limits, and a fix takes its entry off.

**It is under the MIT License, [`LICENSE`](LICENSE)**, its copyright The MarkdownEditor.Web
Authors' (2026-11-27, the user's answers in WebLingo's `TO-DO.md`, "WebLingo Forum:
MarkdownEditor.Web in the Post Form", A2 (a) and A5 (a)), so that WebLingo Forum, in
WebLingo's repository, carries a copy of `src/` with it; `package.json` says `"MIT"`.

## State (2026-12-12)

In the repository (GitHub: optimax/MarkdownEditor.Web):

- `src/view/`: `VirtualTextView` (virtualized layout, caret, selection, keys, mouse, IME,
  clipboard, its own editing with `TextEdit` records, `editcommand`, `replaceParagraphs`,
  `restyleParagraph`, highlights, formatting marks, zoom, read-only, tables, pictures,
  list markers), with `model.js`, `styles.js` and `text.js`.
- `src/markdown/`: the parser (CommonMark blocks and inlines with source offsets, and MaxPad's and MarkPad's extensions), the projection, the commands (Enter, Shift+Enter, Backspace, Delete and Tab by block, as `Documents/maxpad-editing.md` in MarkdownTools says), the inline formats, the paragraph types and heading levels, the history, the controller, the style provider, and the raw Markdown view (`rawView.js`).
- `src/MarkdownEditor.js` (the component, its toolbar and keys) and `src/element.js`
  (`<markdown-editor>`, a form-associated element).
- `demo/` (the demos' page, TinyPad, the element in a form, the editor, WebMark), `test/` (a browser test runner and
  its tests, one of them random commands with undo and redo checked), `tools/serve.ps1`.
- `documents/how-the-editor-works.md`: how all of it works.

The raw Markdown view (2026-11-03, the user: "Unlike MaxPad, the Web editor does not show and edit source in place", of the demo's "Show the Markdown", which was a read-only panel beside the editor): MaxPad's and MarkPad's View > Raw Markdown, in the model of their `RawModeService`; the demo's "Show the Markdown" is it now. See the document's section 9.

Paragraph numbers in a gutter (2026-11-03, the user: "Optionally display paragraph numbers in the gutter"): the control's left gutter with its `ParagraphNumbers`, MaxPad's and MarkPad's View > Paragraph Numbers; `showParagraphNumbers` on the editor, off by default. See the document's section 4.10.

The content styled by a stylesheet (2026-11-03, TO-DO "Styling Inside Editor", with the
user's answers there): classes `mde-content-...` of a default stylesheet in the CSS layer
`mde` that a page restyles where it wants; sizes in em, zoomed by `--mde-zoom`; the theme as
custom properties and `mde-dark`. The view still takes style objects (TinyPad). See the
document's sections 4.2 and 10.

Incremental parsing (2026-11-04, the user: "Implement incremental parsing to support long
documents"): an edit reads again only the blocks it can have changed, and projects only
their paragraphs (`MarkdownState.edited`, `reparseMarkdown`, `reproject`); about 3 to 4
times faster a key at 170 KB. `test/incremental.test.js` compares it with a whole reading
after every random change. See the document's sections 7.6 and 14.

Paragraph folding (2026-11-03, TO-DO "Paragraph Folding"): the control's outline, MaxPad's and MarkPad's outline marks (`showOutline`) and Collapse All and Expand All; off by default, the host's to offer (2026-11-04; the demo with a button of its own). See the document's section 4.11.

Paragraph types in the gutter (2026-11-03, the user: "Add paragraph types to the gutter as another option"): the control's `StyleNames`, MaxPad's and MarkPad's View > Paragraph Types, left of the numbers; `showParagraphTypes` on the editor, off by default; in the raw view each line is named by the block it begins in the formatted view. See the document's sections 4.10 and 9.

Three bugs found while writing the manual, fixed (2026-11-04, the user: "Yes, fix them"): Tab on a numbered item wrote `1  2. b` (in `indentItem`, the renumbering and the indentation at one offset were applied in the wrong order); Ctrl+K in a link nested a new link in it (now MaxPad's and MarkPad's `SetLink`: the link's address changed, an empty one takes the link away; `blocks.insertLink`, `linkAt`); Ctrl+Z, Ctrl+Y and the browser's Edit menu undid in a read-only editor. See the document's sections 7.4 and 11.

A review of the project (2026-11-11, the user: "Fix the four confirmed bugs on a claude/
branch here AND add all your other findings as tasks in TO-DO.md"), fixed on main (commit
`4c41574`): a `<template>` in `<markdown-editor>` was read by its `innerHTML`, a
quote's `>` coming back as `&gt;` (now `templateText`, node by node); a form's reset emptied
the element (now the Markdown it was given); `a||b` pasted into a table cell left the second
pipe bare, a cell more in its row (now `cellText`: every pipe not escaped already);
`insertImage` wrote a `]` of the description and an address's `<` and `>` as they were (now
escaped, the address written as a link's: `writtenDestination`). `test/element.test.js` is
new. See the document's sections 7.2, 7.4, 12 and 13.

The review's other findings, as `TO-DO.md` tasks (2026-11-11, the user: "Process the
TO-DO"), each on its own `claude/` branch merged into main:
- A file dropped on the editor is refused, not opened in place of the page (`refuseDrops`;
  section 4.7).
- A table cell's pipes stay what they were whatever is typed or taken out (`cellEdit`: a
  space before the cell's own pipe, which a backslash would escape; section 7.2). This
  replaces the doubled backslash of the first fix.
- Right-click: the browser's menu is the text area's, for Cut, Copy and Paste
  (`_onContextMenu`; section 4.7). Checked by a test, not seen in a real menu.
- The toolbar from the keyboard: one Tab stop, the arrows, Home, End, Escape, Alt+F10;
  Escape then Tab leaves the text; hidden syntax `aria-hidden` (sections 4.7 and 11).
- Screen reader mode (the user's answer: "As proposed, with the default `auto`"): the text
  area holds the text round the caret as shown, its caret and selection the view's
  (`_mirror`); the editor's `screenReader`, `'auto'` on with a fine pointer and off on a touch
  screen, Shift+Alt+F1 to switch it (sections 4.7 and 11). Not tried with a screen reader.
- A Mac's Cmd with the arrows, Backspace and Delete (the view's `mac`; section 4.8). Not
  tried on a Mac.
- Clipboard failures raise `clipboardunavailable`, which the editor passes on, and a refused
  cut takes nothing out (section 4.7).
- The element's `input` and `change` are the user's changes only, as a native field's
  (decided by Claude, noted in `TO-DO.md` for the user to overrule; section 12).
- Emphasis keeps commonmark.js's openers' bottom: linear, 480 KB in 70 ms where it took
  4.4 s (section 5.2).
- `isDark` tells any CSS color (section 11); a picture's alt is its description's plain
  text (section 6.1); tests for the clipboard's events and the element's attributes;
  `serve.ps1` serves only inside its folder (section 13).
- `AGENTS.md`, `.gitignore` and `TO-DO-INSTRUCTIONS.md` were made this project's own (the
  user: "Yes, and `.claude/` in it"): the web's environment, tests and verification, the
  documentation kept in step; `.claude/` ignored; the TO-DO's build-and-publish step is
  "run the tests". Since 2026-12-02 those rules are the root `implementation.md` (see "The agent rules" below).

A code review of the whole tree (2026-12-01, the user: "Review the code.";
`documents/claude-code-review-2026-12-01.md`): fifteen findings, five lesser ones and a
question of design. They were made tasks of `TO-DO.md` and done (2026-12-02, the user:
"process the TO-DO"), with two more found on the way, each on its own `claude/` branch
merged into main. `DONE.md` says what each did; in short:
- Keys: a character typed with AltGr is typed and is no Ctrl+Alt shortcut
  (`typesWithAltGr`), and a letter's shortcut is the letter the key types, not its place
  (`keyChord`; section 4.7).
- Tables: a selection across cells is left alone (`spansCells`, as MaxPad's and MarkPad's), and text typed in a cell its row lacks makes the cell (`typeInMissingCell`, the view's caret saying which cell it is in; section 6.4).
- Paragraphs: `breakRange` is what a break takes the place of at a line ending inside a paragraph (Enter, Shift+Enter, and Backspace and Delete there); `textEnd` and `joinParagraphs` keep a setext heading's underline and an ATX heading's closing `#`s with the heading; Delete on an empty paragraph takes its line only (`deleteBlank`, MaxPad's and MarkPad's); a quote's paragraph whose marker comes off stays a paragraph of its own; a rule, a table or a block of code goes after the caret's whole block (sections 7.2 and 7.4).
- Reading: character references in a link's address and title (the numeric ones and six
  names: decided by Claude, noted in `DONE.md` for the user to overrule); a code span's
  padding is its syntax; what a line starts with stays hidden under a code span that goes
  over a line ending (sections 5.2 and 6.1).
- The page: a paste with no text leaves the selection; a toolbar item's name is written as
  text; the raw view's `commit()` keeps its place, and a U+2028 of the document's own stays
  one; the element raises `load` and `error` for its `src` (sections 4.7, 8, 9, 11 and 12).
- The tests and the server: a suite that cannot be loaded is a failed test, and `/` goes to
  the demo (section 13).

The user's answers and four more tasks of `TO-DO.md` (2026-12-02, "process the TO-DO" a
second time), each on its own branch merged into main:
- The quote, the block of code and the horizontal line are on MaxMark's and MarkPad's keys,
  Ctrl+Shift+Q, C and L ("Follow the conventions of MaxMark and MarkPad, in that order, BUT
  avoid conflicts with non-English characters, especially Polish, Spanish, and French"), and
  Ctrl+Alt+Q, C and L are gone (section 11). What a browser does with Ctrl+Shift+C (its
  developer tools, a key the page is given first) and Ctrl+Shift+Q (Firefox's key to quit)
  is from the browsers' documentation, not from a key pressed in them.
- A selection from the start of a heading's or an item's text takes the marker only with the paragraph's whole text and its end, as MaxMark and MarkPad do (the user, 2026-12-05, answering in `TO-DO.md`: "(a)"; commit `dd44027`): `# «Title »here` is `# ¦here`. What a selection from the very start of the line, or of the marker alone, leaves on the line is set apart from a paragraph on the line above (`continuesTheLineBefore` in `commands.js`), which stays this editor's own. The document's section 7.2 holds the rule and its history; the user manual's chapter 9.3 says it.
- `<markdown-editor>` keeps its editor while it is out of the page ("keep the history
  instead"), and the editor lets go meanwhile of what holds it from outside
  (`MarkdownEditor.disconnect()` and `connect()`, `VirtualTextView`'s too; section 12).
  Measured: editors dropped without it stay in memory, 25 of 25; with it, none.
- A toolbar item whose name is no command is a button that is off ("Show them disabled");
  the commands' names are one list, `COMMANDS`, for `execute` and the toolbar
  (`MarkdownEditor.isCommand`; section 11).

- Ctrl+Alt+0 to 6, the headings' second keys, are gone as well (the user, asked whether they should go, AltGr and a digit typing a character on a Spanish and on a French keyboard: "Remove them"): no key of the editor's is on Ctrl and Alt (section 11). TinyPad's Ctrl+Alt+1 to 3 are gone too (the user: "they should go"): its headings have their buttons and no keys, where the WPF control's tutorial has those keys for them.

The agent rules (2026-12-02, the user's decision for every project of theirs): `AGENTS.md`, `TO-DO-INSTRUCTIONS.md` and `CLAUDE.md` are copies of the masters kept in the user's `.projects` repository, and are not changed here. This project's own rules, which were its `AGENTS.md`, are the root `implementation.md`, and the test step of the old `TO-DO-INSTRUCTIONS.md` is its section 14, "After Each Task". What was `documents/implementation.md` is `documents/how-the-editor-works.md`, with its sections numbered as they were: it is "the document" of the paragraphs above. Only documents changed: no source, and no test was run for it.

**WebMark, the example editor** (2026-12-02, the user: "Create a comprehensive example editor that resembles MaxMark"): `demo/webmark.html` with `demo/webmark/` (`app.js`, `menus.js`, `dialogs.js`, `files.js`, `text.js`), a page round the editor with the menus, toolbar, tabs, panes, find bar and status bar of MaxMark and MarkPad, whose windows are laid out alike. Wherever it is described, MarkPad is named beside MaxMark (the user: "Whenever MaxMark is mentioned, MarkPad should be, too"). Section 11.1 of the document describes it, and what of MaxMark and MarkPad it leaves out. For it the editor has three members more: `inOneStep(edits)` (several edits one step of undo; the controller's too), `offsetAt(position)` and `positionAt(offset)` (sections 8 and 11). Files changed besides the new ones: `src/MarkdownEditor.js`, `src/markdown/controller.js`, `test/editor.test.js`, `test/webmark.test.js` (new), `test/index.html`, `README.md`, `documents/user-manual.md` and `documents/how-the-editor-works.md`. Its menus hold only what works: the user, asked whether the commands of MaxMark and MarkPad that the editor lacks should be listed too, greyed out, said "Keep as is" (2026-12-02). Its name is the user's choice ("Don't call the sample editor MaxMark! This will be confusing. Invent a new name"; of the names put to them: "WebMark"): on the page (`APP_NAME`), in its files, which were `demo/maxmark.html` and `demo/maxmark/` until then, and in the documents.

**MarkPad beside MaxMark** (2026-12-02, the user: "Whenever MaxMark is mentioned, MarkPad should be, too"; asked whether in the editor's own documents too: "Yes, those too"): `README.md`, `implementation.md` (whose section 9 holds the rule), the user manual, the document and this file name MarkPad wherever they name MaxMark or MaxPad. What they say of MarkPad was checked in its manual and its source (`Delphi/Markdown`), and where it differs they say so: MarkPad has no document of its editing rules; a selection from the start of a paragraph's text takes the marker there only with the whole text and its end; no raw line-ending marks were found in it. Not changed: the comments in the source, which name MaxPad alone (the user, asked whether they should name MarkPad too: "Leave the comments"), and the user's words where they are quoted.

`demo.bat`'s way of serving and opening a page comes from `demo-webmark.bat` (2026-12-02, the user: "create a run-test.bat in the root to run the test WebMark editor"; then "rename run-test.bat to run-test-editor.bat"; 2026-12-06: "rename run-test-editor.bat to demo-webmark.bat"), which opened WebMark and was deleted (2026-12-06, the user: "delete demo-webmark.bat"): `demo.bat 8765 webmark.html` opens WebMark now. It runs `tools/serve.ps1` in its window and opens the page in the default browser once the server answers, or only opens the page where a server answers at the port already (8765, or its argument). Ctrl+C or Esc stops the server (the user: "run-test-editor console cannot be closed with Ctrl+C or any other way than bu closing its window"): `serve.ps1` waits for a request in steps of 100 ms, and in a console reads Ctrl+C as a key, so that the batch file ends without asking "Terminate batch job (Y/N)?"; a port it cannot take is an error of one line and exit code 1. See the document's section 13.

`demo.bat`, at the root, and the demos' page, `demo/index.html` (the user, 2026-12-06: "Extract the content of demos\index.html into editor.html. Put a menu of links to the three demos (editor, tinypad, webmark) in index.html - this will be the demo landing page. Make it pretty. Rename serve.bat to demo.bat and make it display demo\index.html."): the editor's demo is `demo/editor.html` (moved with its history), and `demo/index.html` is a page of cards for the editor, TinyPad and WebMark, with links to the element's demo and the tests, light or dark, one column on a phone. `demo.bat [port] [page]` serves the folder in its window and opens the page of `demo/` given (the demos' page without one), only opening it where a server answers already; `demo.bat 8765 webmark.html` opens WebMark. `serve.bat` (2026-12-06, "create serve.bat in the root") became it. Tried on 2026-12-06: the demos' page in the browser pane, light, dark and at a phone's width, each card opening its demo, the editor's with its sample, `/` going to it, no console errors; the batch files from a shell, as copies that print the page in place of opening it (opening the default browser would put a window on the user's desktop): `demo-webmark.bat 8799` (since deleted, a call of `demo.bat` with `webmark.html`) served and named WebMark's page, `demo.bat 8799` with that server up named the demos' page. Not tried: the batch files as they are, by a double-click.

**The demos, from the least to the most** (the user, 2026-12-06: "Provide a better gradation that illustrates the growing capabilities of the editors, from TinyPad, to The Editor, to WebMark. WebMark should be the most powerful, illustrating as many features as possible, with paragraph numbers and styles, collapsible headings, dark theme, read-only, etc. The text sample in it should be more involved than the one in The Editor. On the other hand, TinyPad, should be the simplest of them, the bare minimum of editing capabilities. Also, make the fourth tile, to appear right after TinyPad, called Form Field and opening the element.html example."): the demos' page has four tiles in order, TinyPad, Form Field (`element.html`), The Editor and WebMark, each with its step, a meter, a list of what it does that grows, and a drawing of its window. TinyPad is pared to Undo and Redo, bold and italic, and Normal and Heading (its underline, Heading 2 and 3 and Save .tiny gone). WebMark opens in the dark theme (the user, 2026-12-06: "start WebMark in dark mode"), on its own tour, `demo/webmark/tour.md` (with `logo.svg` beside it), with paragraph numbers and types, collapsible headings and the Outline, Tasks and Footnotes panes on, and its toolbar has switches for collapsible headings, the dark theme and read-only; it keeps only the settings a visitor changed, under a new name, `webmark-settings-2`, so that its defaults reach every visitor once. Two bugs of the editor's, found while writing the tour, are fixed (2026-12-06, the user: "Fix both here"): a footnote's note right after a list was read as a paragraph (`parser.js`: the list, which takes every line, was the container the line reached, and a note began only in the document), and a paragraph of a picture alone with a long address was as tall as its address wrapped (`projection.js`: its syntax was concealed at full size to keep the line, which the picture keeps; it is hidden now). Each has its test (parser, projection). The tour keeps its closing paragraph and its `logo.svg`.

**Brought to MaxMark's and MarkPad's level** (2026-12-04 and 05, the user: "Bring Markdown.Web up to date with the latest changes to MarkdownTools and Delphi/Markdown."): MaxMark's commits after `c486211` and `b3b71b1` up to `88a8b12`, and MarkPad's up to `11f2dea`, read; each change the editor or WebMark was to have was a task of `TO-DO.md`, done on its own `claude/` branch and moved to `DONE.md`, which says for each what it did, what was guessed and what was tried. In short: Ctrl+0 makes any type a paragraph; Ctrl+- toggles a bullet, and Ctrl+Shift+= and Ctrl+Shift+- step the heading level; the line at the top kept across the views; `==highlight==` and `++underline++` (Ctrl+Shift+H); a paste of formatted text as Markdown, Ctrl+Shift+V its plain text; typewriter scrolling; WebMark's word counts; an `<img>` drawn at its size, and a picture's handles writing its width; commands by typing `/`; an empty paragraph made a type gets its marker; symbols as you type; a selection from the start of a paragraph's text takes only what it selects; WebMark's Tasks pane with Hide Until; rows between tabs pasted as a table or into cells; a CSV or TSV opened as a table; a document's flavor (`markdown: gfm` or `commonmark` in its front matter) read, written, and chosen in WebMark's Properties; a formatting bar beside a selection made with the mouse (`src/selectionBar.js`); Shift+Enter at the end of a paragraph waiting for what is typed next. On 2026-12-06 (the user: "Re-evaluate again to pick up any recent changes"), MaxMark's commits up to `5aa56ce` and MarkPad's up to `f19c2f1` were read too, and done since: a copy that reads right (`src/markdown/readable.js`; `copyMarkdown`); emoji by name after `:` (`src/emojiNames.js`, `src/emoji.js`, Unicode's names under the Unicode License, `THIRD-PARTY-NOTICES.md`); a list item made a heading or a quote coming out of its list, and Ctrl+0 taking everything off at once (undoing `f7ce672`, which the user called bugs); F5 and Alt+Shift+D in WebMark; callouts read, shown, made, folded and copied (`src/markdown/callouts.js`; the view's host folds, `foldsNext`); footnotes shown, inserted and copied; comments; a link previewed with Ctrl (`src/markdown/linkPreview.js`); WebMark's Extract to New Document, Present as Slides, Quick Switcher and Footnotes pane; lists folded; Obsidian's pictures; Obsidian's links, `[[Notes#Plan]]`, shown, followed and copied (`src/markdown/wikiLinks.js`; one to another note raises `linkclick` with `detail.wiki`, the user's answer (a), and WebMark goes to the tab of the note's name). What was not taken, and why, is in the parent task, "Update to MaxMark's and MarkPad's Level", now in `DONE.md`. The guess recorded there stands until the user overrules it: the web editor has no Free and Pro, takes what MaxMark gives in Pro, and an option of MaxMark's is an option with its default.

Every part of it is done, and the parent task with them (2026-12-06). MarkdownTools' `main` and Delphi/Markdown's were looked at again before the parent was closed: still `5aa56ce` and `f19c2f1`.

**The port audit** (2026-12-15, the user: "verify that all relevant and applicable MarkdownTools nd Delphi\Markdown features are ported", then "Add them all"): MaxMark and MarkPad were compared with the editor and WebMark, menu by menu, manual by manual, and about 400 of MaxMark's own editing tests run against the web's commands (about 350 give MaxMark's result). MarkPad's menus are MaxMark's, item for item. MaxMark's history was rebased: `5aa56ce` is now `74215f5`, and nothing after it up to `3f5bd70`, nor MarkPad's up to `1533159`, gave the web more than Relink Image, which needs picture files on disk. What failed or is missing, and applies in a browser, is 50 tasks of `TO-DO.md`, the editing rules that damage the document first; what does not apply (new windows, picture files, books and folders, templates, STEAM, MaxMark's settings file, updates and license, the Classic theme) and spelling (a browser has no checker for a drawn view) are not among them. Not yet in the documents' lists of limits (`documents/user-manual.md`, chapter 38; `documents/how-the-editor-works.md`, section 15). Worked through from 2026-12-15 (the user: "Process TODO"), each on its own `claude/` branch, landed, pushed and moved to `DONE.md` with its notes: every editing rule of the audit now gives MaxMark's result, with MaxMark's own cases as tests (all of its EnterTests and InlineFormattingTests but a bare address; those of its DeleteTests, LevelTests, ListFoldTests and SoftBreakTests that the rules touch). `src/markdown/formatting.js` is now a port of MaxMark's `InlineFormatting`. The controller keeps four things a command alone cannot know, each with the document's version: an empty item Tab nested under text (`_nested`), a fence just typed (`_fenceTypedAt`), formats waiting on a line of no text (`_pending`), and which list item to keep folded (a step's `fold`). Two tasks wait on the user's answers, marked [QUESTION] in `TO-DO.md`: two rules of Backspace where this editor's way may be better than MaxMark's, and whether bare addresses are links. Of the missing features, done so far: Clear Formatting (Ctrl+Space), overwrite mode (Insert; WebMark shows it in its status bar) Auto-correct (`src/markdown/autoCorrect.js`, the options `autoCorrect` and `autoCorrections`) dates by typing `@` (`src/naturalDates.js`, the option `dateSuggestions`) and links by typing `[[` (the options `linkSuggestions` and `linkDocuments`, the property `headings`; WebMark offers its open tabs) and the table of contents (`[TOC]`, drawn by the controller as a `before` of its paragraph, `insertToc`). After the user's answers of 2026-12-15: Backspace on a list's first item as MaxMark's, bare addresses as links (Markdig's autolinks), and front matter hidden by default (`showFrontMatter`, the view's `foldHiddenParagraphs`, `frontMatter`, `editFrontMatter()`, WebMark's View > YAML Front Matter, Paragraph > Front Matter and the Properties box). Then table column widths (the delimiter row's proportions, the line between two columns dragged: `tablecolumnsresize`, `resizeColumns`), the raw view's lines in the looks of their kinds, focus mode (Ctrl+Shift+D in WebMark), Obsidian's embedded notes (`readNote`, `refreshEmbeds()`), and Vim keys, in the five parts `documents/how-the-editor-works.md`, section 15, "Vim keys, in parts", defines (`src/view/vim.js`: Normal mode's motions, the operators and changes with the clipboard as the register, Insert and Replace mode, v and V, the block of Ctrl+V or Ctrl+Q, which the view draws, and the `/` and `:` lines; `src/view/vimPattern.js`, Vim's patterns as JavaScript's for `:s`; the events `vimsearch`, `vimcommand` and `vimsubstitute`, which WebMark answers with its Find, its own commands and Replace All's way of replacing; WebMark's Tools > Vim Keys), a page's own commands in the `/` list (`pageCommands`; WebMark gives its menus'), WebMark's Tools > Keyboard Shortcuts (`demo/webmark/shortcuts.js`), and Go Back and Go Forward (the editor's `place`, `goToPlace` and `linkfollowed`; a link to a heading of the document now followed), Generate Internal Link (`internalLink`), WebMark's picture menu with Copy Picture, a standard link to another Markdown file followed to its tab (`goToHeading`), previews of links to other documents through `readNote`, F9 for View > Outline, and the Outline's section commands (`promoteSection` and its kin; "The Outline's commands, in parts", Part 1). Parts 2 and 3, the Outline as an outliner (keys, several headings, Edit Headline) and its tree (folding, counts, dragging), are done too, View > Backlinks among the open tabs, the Text menu, MaxMark's item for item (`src/markdown/textCommands.js`; "The Text menu, in parts"), and WebMark's recovery of unsaved changes, AutoSave, and files changed by another program (`demo/webmark/recovery.js`; "Recovery, AutoSave and recent documents, in parts", Parts 1, 2 and 4). Part 3, recent documents (`demo/webmark/recent.js`: File > Open Recent, and Tools > Reopen last document at startup with a bar for the files the browser asks about), was done after the user's answer of 2026-12-16, and Part 5 after "Comparing"; the Table menu, MaxMark's item for item (`src/markdown/tables.js`, and the view's table selections; "Table commands, in parts"), and highlighted code in MaxMark's languages (`src/markdown/highlighting.js`, `codeLanguages.js`; "Highlighted code, in parts", Part 1; Part 2, languages of one's own, the option `codeLanguages` and WebMark's Styles > Code Languages, after the user's answer of 2026-12-16). and WebMark's find bar's regular expressions and Find in Files ("Regular expressions and Find in Files, in parts"). and WebMark's Export As (a web page) and Print. and Compare (`src/markdown/diff.js`; "Comparing, in parts"). and Merge of a file changed outside (`mergeTexts`). and bookmarks (`src/markdown/bookmarks.js`, the controller's `sourceedit`, the view's paragraph marks, the editor's `bookmarks`; WebMark's View > Bookmarks and Insert > Bookmark...). Ctrl+Insert and Shift+Insert are left to the browser (tested), and a pen's selection gets the formatting bar. The user answered every open question on 2026-12-16, and they are being worked through in `TO-DO.md`'s order: done so far, WebMark's recent documents, languages of one's own for code (`codeLanguages`, WebMark's Styles > Code Languages), RTF, Word and e-book export not offered, pictures pasted or dropped (the editor's `savePicture`, a page's function given the bytes; WebMark's pictures' folder beside the document, `notes.images`), MaxMark's stylesheet files not read (the page's CSS is the editor's stylesheet), bookmarks not kept between visits (a known difference), and a finger's selection (a long press selects a word, with handles at its ends and the formatting bar; the view's `touchselect` and `touchhandle`). After them, at the user's "Add and process": recent files in WebMark's Quick Switcher, Insert > Image From File... (the editor's `insertPictures`), and a document's own pictures shown from its folder (the editor's `loadPicture` and `refreshPictures`; WebMark's Show Pictures bar). Then the user's "BUG: Enter at End of List" (2026-12-17): an edit that changed how many paragraphs there are, deep in a long document, made the view scroll to its top, as the view lost the top of the edited paragraph (`_ensureTops`, section 4.4); fixed in the view, so TinyPad and every Markdown edit too. SheepDog has a copy of the editor of its own (`SheepDog/.../editor/`), which has the bug until it is copied again. Then the user's "Heading Up/Down" (2026-12-17): Up and Down left a wrapped heading, and End went to the end of its next line, as the hit test took the letters of two lines for one where they overlap (a heading's line height of 1.25 is less than Segoe UI's letters, 1.33); `_hit` now tells lines apart as the selection's `mergeLines` does (`onSameLine`, section 4.6). SheepDog's copy has this one too. Then the user's "BUG: Caret off The Top Edge" (2026-12-18): Up on the first line that shows went to the document's start, in WebMark's front matter, which its style folds away, where the caret was not drawn; `_vertical` now steps over what is folded there and at a table's edges, as MaxMark's `SkipFolded`. With it, a hit test that failed on a picture not loaded yet (0 pixels high), on a line of its own since before, and beside text since `onSameLine`: it now takes an overlap of half the shorter at least. Then "BUG: Code Unreadable in the Dark Theme" (2026-12-18): the dark theme gives the eight kinds of token it left in the light theme's colors Visual Studio's dark theme's, as MaxMark's `58d6440` and MarkPad's `f972855` do (`src/markdown/stylesheet.js`). Then "BUG: Copy and Paste Loses Formatting" (2026-12-18): a copy's plain text, which Notepad and the like paste, is the Markdown, as MaxMark's `616c901` and MarkPad's `5522e45` give it, and no longer the text as it reads; the new option `copyTextAsItReads` (`copy-text-as-it-reads` of the element; WebMark's Tools > Copy gives programs that take plain text) gives the text as it reads again, and the HTML for mail and Word is there either way. Then "Support Tables" (2026-12-18): a code span that ends in a backslash (a path in code) ran on in a table row over the pipes after it, so that a header row lost a cell and the table was none; a backslash escapes nothing in a code span now in the row splitter too (`rowOf`), as CommonMark and Markdig have it. The user's own table there has a U+2028 between its header and delimiter rows, which no Markdown reader takes for a line break: left as it is. Then "BUG: Deleting a Paragraph" (2026-12-19): Shift+End stopped before a paragraph's end, so that Delete after it left the paragraph's lines, empty; on a paragraph's last line it goes on to the next paragraph's start now, and the caret is drawn after the end until it moves (`_selectPastLineEnd`, `_caretDrawnAt` in the view), as MaxMark's `3ab6f07` and `29ad989` and MarkPad's. Then "Delete After a Triple Click" (2026-12-19, the user's answer (a)): a triple click selects the paragraph with its end too, where Shift+End would, so that Delete and Cut take it whole; what is typed or pasted over it replaces its text alone, an item's marker and a heading's hashes kept, as in Word (`_wholeParagraphs` in the view, `paragraphTextOf` in `commands.js`). Here this editor differs from MaxMark and MarkPad, whose triple click takes the text alone. `TO-DO.md` has no open task left. Vim's tests drive it by `view._vim.type(keys)`, as MaxMark's do by its `VimType`, with a clipboard of the test's own (`view.clipboard`). Each task's notes in `DONE.md` say what was guessed and what was tried by hand.

The user edits `TO-DO.md` and `DONE.md` while a session works: look at their diff before every write to them, and change only the section of the task at hand.

**The modules minified** (2026-12-06, the user, 2026-12-06: "produce a minified `VirtualTextView.js` and install that in the editor example", of the minifier: "esbuild", and then: "minify all js files that make sense to minify"): `tools/minify.bat` (a batch file: the user, "don't make .ps1 files - make .bat") downloads esbuild 0.28.2 (its Windows program, checked against npm's integrity hash, kept in `tools/esbuild/`, which git ignores) and minifies every module of `src/` into `dist/` by the same names, `src/emoji.js` copied as it is, and WebMark's modules beside them as `.min.js`, each with a source map: the editor's 706 KB become 297 KB, WebMark's 128 KB 61 KB. WebMark loads them through an import map in `demo/webmark.html` (`"../src/": "../dist/"`, and its own modules') and `webmark/app.min.js`; every other page loads the modules themselves. The `minified` suite fails while a copy is not made from its module as it is (the SHA-256 in its first line), so run `tools/minify.bat` after every change to a module (`implementation.md`, sections 2 and 14), and the suites the change could affect on them, with `test/index.html?minified` (`implementation.md`, section 14). The design document's section 11.1 and the manual's chapter 37.12 describe it.

**A list item's indentation hangs** (2026-12-12, the user: "The line on which the cursors is, is indented too much", of a line after Shift+Enter in a numbered item): in a list item, what the containers put at the start of a line, shown at the caret, hangs left of the text as the item's marker does, so that the text stays where it is (the projection's `prefixes`, `viewRunsOf`'s `hang`, the view's `_hang`; the design document's sections 4.1, 4.5 and 6.4). After a soft break, where there is no line start to hang at, such a line's white space never shows, and the caret never rests in it (the user's answer (b), 2026-12-12: `gapsOf`, the controller's `_outOfGaps`; the design document's sections 6.4 and 8).

**Text typed by a script** (2026-12-29, the user asked for the fix found in Optimax Journal to be made here): the Chrome extension Google Input Tools writes its letters into the view's text area and sends an `input` event of its own, with no `beforeinput`, so that the editor lost them. The view reads what was written and types it (`_typedByScript`, `_type` and `_shownBefore` in `src/view/VirtualTextView.js`; `text` and `takesText` in `src/view/vim.js`); the design document's section 4.7 says how. A page that works round it itself, as Journal's `scriptedTyping` does, can drop that when it takes this version. Not tried with the extension itself.

## Design decisions

The decisions are in `documents/how-the-editor-works.md`; the ones a new session needs first:

- The source is the authority, and the view's text is the source of each block's lines with
  the syntax hidden: the map between view and source is offset arithmetic.
- Each edit reads and projects again only the blocks it can have changed (sections 7.6 and
  14 of the document).
- An editor without the focus shows no syntax (`revealUnfocused: true` keeps MaxPad's and MarkPad's way).
- Keys are MaxPad's and MarkPad's (2026-11-03, the user: "Ctrl+Number keys don't work"); see the document's section 11.
- The file tools turn an escape such as backslash, u, 2028 into the character itself: write
  invisible characters with `String.fromCharCode`, or with a script that writes the
  backslash as `\x5C`, never by typing the escape into a tool's text.
- Git rewrites the working files with CRLF line endings on checkout: a scripted edit has to
  allow `\r\n`.
- A script typed into the shell tool (a here-document) had its doubled backslashes made
  single (2026-12-02): write a script as a file first, and change sources with the edit tool.
- MaxPad's source is MarkdownTools, where it is now named MaxMark. On the machine of
  2026-12-02 it is at `D:\PROJECTS\MarkdownTools` (`implementation.md`, section 1, names it without a path): the
  editing rules are `Documents/maxmark-editing.md`, the commands
  `MaxMark.Editing/MarkdownViewController.*.cs`. Look a rule up there before deciding one:
  three of the review's findings were settled by it. MarkPad, the user's Delphi editor, is
  at `D:\PROJECTS\Delphi\Markdown` (its manual: `MarkPad/Documents/user-manual-markpad.md`).
- More than one session may work in this folder at a time (2026-12-02: another one served
  the folder on port 8765, and wrote tasks into `TO-DO.md` and into MarkdownTools'). Look
  at `git status` before committing, and use the server that is there.

## Verification

- `test/index.html`: 200 passed, 0 failed, with `?steps=150` and the `minified` suite, on the modules and on their minified copies (`?minified`) (Chrome, in the Claude desktop app's browser pane; 2026-12-12), and the suites a task touched after that. The browser pane refuses a page the system clipboard, so a copy pasted into mail or Word has not been tried; nor has a real Ctrl+C, whose copy event the pane's keys do not make.
- Tried by hand in WebMark on 2026-12-05, in the browser pane: a CommonMark document's toolbar, menus and type box with its missing commands off; File > Properties choosing GitHub's flavor (a front matter written in the document's CRLF, Undo taking it back) and WebMark's own (the front matter taken out); the formatting bar after a real drag, Italic run from it, its fading as the pointer went away; Shift+Enter at the end of a quote and typing after it; Ctrl+2 and Ctrl+0 on a numbered item. What each task tried and left untried is in its notes in `DONE.md`: chiefly, no browser but Chrome, no real clipboard (the pane gives a page none), no zoom keys, no finger or pen.
- Selections from the start of a paragraph's text, tried with real keys in the demo on 2026-12-02: Shift+Down from the start of a numbered item's text and Delete (the next item keeps its number, the caret at the start of its text), and Ctrl+Z (the items and the selection back); the same on a heading before a heading, with Backspace; Shift+End, Shift+Right three times and Delete on a bullet; Home, Shift+Right twice and Delete (the marker alone: its text is a paragraph of its own, an empty line before it), and Ctrl+Z; Shift+Home from inside an item's text and Delete (it selects from the start of the line, and what is left is set apart the same way); a numbered item right under a paragraph (what is left is one paragraph). **Not tried:** Cut with the real clipboard (Ctrl+X pressed in the pane took nothing out, the pane giving the page no clipboard; Cut deletes with the function the tests hold, and Copy's text is tested), and what MaxMark and MarkPad themselves do with these keys (their rule is read from their source and their tests).
- `run-test-editor.bat 8799` (later `demo-webmark.bat`, deleted on 2026-12-06), run on 2026-12-02 from a shell: it started the server, which served WebMark (200), and the page was opened (Chrome, the default browser, started processes; the tab itself was not seen); run again with the server up, it started no second server and ended in 0.4 s with exit code 0. Not tried: a double-click in Explorer, the default port, and a port that another program holds. After the change to `serve.ps1`, run in the Terminal panel on port 8799: Ctrl+C stopped the server at once ("Stopped.", no question from the batch file, the shell at its prompt); a second `serve.ps1` on a port taken said so and ended with exit code 1; a server whose input is not a console served and was stopped; the browser pane's launch configuration served the demo. Esc was not pressed (no tool here sends it), nor Ctrl+C in a window of the batch file's own.
- WebMark (`demo/webmark.html`), tried in the browser pane on 2026-12-02 with real clicks and keys: the menus opened with the mouse and gone through with the arrows; Ctrl+F, a term typed, Enter, Ctrl+H and Replace All, then the toolbar's Undo taking it all back in one step; the raw view (Ctrl+Shift+E) and Go To a line (Ctrl+G); a new tab, text typed, its tab closed (Save, Don't Save or Cancel asked: Escape kept the tab, Don't Save closed it); F1 (the manual in a read-only tab: 2,085 paragraphs, its 95 headings in the outline, "the" found 1,288 times in 12 ms); a right click's menu. By script, the commands run as the menus run them: the case of letters (syntax and lines kept, one step), the dark theme, the Links and Images panes, a click in the outline. **Not tried:** opening and saving a file, Reload from Disk and Save All (the browser's own file dialogs cannot be driven from here: only the reading and writing of the bytes is tested), a file dropped on it, the download where a browser saves no file in place, full screen, and any browser but Chrome.
- Tried with real keys in the demo on 2026-12-02: Delete at the end of a setext heading's
  text, and Ctrl+Z; Enter at the end of a line inside a paragraph; Delete and typing over a
  selection across a table's cells; Ctrl+Shift+Q, C and L, each doing its command;
  Ctrl+Alt+2 doing nothing, and Ctrl+2 making a Heading 2; in TinyPad, Ctrl+Alt+1 and
  Ctrl+Alt+2 doing nothing, its Heading 2 button and Ctrl+Shift+N doing theirs; in the
  element's demo, text typed, the element taken out of the page for 400 ms and put back,
  more typed, and two undos. Seen there too: the server's root opening the demo with its
  sample, and a toolbar with a name that is no command, greyed.
- The browser's own right-click menu has not been seen (the pane was out of sight on
  2026-11-11), and the emphasis's timings of that day are a background page's.
- Tried by hand in the browser: typing, the syntax at the caret, Enter in a list and a
  quote, a task's box clicked, a word double-clicked and made bold from the toolbar, the
  code fences shown together, copy, cut and paste, the dark theme, the element in a form,
  Ctrl+0 to Ctrl+6, Ctrl+= and Ctrl+-; the raw view by Ctrl+Shift+R (the page not
  reloaded), the source edited in it and made the document on leaving, one undo back, the
  dark theme in it; the paragraph numbers from the toolbar, beside headings, items, code, a
  table and a rule, and the same in the raw view. The paragraph types with the numbers, in
  both views, from the toolbar.
- Timings are only good with the browser pane in sight: a pane out of sight runs the page as
  a background page, several times slower (2026-11-03: 112 ms a key where 22 ms had been
  measured on the same document).
- Not tried: Firefox and Safari, a touch keyboard, an input method (the code is there:
  composition events), right-to-left text, Ctrl and a real mouse wheel (only a dispatched
  wheel event); a keyboard with an AltGr, a QWERTZ, an AZERTY or a Cyrillic layout (the keys
  of 2026-12-02 were events made by a script); Ctrl+Shift+C and Ctrl+Shift+Q pressed in
  Chrome's or Firefox's own window, where the browser has a use for them (the pane is not
  that window).

## Next steps

1. Ctrl+Shift+C and Ctrl+Shift+Q pressed by hand in Chrome and in Firefox; then Firefox and
   Safari, mobile keyboards and input methods, a right-click's menu, a Mac's keys, a
   keyboard with an AltGr layout and a screen reader (NVDA, VoiceOver), tried by hand.
2. Find and replace of the editor's own; the raw view's own stylesheet (MaxPad's and MarkPad's).
3. WebMark's files tried by hand: Open, Save, Save As, Save All and Reload from Disk in Chrome, the download in Firefox, and a file dropped on it.
4. MaxMark's commits after `3f5bd70` and MarkPad's after `1533159`, read as the port audit read theirs, when there are any (none on 2026-12-15).
5. A copy that reads right pasted into mail and Word, from a real browser (the pane refuses the clipboard).
