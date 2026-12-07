---
title: A tour of WebMark
tags: [demo, markdown]
---

# A tour of WebMark

WebMark is a whole Markdown editor made of **MarkdownEditor.Web**, and laid out as MaxMark and MarkPad are: menus, a toolbar, tabs, panes and a status bar. Everything here is Markdown, shown as it reads: put the caret in **bold text**, a [link](https://commonmark.org) or `code`, and its syntax shows, ready to edit; move away, and it hides again.

> [!tip] What is on screen
> The gutter on the left numbers the paragraphs and names their types. The marks beside the headings fold their parts away (try **Collapse All** on the toolbar). The Outline, Tasks and Footnotes panes are on the side; the moon on the toolbar switches the dark theme, and the lock makes the document read-only. **← Demos**, at the right end of the menu bar, goes back to the other demos.

## Writing

### Text

Bold, *italic*, ++underline++, ~~strikethrough~~, ==highlight==, `inline code`, H~2~O and E = mc^2^, each on the toolbar or a key (Ctrl+B, Ctrl+I, Ctrl+U...). A line can end here\
and go on below it, a hard line break (Shift+Enter).

Type `->` and a space for an arrow, `:` and the start of a name for an emoji, or `/` at the start of a line for a list of what can be made there.

### Lists

1. A numbered item goes on with Enter,
2. and an item nests with Tab:
   - a bullet inside it,
   - and another,
     - one level deeper.
3. Shift+Tab takes an item out again; Enter on an empty item ends the list.

### Tasks

- [x] Write the outline
- [ ] Review the tables
- [ ] Send the release notes 🛫 2099-01-01
- [ ] Click a box to tick it

The third task starts in 2099: the Tasks pane hides it until then, as Obsidian's Tasks plugin would.

## Blocks

### Quotes and callouts

> A quote goes on as you press Enter, and ends when you press it twice.

> [!note] A note
> Callouts are Obsidian's: note, tip, warning, danger, example, quote and more, each with its color and icon.

> [!warning]- A folded callout
> A `-` after its kind folds a callout away. Click the mark beside its title to open it.

### Code

```js
// Each line of a block of code is a paragraph of its own.
function greet(name) {
  return `Hello, ${name}!`;
}
```

### A table

| Command | Key | Menu |
| :-- | :-: | --: |
| Bold | Ctrl+B | Format |
| Raw Markdown | Ctrl+Shift+E | View |
| Find and replace | Ctrl+H | Search |

Tab goes from cell to cell, and Enter at the end of the last row adds a row.

### A picture

![MarkdownEditor.Web](logo.svg)

A picture is found from where its document is, here `logo.svg` beside the tour. Click it to choose it, and drag its handles to size it.

---

## Links and notes

- To a heading of this document: [the table](#a-table), or Obsidian's way, [[#Code]]. Hold Ctrl and rest the pointer on one to see where it leads; Ctrl+click to go there.
- A footnote, numbered for you.[^notes] Its note is listed in the Footnotes pane.
- An address that is its own link: <https://spec.commonmark.org>

%% A comment: the writer's own, shown here and left out of what is copied. %%

## Ways to see it

- **View > Raw Markdown** (Ctrl+Shift+E) shows the Markdown itself, to edit as text.
- **View > Paragraph Markers** (F8) shows where each paragraph and line ends.
- **File > Properties** says what the document is, and the Markdown it is written in.
- **F1** opens the user manual in a tab of its own, read-only.

That is the tour. Open a file of your own with **File > Open**, start one with **File > New**, or edit this one: it is saved nowhere until you say so.

[^notes]: A note can say more than the text should, and is copied at the end.
