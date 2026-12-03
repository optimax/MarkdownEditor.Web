---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## [QUESTION] Can a Selection End at the Start of the Next Paragraph's Text, and What Should It Take?

Found with the task above ("Text Left by a Selection From the Start of an Item's Text Joins the Item Above"), for the record and to check.

**The case.** A selection from the start of one paragraph's text to the start of the next paragraph's text, after that one's marker: `- «a` / `- »b`.

| Editor | Deleted, it leaves | Why |
| --- | --- | --- |
| This one | `¦b` | `selectedRange` takes the second item's marker too (tried 2026-12-02: `deleteSelection` gives `b`, and Copy takes `- a` / `- `) |
| MaxMark | `- ¦b` | it takes the lines before that paragraph whole and leaves the later paragraph's marker (the user's decision for MaxMark, 2026-09-24; `Deletion` and `InFrontOfALaterParagraph`) |
| MarkPad | `- ¦b` | as MaxMark: its `Deletion` takes the lines before the later line whole and puts the caret at the start of that line's text, and its test holds it (`Tests.EditingDelete.pas`: `- «a\n- »b` gives `- ¦b`; looked up 2026-12-02) |

**What to do.**

1. Find out whether a user can make this selection in the editor at all. Try, with real keys and the mouse in `demo/index.html`, on two items and on a paragraph before a heading: Shift+End and then Shift+Right; Shift+Down from the start of an item's text; Shift+Ctrl+Right; a drag that ends at the start of the next item's text; a double and a triple click with Shift. The view steps over hidden syntax, so the caret may never stop between a marker and its text from the left: say which of them ends there.
2. If none does: say so in section 7.2 of `documents/how-the-editor-works.md` (the case, what `selectedRange` would do with it, and that no key or click makes it), and the task is done.
3. If one does: do not change the rule. Put the question to the user here, as `TO-DO-INSTRUCTIONS.md` asks (the case with its example, the two outcomes in plain words, which one is recommended and why), mark this task `[QUESTION]`, and go on with the next task.

**Done when** the finding is in the document, and the question is asked or shown not to be needed. No source changes without the user's answer.

**Found (2026-12-02, with real keys in the demo): the selection can be made, with one key.** With the caret at the start of an item's text, Shift+Down selects to the start of the next item's text; so do Shift+End and then Shift+Right three times (to the next line's start, then over the two characters of its marker, which shows once the caret is on that line). The finding is in section 7.2 of `documents/how-the-editor-works.md`, and chapter 38 of the user manual lists it. Nothing in the source was changed.

**The situation.** To delete an item of a list, a writer puts the caret at the start of its text, presses Shift+Down and then Delete. The item goes, as meant, and so does the marker of the item after it:

```markdown
1. «one
2. »two
3. three
```

**Delete gives**

```markdown
¦two
3. three
```

**"two" is no item any more. And since a list that starts at 3 cannot begin right under a paragraph, Markdown reads `3. three` as more of that paragraph: the rest of the list is one paragraph, "two 3. three". With bullets, `- «a` / `- »b` leaves `b`, a paragraph, where `- b` was meant.**

**Q: Should a selection that ends at the start of the next paragraph's text leave that paragraph's marker, as MaxMark and MarkPad do?**

- **Yes, as MaxMark and MarkPad:** what is selected goes, and the next item stays an item: `2. ¦two` / `3. three`, and `- ¦b`. Cut and Copy take the same: the first item with its marker and its line ending, and nothing of the second.
- **No, as it is now:** the next item's marker goes too, and it becomes a paragraph.

**Recommended: yes.** Shift+Down and Delete is how a line is deleted, and the item after it should not change. It is what you decided for MaxMark on 2026-09-24, and MarkPad's tests hold the same. Until this is answered it stays as it is ("no").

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

## [QUESTION] A Selection of an Item's Marker Alone, Deleted, Leaves Its Text in the Item Above

Found while doing "Text Left by a Selection From the Start of an Item's Text Joins the Item Above" (commit 63a6ba3), with real keys in the demo.

**The situation.** With the caret on a list item, the item's marker shows as text. Home puts the caret before the marker, Shift+Right twice selects the marker alone, and Delete takes it off:

```markdown
- one
«- »two
```

gives

```markdown
- one
¦two
```

**Markdown reads `two` as more of the item above, so the result is one item, "one two", where the user took the marker off to make `two` a paragraph of its own. Backspace at the start of the item's text already avoids this: it takes the marker off and puts an empty line before `two`. It is the same with a heading's `# ` under a paragraph.**

**Q: When a selection of exactly the marker is deleted, should the editor put an empty line before the text that is left, as Backspace does?**

- **Yes:** `two` becomes a paragraph of its own under the list, as with Backspace at the start of the item's text.
- **No:** it stays as it is now: the marker's characters are deleted like any other text, and the line joins the item above.

**Recommended: yes.** Someone who deletes the marker wants a paragraph, and the two ways of taking a marker off would then agree. MaxMark deletes such a selection as it is, as this editor does now, so "yes" would be one more difference from MaxMark, to be said in the documents; MarkPad was not tried. Until this is answered it stays as it is ("no").

Deleting a part of the marker (the `-` alone) stays plain editing of the syntax either way.

# END-OF-TO-DO

