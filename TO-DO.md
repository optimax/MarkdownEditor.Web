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

Waiting (Claude, 2026-12-15) for its parts: Parts 1, 2 and 4 are done; "Part 3: Recent Documents" waits for the answer to its question, and "Part 5: Merge" for "Comparing".

## [QUESTION] Recovery, AutoSave and Recent Documents, Part 3: Recent Documents

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). File > Open Recent, Reopen All Recent Files, Clear Recent Files, and Tools > Reopen last document at startup, where the browser keeps a file's handle (MaxMark's manual, "Opening and saving").

**Question (Claude, 2026-12-15): what should WebMark do at start with the documents of the last visit, when Chrome will not let it read their files without asking?**

**MaxMark opens the documents you had open when it last closed. WebMark can keep each file's handle in the browser, but on a new visit Chrome lets a page read a file again only after asking you, and it may ask only right after a click or a key (unless you once chose "Allow on every visit" for the site). So when WebMark starts, it may be unable to read the last documents' files by itself. Files Chrome already lets it read open at once in every choice below; the question is about the others.**

**- (a) A bar at the top of the page: "Reopen the 3 documents of your last visit", with a button. One click asks Chrome, and opens them.**
**- (b) Their tabs open at once, each empty but for its file's name and a button "Read the file", which asks Chrome and reads it.**
**- (c) Their tabs open at once, with the text they had at the end of the last visit (kept in the browser), and the file read again, asking Chrome, at a click on a bar in the tab or at the first Save.**

**Recommended: (a). It takes one click for all of them, never shows a text that may be out of date, and comes closest to MaxMark, whose documents open as their files hold them. Assumed until you answer: (a).**

## [IDLE] Highlighted Code

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already as a limit, and in `handoff.md`, next steps.

MaxMark colors a block of code by its language, with languages of the user's own (MaxMark's manual, "Highlighted code"; MarkPad has the same). The web shows code in one color. Anything taken from another highlighter is a dependency, which the user decides first (`implementation.md`, sections 2 and 8).

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "Highlighted code, in parts", defines them. MaxMark's highlighter is its own (its `d476083`), so it is ported, with nothing taken from another highlighter.

Waiting (Claude, 2026-12-15) for its parts: Part 1 is done; "Highlighted Code, Part 2: Languages of the User's Own" waits for the answer to its question.

## [QUESTION] Highlighted Code, Part 2: Languages of the User's Own

From "Highlighted Code" (Claude, 2026-12-15). Languages of the user's own, in MaxMark's JSON form, one of a built-in's name taking its place (MaxMark's manual, "Your own languages").

**Question (Claude, 2026-12-15): what should WebMark offer in place of MaxMark's languages folder?**

**MaxMark reads languages of your own from a folder of JSON files, and its Styles > Code Languages menu has Open Languages Folder and Save Built-In Language (a built-in language saved into the folder, to start one of your own from). A web page has no such folder. A page will be able to give the editor languages through an option, in MaxMark's JSON form, whatever you choose here; the question is what WebMark itself offers.**

**- (a) Styles > Code Languages > Add Language File... picks a JSON file, which WebMark keeps in the browser's storage and lists, each with Remove; Save Built-In Language downloads one of the built-in languages as a JSON file to start from.**
**- (b) Nothing in WebMark: languages of your own only for pages, through the editor's option.**
**- (c) A dialog in WebMark where a language's JSON is pasted, kept in the browser's storage.**

**Recommended: (a). It comes closest to MaxMark's folder and menu, files are where a language is written, and a downloaded built-in is the same start MaxMark gives. WebMark has no Styles menu yet: Code Languages would begin it, and the task "Stylesheets" would add to it. Assumed until you answer: (a), not begun.**

## [QUESTION] Exporting RTF, Word and E-Books

From "Exporting, Printing and PDF" (Claude, 2026-12-15), which did what its text asked for a browser: a web page, and printing through the browser's own (whose dialog saves a PDF). MaxMark's Export As also writes RTF, Word (`.docx`) and an e-book (`.epub`), and through Pandoc more (MaxMark's manual, "Exporting as a web page, RTF or Word").

**Question (Claude, 2026-12-15): should WebMark export as RTF, Word and an e-book too?**

**A browser can make these files itself, with no library: RTF is text, and Word and e-book files are zip archives of XML, which a small writer of our own (no compression) can put together. That is a fair amount of work, about as much as the web page and printing together, three times over. Pandoc's kinds cannot be done in a page (Pandoc is a program).**

**- (a) Yes, all three: RTF, Word and an e-book, each with its pictures, as MaxMark's.**
**- (b) Only RTF and Word, which mail and office programs take; no e-book.**
**- (c) None: the web page and printing are enough for a page, and Word opens a web page.**

**Recommended: (c) for now. A web page opens in Word and in every office program, and printing gives a PDF, so most of what the three give is there already; (a) or (b) can come later as their own task. Assumed until you answer: (c), nothing begun.**

## [IDLE] Comparing

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark compares a document with its saved version, another file, another open document or an earlier version, with F6, F7, Alt+Up and Alt+Down (MaxMark's manual, "Comparing with the saved version"; MarkPad has the same items). In WebMark: with the file as it was opened or saved last, and with another open tab.

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "Comparing, in parts", defines them. Earlier versions (MaxMark's Alt+Up and Alt+Down through the versions it keeps of a file) have no counterpart in a page, which keeps no versions.

Waiting (Claude, 2026-12-15) for its parts: "Comparing, Part 1: Compare with Saved Version" and "Comparing, Part 2: Compare with a File or Another Tab".

## Comparing, Part 1: Compare with Saved Version

From "Comparing" (Claude, 2026-12-15). Compare > Compare with Saved Version (F7), the marks in the text, the status bar's count, Next and Previous Difference (Alt+Down, Alt+Up), each tab its own (MaxMark's manual, "Comparing with the saved version").

## Comparing, Part 2: Compare with a File or Another Tab

From "Comparing" (Claude, 2026-12-15). Compare > Compare with File... and Compare with Document, in the same marks (MaxMark's manual, "Comparing with another file").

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
