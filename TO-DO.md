---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## [QUESTION] Indentation Shown After a Line Ending in a List Item

Found with "Indenting after a line break" (Claude, 2026-12-12).

**In a list item, a paragraph's text may go on to the next line of the Markdown without a line break, and the editor shows the two lines as one line:**

```markdown
- first paragraph

  second paragraph
  soft line
```

**is shown as "second paragraph soft line". With the caret on "soft", the indentation of that line of the Markdown (its two spaces) shows as syntax, and opens a gap in the middle of the shown line, "second paragraph    soft line", which closes when the caret leaves. A line after Shift+Enter now has its indentation hung left of the text, but this one has no line start to hang at.**

**What is to be decided: whether that indentation shows at all.**

- **(a) Shown, as now. By their rules MaxMark and MarkPad show it too (not tried in either).**
- **(b) Not shown in a list item, where it is only white space: no gap. A quote's `>` on such a line still shows, as now. MaxMark hides what such a line starts with already in a heading's text and in a code span that runs over the line ending.**

**Recommended: (b), because the spaces show nothing to read or edit, and only move the text under the caret. Until you answer: (a), as now.**

# END-OF-TO-DO
