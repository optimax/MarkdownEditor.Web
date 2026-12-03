---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## Text Left by a Selection From the Start of an Item's Text Joins the Item Above

The user, 2026-12-02, asked for this entry when MaxMark took this editor's rule for a
selection from the start of a paragraph's text (MarkdownTools commit `c486211`, its task "A
Selection From the Start of a Paragraph's Text Takes Its Marker (MaxMark)"; `Deletion` in
`MaxMark.Editing/MarkdownViewController.Commands.cs`, and the table of commands in
`Documents/maxmark-editing.md`). Comparing the two found the following.

1. **The text left on the line joins the paragraph before it.** A selection from the start
   of a later item's text, deleted, leaves the rest of its line right under the item
   before: `- a` / `- «b »c` is `- a` / `c`, and CommonMark reads `c` as a lazy
   continuation line, so the result is one item whose text is "a c". The same after a
   paragraph: `a` / `# «T»x` is `a` / `x`, one paragraph. Backspace at the start of a later
   item already sets it apart ("after another item a blank line goes before it" in
   `documents/how-the-editor-works.md`), and MaxMark now does the same for such a
   selection (`ContinuesTheLineBefore`): when text is left on the line and the line before
   is a line of a paragraph, a line ending goes in front of the text, and the caret is at
   its start (`- a`, a blank line, `c`). Do the same wherever a selection is deleted
   through `selectedRange` (`deleteSelection`, and Delete, Backspace, Enter and Shift+Enter
   over a selection), and add tests.
2. **The description of MaxMark is out of date.** The paragraph after the table of commands
   in `documents/how-the-editor-works.md` says "MaxPad, until it does, takes the marker only
   with the paragraph's whole text and its end". Since `c486211` it takes it as this editor
   does. Say so, and where it differs: item 1, and item 3 if it stays a difference.
3. **For the record, and to check:** a selection that ends at the start of the text of a
   later paragraph (after its marker: `- «a` / `- »b`) takes the lines before that
   paragraph whole in MaxMark and leaves the later paragraph's marker, so the result is
   `- b`, as the user decided for MaxMark on 2026-09-24. `selectedRange` takes the second
   item's marker too and leaves `b`. Check whether a user can make that selection here
   (Shift+End and Shift+Right on an item, or a drag to the start of the next item's text),
   and if so, ask the user whether this editor should follow MaxMark there.

# END-OF-TO-DO

