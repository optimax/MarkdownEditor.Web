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

Done (commit 8bb078c): the Save icon of WebMark's toolbar (`ICONS.save` in `demo/webmark/app.js`) is a diskette 18 units wide and 16 tall in the icons' square of 24, where it was 14 wide and 18 tall: its body with the cut corner, the shutter at the top and the label at the bottom. Drawn at the toolbar's 18 pixels with its stroke it measures 14.8 by 13.3 pixels, one and a half wider than tall (measured in the page: the drawing's box and the stroke's width).

Checked by looking at `demo/webmark.html` in the Claude desktop app's browser pane (Chrome), at 100%. No test draws the toolbar's icons, so none was run for it. Guessed: that the icon meant is WebMark's, the only Save icon there is (the editor's own toolbar has none, and the demo's "Download .md" is a button with words).

![pasted-3](<TO-DO.images/pasted-3.png>)

TODO: Now the icon is too wide. Make it square.

## Tab Tooltip

The tooltip does not give the full path of the file being edited. These are local files, so the path is essential.

# END-OF-TO-DO

