---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## [IDLE] Update to MaxMark's and MarkPad's Level

Waits for its parts, the tasks below (2026-12-04).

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

## [QUESTION] Copy That Reads Right (MaxMark `7426d9d`)

MaxMark's "Copy That Reads Right" (the user's answer: Copy itself, Pro): in the formatted view, Copy puts on the clipboard the text as it reads, beside the Markdown. Read what MaxMark puts in each of the clipboard's formats before changing this editor's Copy, which other pages rely on.

**The situation.** Select `Some **bold** text` and copy it. This editor puts the Markdown on the clipboard as its plain text: pasted into a mail, Word or Notepad, it reads `Some **bold** text`, stars and all. MaxMark's Copy, since your answer there, puts three things: the text as it reads (`Some bold text`, a heading without `#`, an item after its bullet), the same as HTML, which mail and Word take with its bold, and the Markdown in a format of MaxMark's own, which MaxMark's Paste prefers, so that copying between its documents loses nothing. Pages that embed this editor may rely on its Copy giving Markdown as plain text.**

**Q: Should this editor's Copy do as MaxMark's does now?**

- **(a) As MaxMark:** the plain text is the text as it reads, with HTML for mail and Word, and the Markdown in a format of the editor's own that its Paste prefers. Pasted into Notepad or a form field, it reads `Some bold text`. A page that needs the Markdown as plain text turns it back with an option.
- **(b) Markdown stays the plain text, and HTML is added:** mail and Word take the HTML, with bold; Notepad, a form field and another Markdown editor take the Markdown, as now.
- **(c) As it is.**

**Recommended: (a).** It is your choice for MaxMark, so the two copy alike, and the option keeps a page that relies on Markdown whole. Until you answer, nothing changes.**

## [QUESTION] Emoji by Name (MaxMark `33cbce1`)

MaxMark's "Emoji by Name" (answer (a)): `:` typed at the start of a line or after white space, and two letters or more of a name, open a list of emoji by name. Look first at where MaxMark's names come from, and whether they may be copied here (`AGENTS.md`, section 2.2; `implementation.md`, Rule 10).

**The situation.** In MaxMark, `:spar` lists ✨ sparkles, and Enter puts the emoji itself in the text. For that it carries a list of every emoji and its name, made from Unicode's own `emoji-test.txt` (version 18.0, 3,963 emoji, flags and skin tones among them), about 160 KB, under the Unicode License v3, which its `THIRD-PARTY-NOTICES.md` reproduces. This editor carries nothing of anyone else's, and `implementation.md` (Rule 10) says that you decide first, with a `THIRD-PARTY-NOTICES.md` beside it. A browser has no names of emoji of its own to use.**

**Q: Should the web editor carry Unicode's names of the emoji, for `:` and a name?**

- **(a) Yes, MaxMark's list,** with a `THIRD-PARTY-NOTICES.md` giving the Unicode License: it is loaded only the first time `:` and two letters are typed, so a page that never uses it does not load it.
- **(b) Yes, the same list built into the editor's code,** loaded with the editor every time (about 160 KB more for every page).
- **(c) No:** the web editor has no emoji by name.

**Recommended: (a).** Every emoji by the names people search for, as in MaxMark, at no cost to a page that does not use them; the Unicode License only asks for its notice. Until you answer, nothing is done.**

## Markdown Flavor: Read by It (MaxMark `f798228`, `69fbe19`)

MaxMark's "Markdown Flavor: Read by It" (answer (a)) and "BUG: A CommonMark Document's Text Is Hidden": a document is read in the flavor its front matter names (`markdown: gfm` with GitHub's extensions alone, `commonmark` with none).

## Markdown Flavor: Written by It (MaxMark `a8d914b`)

MaxMark's "Markdown Flavor: Written by It": the commands that would write marks the document's flavor has not are off.

## Markdown Flavor: Shown and Chosen in Properties (MaxMark `aa59676`)

MaxMark's "Markdown Flavor: Chosen in Properties": File > Properties shows the document's flavor and changes it. WebMark's.

## A Formatting Bar Beside the Selection (MaxMark `8a5ed4c`)

MaxMark's "A Formatting Bar Beside the Selection": a selection let go with the mouse shows a small bar of formats just above the pointer.

## Shift+Enter at the End of a Paragraph Waits for What Is Typed Next (MaxMark `5dbea0a`)

MaxMark's "BUG: Press Shift+Enter at End of Para": at the end of a paragraph Shift+Enter wrote a backslash and a line ending, and the backslash showed. Now the break waits for what is typed next, as a format asked for in an empty paragraph waits; Backspace, Undo or a move of the caret drops it. Check what this editor does and follow.

## A Heading Made of a List Item Stays in Its Item (MaxMark)

Found with "Ctrl+0 on an Empty List Item Makes One Empty Paragraph" (Claude, 2026-12-04). Ctrl+1 on `- two` makes `- # two` in MaxMark, a heading in the item: "A list item's marker is part of the item, not of the paragraph, and stays where it is" (`MaxMark/Services/ParagraphService.cs`; its test `TheLevelOfAnItemAboveAnEmptyOne_LeavesTheEmptyOneAnItem`). Here it makes `# two`, taken out of the list, a blank line above it (`rewrite` in `src/markdown/blocks.js`). Follow MaxMark, and look at what a quote made of an item does there too.

# END-OF-TO-DO
