---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## A `<markdown-editor>` Taken Out of the Page Keeps Its History

The user, 2026-12-02: "keep the history instead." Since commit b1badb2 the element destroys
its editor a microtask after it leaves the page, if it is still out of one, and keeps only
its Markdown (`disconnectedCallback`, `_kept`, in `src/element.js`; section 12 of
`documents/implementation.md`). Put back later, it builds a new editor: the undo history,
the caret, the scroll position and what a script set on `element.editor` (a theme object,
the page's own toolbar buttons) are gone. A page that takes a view out and puts it back in
separate steps, as tab panels and routers do, loses them.

Keep the editor while the element is out of the page, with its history, its caret and what
was set on it, and `element.editor` the same object throughout. What made the first change
necessary must still hold: an element that is dropped for good has to be collectable. So
let go, while it is out of the page, of what keeps the editor within reach from outside the
element (the listener on `matchMedia('(pointer: fine)')`, and whatever else of the editor
or the view is registered on the document, the window or an observer), and take it up again
when the element is back. `_kept` and the building of a second editor then go, and with
them the `src` document's `_loadedSrc` and `_srcBase` if nothing else needs them.

Check that the view is right after the return (its layout, a size changed meanwhile, the
caret's blink, screen reader mode following the pointer again), and that an attribute
changed while the element was out is applied. Update the tests of
`test/element.test.js` ("an element taken out of the page gives up its editor..."), which
expect a new editor now, with the user's approval of that change being this task; add one
for undo after a return. Update section 12 of `documents/implementation.md` and chapter
36.3 of `documents/user-manual.md`. Memory was not measured for the first change: measure
it here if it can be, or say that it was not.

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

