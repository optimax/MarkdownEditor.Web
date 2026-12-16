---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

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

