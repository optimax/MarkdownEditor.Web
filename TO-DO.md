---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## A Toolbar Item Whose Name Is No Command Is Shown Disabled

The user, 2026-12-02: "Show them disabled." Since commit 944c598 a toolbar item's name that
has no icon is a button of its text (`_buildToolbar` in `src/MarkdownEditor.js`; section 11
of `documents/implementation.md`). That is right for a command with no icon, such as `h2`.
A name that is no command at all, a misspelt `bolld`, looks the same: an enabled button, its
name for a tooltip, whose click throws `execute`'s "no command" error into the console.

Show such a button disabled: its name as its text still, so that the page's author sees
which name is wrong, a tooltip that says the name is no command, and no click. It stays
disabled whatever `_refreshToolbar` does (a read-only document, the raw view), and the
keyboard's way through the toolbar steps over it as over any disabled control. The editor
needs a way to tell a command's name from another without running it: one list of the names
`execute` takes, which `execute` uses too, so that the two cannot differ. `execute(name)`
called by a page still throws for an unknown name.

Add a test (a misspelt name disabled and doing nothing, `h2` enabled and working), and
update section 11 of `documents/implementation.md` and the user manual where it speaks of
the toolbar's names.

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

