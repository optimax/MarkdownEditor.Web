---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## Syntax at a Paragraph's Edges Counts as Text

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "verify that all relevant and applicable MarkdownTools nd Delphi\Markdown features are ported", then "Add them all").

MaxMark takes a caret with only syntax before it, or after it, as at the start or the end of the paragraph (`OnlySyntaxBefore` and `OnlySyntaxAfter`, in MarkdownTools' `MaxMark.Editing/MarkdownViewController.Enter.cs` and `.Delete.cs`; MarkPad has them in `MarkPad/Source/MarkPad.Editing.Controller.pas`). The web's `enter` skips only white space, and `textEnd` knows headings alone (`src/markdown/commands.js`), so the syntax counts as text and the document is damaged:

- A click at the end of `Some **bold**` puts the caret at `**bold¦**`. Enter gives `Some **bold`, an empty line and `**`, and what follows turns italic. The same in a list item.
- Home, then Enter on `- item` (`¦- item`) gives an empty line and `- - item`, a nested item, where MaxMark gives an empty item above. `1. a` and `2. b` break the same way.
- Delete at `**two¦**` deletes a `*` instead of joining the next paragraph, and Backspace at `**¦two**` deletes a `*` where MaxMark joins.

The first two were reproduced with real keys in `demo/editor.html`, the third with the commands. MaxMark's own cases are in `MaxMark.Editing.Tests` (EnterTests, DeleteTests).

## Tab on an Empty Item Under Another Loses It

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`- a`, then `- ¦`: Tab gives `- a` and `  - `, which Markdown reads as a setext heading. `a` becomes a Heading 2, and the item is gone. MaxMark puts a blank line before the nested item and takes it out at the first key typed in it (`IsEmptyUnderText` and `TypeIntoNestedEmptyItem`, `MaxMark.Editing/MarkdownViewController.Levels.cs`; MarkPad's `FEmptyItemNestedAt` and `IsEmptyUnderText`). The web's `tab` (`src/markdown/commands.js`) has no such rule.

## Formats on Nested Formats Write Broken Markdown

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`toggleInline` (`src/markdown/formatting.js`) writes Markdown that no longer says what was meant when formats nest or overlap. MaxMark's results are its InlineFormattingTests 74 and 111 to 116 (`MaxMark.Editing.Tests`; `MaxMark.Editing/MarkdownViewController.Formatting.cs`, `ClearInline`; MarkPad's `ClearInline` in `MarkPad.Editing.Controller.pas`):

- `**foo «bar** baz»` made bold gives `**foo **bar**** **baz**`.
- `***«x»***` with italic taken off gives `****x****`.
- `**_«x»_**` with bold taken off gives `**_**x**_**`.
- `**a *«b» c* d**` with bold taken off gives `**a ***b **c* d**`.
- `**a __«b»__ c**` with bold taken off gives `**a **b** c**`.
- ``«a `b` c»`` made code keeps the inner code span, where MaxMark gives `` `a b c` ``.
- Bold at `&am¦p;` goes inside the character reference.

## Enter Never Leaves a Table

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

The web's `enter` (`src/markdown/commands.js`) always adds a row in a table, so Enter never leaves one. MaxMark's rule (the user, 2026-09-22; `EnterInCell`, `MaxMark.Editing/MarkdownViewController.Enter.cs`; EnterTests 438 to 453; MarkPad's `EnterInCell` and `IsBlankRow`):

- In the last cell of the last row, Enter leaves the table: the caret goes to an empty paragraph after it, inside the quote or the item the table is in.
- In a blank last row of the body, the row goes, and an empty paragraph after the table takes its place, as Enter on an empty item leaves a list.
- Elsewhere, Enter adds a row of empty cells under the caret's, as now.

MaxMark's `Documents/maxmark-editing.md`, row "Enter / a table cell", still says that a row is appended in the last row: its code and tests are the rule.

## Enter on a Folded List Item Takes Its Children

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Enter at the end of a folded item `- a` (with `  - b` folded under it) gives `- a`, `- ¦` and `  - b`: the new item takes over the folded children, which now belong to it. MaxMark puts the new item after the folded part (`NewItemAfterFolded`, `MaxMark.Editing/MarkdownViewController.Enter.cs`; ListFoldTests; MarkPad's `NewItemAfterFolded`). Reproduced with real keys. `src/markdown/commands.js` knows nothing of folding, and Backspace does not step over what is folded either (MaxMark's `SeenBefore`).

## A Fence Typed Above a Block of Code

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Typing ```` ``` ```` on a line above a block of code, then Enter, opens a block that the next block's opening fence closes: the text between turns into code. MaxMark's Enter closes the fence just typed (`_fenceTypedAt`, `MaxMark.Editing/MarkdownViewController.Enter.cs`; MarkPad's `FFenceTypedAt`). Nothing in `src/` does it.

## Enter at the Start of a Checked Task's Text Moves the Check

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`- [x] ¦done`, Enter, gives `- [x] ` and `- [ ] done`: the check stays on the empty item, and the text loses it. MaxMark gives `- [ ] ` and `- [x] done` (MaxMark's EnterTests). In the web, `enterInItem` (`src/markdown/commands.js`). MarkPad was not checked.

## Enter on an Empty Last Item Before a Blank Line Leaves Two Empty Paragraphs

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`- a`, `- ¦`, a blank line and `after`: Enter leaves the list with two empty paragraphs where MaxMark leaves one (`ExitListItem`, `MaxMark.Editing/MarkdownViewController.Enter.cs`; EnterTests 94, 95 and 97; MarkPad's `ExitListItem`).

## Tab and Shift+Tab at the Start of a Setext Heading

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

At the start of a setext heading (`Title` over `===`), Tab types a tab and Shift+Tab does nothing. MaxMark makes it an ATX heading one level deeper, or shallower (`MaxMark.Editing/MarkdownViewController.Levels.cs`). The web's `tab` (`src/markdown/commands.js`) asks for a marker's start, which a setext heading has not. MarkPad was not checked.

## Backspace After Leading Spaces Takes One Space

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`a`, a blank line and `   ¦b`: Backspace joins the paragraphs, spaces and all; in a quote, `>   ¦b` loses its `>`. MaxMark takes one space, and Ctrl+Backspace all of them (`IndentationBefore`, `MaxMark.Editing/MarkdownViewController.Delete.cs`; MarkPad's `IndentationBefore`). In the web, `backspace` (`src/markdown/commands.js`).

## Lines of Code, HTML and Front Matter Joined

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Delete at the end of a line of code (`ab¦` over `cd`), of HTML or of front matter does nothing, and so does Backspace at the start of a line of HTML. MaxMark joins the lines (`MaxMark.Editing/MarkdownViewController.Delete.cs`). The web's `deleteForward` and `backspace` (`src/markdown/commands.js`) give nothing for a paragraph that is not text. MarkPad was not checked.

## No Join Across Quote Depths

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Backspace at the start of `b` after `> a` and a blank line gives `> ab`; Delete at `a¦` over `> b` gives `ab`. MaxMark joins only paragraphs of the same quote depth: Backspace there only moves the caret, and Delete does nothing (`CanJoin`, `MaxMark.Editing/MarkdownViewController.Delete.cs`; MarkPad's `CanJoin`).

## Backspace on a Nested Empty Item Loses Both Markers

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`- - ¦`, Backspace, gives `  `: both markers go. MaxMark gives `- ` (`TryRemoveEmptyItem`, `MaxMark.Editing/MarkdownViewController.Delete.cs`; MarkPad's `TryRemoveEmptyItem`).

## Tab Into a Nested Ordered List Keeps the Item's Own Number

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

`1. a`, `   1. x`, `   2. y`, `2. ¦b`: Tab gives `   2. b`, where MaxMark gives `   3. b`, the next number of the list it joins (MaxMark's LevelTests). In the web, `tab` (`src/markdown/commands.js`). MarkPad was not checked.

## A Format Waits on an Empty Paragraph

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Ctrl+B (or any inline format) on an empty paragraph, item or heading does nothing in the web (`toggleInline`, `src/markdown/formatting.js`). In MaxMark the format waits there and applies to what is typed next (2026-11-12; `MaxMark.Editing/MarkdownViewController.Pending.cs`; MarkPad's `FPending`).

## Small Differences From MaxMark's Editing Rules

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Each was seen with the commands, against MaxMark's tests or its code; MarkPad was not checked for these:

- Leaving a quote with Enter keeps a `>` blank line in the source (`> quote`, `>`, then the new paragraph), where MaxMark writes none. It does not show.
- Backspace at the start of a paragraph after a thematic break deletes the break; MaxMark moves the caret to its end.
- Backspace at the start of the first line of code, just after the fence, does nothing; MaxMark moves the caret to the fence's end.
- Enter in the middle of an opening fence's text (```` ```ja¦va ````) adds a line after the fence instead of breaking the line.
- Shift+Enter at the end of an unclosed fence closes the block, as Enter does.
- Backspace at a quote's start takes the `>` off every line of the paragraph, where MaxMark takes the first one's; Backspace on the first item of a list right under a paragraph puts a blank line in, where MaxMark does not. The audit thought the web's way arguably better in both: ask the user before changing these two.

## Two Readings Where the Parser Differs From Markdig

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

Markdig's reading is the reference (`implementation.md`, section 4); the web's parser follows commonmark.js, and here the two differ:

- `intro`, a blank line and `- ¦`, then Enter: MaxMark keeps `- ` as text, as Markdig reads it; the web reads an empty item, as commonmark.js does. Check which reading CommonMark's specification gives, and Markdig's.
- A bare address (`http://x.com`): MaxMark keeps it whole when formatting, as Markdig's autolinks extension reads it as a link; the web's parser has no extended autolinks, and formats inside it. Whether the web takes the extension (GitHub has it: the `gfm` flavor) is the user's to decide.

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
