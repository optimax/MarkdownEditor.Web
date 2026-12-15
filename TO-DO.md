---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## [QUESTION] Small Differences From MaxMark's Editing Rules

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Each was seen with the commands, against MaxMark's tests or its code; MarkPad was not checked for these. Done so far (Claude, 2026-12-15), as MaxMark's:

- Enter in the middle of an opening fence's text breaks the line at the caret (MaxMark's `NewLine`), with the task "A Fence Typed Above a Block of Code".
- Backspace at the start of the first line of code, just after the fence, moves the caret to the fence's end (`BackspaceAtStart`), with "Lines of Code, HTML and Front Matter Joined".
- Backspace at the start of a paragraph after a thematic break moves the caret to its end (`CanJoin`), with "No Join Across Quote Depths".
- Leaving a quote with Enter takes the `>` blank lines the first Enter made (MaxMark's `ExitQuote`): `> quote`, Enter twice, is `> quote`, a blank line, the caret; in the middle of a quote, the quote is split there.
- Shift+Enter on a fence breaks the line at the caret (MaxMark's `SoftBreak`, its `NewLine`), where at the end of a fence nothing closes it made the block, as Enter does.

Left: two rules of Backspace where this editor differs from MaxMark, and where its own way may be better. Each is a question of its own.

**1. Backspace at the start of a quoted paragraph of more than one line.**

```markdown
> one
> two
```

**With the caret before "one", Backspace: this editor takes the whole paragraph out of the quote ("one two", one paragraph). MaxMark takes off only the first line's `>`: "one" leaves the quote, and "two" stays in it, a paragraph of its own. Which should the editor do?**

- **(a) As MaxMark: only the first line leaves the quote, and the paragraph is split in two.**
- **(b) As now: the whole paragraph leaves the quote, recorded as a difference from MaxMark.**

**Recommended: (b), since MaxMark's way splits a paragraph the user only meant to take out of the quote. Until you answer, (b), as now.**

**2. Backspace at the start of the text of a list's first item, right under a paragraph.**

```markdown
text
- item
```

**With the caret before "item", Backspace: this editor takes the marker off and puts a blank line before "item", which stays a paragraph of its own. MaxMark takes the marker off and nothing else, and Markdown then reads "item" as more of the paragraph above: "text item". Which should the editor do?**

- **(a) As MaxMark: "item" joins the paragraph above.**
- **(b) As now: "item" stays a paragraph of its own, recorded as a difference from MaxMark.**

**Recommended: (b), since MaxMark's way changes the paragraph above, which the user did not touch. Until you answer, (b), as now.**

## [QUESTION] Two Readings Where the Parser Differs From Markdig

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Markdig's reading is the reference (`implementation.md`, section 4); the web's parser follows commonmark.js, and here the two differ:

- `intro`, a blank line and `- ¦`, then Enter: MaxMark keeps `- ` as text, as Markdig reads it (its test `AnEmptyItemAfterAParagraph_IsText_AsMarkdigReadsIt`); the web reads an empty item, as commonmark.js does. Checked (Claude, 2026-12-15): the CommonMark specification reads it as an empty list item ("A list may start or end with an empty list item", its example of `*` alone, and `-` alone between two items). The specification is the authority there (`implementation.md`, section 4), and the web keeps its reading; recorded as a difference from MaxMark and MarkPad in `documents/how-the-editor-works.md`, section 15.
- A bare address: the question below.

**A web address written without angle brackets, as in this line:**

```markdown
See http://example.com for more.
```

**is plain text in this editor, as CommonMark reads it. MaxMark and MarkPad read it as a link, as GitHub does (GitHub's "autolinks" extension, which Markdig has): it is drawn as a link, Ctrl+click follows it, and a format put on part of it goes round all of it. The extensions this editor takes (`implementation.md`, section 4) do not include it. Should the editor read bare addresses as links?**

- **(a) Yes, in every document, as MaxMark does: `http://`, `https://` and `www.` addresses, and e-mail addresses, are links.**
- **(b) Only in a document written as GitHub's (`markdown: gfm` in its front matter), as GitHub reads them; elsewhere text, as now.**
- **(c) No: they stay text everywhere, recorded as a difference from MaxMark.**

**Recommended: (a), since MaxMark and MarkPad do, and documents written in them would read the same here. Until you answer, (c), as now.**

## Clear Formatting (Ctrl+Space)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Format > Clear Formatting, Ctrl+Space, takes every inline format off the selection (`MaxMark/MaxMarkCommands.cs`; `ClearInline`, `MaxMark.Editing/MarkdownViewController.Formatting.cs`; MarkPad's `MarkPad.Commands.pas` and `ClearInline`). The web has no such command or key, in the editor or WebMark. Ctrl+Space switches the input method in some languages' keyboards: check what a browser lets a page take.

## Overwrite Mode (Insert)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

In MaxMark, the Insert key switches overwrite on and off: what is typed replaces the character after the caret (MaxMark's manual, "Writing"; MarkdownTools' `OptimaxTools.RichText/VirtualTextView.Overwrite.cs` and `VirtualTextView.Input.cs`; MarkPad's `MarkPad.Main.pas`). Nothing of it is in the web.

## Auto-correct of Typos

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark corrects 28 common typos as you type ("teh" to "the"), in the writer's capitals, when a space, punctuation, Enter or Tab follows, with a list in Options that the user can change (MarkdownTools' `OptimaxTools.Documents/AutoCorrections.cs`; `MaxMark/Services/DocumentPage.cs`; MarkPad's `MarkPad.AutoCorrections.pas` and `MarkPad.Pages.pas`). The web has the symbols as you type (`src/markdown/symbols.js`), the same list as theirs, but no Auto-correct: an option of the editor's, with MaxMark's default, and WebMark's Options to change the list.

## Dates by Typing `@`

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

In MaxMark, `@` opens a list of dates read from what follows it, "today", "next friday", "in 3 days", "end of month", "nov 9", "tomorrow at 5pm", and Enter writes the date chosen (MarkdownTools' `MaxMark/Services/DateSuggestions.cs` and `NaturalDates.cs`; MarkPad's `MarkPad.NaturalDates.pas` and `MarkPad.MomentFormat.pas`, its manual's dates). The web's lists (`src/suggest.js`, for `/` and `:`) are built as MaxMark's are, and could carry it.

## Links by Typing `[[`

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

In MaxMark, `[[` opens a list of documents and their headings, and `[[#` this document's headings; Enter writes a standard link, `[text](Name.md#slug)` (MaxMark's manual, "Links"; MarkdownTools' `OptimaxTools.Documents/LinkSuggestions.cs` and `MaxMark/Services/MarkdownLinkSuggestions.cs`; MarkPad's `MarkPad.LinkSuggestions.pas`). In the editor, `[[#` with this document's headings applies as it is; other documents only through the page: WebMark's open tabs, which would need a way for a page to give the list its documents.

## Table of Contents (`[TOC]`)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Insert > Table of Contents puts `[TOC]` on a line of its own (typing it does the same), shown as the list of the document's headings, each a link to its heading, which cannot be typed in (MaxMark's manual, "Table of contents"; `MaxMark/MaxMarkCommands.cs`; MarkPad's `MarkPad.Commands.pas` and `MarkPad.Main.pas`). It is one of the blocks of MaxMark's `/` list, which the web's lacks; the web has no table of contents at all.

## Front Matter Hidden, Made and Edited

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark keeps front matter and does not show it (MaxMark's manual, "Front matter"; MarkPad has the same items):

- View > YAML Front Matter shows it at the top of the document, to edit as text.
- File > Properties shows it in a box of its own; what is left there is the document's front matter, and emptied, the document has none.
- Paragraph > Front Matter adds front matter to a document that has none, and goes to it.

The web shows front matter always, in a code font, and has no command to make it; WebMark's Properties shows the document's details and its flavor, but no front matter box. No decision of the user's on showing it is recorded: the editor's default would be MaxMark's (hidden), as an option, which changes what pages that embed the editor show. Ask before changing the default.

## Table Column Widths

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark gives a table's columns widths in proportion to the dashes of the delimiter row (`|---|-----|-|`), and dragging the line between two columns writes them (MaxMark's manual, "Tables"; MarkPad has the same). The web's table is an HTML `<table>` laid out by the browser (`src/view/VirtualTextView.js`), which reads nothing of the delimiter row.

## The Raw View's Marks Colored

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's raw Markdown view colors the syntax, by its stylesheet (MaxMark's manual, "WYSIWYG and raw Markdown"; MarkPad has the same). The web's raw view shows the source with nothing hidden or styled (`documents/how-the-editor-works.md`, sections 9 and 10). `handoff.md`, next steps, names it too.

## Focus Mode (Ctrl+Shift+D)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's View > Focus Mode, Ctrl+Shift+D, makes the paragraph being written stand out and fades the rest (MaxMark's manual, "Zoom, width and the window"; `MaxMark/MaxMarkCommands.cs`; MarkPad's `MarkPad.Commands.pas`). The web has none. Chrome's Ctrl+Shift+D (bookmark all tabs) is not one it keeps from a page.

## Obsidian's Embedded Notes (`![[Note]]`)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark shows a note embedded alone on its line, `![[Notes]]`, as the note's text in a box under its name; `![[Notes#Plan]]` shows the part under that heading, and `![[Notes#^summary]]` the paragraph that ends with `^summary` (MaxMark's manual, "Links", Obsidian's embedded notes; MarkPad has the same). The web reads Obsidian's links and pictures (`src/markdown/wikiLinks.js`), but not an embedded note. In a browser only through the page, which knows the other documents: WebMark's open tabs.

## Vim Keys

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Tools > Vim Keys gives normal, insert and visual modes, with motions, operators, blocks and `:s` substitutions (MaxMark's manual, "Vim keys"; MarkdownTools' `OptimaxTools.RichText/VirtualTextView.Vim.cs`, `VimBlock.cs`, `VimSubstitute.cs`; MarkPad's `MarkPad.Commands.pas`). Nothing of it is in the web, nor in its documents. Ctrl+W and Ctrl+T are the browser's, and a page cannot take them. A large task: split it into parts when it is taken up.

## The `/` List With Every Command

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's `/` list holds the blocks, and in Pro every command of the main menu by name, `/bold` (MarkdownTools' `MaxMark/Services/CommandSuggestions.cs`). The web's `/` list is the editor's own (`SLASH_COMMANDS`): a page cannot add to it, so WebMark's Find, Save and Go To are not offered. It needs an addition to the public API, for a page to give the list its commands.

## Keyboard Shortcuts the User Can Change

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Tools > Keyboard Shortcuts assigns a command's key, resets it, saves and loads a set (MaxMark's manual, "Keyboard shortcuts"; MarkPad's `MarkPad.ShortcutService.pas`). WebMark's Help > Keyboard Shortcuts only lists the keys. In a browser it can be kept in `localStorage`; the view's `keymap` could carry it.

## Go Back and Go Forward (Alt+Left, Alt+Right)

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Go Back and Go Forward return to where a link, a heading of the Outline or Go To was followed from, across documents (MaxMark's manual, "Links"; `MaxMark/MaxMarkCommands.cs`; MarkPad's `MarkPad.Commands.pas`). WebMark keeps no such history. Alt+Left and Alt+Right are the browser's Back and Forward, which a page with the focus can take.

## Generate Internal Link

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Generate Internal Link, on the text's right-click menu and the Outline's, copies a link to the heading of the part the caret is in, with the selected text, or else the heading's, as its text (MaxMark's manual, "Links"; MarkPad has the same item). WebMark has no such command; the editor has the headings' slugs it follows.

## Copy Picture

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Copy Picture, on a picture's menu, puts the picture itself on the clipboard (MaxMark's manual, "Pictures"; MarkPad has the same item). WebMark has none. A page can write a PNG to the clipboard (`navigator.clipboard.write`, Chrome); other formats and other browsers to check.

## A Link to Another Document Opens It in WebMark

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

In MaxMark, following a standard link to another Markdown file, `[x](notes.md)` or `[x](notes.md#plan)`, opens it in a tab of its own (MaxMark's manual, "Links"; MarkPad has the same). WebMark handles only Obsidian's `[[Notes]]` (`linkclick` with `detail.wiki`, `demo/webmark/app.js`); a standard link is opened by the editor with `window.open` (`src/MarkdownEditor.js`), in a browser tab. WebMark could go to the open tab of that name, as it does for `[[Notes]]`.

## Previews of Links to Other Documents

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Ctrl+hover preview of a link shows the beginning of another document, or its section (MarkdownTools' `MaxMark/Services/LinkService.Previews.cs`). The web's preview (`src/markdown/linkPreview.js`) shows links within the document only, and nothing for other files. WebMark could give it its open tabs.

## F9 for the Outline

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's View > Outline is F9 (`MaxMark/MaxMarkCommands.cs`; MarkPad's `MarkPad.Commands.pas`). WebMark's View > Outline has no key. F9 is Firefox's Reader view and Edge's Immersive Reader: check whether a page may take it.

## The Outline's Commands

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's outline is an outliner: Promote and Demote a heading with its section, move a section up and down or drag it, Select, Copy, Cut and Delete Section, Fold Current Level (MaxMark's manual, "The outline"; MarkPad has the same items). WebMark's Outline pane lists the headings and goes to them. A large task: split it into parts when it is taken up.

## Backlinks Across Open Tabs

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's View > Backlinks lists the other documents that link to the one being read, as Obsidian's backlinks do (MaxMark's manual, "The outline", the backlinks panel; MarkPad's `MarkPad.Backlinks.pas`). In WebMark, only among its open tabs.

## The Text Menu

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's Text menu (MaxMark's manual, "The Text menu"; MarkPad has the same items): Join Paragraphs, Wrap at Column, Delete and Insert Empty Paragraphs, Remove Redundant White Space, the blank operations, Remove Duplicate, Reverse and Sort Paragraphs, Add and Remove Prefix and Suffix, Convert Soft Line Breaks to Paragraph Breaks. WebMark has Convert Case and EOL Conversion alone, and its Convert Case needs a selection, where MaxMark's also works on the word at the caret. Each is a pure function of the source and the selection, as the editor's commands are.

## Recovery, AutoSave and Recent Documents

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark recovers unsaved changes after a crash, saves by itself (AutoSave), lists recent documents, reopens the last ones and notices a file that another program changed (MaxMark's manual, "Recovering unsaved changes", "AutoSave", "When another program changes the file"; MarkPad's `MarkPad.AutoSave.pas`). In WebMark: unsaved changes can be kept in the browser's storage; the rest only where Chrome's File System Access keeps a file's handle, and a page is never told that a file changed. WebMark's About box and `documents/how-the-editor-works.md`, section 11.1, say what it leaves out now.

## Table Commands

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already as a limit (`documents/user-manual.md`, chapter 38; WebMark's About box), and in `handoff.md`, next steps.

MaxMark's Table menu (MaxMark's manual, "Tables"; MarkPad has the same items): Convert Text to Table and Convert Table to Text, Insert Table Row Above and Below, Insert Table Column Left and Right, Delete Row (Ctrl+Shift+Backspace), Delete Column and Delete Table, Align Column Left, Center and Right, Select Table, Row and Column, and a click beside a row or above a column selecting it. WebMark has Insert Table alone.

## Highlighted Code

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already as a limit, and in `handoff.md`, next steps.

MaxMark colors a block of code by its language, with languages of the user's own (MaxMark's manual, "Highlighted code"; MarkPad has the same). The web shows code in one color. Anything taken from another highlighter is a dependency, which the user decides first (`implementation.md`, sections 2 and 8).

## Regular Expressions and Find in Files

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark's Find and Replace takes regular expressions, and Find in Files (Ctrl+Shift+F) searches every document (MaxMark's manual, "Finding and replacing"; MarkPad has the same). WebMark's Find has neither; in a browser, Find in Files would search its open tabs.

## Exporting, Printing and PDF

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark exports a web page, RTF or Word, and prints (MaxMark's manual, "Exporting as a web page, RTF or Word"; MarkPad's Export As, Export as PDF and Print Preview). In a browser: a web page as a download, and printing through the browser's own, with a stylesheet for print.

## Comparing

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark compares a document with its saved version, another file, another open document or an earlier version, with F6, F7, Alt+Up and Alt+Down (MaxMark's manual, "Comparing with the saved version"; MarkPad has the same items). In WebMark: with the file as it was opened or saved last, and with another open tab.

## Bookmarks

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark's Insert > Bookmark (Ctrl+Shift+F5) marks a place in a document, and View > Bookmarks lists them to go back to, each kept with the words of its line so that it is found again after another program's edits (MaxMark's manual, "The outline", the bookmarks panel; MarkPad has the same items). In WebMark, for a document's life in the page, or kept in the browser's storage by the file's name.

## Pictures Pasted or Dropped

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already as a limit (`documents/user-manual.md`, chapter 38).

MaxMark puts in a picture pasted or dropped on a document (MaxMark's manual, "Documents and files", "Pictures"; MarkPad has the same). In a browser a pasted picture has no file: a page would have to say where it goes (a `data:` address, or an event the page answers with an address). Dragging text is not one of MaxMark's (its `Documents/maxmark-editing.md`: the control has none), though chapter 38 lists it among the web's limits.

## Stylesheets

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark's stylesheets set the look of a document, its fonts and its styles, with Document Styles and the user's own stylesheets (MaxMark's manual, "Stylesheets"; MarkPad has the same). The web has its themes and the page's CSS. A format for them that a page loads is the user's to decide.

## Ctrl+Insert, Shift+Insert and the Formatting Bar by Touch

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Not tried in the audit: Ctrl+Insert (Copy) and Shift+Insert (Paste), which MaxMark and MarkPad have, and which the web neither handles nor documents (they probably work through Chrome's own keys); and the formatting bar after a selection made with a finger or a pen, which MaxMark shows and the web shows after a mouse's only (`src/MarkdownEditor.js`). Try them, and make them work where they do not.

# END-OF-TO-DO
