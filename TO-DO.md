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

Waiting (Claude, 2026-12-15) for its parts: Parts 1, 2, 4 and 5 are done; "Part 3: Recent Documents" waits for the answer to its question.

## Recovery, AutoSave and Recent Documents, Part 3: Recent Documents

From "Recovery, AutoSave and Recent Documents" (Claude, 2026-12-15). File > Open Recent, Reopen All Recent Files, Clear Recent Files, and Tools > Reopen last document at startup, where the browser keeps a file's handle (MaxMark's manual, "Opening and saving").

**Question (Claude, 2026-12-15): what should WebMark do at start with the documents of the last visit, when Chrome will not let it read their files without asking?**

**MaxMark opens the documents you had open when it last closed. WebMark can keep each file's handle in the browser, but on a new visit Chrome lets a page read a file again only after asking you, and it may ask only right after a click or a key (unless you once chose "Allow on every visit" for the site). So when WebMark starts, it may be unable to read the last documents' files by itself. Files Chrome already lets it read open at once in every choice below; the question is about the others.**

**- (a) A bar at the top of the page: "Reopen the 3 documents of your last visit", with a button. One click asks Chrome, and opens them.**
**- (b) Their tabs open at once, each empty but for its file's name and a button "Read the file", which asks Chrome and reads it.**
**- (c) Their tabs open at once, with the text they had at the end of the last visit (kept in the browser), and the file read again, asking Chrome, at a click on a bar in the tab or at the first Save.**

**Recommended: (a). It takes one click for all of them, never shows a text that may be out of date, and comes closest to MaxMark, whose documents open as their files hold them. Assumed until you answer: (a).**

A: (a)

## [IDLE] Highlighted Code

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already as a limit, and in `handoff.md`, next steps.

MaxMark colors a block of code by its language, with languages of the user's own (MaxMark's manual, "Highlighted code"; MarkPad has the same). The web shows code in one color. Anything taken from another highlighter is a dependency, which the user decides first (`implementation.md`, sections 2 and 8).

Split into parts (Claude, 2026-12-15), each a task below, as `documents/how-the-editor-works.md`, section 15, "Highlighted code, in parts", defines them. MaxMark's highlighter is its own (its `d476083`), so it is ported, with nothing taken from another highlighter.

Waiting (Claude, 2026-12-15) for its parts: Part 1 is done; "Highlighted Code, Part 2: Languages of the User's Own" waits for the answer to its question.

## Highlighted Code, Part 2: Languages of the User's Own

From "Highlighted Code" (Claude, 2026-12-15). Languages of the user's own, in MaxMark's JSON form, one of a built-in's name taking its place (MaxMark's manual, "Your own languages").

**Question (Claude, 2026-12-15): what should WebMark offer in place of MaxMark's languages folder?**

**MaxMark reads languages of your own from a folder of JSON files, and its Styles > Code Languages menu has Open Languages Folder and Save Built-In Language (a built-in language saved into the folder, to start one of your own from). A web page has no such folder. A page will be able to give the editor languages through an option, in MaxMark's JSON form, whatever you choose here; the question is what WebMark itself offers.**

**- (a) Styles > Code Languages > Add Language File... picks a JSON file, which WebMark keeps in the browser's storage and lists, each with Remove; Save Built-In Language downloads one of the built-in languages as a JSON file to start from.**
**- (b) Nothing in WebMark: languages of your own only for pages, through the editor's option.**
**- (c) A dialog in WebMark where a language's JSON is pasted, kept in the browser's storage.**

**Recommended: (a). It comes closest to MaxMark's folder and menu, files are where a language is written, and a downloaded built-in is the same start MaxMark gives. WebMark has no Styles menu yet: Code Languages would begin it, and the task "Stylesheets" would add to it. Assumed until you answer: (a), not begun.**

A: (a)

## Exporting RTF, Word and E-Books

From "Exporting, Printing and PDF" (Claude, 2026-12-15), which did what its text asked for a browser: a web page, and printing through the browser's own (whose dialog saves a PDF). MaxMark's Export As also writes RTF, Word (`.docx`) and an e-book (`.epub`), and through Pandoc more (MaxMark's manual, "Exporting as a web page, RTF or Word").

**Question (Claude, 2026-12-15): should WebMark export as RTF, Word and an e-book too?**

**A browser can make these files itself, with no library: RTF is text, and Word and e-book files are zip archives of XML, which a small writer of our own (no compression) can put together. That is a fair amount of work, about as much as the web page and printing together, three times over. Pandoc's kinds cannot be done in a page (Pandoc is a program).**

**- (a) Yes, all three: RTF, Word and an e-book, each with its pictures, as MaxMark's.**
**- (b) Only RTF and Word, which mail and office programs take; no e-book.**
**- (c) None: the web page and printing are enough for a page, and Word opens a web page.**

**Recommended: (c) for now. A web page opens in Word and in every office program, and printing gives a PDF, so most of what the three give is there already; (a) or (b) can come later as their own task. Assumed until you answer: (c), nothing begun.**

A: (c)

## Pictures Pasted or Dropped

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already as a limit (`documents/user-manual.md`, chapter 38).

MaxMark puts in a picture pasted or dropped on a document (MaxMark's manual, "Documents and files", "Pictures"; MarkPad has the same). In a browser a pasted picture has no file: a page would have to say where it goes (a `data:` address, or an event the page answers with an address). Dragging text is not one of MaxMark's (its `Documents/maxmark-editing.md`: the control has none), though chapter 38 lists it among the web's limits.

**Question 1 (Claude, 2026-12-16): what should the editor do with a picture pasted or dropped on it?**

**You paste a screenshot (Ctrl+V), or drop a picture file on the text. MaxMark saves it as a file beside the document (`notes.images/pasted.png`) and writes `![](notes.images/pasted.png)` at the caret. The editor on a web page has the picture, but no place of its own to keep it: today it refuses both, and tells the page nothing.**

**- (a) The page says where pictures go: it gives the editor a function (an option, `savePicture`) that keeps the picture where the page keeps its files (its server, say) and answers with its address; the editor writes the picture there, at the caret or where it was dropped, one step of Undo. A page that gives none: refused, as now.**
**- (b) The picture written into the Markdown itself, as a `data:` address: no help from the page, but a screenshot is tens of thousands of characters on one line of the file, and not every Markdown program shows it.**
**- (c) (a), and (b) for a page that gives no function.**

**Recommended: (a). Where its files live is the page's to say (most pages upload them), the Markdown stays readable, and no page finds `data:` addresses in its documents unasked. Assumed until you answer: (a), nothing begun.**

A: (a) but the function is a callback that receives the bytes and can decide whatever it wants to do with it. It's up to the page to upload or save to storage, or whatever.

**Question 2 (Claude, 2026-12-16): where should WebMark keep a picture pasted or dropped on a document?**

**WebMark can write the file it opened (in Chrome and Edge), but not the folder the file is in, unless you pick that folder once and let the page edit it, which Chrome asks you about.**

**- (a) In a folder beside the document, as MaxMark's: `notes.images/pasted.png`. The first time, WebMark asks you to pick the document's folder, and remembers it. In Chrome and Edge, for a document that has a file; elsewhere, refused.**
**- (b) In the Markdown, as a `data:` address, in every browser and in a document with no file; its file grows by the picture's size and a third.**
**- (c) (a) where it can, and (b) elsewhere.**

**Recommended: (a). It is MaxMark's own way, the file stays Markdown that other programs show, and the picture is a file you can see beside the document. Assumed until you answer: (a), nothing begun.**

A: (a)

## Stylesheets

From the port audit of MaxMark and MarkPad (Claude, 2026-12-15; the user: "Add them all"). Recorded already in WebMark's About box.

MaxMark's stylesheets set the look of a document, its fonts and its styles, with Document Styles and the user's own stylesheets (MaxMark's manual, "Stylesheets"; MarkPad has the same). The web has its themes and the page's CSS. A format for them that a page loads is the user's to decide.

**Question (Claude, 2026-12-16): should the editor read MaxMark's stylesheets, and what should WebMark offer for them?**

**MaxMark's look is a stylesheet in JSON (`document-style.json`: fonts, sizes, colors and room for each kind of paragraph, for the formatted and the raw view, as shown and as printed), which Styles > Document Styles... edits in a dialog and Styles > Stylesheets loads and saves; MarkPad reads the same files. The editor on the web takes its look from a theme (`'light'`, `'dark'`, or an object of values such as `fontFamily` and `headingColor`) and from the page's own CSS.**

**- (a) The editor reads MaxMark's stylesheet JSON (an option and a property, `stylesheet`), so that a page and WebMark use the same files as MaxMark and MarkPad; WebMark gets Styles > Stylesheets (Load Document Stylesheet..., Save Document Stylesheet As..., Save Built-In Stylesheet...), kept in the browser for each theme. The Document Styles dialog would be a task of its own after it.**
**- (b) No new format: the page's CSS stays the editor's stylesheet; WebMark gets Styles > Load CSS... and Save CSS As..., kept in the browser.**
**- (c) Nothing: the themes and the page's CSS are enough for a page, and WebMark leaves stylesheets out, as now.**

**Recommended: (a). One stylesheet then works in all three editors, as MaxMark's and MarkPad's already share theirs, and the view's paragraph styles are already the WPF control's. It is a large task, to be split in parts. Assumed until you answer: (c), nothing begun.**

A: This is a web component - don't introduce local dependencies. Everything must be negotiated between the component and its host page. The host page provides the stylesheet that covers the editor.

## Bookmarks Kept Between Visits

From "Bookmarks" (Claude, 2026-12-16), which made them in WebMark for as long as a tab is open, and kept them through Reload from Disk. MaxMark and MarkPad keep a file's bookmarks with the file, in a stream of its own that other programs do not see, so that opening the file again brings them back (MaxMark's manual, "The bookmarks panel"; MaxMark's did not keep them until its user asked, on 2026-12-03).

**Question (Claude, 2026-12-16): should WebMark keep a document's bookmarks between visits, and how should it know the file again?**

**Say you mark "Costs" in `plan.md`, close the page, and open `plan.md` again tomorrow: today the bookmark is gone. A page cannot write MaxMark's stream, nor anything beside a file. It can keep the bookmarks in the browser's own storage, and find them again by the words of their lines when the file is opened, as MaxMark finds them in its stream.**

**- (a) Kept in the browser, by the file itself where Chrome or Edge give the page a handle to it (File > Open there), and by its name elsewhere (Firefox, a dropped file).**
**- (b) Kept in the browser, by the file's name alone, in every browser: two files of one name in different folders share their bookmarks.**
**- (c) Not kept: they last while the tab is open, as now.**

**Recommended: (a). It comes closest to MaxMark's, whose bookmarks are the file's own, and a name alone mixes up files of one name. Either way they stay in that browser, on that computer. Assumed until you answer: (c), as now, nothing begun.**

A: No bookmarks. Document this as a known difference with the other editors.

## Selecting With a Finger

From "Ctrl+Insert, Shift+Insert and the Formatting Bar by Touch" (Claude, 2026-12-16). In MaxMark and MarkPad a finger drawn over the text selects it, as the mouse does, and the formatting bar shows beside it (MaxMark's `SelectionBar`: "a selection made with the mouse, a pen or a finger"). In the editor on the web a finger drawn over the text moves the page, as on any web page, and a tap puts the caret: nothing selects with a finger, so the bar never shows for one (`documents/user-manual.md`, chapter 38).

**Question (Claude, 2026-12-16): how should a finger select text in the editor on a touch screen?**

**- (a) As the text boxes of phones and tablets do: a long press selects the word under the finger, with two handles to drag its ends, and the formatting bar beside it; a finger drawn over the text still moves the page.**
**- (b) As MaxMark's: a finger drawn over the text selects, as the mouse does; the page moves by its scroll bar, or two fingers.**
**- (c) Nothing: a finger puts the caret and moves the page, and the keyboard selects, as now.**

**Recommended: (a). It is what people do on a phone or a tablet, in every text box, and a finger still moves the page; (b) would surprise them there. Neither can be tried in the browser pane here, which has no touch: it needs a touch screen. Assumed until you answer: (c), as now, nothing begun.**

A: (a)

