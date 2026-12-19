---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

## [QUESTION] Delete After a Triple Click

Found with "BUG: Deleting a Paragraph" (in `DONE.md`): a paragraph selected with Shift+End is now deleted whole, as in MaxMark and MarkPad. A triple click selects a paragraph differently: its text only, without its end. Delete after it leaves the paragraph's place empty: of `First`, `Second`, `Third`, a triple click on `Second` and Delete leave `First`, two empty paragraphs, `Third`. MaxMark and MarkPad do the same, by their source (their triple click selects the paragraph "without its end"); they were not tried. If you selected the paragraph with a triple click when you found the bug, this is the part that is not fixed.

**What should a triple click and then Delete do?**

- **(a)** The triple click selects the paragraph with its end, as Word's does and as Shift+End now does: Delete and Ctrl+X take it whole. Text typed over it replaces its text and keeps the paragraph, as in Word.
- **(b)** The triple click stays as it is, but Delete and Ctrl+X over the whole text of a paragraph, however it was selected (a drag too), take the whole paragraph. Text typed over it replaces its text.
- **(c)** Leave it as it is, as MaxMark and MarkPad do.

**I recommend (a): the highlight then shows that the end is selected, as after Shift+End, and a paragraph whose text you drag over and delete stays, empty, as in a word processor. MaxMark and MarkPad would need the same change to stay alike. Until you answer, it stays as it is, (c).**

# END-OF-TO-DO


