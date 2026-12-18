---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

## BUG: Caret off The Top Edge

Pressing Up repeatedly runs the caret off the top edge of the editor - it disappears.

## BUG: Code Unreadable in the Dark Theme

![dark-code-tokens](TO-DO.images/dark-code-tokens.png)

Highlighted code is partly unreadable in the dark theme, as in the picture (an XML block, in SheepDog's Dark). The dark theme gives colors to five kinds of token only, MaxPad's built-in dark ones (keyword, string, comment, number, function: `src/markdown/stylesheet.js`), and the other eight keep the light theme's colors on the dark code background: `tag` dark red (#800000), `property` and `variable` navy (#001080), `operator` black, and `type`, `constant`, `attribute` and `preprocessor` too dark as well. Give the dark theme a readable color for each kind of token.

MaxMark's and MarkPad's built-in dark stylesheets have the same gap (MarkdownTools' task "BUG: Code Unreadable in the Dark Stylesheet (MaxMark)", Delphi.Markdown's "BUG: Code Unreadable in the Dark Stylesheet (MarkPad)"), and their colors are the ones this theme follows, so the three should get the same colors. SheepDog works around it in its own stylesheet (SheepDog's commit 6208e52) with Visual Studio's dark theme's: type #4ec9b0, constant #4fc1ff, preprocessor #9b9b9b, attribute #9cdcfe, tag #569cd6, property and variable #9cdcfe, operator in the text's color.

Added by Claude at the user's request, 2026-12-17, from SheepDog's task "BUG: Code Syntax Unreadable".

# END-OF-TO-DO


