// The paragraph types as edits of the source (the web counterpart of MaxPad's ParagraphService): a paragraph made a
// heading, a quote, an item of a list or a task, a block of code -- or back into a paragraph -- and the blocks a page
// inserts (a rule, a table, a block of code, a link, a picture). Each gives `{ source, caret, anchor }` or null.

import { MarkdownState, lineEndOf } from './state.js';
import { contentOf } from './commands.js';
import { inlinesOf } from './formatting.js';
import { plainText } from './projection.js';
import { htmlImage } from './htmlImage.js';

export const BLOCK_TYPES = ['paragraph', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'quote', 'bullet', 'number', 'task', 'code'];

const order = (selection) =>
    selection.anchor <= selection.caret ? [selection.anchor, selection.caret] : [selection.caret, selection.anchor];

/** What the paragraph at the caret is: one of BLOCK_TYPES, or 'table', 'rule', 'html', 'blank'. */
export function blockTypeAt(state, offset) {
    const p = state.paragraphAt(offset);
    if (!p) return 'paragraph';
    switch (p.kind) {
        case 'heading': return 'h' + p.block.level;
        case 'code': case 'fence': case 'fence-close': return 'code';
        case 'cell': return 'table';
        case 'rule': return 'rule';
        case 'html': return 'html';
        case 'blank': return 'blank';
        default: break;
    }
    // (what holds it nearest: a quote in an item is a quote, an item in a quote an item -- MaxPad's `TagOf`. The block
    // of an item with nothing on its line is the item itself, the projection's `emptyItem`, so the way up starts at the
    // block: started above it, an empty item was in no item, or in the item round its list)
    for (let up = p.block; up; up = up.parent) {
        if (up.type === 'item') return up.task ? 'task' : up.parent.ordered ? 'number' : 'bullet';
        if (up.type === 'blockquote') return 'quote';
    }
    return 'paragraph';
}

const textParagraph = (p) => p.kind === 'paragraph' || p.kind === 'heading';

/**
 * Makes the paragraphs the selection touches (or the caret's) `type`; when they all are already, makes them paragraphs
 * again (a quote loses one level of quote).
 */
export function setBlockType(state, selection, type) {
    const [a, b] = order(selection);
    const first = state.paragraphIndexAt(a), last = state.paragraphIndexAt(b);
    const touched = state.paragraphs.slice(first, last + 1);
    if (type === 'code') return toggleCodeBlock(state, touched, a);
    const paragraphs = touched.filter(textParagraph);
    if (!paragraphs.length) {
        const blank = blankAtCaret(state, selection);
        return blank && type !== 'paragraph' ? writeOnBlank(state, blank, markerOf(state, blank, type)) : null;
    }
    const all = paragraphs.every((p) => blockTypeAt(state, p.start) === type);
    const target = all ? 'paragraph' : type;
    return rewriteAll(state, selection, paragraphs, () => target, all && type === 'quote');
}

// The heading level of a paragraph of text: 1 to 6 for a heading, 0 for any other.
const levelOf = (p) => (p.kind === 'heading' ? p.block.level : 0);

const typeOfLevel = (level) => (level === 0 ? 'paragraph' : 'h' + level);

/**
 * MaxPad's Ctrl+1 to Ctrl+6, and Ctrl+0: the paragraphs the selection touches (the caret's) made headings of `level`, or
 * paragraphs for 0. Not a toggle: a paragraph that is that already is left as it is.
 */
export function setHeadingLevel(state, selection, level) {
    if (!(level >= 0 && level <= 6)) return null;
    const blank = level > 0 && !touchedText(state, selection).length ? blankAtCaret(state, selection) : null;
    if (blank) return writeOnBlank(state, blank, '#'.repeat(level) + ' ');
    const paragraphs = touchedText(state, selection).filter((p) => levelOf(p) !== level);
    return rewriteAll(state, selection, paragraphs, () => typeOfLevel(level), false);
}

/**
 * MaxPad's Ctrl+= (`by` 1: one level deeper, a paragraph becoming Heading 1) and Ctrl+- (`by` -1: one level shallower,
 * Heading 1 becoming a paragraph), for each paragraph the selection touches; one that can go no further stays.
 */
export function stepHeadingLevel(state, selection, by) {
    const blank = by > 0 && !touchedText(state, selection).length ? blankAtCaret(state, selection) : null;
    if (blank) return writeOnBlank(state, blank, '# ');
    const paragraphs = touchedText(state, selection).filter((p) => levelOf(p) + by >= 0 && levelOf(p) + by <= 6);
    return rewriteAll(state, selection, paragraphs, (p) => typeOfLevel(levelOf(p) + by), false);
}

// The empty paragraph the selection is in, when it reaches nothing else; null for none (MaxPad's `BlankAtCaret`).
function blankAtCaret(state, selection) {
    const [a, b] = order(selection);
    const index = state.paragraphIndexAt(a);
    const p = state.paragraphs[index];
    return p && p.kind === 'blank' && state.paragraphIndexAt(b) === index ? p : null;
}

// What an empty paragraph made `type` begins with (MaxPad's `MarkerOf`): a heading's hashes, a list item's marker (an
// ordered one carrying on the numbering of the list above it), a task's box, a quote's marker.
function markerOf(state, blank, type) {
    const level = /^h([1-6])$/.exec(type);
    if (level) return '#'.repeat(+level[1]) + ' ';
    switch (type) {
        case 'bullet': return '- ';
        case 'task': return '- [ ] ';
        case 'number': return numberBefore(state, blank.firstLine) + 1 + '. ';
        case 'quote': return '> ';
        default: return '';
    }
}

// The number of the ordered item on the nearest line above that has text, blank lines between them (a loose list's)
// passed over; 0 where that line begins no ordered item (MaxPad's `NumberBefore`).
function numberBefore(state, line) {
    for (let up = line - 1; up >= 0; up--) {
        const text = state.lineText(up);
        if (!/\S/.test(text)) continue;
        const item = /^(?:[ \t]*>)*[ \t]*(\d{1,9})[.)][ \t]/.exec(text);
        return item ? +item[1] : 0;
    }
    return 0;
}

/**
 * An empty paragraph's line written with what a command puts there (MaxPad's `WriteOnBlank`): what its containers put
 * in front of it kept, a line ending after it where the line under it has text, which would else run into it. The caret
 * after what was written.
 */
function writeOnBlank(state, blank, text) {
    if (!text) return null;
    const line = blank.firstLine;
    const start = state.lineStart(line), end = state.lineEnd(line);
    const prefix = state.continuationPrefix(line).replace(/>$/, '> '); // (a quote's blank line, ">": "> " before text)
    let written = prefix + text;
    if (line + 1 < state.lines.length && /\S/.test(state.lineText(line + 1))) written += '\n';
    const caret = start + prefix.length + text.length;
    return { source: state.replaced(start, end, written), caret, anchor: caret };
}

function touchedText(state, selection) {
    const [a, b] = order(selection);
    return state.paragraphs.slice(state.paragraphIndexAt(a), state.paragraphIndexAt(b) + 1).filter(textParagraph);
}

/**
 * MaxPad's Ctrl+0, the Paragraph of the toolbar's list: what the caret is in made an ordinary paragraph, whatever its
 * type, each type taken off by the command that puts it on (MaxPad's `TakeTypeOff`): a heading's level, a list's toggle
 * (every paragraph the selection touches taken out of the list when all are its items), a quote's (one level) and a
 * block of code's fences. MaxPad's user, 2026-10-08: "Ctrl+0 on any paragraph type, not just headings, should change the
 * type of the paragraph to normal Paragraph". Nothing on a paragraph, a table, a rule or HTML.
 */
export function makeParagraph(state, selection) {
    const type = blockTypeAt(state, selection.caret);
    if (/^h[1-6]$/.test(type)) return setHeadingLevel(state, selection, 0);
    if (['bullet', 'number', 'task', 'quote', 'code'].includes(type)) return setBlockType(state, selection, type);
    return null;
}

const LIST_TYPES = ['bullet', 'number', 'task'];

// The paragraphs written again, each as `targetOf` says, in one edit; the caret and the selection keep their places in
// their paragraphs' text.
function rewriteAll(state, selection, paragraphs, targetOf, unquote) {
    let source = state.source;
    const changes = [];
    let number = 1;
    // (the last line written and whether it is blank as written, for the paragraph right under it: an empty item taken
    // out of its list is a blank line now, and an item set apart from the line under it ends with one)
    let above = null;
    paragraphs.forEach((p, i) => {
        const blankAbove = p.firstLine === 0 ||
            (above?.line === p.firstLine - 1 ? above.blank : state.isBlankLine(p.firstLine - 1));
        const change = rewrite(state, p, targetOf(p), number, unquote, blankAbove, i === paragraphs.length - 1);
        if (change) {
            changes.push(change);
            number++;
        }
        above = { line: p.lastLine, blank: !!change?.endsBlank };
    });
    if (!changes.length) return null;
    // (the caret keeps its place in its paragraph's text)
    const mapOffset = (offset) => {
        let shift = 0;
        for (const change of changes) {
            if (offset >= change.end) shift += change.text.length - (change.end - change.start);
            else if (offset >= change.start) {
                const inText = Math.max(0, offset - change.contentStart);
                return change.start + shift + Math.min(change.text.length, change.newContentStart + inText);
            }
        }
        return offset + shift;
    };
    for (const change of [...changes].reverse()) source = source.slice(0, change.start) + change.text + source.slice(change.end);
    return { source, caret: mapOffset(selection.caret), anchor: mapOffset(selection.anchor) };
}

// One paragraph written again as `target`: its lines, what its containers put in front of them kept. `blankAbove`:
// whether the line above it is blank, as the paragraphs before it in the same edit are written; `last`: whether it is
// the last paragraph of the edit.
function rewrite(state, p, target, number, unquote, blankAbove, last) {
    const own = p.itemLine ?? null;
    // (a list item's marker is part of the item, not of the paragraph, and stays where it is -- MaxPad's: "- # two", "-
    // > two" -- unless a list's type is what changes: a list's toggle or Ctrl+0 on an item takes the item out of its
    // list, and a list type gives it another marker)
    const keep = !!own && (target === 'paragraph' ? p.kind === 'heading' || unquote : !LIST_TYPES.includes(target));
    const replaced = own && !keep ? own : null; // (its marker written anew, or none)
    const taken = !!replaced && !LIST_TYPES.includes(target); // (out of its list)
    const lastLine = p.block.setext ? p.lastLine - 1 : p.lastLine;
    const breaks = hardBreaksOf(p.block.inlines);
    const lines = [];
    for (let line = p.firstLine; line <= lastLine; line++) {
        let marks = state.marks(line).filter((mark) => !(replaced && mark.block === replaced));
        if (unquote) {
            const quotes = marks.filter((mark) => mark.kind === 'quote');
            if (quotes.length) marks = marks.filter((mark) => mark !== quotes[quotes.length - 1]);
        }
        // (the item kept: its marker on its first line as written, and a task's box after it -- in a quote, the box goes
        // with the text, as MaxPad's quote takes what is after the marker)
        const marker = (mark) => line === p.firstLine && keep && mark.block === own;
        let outer = marks.map((mark) => (mark.kind === 'item' && !marker(mark) ? ' '.repeat(mark.end - mark.start)
            : state.source.slice(mark.start, mark.end))).join('');
        const boxed = line === p.firstLine && keep && p.task;
        if (boxed && target !== 'quote') outer += state.source.slice(p.task.start, p.contentStart);
        let start = line === p.firstLine ? p.contentStart : state.marksEnd(line);
        let end = line === p.firstLine && p.kind === 'heading' && !p.block.setext ? p.block.contentEnd : state.lineEnd(line);
        if (line === p.firstLine && p.task) start = boxed && target === 'quote' ? p.task.start : p.contentStart;
        while (start < end && (state.source[start] === ' ' || state.source[start] === '\t')) start++;
        // (the line without the hard break that ends it -- its backslash or its spaces -- for a heading, which joins the
        // lines with spaces: the backslash would be text before the space)
        const hard = breaks.find((node) => node.end === state.lineEnd(line) + 1 && node.start >= start);
        const joined = state.source.slice(start, hard ? hard.start : end);
        lines.push({ outer, content: state.source.slice(start, end), contentStart: start, joined });
    }
    const [head, ...rest] = lines;
    let text, contentOffset;
    const continuation = (width) => rest.map((line) => '\n' + line.outer + ' '.repeat(width) + line.content).join('');
    switch (target) {
        case 'quote':
            text = head.outer + '> ' + head.content + rest.map((line) => '\n' + line.outer + '> ' + line.content).join('');
            contentOffset = head.outer.length + 2;
            break;
        case 'bullet':
            text = head.outer + '- ' + head.content + continuation(2);
            contentOffset = head.outer.length + 2;
            break;
        case 'task':
            text = head.outer + '- [ ] ' + head.content + continuation(2);
            contentOffset = head.outer.length + 6;
            break;
        case 'number': {
            const marker = number + '. ';
            text = head.outer + marker + head.content + continuation(marker.length);
            contentOffset = head.outer.length + marker.length;
            break;
        }
        case 'paragraph':
            text = head.outer + head.content + rest.map((line) => '\n' + line.outer + line.content).join('');
            contentOffset = head.outer.length;
            break;
        default: {
            const level = /^h([1-6])$/.exec(target);
            if (!level) return null;
            const hashes = '#'.repeat(+level[1]) + ' ';
            const last = lines.length - 1;
            text = head.outer + hashes + lines.map((line, i) => (i < last ? line.joined : line.content)).join(' ');
            contentOffset = head.outer.length + hashes.length;
        }
    }
    let start = state.lineStart(p.firstLine);
    let end = state.lineEnd(p.lastLine);
    let endsBlank = false;
    if (taken) {
        // An item taken out of its list: its text is a paragraph of its own, as it was an item of its own (MaxPad's
        // `WriteLines`). A blank line sets it apart from a line of text right above it and, the last of the edit, right
        // below it, which it would run into: a line after a paragraph's is more of it, an item numbered 3 does not begin
        // a list after a paragraph, and an empty item under one is its setext underline (MaxPad's user, 2026-10-08:
        // "Ctrl+0 on a list item joins with previous paragraph").
        // (only a paragraph is taken out: a heading or a quote made of an item stays in it, `keep`)
        const bp = state.blankPrefix(p.firstLine, state.marks(p.firstLine).find((mark) => mark.block === own)?.start);
        const plain = target === 'paragraph';
        if (plain && lines.length === 1 && !/\S/.test(head.content)) {
            // An empty item is one empty paragraph where it was, as Enter on it leaves the list (MaxPad's user,
            // 2026-12-02, "BUG: Alt+0 on a Bullet Item"): its line, emptied, is a blank line of its own. Where neither
            // line next to it is blank, a blank line goes above it; where one is, nothing; where both are, its line goes,
            // with the line ending before it (at the start of the document, the one after it).
            const blankBelow = p.firstLine + 1 < state.lines.length && state.isBlankLine(p.firstLine + 1);
            if (blankAbove && blankBelow) {
                if (p.firstLine === 0) end = state.lineStart(1);
                else start -= 1;
                return { start, end, text: '', contentStart: head.contentStart, newContentStart: 0, endsBlank: true };
            }
            text = blankAbove || blankBelow ? bp : bp + '\n' + bp;
            return { start, end, text, contentStart: head.contentStart, newContentStart: text.length, endsBlank: true };
        }
        if (!blankAbove) {
            text = bp + '\n' + text;
            contentOffset += bp.length + 1;
        }
        if (plain && last && p.lastLine + 1 < state.lines.length && !state.isBlankLine(p.lastLine + 1)) {
            text += '\n' + bp;
            endsBlank = true;
        }
    }
    if (text === state.source.slice(start, end)) return null;
    return { start, end, text, contentStart: head.contentStart, newContentStart: contentOffset, endsBlank };
}

// The hard breaks among a block's inlines, in emphasis and links too.
function hardBreaksOf(nodes, out = []) {
    for (const node of nodes ?? []) {
        if (node.type === 'hardbreak') out.push(node);
        else if (node.children) hardBreaksOf(node.children, out);
    }
    return out;
}

// A block of code round the paragraphs touched, or the fences of the block the caret is in taken away.
function toggleCodeBlock(state, touched, caret) {
    const code = touched.find((p) => p.kind === 'code' || p.kind === 'fence' || p.kind === 'fence-close');
    if (code && code.block.fenced) {
        const block = code.block;
        let source = state.source;
        let shift = 0;
        for (const line of [...block.fenceLines].sort((x, y) => y - x)) {
            const start = line > 0 ? state.lineEnd(line - 1) : 0;
            const end = line > 0 ? state.lineEnd(line) : Math.min(state.source.length, state.lineEnd(line) + 1);
            source = source.slice(0, start) + source.slice(end);
            if (start < caret) shift += end - start;
        }
        const at = Math.max(0, caret - shift);
        return { source, caret: at, anchor: at };
    }
    const text = touched.filter((p) => p.kind !== 'cell');
    if (!text.length) return null;
    const firstLine = text[0].firstLine, lastLine = text[text.length - 1].lastLine;
    const prefix = state.continuationPrefix(firstLine);
    const start = state.lineStart(firstLine), end = state.lineEnd(lastLine);
    if (text.length === 1 && text[0].kind === 'blank') {
        const insert = prefix + '```\n' + prefix + '\n' + prefix + '```';
        const source = state.replaced(start, end, insert);
        const at = start + prefix.length + 4 + prefix.length;
        return { source, caret: at, anchor: at };
    }
    const body = state.source.slice(start, end);
    const source = state.replaced(start, end, prefix + '```\n' + body + '\n' + prefix + '```');
    const at = start + prefix.length + 3;
    return { source, caret: at, anchor: at };
}

// ---- Inserting blocks --------------------------------------------------------------------------------------------

// `lines` (each written after the containers' prefix) put after the block the caret is in, as a block of their own; the
// caret where `place` says ({ line, column } of what was inserted).
function insertAfterBlock(state, offset, lines, place) {
    const p = state.paragraphAt(offset);
    const bp = state.blankPrefix(p.firstLine);
    const lp = state.continuationPrefix(p.firstLine);
    if (p.kind === 'blank') {
        // (on an empty paragraph: in its place, a blank line after it if a block follows)
        const start = state.lineStart(p.firstLine);
        const body = lines.map((line) => lp + line).join('\n');
        const after = p.lastLine + 1 < state.lines.length && !state.isBlankLine(p.lastLine + 1) ? '\n' + bp : '';
        const source = state.replaced(start, state.lineEnd(p.lastLine), body + after);
        const before = state.source.slice(0, start);
        const lineIndex = before.split('\n').length - 1 + place.line;
        return { source, caret: lineStartOf(source, lineIndex) + lp.length + place.column };
    }
    // (after the last line of the caret's block, not of its paragraph: a line of code, of HTML or of front matter and a
    // table's row are paragraphs of the view, and what went after one of them was inside the block -- a rule in the
    // code, a table cut in two)
    const last = Math.max(p.lastLine, p.block?.lastLine ?? p.lastLine);
    const at = state.lineEnd(last);
    const body = lines.map((line) => lp + line).join('\n');
    const separated = state.isBlankLineOf(last + 1, bp) || last + 1 >= state.lines.length;
    const insert = '\n' + bp + '\n' + body + (separated ? '' : '\n' + bp);
    const source = state.replaced(at, at, insert);
    const lineIndex = last + 2 + place.line;
    return { source, caret: lineStartOf(source, lineIndex) + lp.length + place.column };
}

function lineStartOf(source, line) {
    return line === 0 ? 0 : lineEndOf(source, line - 1) + 1;
}

/** A horizontal rule after the block at the caret. */
export function insertRule(state, selection) {
    const placed = insertAfterBlock(state, order(selection)[1], ['---', ''], { line: 1, column: 0 });
    return { ...placed, anchor: placed.caret };
}

/** A table of `columns` columns and `rows` empty rows after the block at the caret, the caret in its first cell. */
export function insertTable(state, selection, columns = 3, rows = 2) {
    const header = '|' + Array.from({ length: columns }, (_, k) => ` Column ${k + 1} |`).join('');
    const delimiter = '|' + ' --- |'.repeat(columns);
    const body = Array.from({ length: rows }, () => '|' + '  |'.repeat(columns));
    const placed = insertAfterBlock(state, order(selection)[1], [header, delimiter, ...body], { line: 0, column: 2 });
    const caret = placed.caret;
    return { source: placed.source, caret: caret + 'Column 1'.length, anchor: caret };
}

/** A block of code (the selection's paragraphs in one, or an empty one after the caret's block). */
export function insertCodeBlock(state, selection, language = '') {
    const [a, b] = order(selection);
    if (a !== b) return setBlockType(state, selection, 'code');
    const placed = insertAfterBlock(state, b, ['```' + language, '', '```'], { line: 1, column: 0 });
    return { ...placed, anchor: placed.caret };
}

/**
 * A link (MaxPad's SetLink, Ctrl+K). In a link -- the caret, or the whole of the selection, inside it -- its address
 * changed: its text and its title kept (the title given instead, if one is), a reference link or an autolink made an
 * inline link, and its text selected; an empty address takes the link away and leaves its text, selected. Elsewhere the
 * selection made the text of a link to the address (or the address its own text), `[text](address)`, the caret after it.
 */
export function insertLink(state, selection, address, title = '') {
    const [a, b] = order(selection);
    const link = linkAt(state, a, b);
    if (link) {
        const [textStart, textEnd] = contentOf(link);
        const label = state.source.slice(textStart, textEnd);
        const written = address ? writtenLink(label, address, title || link.title || '') : label;
        const labelStart = address ? link.start + 1 : link.start;
        const source = state.replaced(link.start, link.end, written);
        return { source, anchor: labelStart, caret: labelStart + label.length };
    }
    if (!address) return null;
    const written = writtenLink(state.source.slice(a, b) || address, address, title);
    const source = state.replaced(a, b, written);
    return { source, caret: a + written.length, anchor: a + written.length };
}

/**
 * The link the caret, or the whole of a selection, is inside of (MaxPad's LinkAt): an inline or a reference link or an
 * autolink -- not a picture -- whose syntax is round [a, b] on both sides. Null when there is none.
 */
export function linkAt(state, a, b = a) {
    const block = state.paragraphAt(a)?.block;
    if (!block) return null;
    let found = null;
    const walk = (nodes) => {
        for (const node of nodes ?? []) {
            if (node.end < a || node.start > b) continue;
            if ((node.type === 'link' || node.type === 'autolink') && node.start < a && b < node.end) found = node;
            if (node.children) walk(node.children);
        }
    };
    walk(block.inlines);
    if (block.rows) for (const row of block.rows) for (const cell of row.cells) walk(cell.inlines);
    return found;
}

// A link as it is written: `[label](address "title")`.
function writtenLink(label, address, title) {
    const titled = title ? ` "${writtenAmpersands(title).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"` : '';
    return `[${label}](${writtenDestination(address)}${titled})`;
}

// A link's or a picture's address as it is written: in angle brackets when it has a space, a parenthesis or an angle
// bracket, its angle brackets percent-encoded (an address in angle brackets can have none).
function writtenDestination(address) {
    const written = writtenAmpersands(address);
    return /[\s()<>]/.test(written) ? `<${written.replace(/</g, '%3C').replace(/>/g, '%3E')}>` : written;
}

// An address or a title with each ampersand that would be read as the start of a character reference written "&amp;",
// so that "&copy;" given as an address is read back as those six characters (an address is read with its references
// made characters: `unescape` in inlines.js).
function writtenAmpersands(text) {
    return text.replace(/&(?=(?:#[xX][a-fA-F0-9]{1,6}|#[0-9]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});)/g, '&amp;');
}

/**
 * A picture, `![description](address)`, at the caret: the description is text, its brackets and backslashes escaped, and
 * the address is written as a link's.
 */
export function insertImage(state, selection, address, description = '') {
    const [a, b] = order(selection);
    const text = String(description ?? '').replace(/[\\[\]]/g, '\\$&');
    const image = `![${text}](${writtenDestination(String(address))})`;
    const source = state.replaced(a, b, image);
    return { source, caret: a + image.length, anchor: a + image.length };
}

export { MarkdownState };

// ---- A picture's size ------------------------------------------------------------------------------------------------

/**
 * A picture given a width, in pixels, as a drag of its handles gives it (MaxPad's `ResizePictureAt`, its 879e26b, its
 * user's "A Picture's Own Size", (b)): the picture whose syntax starts at `offset` (a Markdown picture's "!", an img
 * element's "<") written as an img element of that width. `![text](cat.png "title")` is
 * `<img src="cat.png" alt="text" title="title" width="120">`; an img has its width changed, or given one, and its height
 * taken away, so that the height follows in proportion. The caret goes after it. Null where no picture starts there, or
 * where nothing changes.
 */
export function resizePicture(state, offset, width) {
    if (!(width >= 1)) return null;
    const picture = pictureAt(state, offset);
    if (!picture) return null;
    const size = String(Math.round(width));
    const written = state.source.slice(picture.start, picture.end);
    const node = picture.node;
    const text = node
        ? `<img src="${attributeValue(node.destination ?? '')}" alt="${attributeValue(plainText(node.children ?? [],
            state.source))}"` + (node.title ? ` title="${attributeValue(node.title)}"` : '') + ` width="${size}">`
        : withWidth(written, size);
    if (text === written) return null;
    const caret = picture.start + text.length;
    return { source: state.replaced(picture.start, picture.end, text), caret, anchor: caret };
}

const attributeValue = (text) =>
    text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// The picture whose syntax starts at `offset`: `{ start, end, node }`, the node a Markdown picture's, null for an img
// element (inline, or a block of one); null where there is none.
function pictureAt(state, offset) {
    const p = state.paragraphAt(offset);
    if (!p) return null;
    if (p.block?.type === 'html_block') {
        const end = state.lineEnd(p.firstLine);
        return p.contentStart === offset && htmlImage(state.source.slice(offset, end)) ? { start: offset, end, node: null }
            : null;
    }
    const find = (nodes) => {
        for (const node of nodes ?? []) {
            if (node.start === offset) {
                if (node.type === 'image') return { start: node.start, end: node.end, node };
                if (node.type === 'html' && htmlImage(state.source.slice(node.start, node.end))) {
                    return { start: node.start, end: node.end, node: null };
                }
            }
            if (node.start <= offset && offset < node.end) {
                const inner = find(node.children);
                if (inner) return inner;
            }
        }
        return null;
    };
    return find(inlinesOf(p));
}

// An img element with its width changed, or given one at its end; its height taken away (MaxPad's `WithWidth`).
function withWidth(img, size) {
    const tag = img.replace(/\s+height\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/gi, '');
    const width = /(\s)(width)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+)/i;
    if (width.test(tag)) return tag.replace(width, `$1$2="${size}"`);
    const close = tag.lastIndexOf('>');
    let end = close > 0 && tag[close - 1] === '/' ? close - 1 : close;
    while (end > 0 && /\s/.test(tag[end - 1])) end--;
    return tag.slice(0, end) + ` width="${size}"` + tag.slice(end);
}
