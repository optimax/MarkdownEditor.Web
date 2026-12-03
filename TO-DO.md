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

Done (commit 9044b0e): an item with nothing on its line was styled one list level deeper than the items beside it, `list.l2` in a list of `list.l1`. `placeOf` in `src/markdown/projection.js`, asked for the place of the item itself (`emptyItem`), counted the item's own list twice: once on the way up from the item, and once more for the item. So the empty item was drawn further in, a bullet with the next level's mark too, with the caret on it or not, and came back to its place when something was typed in it and its paragraph was a block of the item. The list is counted once now.

Checked: `test/index.html?steps=150`, 129 passed, 0 failed (Chrome, the Claude desktop app's browser pane), with a test in `test/projection.test.js` (numbered and bulleted items, an item of a list in an item, a list in a quote, and the markers). Tried with real keys in `demo/index.html`: Enter at the end of the second item of a numbered list, the new item's number in line with the others with the caret on it and after the caret left it; Enter at the end of a bullet of a list in an item. Section 6.3 of `documents/how-the-editor-works.md` says it. Found on the way, and a task of its own in `TO-DO.md`: the list commands take an empty item for a paragraph.

TODO: There still is a problem when the paragraph after 2 is plain.

# END-OF-TO-DO

