---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## List Indentation While Editing

![pasted](<TO-DO.images/pasted.png>)

When inserting an item into a list, the indentation seems too deep while the items is still empty. As soon as something is typed in, the number 3 list item jumps and aligns with the other numbers. Otherwise it stays deeply indented even when the caret is not on it.

## Save Icon

![pasted-2](<TO-DO.images/pasted-2.png>)

This icon has lost any resemblance to its prototype: a diskette. It needs to be square, not skinny and tall. Make it a pixel or two wider than tall, in fact.

## A Selection of an Item's Marker Alone, Deleted, Leaves Its Text in the Item Above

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

A: (Yes)

# END-OF-TO-DO

