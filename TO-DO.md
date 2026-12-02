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

## Backspace at the Start of a Line Inside a Quote or an Item Takes Its Hidden Prefix a Character at a Time

Found by Claude on 2026-12-02, while working on the task "Backspace at the Start of a Quote
Under a Paragraph Merges the Two". In a paragraph of several lines, Backspace with the caret
at the start of a line after the first takes the character before it in the source
(`backspace`, `src/markdown/commands.js`), and in a quote or a list item that is the last
character of what the line starts with, which the view hides: `> a` over `> ¦b` becomes
`> a` over `>¦b`, and `- a` over `  ¦b` loses one space of its indentation. Nothing is seen to
happen, and it takes three presses to join the two lines. In a paragraph with nothing in
front of its lines one press joins them, and Delete at the end of the line above does so in
all of them (`deleteForward`: "a line ending inside a paragraph goes with what the next line
starts with").

Backspace there takes the line ending with what the line starts with, as Delete does from the
other side: `> a¦b`. A hard break there goes with its backslash or its spaces (MaxPad:
"Backspace, a hard break: the break goes with its backslash (or its two spaces)"). Add tests:
in a paragraph, a quote and a list item.

## A Code Span's Padding Is Shown

`Builder.inline` (`src/markdown/projection.js:598`) shows everything between the
backticks. CommonMark takes one space off each end of a span that has one at both, so a
span written with double backticks and spaces round `` `tick` `` shows a space before and
after it. The two spaces could be syntax of the span: hidden as its backticks are, and
shown with them at the caret.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "A code span's padding is
shown".

## A `src` That Cannot Be Loaded Is an Unhandled Rejection

`_load` (`src/element.js:120`) throws in a promise nothing catches, and the page is told
nothing. Two changes of `src` close together may also end with the first file, if its
answer comes last. Both are read from the code and were not tried: try them first. Then
tell the page of a file that could not be loaded, and let only the last `src` asked for
set the value.

Section 4 of `documents/claude-code-review-2026-12-01.md`, "A `src` that cannot be loaded
is an unhandled rejection".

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

