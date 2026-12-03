---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## Text Left by a Selection From the Start of an Item's Text Joins the Item Above

The user, 2026-12-02, asked for this entry when MaxMark took this editor's rule for a selection from the start of a paragraph's text (MarkdownTools commit `c486211`, its task "A Selection From the Start of a Paragraph's Text Takes Its Marker (MaxMark)"; `Deletion` in `MaxMark.Editing/MarkdownViewController.Commands.cs`, and the table of commands in `Documents/maxmark-editing.md`). Comparing the two found three things, which are this task and the two after it.

**The fault.** A selection from the start of a later paragraph's text, deleted, takes the marker and leaves the rest of the line right under the paragraph before, and CommonMark reads that line as a lazy continuation of it. Tried here on 2026-12-02 with `commands.js` as it is (`«...»` is the selection, `¦` the caret):

| Before | Now | What it is |
| --- | --- | --- |
| `- a` / `- «b »c` deleted | `- a` / `¦c` | one item, "a c" |
| `a` / `# «T»x` deleted | `a` / `¦x` | one paragraph, "a x" |
| `- a` / `- «b »c`, Shift+Enter | `- a\` / `  ¦c` | "c" a line of the item above, after a hard break |
| `- a` / `- «b »c`, Enter | `- a` / `- ¦c` | two items (to compare with MaxMark's) |

Delete, Backspace and `deleteSelection` give the first two rows alike. Text typed over the selection keeps the marker (`- a` / `- x¦c`) and is not part of this.

**What to do.** Where a deleted selection takes the marker and leaves text on the line, and the line before is a line of a paragraph, put a line ending in front of what is left, the caret at its start. Backspace at the start of a later item already sets it apart this way ("after another item a blank line goes before it", section 7.2 of `documents/how-the-editor-works.md`), and MaxMark does it for such a selection since `c486211`: `ContinuesTheLineBefore`, called from `Deletion`. Its conditions are the ones to take: there is a line before; what is left on the line is not blank; the line before is not blank and is a paragraph's (after a heading nothing is put in).

**What it should give**, from MaxMark's tests (`MaxMark.Editing.Tests/DeleteTests.cs`, `ASelectionFromTheStartOfTheText_TakesWhatIsInFrontOfIt`):

| Before | After |
| --- | --- |
| `- a` / `- «b »c` | `- a` / blank line / `¦c` |
| `a` / `# «T»x` | `a` / blank line / `¦x` |
| `# A` / `# «B »c` | `# A` / `¦c` (after a heading: nothing would continue it) |
| `> «q »r` | `¦r` (in a quote: the line leaves it) |
| `- [ ] «a »b` | `¦b` (after a task's box) |

Enter over such a selection, in MaxMark, "deletes it as Delete does, then makes its break" (`EnterOverASelectionFromTheStartOfTheText_TakesTheMarker_TypingDoesNot`, the same file): read what that test expects, and make Enter and Shift+Enter here give the same, or say in the document where and why this editor's differ.

**Where.** `selectedRange` and `deleteSelection` in `src/markdown/commands.js`, and what deletes a selection through them: Delete, Backspace, Cut, Enter and Shift+Enter over a selection. Copy takes the same range and stays as it is.

**Done when:**

- `test/commands.test.js` has the cases of the two tables above, with Delete, Backspace, Cut, Enter and Shift+Enter over the selection, and one of text typed over it (the marker stays);
- every suite passes, the random test too (`test/index.html?steps=150`): undo and redo take the line ending with the rest;
- section 7.2 of `documents/how-the-editor-works.md` and chapter 9.3 of `documents/user-manual.md` say what is left and where the caret is;
- it was tried with real keys in the demo.

Then do the task after the next one, which reports this.

## Can a Selection End at the Start of the Next Paragraph's Text, and What Should It Take?

Found with the task above ("Text Left by a Selection From the Start of an Item's Text Joins the Item Above"), for the record and to check.

**The case.** A selection from the start of one paragraph's text to the start of the next paragraph's text, after that one's marker: `- «a` / `- »b`.

| Editor | Deleted, it leaves | Why |
| --- | --- | --- |
| This one | `¦b` | `selectedRange` takes the second item's marker too (tried 2026-12-02: `deleteSelection` gives `b`, and Copy takes `- a` / `- `) |
| MaxMark | `- ¦b` | it takes the lines before that paragraph whole and leaves the later paragraph's marker (the user's decision for MaxMark, 2026-09-24; `Deletion` and `InFrontOfALaterParagraph`) |
| MarkPad | not looked up | look it up, and say (`Deletion` in `MarkPad.Editing.Controller.pas`, `MarkPad/Tests/Tests.EditingDelete.pas`) |

**What to do.**

1. Find out whether a user can make this selection in the editor at all. Try, with real keys and the mouse in `demo/index.html`, on two items and on a paragraph before a heading: Shift+End and then Shift+Right; Shift+Down from the start of an item's text; Shift+Ctrl+Right; a drag that ends at the start of the next item's text; a double and a triple click with Shift. The view steps over hidden syntax, so the caret may never stop between a marker and its text from the left: say which of them ends there.
2. If none does: say so in section 7.2 of `documents/how-the-editor-works.md` (the case, what `selectedRange` would do with it, and that no key or click makes it), and the task is done.
3. If one does: do not change the rule. Put the question to the user here, as `TO-DO-INSTRUCTIONS.md` asks (the case with its example, the two outcomes in plain words, which one is recommended and why), mark this task `[QUESTION]`, and go on with the next task.

**Done when** the finding is in the document, and the question is asked or shown not to be needed. No source changes without the user's answer.

## MaxMark's and MarkPad's Rule for a Selection From the Start of a Paragraph's Text Is Described as It Was

Found with the task "Text Left by a Selection From the Start of an Item's Text Joins the Item Above". Do it after that task and the one after it: it reports what they change and find.

**What is out of date.**

- Section 7.2 of `documents/how-the-editor-works.md`, the paragraph after the table of commands: "MaxPad, until it does, takes the marker only with the paragraph's whole text and its end (its `Deletion`), and so does MarkPad (`Deletion` in `MarkPad.Editing.Controller.pas`)."
- `handoff.md`: "MaxMark is to follow: the task is in MarkdownTools' `TO-DO.md` ... Both were written in another session and are not committed there."

**What is so.** Since MarkdownTools commit `c486211` (2026-12-02) MaxMark takes the marker as this editor does, however little of the text the selection takes. MarkPad, as its source was on 2026-12-02, still takes it only with the paragraph's whole text and its end (`Deletion` in `MarkPad.Editing.Controller.pas`; `Tests.EditingDelete.pas`): check that this is still so before writing it.

**What to do.** Correct the two passages, naming MarkPad beside MaxMark (`implementation.md`, section 9). Say where the three editors differ once the two tasks above are done:

- what the first task leaves as a difference from MaxMark, which should be nothing (if Enter or Shift+Enter over the selection still differ, say how);
- what the second task found: that the selection cannot be made here, or that it can and what each editor does with it; if its question is still waiting for the user, say that it is being asked.

Look at chapter 9.3 of `documents/user-manual.md` too: it states the rule for writers, and should not say anything of MaxMark or MarkPad that is no longer so.

**Done when** the two passages, and the manual if it needed it, say what is true of MaxMark and of MarkPad. Only documents change, so no test is run for it.

# END-OF-TO-DO

