---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## [QUESTION] Ctrl+Alt and a Digit for the Headings on Spanish and French Keyboards

The quote, the code block and the line left Ctrl+Alt+Q, C and L for MaxMark's and MarkPad's
keys (commit 4a3f8b2; the user: "avoid conflicts with non-English characters, especially
Polish, Spanish, and French"). One set of the editor's keys is still on Ctrl+Alt: Ctrl+Alt+0
to Ctrl+Alt+6, the headings' second keys beside Ctrl+0 to Ctrl+6, there "for a browser that
keeps Ctrl+digits" (section 11 of `documents/implementation.md`). They are neither MaxMark's
nor MarkPad's. AltGr and a digit types a character on a Spanish keyboard (1 to 6: `|`, `@`,
`#`, `~`, `€`, `¬`) and on a French one (0 and 2 to 6: `@`, `~`, `#`, `{`, `[`, `|`); on a
Polish one it types nothing. Nothing is swallowed: since commit 0019f52 the character is
typed, and Ctrl+Alt and that digit is then no key on that keyboard, Ctrl and the digit being
the key there.

**Q: Do Ctrl+Alt+0 to Ctrl+Alt+6 go as well, so that the editor has no key on Ctrl+Alt at
all, or do they stay for the keyboards where they type nothing? I left them in place.**

# END-OF-TO-DO

