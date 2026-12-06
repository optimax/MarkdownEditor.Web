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

## [QUESTION] Obsidian's Links and Pictures, Part 1: Links Read and Followed (MaxMark `13c3af3`)

`[[Note]]`, `[[Note|text]]`, `[[Note#Heading]]` and `[[Note#^block]]` shown as links, and followed as Obsidian follows them: within the document by the editor; to another document, as a page is told of a link now (the `linkclick` event), and in WebMark to a tab of that name. Read `MaxMark.Dom/WikiLinks.cs` first.

**The situation.** In a note written in Obsidian, `[[Notes#Plan]]` links to the heading "Plan" of the file `Notes.md`, wherever it is in the vault. The editor can show it as MaxMark does ("Notes > Plan"), and Ctrl+click can go to a heading of the same document by itself (`[[#Plan]]`). It cannot open another file: it tells the page, with its `linkclick` event, whose `detail.href` is today a link's address as written (`[text](Notes.md#plan)` gives `Notes.md#plan`). A page that embeds the editor, and WebMark, need to know which note and which heading a link of Obsidian's names, to open it. What the event says is something pages will rely on.**

**Q: What should `linkclick` say for a link of Obsidian's to another note, `[[Notes#Plan]]`?**

- **(a) An address, and Obsidian's names beside it:** `href` is `Notes.md#plan`, as a Markdown link to the file would have it (the note's name with `.md`, the heading's GitHub slug), and `detail.wiki` is `{ note: 'Notes', heading: 'Plan', block: null }` for a page that finds notes as Obsidian does. WebMark goes to the tab of that name, where one is open.
- **(b) As written:** `href` is `Notes#Plan`, what is between the brackets, and nothing more.
- **(c) No event:** only a link within the document is followed; one to another note does nothing.

**Recommended: (a).** A page that opens Markdown files by their addresses treats it as any link to a file, one that knows a vault has Obsidian's names, and the copy that reads right (Part 4) writes the same address. Until you answer, this part and Part 4 wait; Part 2 (pictures) goes on, as it reads `![[picture.png|300]]` alone.**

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

## [IDLE] Obsidian's Links and Pictures, Part 4: Exported (MaxMark `dd39c30`)

Waits for the answer to Part 1's question (2026-12-06).

What `dd39c30` does for the copy that reads right: an Obsidian link in the copy's HTML is a link to its note's file, a picture one of its file at its size.

# END-OF-TO-DO
