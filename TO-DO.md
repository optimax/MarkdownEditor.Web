---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## [IDLE] Update to MaxMark's and MarkPad's Level

Waits for its parts, the tasks below (2026-12-04).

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

## Ctrl+- Toggles a Bullet; Ctrl+Shift+= and Ctrl+Shift+- Change a Heading's Level (MaxMark `7dc9b0f`)

MaxMark's "Toggle Bullet" (the user's answer (a)): Ctrl+- toggles a bullet item, beside Ctrl+Shift+]; One Heading Level Deeper and Shallower move together to Ctrl+Shift+= and Ctrl+Shift+-; Ctrl+= is no key of MaxMark's now. Here Ctrl+= and Ctrl+- are the heading's level (`README.md`, the table of keys). Follow MaxMark, in the editor, TinyPad's and WebMark's menus and the documents.

## [QUESTION] A Selection From the Start of a Paragraph's Text Takes Only What It Selects (MaxMark `df06bf5`)

**The situation.** In `# Title here`, select "Title " and delete it. This editor leaves `here`, a paragraph: a selection that starts at the start of a heading's or an item's text takes the `# ` or the `- ` with it, however little of the text it takes (your answer of 2026-12-02 in this `TO-DO.md`: "As it is"). MaxMark took this rule from here on 2026-12-02 (`c486211`), and on 2026-12-03 you had it undone there: "Undo this change. Only take as much text as is actually selected." (`df06bf5`). MaxMark and MarkPad (its MP-238) leave `# here`, a heading: the marker goes only when the selection takes the paragraph's whole text and its end.**

**Q: Should this editor take only what is selected too?**

- **(a) Yes, as MaxMark and MarkPad:** `# here` stays a heading, and an item's first word deleted leaves the item. The same for Delete, Backspace, Cut, Enter over a selection, and Copy.
- **(b) No, as it is:** the marker goes with any selection from the start of the text.

**Recommended: (a).** Your words in MaxMark's `TO-DO.md` say what you want a selection to take, and the three editors would do the same. Either way, a selection of the marker alone still takes the marker, and what it leaves stays a paragraph of its own (your "Yes" of 2026-12-02). Until you answer, nothing changes.

## The Place Being Read Kept Across a Switch of Views (MaxMark `677a20e`)

MaxMark's "Source and Formatted Text Side by Side" (the user's answer (b)): switching between the formatted and the raw view with the caret out of sight keeps the line at the top of the window at the top, where it put the caret's line in the middle. Check what this editor's raw view does (`rawView.js`) and follow.

## `==text==` Is Highlight, `++text++` Underline (MaxMark `b4caa31`, `aefc27f`, `aa18b3c`)

MaxMark's "`==text==`: Underline or Highlight" (the user's answer (b): "as the others"), whose notes say that MarkPad and MarkdownEditor.Web follow: `==text==` is highlight, as Markdig's extension, Obsidian and Typora read it, and `++text++` underline; Ctrl+U writes `++`. "Old `==` Underlines After the Change" (answer (a)): the manual says how to underline the old marks again. The parser, the formatting, the stylesheet, the toolbar, TinyPad, WebMark, the tests and the documents.

## Paste Formatted Text as Markdown (MaxMark `08ba889`)

MaxMark's "Paste Formatted Text as Markdown" (answers A1 to A3) and "Paste Formatted Text: A Key for Plain Text, and Free or Pro": Paste turns what is copied from a web page, Word or a mail program (the clipboard's HTML) into Markdown: its headings, emphasis, links, lists and tables; Ctrl+Shift+V pastes the plain text. Here Paste reads the plain text only (the clipboard's `text/html` is there to read).

## Typewriter Scrolling (MaxMark `24f0ab6`)

MaxMark's "Typewriter Scrolling" (answers A1 and A2): View > Typewriter Scrolling holds the caret's line at the middle of the window. An option of the editor's, and WebMark's View menu.

## Counts of the Selection's Words (MaxMark `85e2d78`)

MaxMark's "Counts of the Selection" (answers A1 and A2): the status bar counts the document's words, and while text is selected the selection's words and characters ("56 of 1,234 words"). WebMark counts the selection's characters and not its words.

## An `<img>` Alone Is a Picture at Its Own Size (MaxMark `d43e789`)

MaxMark's "A Picture's Own Size: An `<img>` Read and Shown" (the user's answer (b)): inline HTML that is one `img` element with a `src`, or an HTML block of one on one line, is shown as a picture, at the `width` and `height` it gives.

## An `<img>`'s src Is a Picture's Address Everywhere (MaxMark `031bde8`)

MaxMark's "A Picture's Own Size: Its Address Everywhere": such a picture is listed, opened and followed as a picture of Markdown's is (WebMark's Images pane).

## A Picture Resized by Dragging Its Handles (MaxMark `879e26b`)

MaxMark's "A Picture's Own Size: Resized by Dragging": a picture chosen has handles; dragging one writes its size as an `<img>` with `width` and `height`.

## Commands by Typing `/` (MaxMark `18134b1`)

MaxMark's "Commands by Typing `/`" (the user's answer: blocks in Free, every command in Pro): `/` typed at the start of a line or after white space opens a list of commands, narrowed by what is typed after it.

## Symbol Replacements as You Type (MaxMark `1b42d42`)

MaxMark's "Symbol Replacements as You Type": a space typed after `->` makes it an arrow, and so on (`<-`, `<->`, `=>`, `(c)`, `...`, the smileys). An option of the editor's.

## Copy That Reads Right (MaxMark `7426d9d`)

MaxMark's "Copy That Reads Right" (the user's answer: Copy itself, Pro): in the formatted view, Copy puts on the clipboard the text as it reads, beside the Markdown. Read what MaxMark puts in each of the clipboard's formats before changing this editor's Copy, which other pages rely on.

## A Tasks Pane (MaxMark `6ccc546`, `041a211`, `c64a20d`)

MaxMark's "A Tasks Pane" (its parts 1 and 3, the answer (a) of part 3): View > Tasks lists the document's task items; a task with a day after 🛫 is hidden until that day; a click on a task's box checks it and goes nowhere. WebMark's, beside its Links and Images panes.

## Rows Pasted as a Table: Outside a Table (MaxMark `9855cca`)

MaxMark's "Rows Pasted as a Table: Outside a Table": text of rows of cells between tabs, as a spreadsheet copies them, is pasted as a table.

## Rows Pasted as a Table: Into a Table (MaxMark `00a78e7`)

MaxMark's "Rows Pasted as a Table: Into a Table": rows pasted with the caret in a table fill its cells.

## A CSV Opened Is a Document of One Table (MaxMark `a239087`)

MaxMark's "Rows Pasted as a Table: A CSV Opened": a `.csv` or a `.tsv` opened becomes a Markdown document of one table. WebMark's.

## Emoji by Name (MaxMark `33cbce1`)

MaxMark's "Emoji by Name" (answer (a)): `:` typed at the start of a line or after white space, and two letters or more of a name, open a list of emoji by name. Look first at where MaxMark's names come from, and whether they may be copied here (`AGENTS.md`, section 2.2; `implementation.md`, Rule 10).

## Markdown Flavor: Read by It (MaxMark `f798228`, `69fbe19`)

MaxMark's "Markdown Flavor: Read by It" (answer (a)) and "BUG: A CommonMark Document's Text Is Hidden": a document is read in the flavor its front matter names (`markdown: gfm` with GitHub's extensions alone, `commonmark` with none).

## Markdown Flavor: Written by It (MaxMark `a8d914b`)

MaxMark's "Markdown Flavor: Written by It": the commands that would write marks the document's flavor has not are off.

## Markdown Flavor: Shown and Chosen in Properties (MaxMark `aa59676`)

MaxMark's "Markdown Flavor: Chosen in Properties": File > Properties shows the document's flavor and changes it. WebMark's.

## A Formatting Bar Beside the Selection (MaxMark `8a5ed4c`)

MaxMark's "A Formatting Bar Beside the Selection": a selection let go with the mouse shows a small bar of formats just above the pointer.

## Shift+Enter at the End of a Paragraph Waits for What Is Typed Next (MaxMark `5dbea0a`)

MaxMark's "BUG: Press Shift+Enter at End of Para": at the end of a paragraph Shift+Enter wrote a backslash and a line ending, and the backslash showed. Now the break waits for what is typed next, as a format asked for in an empty paragraph waits; Backspace, Undo or a move of the caret drops it. Check what this editor does and follow.

## A Heading Made of a List Item Stays in Its Item (MaxMark)

Found with "Ctrl+0 on an Empty List Item Makes One Empty Paragraph" (Claude, 2026-12-04). Ctrl+1 on `- two` makes `- # two` in MaxMark, a heading in the item: "A list item's marker is part of the item, not of the paragraph, and stays where it is" (`MaxMark/Services/ParagraphService.cs`; its test `TheLevelOfAnItemAboveAnEmptyOne_LeavesTheEmptyOneAnItem`). Here it makes `# two`, taken out of the list, a blank line above it (`rewrite` in `src/markdown/blocks.js`). Follow MaxMark, and look at what a quote made of an item does there too.

# END-OF-TO-DO
