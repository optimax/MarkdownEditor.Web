---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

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

