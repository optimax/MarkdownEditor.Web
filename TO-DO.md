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

## A `src` That Cannot Be Loaded Is an Unhandled Rejection

`_load` (`src/element.js:120`) throws in a promise nothing catches, and the page is told
nothing. Two changes of `src` close together may also end with the first file, if its
answer comes last. Both are read from the code and were not tried: try them first. Then
tell the page of a file that could not be loaded, and let only the last `src` asked for
set the value.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "A `src` that cannot be loaded
is an unhandled rejection".

## A Code Span Over Two Lines of a Quote Shows the Quote's Marker

Found by Claude on 2026-12-02, while working on the task "A Code Span's Padding Is Shown".
A code span may go over a line ending, and in a quote or a list item the next line starts
with the quote's marker or the item's indentation. `Builder.inline`
(`src/markdown/projection.js`) shows the whole stretch of the source between the span's
backticks, that prefix with it: a span opened on one line of a quote and closed on the next
shows `a > b` for its code, the `>` and its space as code.

What a line starts with stays hidden inside a code span, as it is anywhere else in the
paragraph, and the line ending shows as a space, which is how CommonMark reads it. Add a
test.

## [QUESTION] A Partial Selection From the Start of a Heading's Text Takes Its Marker

Deleting or cutting a selection that starts at the beginning of a heading's or an item's
text also removes its `# ` or `- `, even when the selection takes only the first word:
`# Title here` with "Title " selected becomes `here`, a paragraph, and the first word of
an item deleted takes the bullet off. `selectedRange` (`src/markdown/commands.js:42`)
does this on purpose, and section 7.2 of `documents/implementation.md` gives it as the
rule. It is right for a copy, and for a selection of the whole text.

Section 5 of `documents/claude-code-review-2026-12-01.md`.

**Q: Should a delete, a cut or typing over a selection that takes only a part of the text
leave the `# ` or `- ` in place, the marker going only when the whole text is selected or
the selection reaches into another paragraph? Or does the rule stay as it is?**

# END-OF-TO-DO

