---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## [IDLE] The Outline's Commands

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark's outline is an outliner: Promote and Demote a heading with its section, move a section up and down or drag it, Select, Copy, Cut and Delete Section, Fold Current Level (MaxMark's manual, "The outline"; MarkPad has the same items). WebMark's Outline pane lists the headings and goes to them. A large task: split it into parts when it is taken up.

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "The Outline's commands, in parts", defines them.

Waiting (Claude, 2026-12-15) for its parts: "The Outline's Commands, Part 1: Section Commands" and "The Outline's Commands, Part 2: The Outline as an Outliner".

## The Outline's Commands, Part 1: Section Commands

From "The Outline's Commands" (Claude, 2026-12-15). The editor's commands on a heading's section, as changes of the Markdown, each one step of Undo: Promote and Demote with its section, Move Up and Move Down, Select, Copy, Cut and Delete Section, Copy Heading Text (MaxMark's rules: not a top-level heading promoted, nor a section with a Heading 6 demoted, nor a heading in a quote or a list moved); WebMark's Outline gets a right-click menu with them, Go to Heading and Generate Internal Link, and Alt+Shift+Left, Right, Up and Down in the pane.

## The Outline's Commands, Part 2: The Outline as an Outliner

From "The Outline's Commands" (Claude, 2026-12-15). WebMark's Outline takes the keyboard (Up, Down, Enter, Part 1's keys); several headings selected (Ctrl+click, Shift+click, Shift+Up and Down) for Promote, Demote, Copy, Cut and Delete; a heading dragged to move its section; Edit Headline (F2, a second click); Expand All, Collapse All, Fold and Unfold Current Level in the tree; beside each heading how many are under it, and its paragraph's number.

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
