---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## [QUESTION] Keys for the Quote, the Code Block and the Line Where AltGr Types

Since commit 0019f52 a character typed with AltGr is typed, and Ctrl+Alt with the same key
is no shortcut on that layout (`documents/implementation.md`, section 4.7). A Polish
keyboard then has no key for the horizontal line (AltGr+L is ł) nor for the code block
(AltGr+C is ć), and a German one none for the quote (AltGr+Q is @): Windows types the
character for Ctrl+Alt as well, so the two cannot be told apart. The toolbar has all three,
and the headings have Ctrl+1 to Ctrl+6. MaxPad's own keys are Ctrl+Shift+Q, Ctrl+Shift+C and
Ctrl+Shift+L; section 11 of `documents/implementation.md` gives the first two as the
browser's own (Ctrl+Shift+C opens Chrome's developer tools), and says nothing of the third.

**Q: Which keys should the three commands have besides Ctrl+Alt+Q, C and L? I propose
MaxPad's Ctrl+Shift+L for the horizontal line, Ctrl+Shift+. for the quote (GitHub's key for
it) and Ctrl+Shift+K for the code block (Typora's key for code fences), each tried in Chrome
first for a use of the browser's own, with the Ctrl+Alt keys kept for the layouts where they
work. Or other keys, or none, the toolbar being enough?**

## [QUESTION] A Partial Selection From the Start of a Heading's Text Takes Its Marker

Deleting or cutting a selection that starts at the beginning of a heading's or an item's
text also removes its `# ` or `- `, even when the selection takes only the first word:
`# Title here` with "Title " selected becomes `here`, a paragraph, and the first word of
an item deleted takes the bullet off. `selectedRange` (`src/markdown/commands.js:42`)
does this on purpose, and section 7.2 of `documents/implementation.md` gives it as the
rule. It is right for a copy, and for a selection of the whole text.

Section 5 of `documents/claude-code-review-2026-12-01.md`.

MaxPad was looked at since (2026-12-02; `Deletion` in
`MaxMark.Editing/MarkdownViewController.Commands.cs`, and `Documents/maxmark-editing.md` in
MarkdownTools): there the marker goes only with "a selection of a paragraph's whole text and
its end", one that starts at the start of the text and ends at the start of a later line. A
selection of a part of the text, the first word, leaves the `# ` or the `- ` where it is. So
this editor takes the marker more often than MaxPad does.

**Q: Should a delete, a cut or typing over a selection that takes only a part of the text
leave the `# ` or `- ` in place, the marker going only when the whole text is selected or
the selection reaches into another paragraph? I propose to follow MaxPad, as above. Or does
the rule stay as it is?**

# END-OF-TO-DO

