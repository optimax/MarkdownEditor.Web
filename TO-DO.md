---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## [IDLE] Update to MaxMark's and MarkPad's Level

Waits for its parts below, each a task of its own (2026-12-06); its parts done are in `DONE.md`.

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

Re-evaluate again to pick up any recent changes.

Read again (Claude, 2026-12-06): MaxMark's commits after `88a8b12` up to `5aa56ce`, MarkdownTools' `main` of the day, and MarkPad's after `11f2dea` up to `f19c2f1`, Delphi/Markdown's `main`. MarkPad's are again its ports of the same MaxMark commits, and work on its build. The tasks below "Emoji by Name" are the changes of these commits that the editor or WebMark is to have, in MaxMark's order. One of them undoes this project's `f7ce672`: the user called what it did bugs, in MaxMark's TO-DO.

Not taken from these commits, and why:

- **F6** (in `cfed45b`) and **one click ends a merge's view** (`861808b`): WebMark has no comparison. **Notices centered** (`ba43d1d`): WebMark shows no notices. **Printing in a stylesheet's print section** (`51a4350`): WebMark does not print.
- **Templates and today's note** (`0a06b5c`), **backlinks** (`c3a7588`, `11c6650`) and **notes embedded** (`f20adf6`, the third part of Obsidian's links and pictures): each reads the other files of the document's folder or book, and a page reads only the files the user picks.
- **Exporting a callout, a footnote and an Obsidian link** to printing, PDF, STEAM, Pandoc and the other exports (in `a49e6d3`, `8d0b9e4`, `dd39c30`): WebMark exports nothing. What these commits do for MaxMark's copy that reads right, its HTML, is taken, in the parts named "Exported" below.
- **MaxWrite** (`dae5beb`); **rules and bookkeeping** (`f26d278`, `154b10d`: MarkPad follows MaxMark; `57392db`, `4f32fb6`, `19eb30c`, `579b9b3`, `00a4044`, `5aa56ce`: MaxMark's own documents and handoff; `572f75d`, `1798864`: its `TO-DO.md` and `DONE.md`); MarkPad's build (`f5ceb64`, `25b6a58`, `35bc0b3`, `d25421d`).

## Copy That Reads Right (MaxMark `7426d9d`)

MaxMark's "Copy That Reads Right" (the user's answer: Copy itself, Pro): in the formatted view, Copy puts on the clipboard the text as it reads, beside the Markdown. Read what MaxMark puts in each of the clipboard's formats before changing this editor's Copy, which other pages rely on.

**The situation.** Select `Some **bold** text` and copy it. This editor puts the Markdown on the clipboard as its plain text: pasted into a mail, Word or Notepad, it reads `Some **bold** text`, stars and all. MaxMark's Copy, since your answer there, puts three things: the text as it reads (`Some bold text`, a heading without `#`, an item after its bullet), the same as HTML, which mail and Word take with its bold, and the Markdown in a format of MaxMark's own, which MaxMark's Paste prefers, so that copying between its documents loses nothing. Pages that embed this editor may rely on its Copy giving Markdown as plain text.**

**Q: Should this editor's Copy do as MaxMark's does now?**

- **(a) As MaxMark:** the plain text is the text as it reads, with HTML for mail and Word, and the Markdown in a format of the editor's own that its Paste prefers. Pasted into Notepad or a form field, it reads `Some bold text`. A page that needs the Markdown as plain text turns it back with an option.
- **(b) Markdown stays the plain text, and HTML is added:** mail and Word take the HTML, with bold; Notepad, a form field and another Markdown editor take the Markdown, as now.
- **(c) As it is.**

**Recommended: (a).** It is your choice for MaxMark, so the two copy alike, and the option keeps a page that relies on Markdown whole. Until you answer, nothing changes.**

A: (a)

## Emoji by Name (MaxMark `33cbce1`)

MaxMark's "Emoji by Name" (answer (a)): `:` typed at the start of a line or after white space, and two letters or more of a name, open a list of emoji by name. Look first at where MaxMark's names come from, and whether they may be copied here (`AGENTS.md`, section 2.2; `implementation.md`, Rule 10).

**The situation.** In MaxMark, `:spar` lists ✨ sparkles, and Enter puts the emoji itself in the text. For that it carries a list of every emoji and its name, made from Unicode's own `emoji-test.txt` (version 18.0, 3,963 emoji, flags and skin tones among them), about 160 KB, under the Unicode License v3, which its `THIRD-PARTY-NOTICES.md` reproduces. This editor carries nothing of anyone else's, and `implementation.md` (Rule 10) says that you decide first, with a `THIRD-PARTY-NOTICES.md` beside it. A browser has no names of emoji of its own to use.**

**Q: Should the web editor carry Unicode's names of the emoji, for `:` and a name?**

- **(a) Yes, MaxMark's list,** with a `THIRD-PARTY-NOTICES.md` giving the Unicode License: it is loaded only the first time `:` and two letters are typed, so a page that never uses it does not load it.
- **(b) Yes, the same list built into the editor's code,** loaded with the editor every time (about 160 KB more for every page).
- **(c) No:** the web editor has no emoji by name.

**Recommended: (a).** Every emoji by the names people search for, as in MaxMark, at no cost to a page that does not use them; the Unicode License only asks for its notice. Until you answer, nothing is done.**

A: (a)

## List Items Made Headings or Quotes Come Out of Their Lists (MaxMark `7f1f072`)

MaxMark's "BUGS: Headings and quotes in list items", which names this project's `f7ce672` and calls what it does bugs: Ctrl+1 on `- two` gives `# two`, out of the list, set apart by blank lines, one step of Undo; Quote gives `> two`; `- > two` is a bullet, not a quote; Ctrl+0 makes an ordinary paragraph at once, so that pressing it again does nothing (`- # two`, `> - two`, `- > two` and `> # two` are each `two`), and a paragraph taken out of the middle of a quote splits it. Read MaxMark's `ParagraphService` and its tests (MarkPad's `06ca13a` is the same).

## F5 and Alt+Shift+D in WebMark (MaxMark `cfed45b`)

MaxMark's "Default Keys": F5 reloads the file from disk, and Date and Time is Alt+Shift+D, Word's key for the date. In WebMark, F5 is File > Reload from Disk in place of the browser's reload of the page; Insert > Date and Time gets Alt+Shift+D. (F6 turns MaxMark's comparison off: WebMark has none.)

## Callouts, Part 1: Read and Shown (MaxMark `3ac9bc3`)

Obsidian's callouts (`> [!note] Title`) and GitHub's (`> [!NOTE]`), shown as a box of the kind's color with its icon and title. Read `MaxMark.Dom/Callouts.cs` first: which flavor reads which form.

## Callouts, Part 2: Made (MaxMark `1c37607`)

Paragraph > Callout and the type box's Callout make one or change its kind; Ctrl+0 and Quote take it off; an option says whether a callout is written as Obsidian or GitHub writes it (an option of the editor's with MaxMark's default, and a setting of WebMark's).

## Callouts, Part 3: Folded (MaxMark `68e57a0`)

A callout written `-` shows folded and one written `+` open, and a click on the chevron after its title, or on its icon, folds it or opens it, without changing the file.

## Callouts, Part 4: Exported (MaxMark `a49e6d3`)

What `a49e6d3` does for the copy that reads right: a callout in the copy's HTML is a box of its color with its title, as the view shows it.

## Footnotes, Part 1: Shown (MaxMark `d18836f`)

A reference shown as its note's number, raised, its note's text in a tooltip, and Ctrl+click going to the note; a note shown as its number and its text, once. Read which flavors read footnotes (`MaxMark.Dom/MarkdigMapper.cs`).

## Footnotes, Part 3: Inserted (MaxMark `d001a3e`)

Insert > Footnote (Ctrl+Alt+F in MaxMark and MarkPad) puts a reference at the caret and its note at the end of the document, where the caret goes. Check Ctrl+Alt+F against the keys that type an AltGr character before taking it.

## Comments (MaxMark `2016c20`)

Obsidian's `%%...%%` and HTML's `<!-- -->` shown in a quieter look while editing, and left out of the copy that reads right.

## A Link Previewed (MaxMark `a0d863f`)

Ctrl and the pointer on a link show what it leads to in a tooltip, which fades quickly when the pointer leaves.

## Footnotes, Part 4: Exported (MaxMark `8d0b9e4`)

What `8d0b9e4` does for the copy that reads right: the notes at the end of the copy's HTML, the references to them as numbers.

## Obsidian's Links and Pictures, Part 1: Links Read and Followed (MaxMark `13c3af3`)

`[[Note]]`, `[[Note|text]]`, `[[Note#Heading]]` and `[[Note#^block]]` shown as links, and followed as Obsidian follows them: within the document by the editor; to another document, as a page is told of a link now (the `linkclick` event), and in WebMark to a tab of that name. Read `MaxMark.Dom/WikiLinks.cs` first.

## Extract to a New Document (MaxMark `1088a28`)

WebMark: the selection moved into a file of its own and a link to it left in its place. Where the browser can save a file where the user picks (Chrome's save picker, starting in the document's folder), there; read first what link MaxMark leaves and how it names the file.

## Lists Folded (MaxMark `2002e12`)

An item with something under it folds and opens with a mark beside it, as a heading's part does, without changing the file.

## Slides (MaxMark `222a27f`, `1238532`)

WebMark's View > Present as Slides: the document full screen (the browser's), a slide at a time, the slides parted by rules; a slide folds a list item as the view does. (MaxMark made its slides before its lists folded; here they come after, so that they are made once.)

## A Quick Switcher (MaxMark `9bda3c0`)

WebMark: a box that finds a document by its name among the tabs as you type, and a heading in it. (MaxMark finds the recent files and the book or folder too: a page knows neither.)

## Obsidian's Links and Pictures, Part 2: Pictures Read (MaxMark `48ad6f7`)

`![[picture.png|300]]` shown as a picture, found as a link's picture is (relative to `imageBase`), at its size.

## Footnotes, Part 2: Listed (MaxMark `8427343`)

WebMark's View > Footnotes: a pane that lists the notes by their numbers and their text; a click goes to a note's first reference, Go to Note to the note. (MaxMark's pane sits under the documents.)

## Obsidian's Links and Pictures, Part 4: Exported (MaxMark `dd39c30`)

What `dd39c30` does for the copy that reads right: an Obsidian link in the copy's HTML is a link to its note's file, a picture one of its file at its size.

# END-OF-TO-DO
