---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## [IDLE] Recovery, AutoSave and Recent Documents

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all").

MaxMark recovers unsaved changes after a crash, saves by itself (AutoSave), lists recent documents, reopens the last ones and notices a file that another program changed (MaxMark's manual, "Recovering unsaved changes", "AutoSave", "When another program changes the file"; MarkPad's `MarkPad.AutoSave.pas`). In WebMark: unsaved changes can be kept in the browser's storage; the rest only where Chrome's File System Access keeps a file's handle, and a page is never told that a file changed. WebMark's About box and `documents/how-the-editor-works.md`, section 11.1, say what it leaves out now.

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "Recovery, AutoSave and recent documents, in parts", defines them; Part 5 after "Comparing".

Waiting (Claude, 2026-12-15) for its parts: "Recovery, AutoSave and Recent Documents, Part 1: Recovering Unsaved Changes" to "Part 5: Merge".

## Recovery, AutoSave and Recent Documents, Part 1: Recovering Unsaved Changes

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). Every two minutes, and when the page is hidden, each tab's unsaved changes kept in the browser's storage with its file's name and handle; saving or closing a document takes its copy away, and so does leaving the page properly; the next visit offers what a page that did not close properly left: Yes opens each in a tab, unsaved; No lets them go (MaxMark's manual, "Recovering unsaved changes").

## Recovery, AutoSave and Recent Documents, Part 2: AutoSave

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). File > AutoSave, off at first, remembered: a document with a file saved by itself ten seconds after typing stops, at a change of tab, when the page is left and when its tab is closed; not a document with no file, a read-only one, one in the raw view, one made from a CSV until saved once, nor one whose file the page may not write yet; a failure said once (MaxMark's manual, "AutoSave").

## [QUESTION] Recovery, AutoSave and Recent Documents, Part 3: Recent Documents

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). File > Open Recent, Reopen All Recent Files, Clear Recent Files, and Tools > Reopen last document at startup, where the browser keeps a file's handle (MaxMark's manual, "Opening and saving").

**Question (Claude, 2026-12-15): what should WebMark do at start with the documents of the last visit, when Chrome will not let it read their files without asking?**

**MaxMark opens the documents you had open when it last closed. WebMark can keep each file's handle in the browser, but on a new visit Chrome lets a page read a file again only after asking you, and it may ask only right after a click or a key (unless you once chose "Allow on every visit" for the site). So when WebMark starts, it may be unable to read the last documents' files by itself. Files Chrome already lets it read open at once in every choice below; the question is about the others.**

**- (a) A bar at the top of the page: "Reopen the 3 documents of your last visit", with a button. One click asks Chrome, and opens them.**
**- (b) Their tabs open at once, each empty but for its file's name and a button "Read the file", which asks Chrome and reads it.**
**- (c) Their tabs open at once, with the text they had at the end of the last visit (kept in the browser), and the file read again, asking Chrome, at a click on a bar in the tab or at the first Save.**

**Recommended: (a). It takes one click for all of them, never shows a text that may be out of date, and comes closest to MaxMark, whose documents open as their files hold them. Assumed until you answer: (a).**

## Recovery, AutoSave and Recent Documents, Part 4: Files Changed by Another Program

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). Each open file looked at when the page is shown or focused again and every few seconds while it is in front; Tools > Read changed files again without asking, on at first: a document with no unsaved changes read again, Reloaded in the status bar and a notice; one with changes asks, Read Again or Keep Mine; Save asks before writing over changes made outside; a file deleted or moved said so (MaxMark's manual, "When another program changes the file").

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


## Recovery, AutoSave and Recent Documents, Part 5: Merge

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). The third answer to a file changed by another program while its document has changes of its own: Merge keeps both, and shows what the merge changed as a comparison against the text before it (MaxMark's manual, "When another program changes the file"); after "Comparing", whose comparison it shows.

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
