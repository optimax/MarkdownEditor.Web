---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## Save Icon

![pasted-2](<TO-DO.images/pasted-2.png>)

This icon has lost any resemblance to its prototype: a diskette. It needs to be square, not skinny and tall. Make it a pixel or two wider than tall, in fact.

## The List Commands Take an Empty List Item for a Paragraph

Found while doing "List Indentation While Editing" (commit 9044b0e), with real keys in the demo.

With the caret on an item that has no text yet (`2. ` between `1. a` and `3. c`), the editor says the block is a paragraph: the status bar of the demo says "paragraph", and the toolbar's list button is not shown pressed. The list commands then treat it as one. Ctrl+Shift+7 on it rewrote `2. ` to `1. ` where it should take the item out of its list, as it does for an item with text, and Ctrl+Shift+8 on an empty bullet did nothing. An empty item inside another item is said to be of the outer item's kind.

**Where.** `itemOf` in `src/markdown/blocks.js` looks for the item from the block's parent up, and the block of an empty item's paragraph is the item itself (`emptyItem` in `projection.js`). Look at what else asks `itemOf`, and at what `setBlockType` writes for a paragraph with no text.

**Done when** `blockType` on an empty item is its list's type, the list command that made it takes it out of its list, the other list commands change its kind, tests hold both, and it is tried with real keys.

# END-OF-TO-DO

