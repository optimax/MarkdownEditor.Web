// MarkdownEditor.Web: a WYSIWYG Markdown editor for web pages, and the rich text view it is built on.
//
//   import { MarkdownEditor } from './src/index.js';
//   const editor = new MarkdownEditor(element, { markdown: '# Hello' });
//
// or, with no script of one's own, <markdown-editor> (src/element.js, defined by importing this module).

export { MarkdownEditor, DEFAULT_TOOLBAR } from './MarkdownEditor.js';
export { MarkdownEditorElement } from './element.js';
export { MarkdownController, lineEndingOf } from './markdown/controller.js';
export { MarkdownStyleProvider, RawStyleProvider, LIGHT_THEME, DARK_THEME } from './markdown/styleProvider.js';
export { MARKDOWN_CSS, injectMarkdownStylesheet } from './markdown/stylesheet.js';
export { RawMode, RawHistory, rawStarts, rawTexts, rawTypes, sourceOfRaw, standInFor } from './markdown/rawView.js';
export {
    parseMarkdown, flavorOf, flavorIn, flavorEdit, withFlavor, frontMatterOf, frontMatterEdit,
} from './markdown/parser.js';
export { CALLOUT_KINDS, calloutLook, calloutTitle } from './markdown/callouts.js';
export { headingSlug, textStartOf, wikiAddress, wikiLink, wikiParagraph } from './markdown/wikiLinks.js';
export { htmlToMarkdown, markdownFromClipboard, markersOf } from './markdown/html.js';
export { readableText, readableHtml } from './markdown/readable.js';
export { lineChanges, within, mergeTexts } from './markdown/diff.js';
export { SourceBookmarks, keptBookmarks, placedBookmarks } from './markdown/bookmarks.js';
export { CodeLanguages, parseCodeLanguage, builtInLanguageFiles } from './markdown/highlighting.js';
export { pipeTable, rowsOf } from './markdown/commands.js';
export { project, viewRunsOf, styleIdOf, parseStyleId } from './markdown/projection.js';
export { MarkdownState } from './markdown/state.js';
export { VirtualTextView, GutterContent, keyChord } from './view/VirtualTextView.js';
export {
    TextEdit, pos, comparePositions, samePosition, plainParagraph, paragraphText, cloneParagraph, SOFT_BREAK,
} from './view/model.js';
export { DEFAULT_PARAGRAPH_STYLE, DEFAULT_DOCUMENT_STYLE } from './view/styles.js';
