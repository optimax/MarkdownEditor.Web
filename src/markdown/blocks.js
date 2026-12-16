// The paragraph types as edits of the source (the web counterpart of MaxPad's ParagraphService): a paragraph made a
// heading, a quote, an item of a list or a task, a block of code -- or back into a paragraph -- and the blocks a page
// inserts (a rule, a table, a block of code, a link, a picture). Each gives `{ source, caret, anchor }` or null.

import { MarkdownState, lineEndOf } from './state.js';
import { contentOf } from './commands.js';
import { inlinesOf } from './formatting.js';
import { plainText } from './projection.js';
import { htmlImage } from './htmlImage.js';
import { calloutLook } from './callouts.js';
import { wikiShownText } from './wikiLinks.js';

export const BLOCK_TYPES = ['paragraph', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'quote', 'callout', 'bullet', 'number', 'task',
    'code'];

const order = (selection) =>
    selection.anchor <= selection.caret ? [selection.anchor, selection.caret] : [selection.caret, selection.anchor];

/** What the paragraph at the caret is: one of BLOCK_TYPES, or 'table', 'rule', 'html', 'blank'. */
export function blockTypeAt(state, offset) {
    const p = state.paragraphAt(offset);
    if (!p) return 'paragraph';
    // (front matter, which is drawn as a block of code is and is none: a type of its own, as MaxPad's and MarkPad's
    // paragraph types tell it apart -- their "unknown" -- 2026-12-06, the user: "Front matter paragraphs appear as
    // 'Code Block' in style dropdown")
    if (isFrontMatter(p)) return 'front-matter';
    switch (p.kind) {
        case 'heading': return 'h' + p.block.level;
        case 'code': case 'fence': case 'fence-close': return 'code';
        case 'cell': return 'table';
        case 'rule': return 'rule';
        case 'html': return 'html';
        case 'blank': return 'blank';
        default: break;
    }
    // (the list item it is in names it, also through the quotes round it: "- > two" is a bullet, not a quote -- MaxPad's
    // `TagOf` and `ItemHolding`, its 7f1f072, its user's "BUGS: Headings and quotes in list items"; and a callout's block
    // is a callout, "- > [!tip] T" the item's, its 1c37607)
    const item = itemHolding(p.block);
    if (item) return item.task ? 'task' : item.parent.ordered ? 'number' : 'bullet';
    if (calloutAround(p.block)) return 'callout';
    return p.block?.type === 'blockquote' || p.block?.parent?.type === 'blockquote' ? 'quote' : 'paragraph';
}

// The list item a paragraph's block is in: the block itself (the block of an item with nothing on its line is the item,
// the projection's `emptyItem`), the item round it, or the item round the quotes round it.
function itemHolding(block) {
    if (block?.type === 'item') return block;
    let up = block?.parent;
    while (up?.type === 'blockquote') up = up.parent;
    return up?.type === 'item' ? up : null;
}

const textParagraph = (p) => p.kind === 'paragraph' || p.kind === 'heading';

// Whether a paragraph is of the document's front matter (its fences or its lines).
const isFrontMatter = (p) => p.block?.type === 'front_matter';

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
    if (type === 'callout') return calloutKindAt(state, selection.caret) ? null : makeCallout(state, selection, 'note');
    // (a callout is a quote to Quote: MaxPad's `IsQuote`)
    const isType = (p) => [type, type === 'quote' ? 'callout' : type].includes(blockTypeAt(state, p.start));
    const all = paragraphs.every(isType);
    if (all && type === 'quote') return unquoteAll(state, selection);
    return rewriteAll(state, selection, paragraphs, () => (all ? 'paragraph' : type), false);
}

// Quote on what is all quotes: each paragraph out of the quote it is in, one level; a callout whose title is among them
// taken off first (MaxPad's `ToggleQuote`, its 1c37607): the line of a marker with no title alone just goes.
function unquoteAll(state, selection) {
    let made = null;
    const off = takeCalloutsOff(state, selection);
    if (off) {
        if (off.untitledOnly) return off.edit;
        made = off.edit;
        state = new MarkdownState(made.source);
        selection = { anchor: made.anchor ?? made.caret, caret: made.caret };
    }
    const quoted = touchedText(state, selection).filter((p) => p.block.parent?.type === 'blockquote');
    return (quoted.length && rewriteAll(state, selection, quoted, () => 'paragraph', true)) || made;
}

// ---- Callouts (MaxPad's ParagraphService.Callouts, its 1c37607) ------------------------------------------------------

// The callout a block is directly a part of: the quote round it, where that is a callout's (a quote inside a callout is a
// quote, and a list item's block is the item's).
const calloutAround = (block) => (block?.parent?.type === 'blockquote' && block.parent.callout ? block.parent : null);

/** The kind of the callout the paragraph at `offset` is directly a part of (CALLOUT_KINDS' name), or null for none. */
export function calloutKindAt(state, offset) {
    const quote = calloutAround(state.paragraphAt(offset)?.block);
    return quote ? calloutLook(quote.callout.kind).name : null;
}

/**
 * Paragraph > Callout: what the selection touches made a callout of `kind` (one of CALLOUT_KINDS' names), or the callout
 * it is in one of that kind (MaxPad's `MakeCallout`):
 *
 * - In a callout, the kind changes, written as the callout writes it: in capitals where it was ("[!NOTE]" made a tip is
 *   "[!TIP]"), small otherwise; its title, its fold mark and its text stay.
 * - In a quote, the quote becomes a callout: a line of the marker goes before it, "> [!tip]", with no title.
 * - Elsewhere, the paragraphs go into a quote first, as Quote puts them (a list item's out of its list), and that quote
 *   becomes a callout. An empty paragraph becomes the line of a marker, the caret after it, for a title.
 *
 * A marker made here is Obsidian's form, "[!tip]", or with `github` GitHub's and Markdig's, "[!TIP]".
 */
export function makeCallout(state, selection, kind, github = false) {
    const name = calloutLook(kind).name;
    const touched = touchedText(state, selection);
    const around = touched.length ? calloutAround(touched[0].block) : null;
    if (around) {
        const written = around.callout.kind;
        if (calloutLook(written).name === name) return null; // (that kind already, by whichever of its names)
        const text = /[a-z]/.test(written) ? name : name.toUpperCase();
        const { kindStart: at, kindEnd: end } = around.callout.title;
        const map = (offset) => (offset >= end ? offset + text.length - (end - at) : Math.min(offset, at + text.length));
        return { source: state.replaced(at, end, text), caret: map(selection.caret), anchor: map(selection.anchor) };
    }
    const marker = '[!' + (github ? name.toUpperCase() : name) + ']';
    if (!touched.length) {
        const blank = blankAtCaret(state, selection);
        return blank ? writeOnBlank(state, blank, '> ' + marker + ' ') : null;
    }
    let made = null;
    // (into a quote first: what is in none, a list item's out of its list)
    if (!touched.every((p) => p.block.parent?.type === 'blockquote' && !itemHolding(p.block))) {
        made = rewriteAll(state, selection, touched, () => 'quote', false);
        if (!made) return null;
        state = new MarkdownState(made.source);
        selection = { anchor: made.anchor ?? made.caret, caret: made.caret };
    }
    const quote = touchedText(state, selection)[0]?.block.parent;
    if (quote?.type !== 'blockquote' || quote.callout) return made;
    // (the marker's line before the quote's first, what holds the quote kept in front of it)
    const mark = state.marks(quote.firstLine).find((each) => each.kind === 'quote' && each.block === quote);
    const insert = '> ' + marker + '\n' + state.continuationPrefix(quote.firstLine, mark.start);
    const map = (offset) => (offset >= mark.start ? offset + insert.length : offset);
    return { source: state.replaced(mark.start, mark.start, insert), caret: map(selection.caret),
        anchor: map(selection.anchor) };
}

// The callouts whose titles the selection touches, taken off, in one edit (MaxPad's `TakeCalloutsOff`): the marker goes,
// and with it a line that has no title (where it is all the callout has, its line is left empty). A title, a paragraph of
// the quote now, is set apart from the text right under it by a blank line of the quote, so that the two are not read as
// one paragraph. `{ edit, untitledOnly }` -- `untitledOnly`: all the selection touches was the line of a marker with no
// title -- or null where it touches no title.
function takeCalloutsOff(state, selection) {
    const touched = touchedText(state, selection);
    const titles = touched.filter((p) => p.block.type === 'callout_title');
    if (!titles.length) return null;
    const changes = [];
    for (const { block: title } of titles) {
        const quote = title.parent, line = title.firstLine;
        const start = state.lineStart(line), end = state.lineEnd(line);
        const more = quote.children.length > 1 && line + 1 < state.lines.length;
        if (title.contentStart >= title.contentEnd) {
            changes.push(more ? { start, end: state.lineStart(line + 1), text: '' } : { start, end, text: '' });
            continue;
        }
        const below = more ? state.lineText(line + 1).replace(/^[ \t>]*/, '') : '';
        if (below) changes.push({ start: end, end, text: '\n' + state.continuationPrefix(line, title.markerStart)
            .replace(/\s+$/, '') });
        changes.push({ start: title.markerStart, end: title.contentStart, text: '' });
    }
    changes.sort((x, y) => y.start - x.start);
    let source = state.source;
    for (const change of changes) source = source.slice(0, change.start) + change.text + source.slice(change.end);
    // (an offset after a change moves with it; one inside what goes, where it went; one at a line's end where a blank line
    // is put after it, stays before that)
    const map = (offset) => {
        let shift = 0;
        for (const change of [...changes].reverse()) {
            const inserted = change.start === change.end;
            if (inserted ? offset > change.end : offset >= change.end) shift += change.text.length - (change.end - change.start);
            else if (offset > change.start) return change.start + shift;
        }
        return offset + shift;
    };
    const edit = { source, caret: map(selection.caret), anchor: map(selection.anchor) };
    const untitled = (p) => p.block.type === 'callout_title' && p.block.contentStart >= p.block.contentEnd;
    return { edit, untitledOnly: touched.every(untitled) };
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
 * MaxPad's Ctrl+0, the Paragraph of the toolbar's list: what the selection touches (the caret's) made an ordinary
 * paragraph at once, whatever makes it none taken off in one edit (MaxPad's `TakeTypeOff`, its 7f1f072): a block of
 * code's fences, a heading's marker, a list item's marker, and the quote round it (one level), so that Ctrl+0 again has
 * nothing left to do: "- # two", "> - two", "- > two" and "> # two" are "two". What comes out of a list or a quote is
 * set apart from the lines round it, and a paragraph taken out of the middle of a quote splits it. MaxPad's user,
 * 2026-10-08: "Ctrl+0 on any paragraph type, not just headings, should change the type of the paragraph to normal
 * Paragraph"; 2026-12-05: "Pressing Ctrl+0 repeatedly should not have any effect beyond the first time". A paragraph of
 * an item that is not its first carries no marker, and stays the item's. Nothing on a paragraph, a table, a rule or HTML.
 */
export function makeParagraph(state, selection) {
    let made = null;
    const step = (edit) => {
        if (!edit) return;
        made = edit;
        state = new MarkdownState(edit.source);
        selection = { anchor: edit.anchor ?? edit.caret, caret: edit.caret };
    };
    // (a callout's marker first, where its title is among them; the line of one with no title alone goes, and what was
    // under it stays the quote it is -- MaxPad's 1c37607)
    const off = takeCalloutsOff(state, selection);
    if (off?.untitledOnly) return off.edit;
    step(off?.edit);
    for (let code = touchedCode(state, selection); code; code = touchedCode(state, selection)) step(unfence(state, code, selection));
    const headings = touchedText(state, selection).filter((p) => levelOf(p) > 0);
    if (headings.length) step(rewriteAll(state, selection, headings, () => 'paragraph', false));
    const items = touchedText(state, selection).filter((p) => p.itemLine);
    if (items.length) step(rewriteAll(state, selection, items, () => 'paragraph', false));
    const quoted = touchedText(state, selection).filter((p) => p.block.parent?.type === 'blockquote');
    if (quoted.length) step(rewriteAll(state, selection, quoted, () => 'paragraph', true));
    return made;
}

// The first block of code the selection touches, or null.
function touchedCode(state, selection) {
    const [a, b] = order(selection);
    return state.paragraphs.slice(state.paragraphIndexAt(a), state.paragraphIndexAt(b) + 1)
        .find((p) => ['code', 'fence', 'fence-close'].includes(p.kind) && p.block?.type === 'code_block')?.block ?? null;
}

// A block of code made text (MaxPad's `Unfence`, `WriteBlock`): its fences taken out (an indented block's indent), its
// first line after what its containers put in front of its first line (an item's marker: "- ```" and "  two" are
// "- two"), the others after what they carry on with; an empty block an empty line of its containers. Set apart from a
// line of text right above or below it, which it would run into (`SetApart`), unless it begins a list item. The caret and
// the anchor keep their places in its lines' text.
function unfence(state, block, selection) {
    const firstLine = block.fenced ? block.openLine : block.firstLine;
    const lastLine = block.fenced ? block.closeLine ?? block.lastLine : block.lastLine;
    const start = state.lineStart(firstLine), end = state.lineEnd(lastLine);
    const fenceAt = state.marksEnd(firstLine);
    const head = state.source.slice(start, fenceAt);
    const carry = state.continuationPrefix(firstLine);
    // (a line's text from where the parser says it starts: after an indented block's indent too)
    const lines = block.lines.map((entry) => ({ from: entry.contentStart, to: state.lineEnd(entry.line), line: entry.line }));
    let text = '';
    const placed = []; // ({ from, to, at }: a line's text, and where it is in `text`)
    lines.forEach((line, i) => {
        const before = i === 0 ? head : carry;
        const content = state.source.slice(line.from, line.to);
        if (i > 0) text += '\n';
        const written = content ? before + content : before.replace(/[ \t]+$/, '');
        placed.push({ from: line.from, to: line.to, at: text.length + Math.min(before.length, written.length) });
        text += written;
    });
    if (!lines.length) text = head.replace(/[ \t]+$/, '');
    let above = '', below = '';
    if (!/[^> \t]/.test(head)) { // (not the first block of a list item, which stays one of its list's)
        const blank = state.blankPrefix(firstLine);
        if (firstLine > 0 && !state.isBlankLine(firstLine - 1)) above = blank + '\n';
        if (lastLine + 1 < state.lines.length && !state.isBlankLine(lastLine + 1)) below = '\n' + blank;
    }
    const written = above + text + below;
    const map = (offset) => {
        if (offset < start) return offset;
        if (offset > end) return offset + written.length - (end - start);
        const line = placed.find((p) => offset >= p.from && offset <= p.to) ?? (offset < (placed[0]?.from ?? end) ? placed[0]
            : placed[placed.length - 1]);
        if (!line) return start + above.length;
        return start + above.length + line.at + Math.max(0, Math.min(offset, line.to) - line.from);
    };
    return { source: state.replaced(start, end, written), caret: map(selection.caret), anchor: map(selection.anchor) };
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
    const firsts = new Set(paragraphs.map((p) => p.firstLine));
    paragraphs.forEach((p) => {
        const blankAbove = p.firstLine === 0 ||
            (above?.line === p.firstLine - 1 ? above.blank : state.isBlankLine(p.firstLine - 1));
        // (`last`: no paragraph of the same edit right under it, which sets itself apart from it)
        const change = rewrite(state, p, targetOf(p), number, unquote, blankAbove, !firsts.has(p.lastLine + 1));
        if (change) {
            changes.push(change);
            number++;
        }
        above = { line: p.lastLine, blank: !!change?.endsBlank };
    });
    if (!changes.length) return null;
    // (a paragraph out of its quote: the blank lines of the quote on either side of it come out with it, so that a quote
    // it is taken out of the middle of is split, and neither part ends in an empty paragraph -- MaxPad's `Unquote`)
    if (unquote) {
        const blanks = new Map();
        const quotesOn = (line) => state.marks(line).filter((mark) => mark.kind === 'quote');
        for (const p of paragraphs) {
            const depth = quotesOn(p.firstLine).length;
            const around = (line, by) => {
                for (; line >= 0 && line < state.lines.length && state.isBlankLine(line) && quotesOn(line).length >= depth;
                    line += by) blanks.set(line, quotesOn(line).at(-1));
            };
            if (depth) {
                around(p.firstLine - 1, -1);
                around(p.lastLine + 1, 1);
            }
        }
        for (const [line, mark] of blanks) {
            const start = state.lineStart(line), end = state.lineEnd(line);
            const text = (state.source.slice(start, mark.start) + state.source.slice(mark.end, end)).replace(/\s+$/, '');
            changes.push({ start, end, text, contentStart: start, newContentStart: 0 });
        }
        changes.sort((x, y) => x.start - y.start);
    }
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
// whether the line above it is blank, as the paragraphs before it in the same edit are written; `last`: whether no
// paragraph of the edit begins right under it.
function rewrite(state, p, target, number, unquote, blankAbove, last) {
    const own = p.itemLine ?? null;
    // (a list item's paragraph made a heading or a quote comes out of its list, as Ctrl+0 takes it out: "- two" is "#
    // two" and "> two", not "- # two" and "- > two" -- MaxPad's 7f1f072, its user's "BUGS: Headings and quotes in list
    // items": "Ctrl+1 on `- two` should take it out of the list"; a heading made a paragraph again stays the item's:
    // "- # two" is "- two"; a list's type gives it another marker)
    const keep = !!own && target === 'paragraph' && p.kind === 'heading';
    const replaced = own && !keep ? own : null; // (its marker written anew, or none)
    const taken = !!replaced && !LIST_TYPES.includes(target); // (out of its list)
    // (an item in a quote, or a quote in an item, made a quote: a quote once its marker has gone, "> two")
    if (target === 'quote' && taken && state.marks(p.firstLine).some((mark) => mark.kind === 'quote')) target = 'paragraph';
    // (a heading made a paragraph, out of no item, is set apart from a line of text right above or below it, which it
    // would run into -- MaxPad's `WriteLevels`; and so is a paragraph taken out of its quote, `SetApart`)
    const apart = taken || (!own && target === 'paragraph' && (p.kind === 'heading' || unquote));
    const lastLine = p.block.setext ? p.lastLine - 1 : p.lastLine;
    const breaks = hardBreaksOf(p.block.inlines);
    const lines = [];
    for (let line = p.firstLine; line <= lastLine; line++) {
        let marks = state.marks(line).filter((mark) => !(replaced && mark.block === replaced));
        if (unquote) {
            const quotes = marks.filter((mark) => mark.kind === 'quote');
            if (quotes.length) marks = marks.filter((mark) => mark !== quotes[quotes.length - 1]);
        }
        // (the item kept: its marker on its first line as written)
        const marker = (mark) => line === p.firstLine && keep && mark.block === own;
        const outer = marks.map((mark) => (mark.kind === 'item' && !marker(mark) ? ' '.repeat(mark.end - mark.start)
            : state.source.slice(mark.start, mark.end))).join('');
        let start = line === p.firstLine ? p.contentStart : state.marksEnd(line);
        let end = line === p.firstLine && p.kind === 'heading' && !p.block.setext ? p.block.contentEnd : state.lineEnd(line);
        if (line === p.firstLine && p.task) start = p.contentStart;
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
    if (apart) {
        // An item taken out of its list: its text is a block of its own, as it was an item of its own (MaxPad's
        // `WriteLines`). A blank line sets it apart from a line of text right above it and, the last of the edit, right
        // below it, which it would run into: a line after a paragraph's is more of it, an item numbered 3 does not begin
        // a list after a paragraph, and an empty item under one is its setext underline (MaxPad's user, 2026-10-08:
        // "Ctrl+0 on a list item joins with previous paragraph"). A heading made a paragraph, and a paragraph out of its
        // quote, the same (its quote's blank lines round it come out with it: `rewriteAll`).
        // (the blank line in what holds it still: outside the item it leaves, the quotes left round it)
        const bp = taken ? state.blankPrefix(p.firstLine, state.marks(p.firstLine).find((mark) => mark.block === own)?.start)
            : head.outer.replace(/\s+$/, '');
        const plain = target === 'paragraph';
        if (taken && plain && lines.length === 1 && !/\S/.test(head.content)) {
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
        if (last && p.lastLine + 1 < state.lines.length && !state.isBlankLine(p.lastLine + 1)) {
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
    // (not in front matter, which a block of code's fences would break: nothing, as for a type that does not apply)
    if (touched.some(isFrontMatter)) return null;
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

/**
 * Insert > Footnote (MaxPad's `InsertFootnote`, its d001a3e): a reference at the caret -- after a selection -- labelled
 * with the next number no note has, and its note, empty, at the end of the document, where the caret goes to type it:
 * under the notes there, or a blank line after the text. Null where the caret is in no text (code, HTML, front matter).
 */
// ---- The outline's commands on a section (MaxPad's ParagraphService.Outline, for its outline panel) ----------------

/**
 * The section of the heading at paragraph `index` (MaxPad's outline): `[index, end]`, from it down to the next heading of
 * its level or a higher one, or the end of the document; null where there is no heading.
 */
export function sectionOf(state, index) {
    const all = state.paragraphs;
    if (all[index]?.kind !== 'heading') return null;
    let end = index + 1;
    while (end < all.length && !(all[end].kind === 'heading' && levelOf(all[end]) <= levelOf(all[index]))) end++;
    return [index, end];
}

// The sections of the headings at paragraphs `indexes` (one, or several), in order, none inside another's (MaxPad's
// outline's several headings selected): `[[first, end], ...]`; null where one is no heading, or, with `own`, a heading of
// a quote or a list (MaxPad's `AreSections`).
function sectionsOf(state, indexes, own = false) {
    const sections = [];
    for (const index of [...new Set([].concat(indexes))].sort((a, b) => a - b)) {
        const section = sectionOf(state, index);
        if (!section || (own && !isTopLevelHeading(state.paragraphs[index]))) return null;
        const last = sections[sections.length - 1];
        if (!last || section[0] >= last[1]) sections.push(section);
    }
    return sections.length ? sections : null;
}

/**
 * Promote (`by` -1) and Demote (1) (MaxPad's outline, its `SetLevels`): the heading at paragraph `index` (or each of
 * several) and every heading of its section one level up or down, as the Paragraph menu writes a level, one step. Null
 * where it cannot: no heading, a top-level heading promoted, a section with a Heading 6 in it demoted.
 */
export function stepSection(state, selection, index, by) {
    const sections = sectionsOf(state, index);
    if (!sections) return null;
    const headings = sections.flatMap(([first, end]) => state.paragraphs.slice(first, end))
        .filter((p) => p.kind === 'heading');
    if (headings.some((p) => levelOf(p) + by < 1 || levelOf(p) + by > 6)) return null;
    return rewriteAll(state, selection, headings, (p) => typeOfLevel(levelOf(p) + by), false);
}

// A heading of the document itself, not of a quote or a list item: the one a section can be moved by (MaxPad's).
const isTopLevelHeading = (p) => p?.kind === 'heading' && p.block.parent?.type === 'document';

// Text that ends with a blank line: its last line ending, and another where there was no blank line after its last line.
function withBlankLineAfter(text) {
    const kept = text.replace(/\n+$/, '');
    return text.length - kept.length >= 2 ? text : kept + '\n\n';
}

// Where the line of a paragraph starts in the source; the source's end for the paragraph count.
const paragraphLineStart = (state, index) => (index < state.paragraphs.length
    ? state.source.lastIndexOf('\n', state.paragraphs[index].start - 1) + 1 : state.source.length);

/**
 * Move Up (`by` -1) and Move Down (1) (MaxPad's outline, its `MoveParagraphs`): the section of the heading at paragraph
 * `index` before the section of its level above it, or after the one below it, under the same heading -- its source
 * moved whole, from its heading's line to the next section's, it and what it passes each ending with a blank line (so
 * that a setext heading takes no line of text into its own), the document's end keeping one line ending; the caret
 * with its text. Null where it cannot: no section of its level that way under the same heading, or a heading in a quote
 * or a list.
 */
export function moveSection(state, selection, index, by) {
    const all = state.paragraphs, section = sectionOf(state, index);
    if (!section || !isTopLevelHeading(all[index])) return null;
    const level = levelOf(all[index]);
    let before;
    if (by < 0) {
        let above = index - 1;
        while (above >= 0 && !(all[above].kind === 'heading' && levelOf(all[above]) <= level)) above--;
        if (above < 0 || levelOf(all[above]) < level) return null; // (the heading above is the one it is under)
        before = above;
    } else {
        const next = section[1];
        if (next >= all.length || levelOf(all[next]) < level) return null;
        before = sectionOf(state, next)[1];
    }
    return moveParagraphs(state, selection, index, section[1] - index, before);
}

/**
 * A heading dragged in the outline (MaxPad's, its `MoveParagraphs`): the section of the heading at paragraph `index` put
 * before the heading at paragraph `before` (the paragraph count: at the end), its headings keeping their levels, as Move
 * Up and Down move it. Null where it cannot: into itself, or past or of a heading in a quote or a list.
 */
export function moveSectionBefore(state, selection, index, before) {
    const section = sectionOf(state, index);
    return section ? moveParagraphs(state, selection, index, section[1] - index, before) : null;
}

// The source of the paragraphs from `first`, `count` of them, put before the paragraph `before` (the count: the end).
function moveParagraphs(state, selection, first, count, before) {
    const all = state.paragraphs, source = state.source;
    if (count <= 0 || first < 0 || first + count > all.length || before < 0 || before > all.length ||
        (before >= first && before <= first + count) || !isTopLevelHeading(all[first]) ||
        (before < all.length && !isTopLevelHeading(all[before]))) return null;
    const from = paragraphLineStart(state, first), to = paragraphLineStart(state, first + count);
    const target = paragraphLineStart(state, before);
    let moved = withBlankLineAfter(source.slice(from, to)), start, end, text, map;
    if (target < from) { // (up: the moved text first, then what it passed, which ends the document if it did)
        const passed = to === source.length ? source.slice(target, from).replace(/\n+$/, '') + '\n'
            : withBlankLineAfter(source.slice(target, from));
        [start, end, text] = [target, to, moved + passed];
        map = (at) => (at < target ? at : at >= to ? at + text.length - (to - target)
            : at >= from ? target + Math.min(at - from, moved.length)
                : target + moved.length + Math.min(at - target, passed.length));
    } else { // (down: what it passes first, then the moved text, which ends the document if it goes to its end)
        const passed = withBlankLineAfter(source.slice(to, target));
        if (target === source.length) moved = source.slice(from, to).replace(/\n+$/, '') + '\n';
        [start, end, text] = [from, target, passed + moved];
        map = (at) => (at < from ? at : at >= target ? at + text.length - (target - from)
            : at >= to ? from + Math.min(at - to, passed.length) : from + passed.length + Math.min(at - from, moved.length));
    }
    return {
        source: source.slice(0, start) + text + source.slice(end), caret: map(selection.caret), anchor: map(selection.anchor),
    };
}

/** Where the section of the heading at paragraph `index` is in the source: `[from, to]`, its lines; null for none. */
export function sectionRange(state, index) {
    const section = sectionOf(state, index);
    return section ? [paragraphLineStart(state, section[0]), paragraphLineStart(state, section[1])] : null;
}

/**
 * Copy Sections (MaxPad's outline, its `SectionsMarkdown`): the Markdown of the sections of the headings at paragraphs
 * `indexes`, apart from one another or not, one after another, a blank line between two. Null where one is no heading
 * of the document itself.
 */
export function sectionsMarkdown(state, indexes) {
    const sections = sectionsOf(state, indexes, true);
    if (!sections) return null;
    return sections.map(([first, end]) => state.source.slice(paragraphLineStart(state, first), paragraphLineStart(state, end))
        .replace(/\n+$/, '')).join('\n\n') + '\n';
}

/**
 * Delete Section (MaxPad's outline, its `DeleteSections`): the section of the heading at paragraph `index`, or of each of
 * several, taken out, one step -- what is between them staying as it is written, each part of it ending with a blank
 * line so that it stays apart from the heading after it, the document's end keeping one line ending; a caret in a
 * section goes to what followed it. Null where one is no heading of the document itself.
 */
export function deleteSection(state, selection, index) {
    const sections = sectionsOf(state, index, true);
    if (!sections) return null;
    const source = state.source, start = (i) => paragraphLineStart(state, i);
    const from = start(sections[0][0]), to = start(sections[sections.length - 1][1]);
    let kept = '', at = from;
    const pieces = []; // (what stays of the stretch: where it was, and where it goes in `kept`)
    for (const [first, end] of sections) {
        if (start(first) > at) {
            pieces.push([at, start(first), kept.length]);
            kept += withBlankLineAfter(source.slice(at, start(first)));
        }
        at = start(end);
    }
    const text = to === source.length && kept ? kept.replace(/\n+$/, '') + '\n' : kept;
    const map = (offset) => {
        if (offset < from) return offset;
        if (offset >= to) return offset + text.length - (to - from);
        for (const [oldStart, oldEnd, newStart] of pieces) {
            if (offset < oldStart) return from + newStart; // (in a section taken out: where what followed it is now)
            if (offset < oldEnd) return from + newStart + (offset - oldStart);
        }
        return from + text.length;
    };
    const written = source.slice(0, from) + text + source.slice(to);
    return { source: written, caret: map(selection.caret), anchor: map(selection.anchor) };
}

export function insertFootnote(state, selection) {
    const at = Math.max(selection.anchor, selection.caret);
    if (!['paragraph', 'heading', 'cell'].includes(state.paragraphAt(at)?.kind)) return null;
    const labels = new Set(state.doc.footnotes?.keys() ?? []);
    let number = labels.size + 1;
    while (labels.has(String(number))) number++;
    const reference = `[^${number}]`;
    const text = state.source.slice(0, at) + reference + state.source.slice(at);
    // (under the notes at the end, one to a line; after anything else, a blank line between)
    let endings = 0;
    while (endings < text.length && text[text.length - 1 - endings] === '\n') endings++;
    const afterNote = state.doc.root.children.at(-1)?.type === 'footnote';
    const wanted = text.length === 0 ? 0 : afterNote ? 1 : 2;
    const source = text + '\n'.repeat(Math.max(0, wanted - endings)) + `[^${number}]: `;
    return { source, caret: source.length, anchor: source.length };
}

/** A horizontal rule after the block at the caret. */
export function insertRule(state, selection) {
    const placed = insertAfterBlock(state, order(selection)[1], ['---', ''], { line: 1, column: 0 });
    return { ...placed, anchor: placed.caret };
}

/**
 * Insert > Table of Contents (MaxPad's): `[TOC]` on a line of its own after the block at the caret, the caret after
 * it; `[TOC 2]`, Heading 1 left out, where the document's first heading is its only Heading 1, as a title usually is.
 */
export function insertToc(state, selection) {
    const headings = state.paragraphs.filter((p) => p.kind === 'heading');
    const title = headings[0]?.block.level === 1 && headings.filter((p) => p.block.level === 1).length === 1;
    const marker = title ? '[TOC 2]' : '[TOC]';
    const placed = insertAfterBlock(state, order(selection)[1], [marker, ''], { line: 1, column: 0 });
    return { ...placed, anchor: placed.caret };
}

/** A table of `columns` columns and `rows` empty rows after the block at the caret, the caret in its first cell. */
// About how many characters a table's delimiter row has across it, its cells together, once its columns are resized
// (MaxPad's DelimiterSpan): enough for a column to be made a little wider, and a line that still reads.
const DELIMITER_SPAN = 60;

/**
 * A table's columns made to share its width as `widths` do (MaxPad's TableService.ResizeColumns, its user's of
 * 2026-09-29: the line between two columns dragged in the view). A column is as wide as its cell of the delimiter row
 * is long (the projection's proportions), so each of those cells is written again: its share of about 60 characters
 * across the table, three dashes at least, and then the lengths in lowest terms (`reducedLengths`), its colons and the
 * white space round it as they were. `index` is a paragraph of the table; `selection` is kept on its text. Null for
 * widths that are not one for each column, or where the cells are as they would be written.
 */
export function resizeColumns(state, index, widths, selection) {
    const leaf = state.paragraphs[index]?.cell ? state.paragraphs[index].block : null;
    const delimiter = leaf?.rows?.find((row) => row.delimiter);
    if (!delimiter || delimiter.cells.length !== leaf.columns || widths.length !== leaf.columns ||
        widths.some((width) => !(width > 0))) return null;
    const source = state.source;
    const cells = delimiter.cells.map(({ start, end }) => ({ start, end, text: source.slice(start, end) }));
    const colons = (text) => [text.startsWith(':'), text.length > 1 && text.endsWith(':')];
    const shortest = cells.map(({ text }) => 3 + colons(text).filter(Boolean).length);
    const total = widths.reduce((a, b) => a + b, 0);
    const shares = widths.map((width, c) => Math.max(shortest[c], Math.round(DELIMITER_SPAN * width / total)));
    const lengths = reducedLengths(shares, shortest);
    let written = source, moved = 0;
    const end = cells[cells.length - 1].end;
    for (let c = cells.length - 1; c >= 0; c--) { // (from the last, so that the cells before stay where they are)
        const [left, right] = colons(cells[c].text);
        const cell = (left ? ':' : '') + '-'.repeat(Math.max(1, lengths[c] - left - right)) + (right ? ':' : '');
        written = written.slice(0, cells[c].start) + cell + written.slice(cells[c].end);
        moved += cell.length - cells[c].text.length;
    }
    if (written === source) return null;
    const at = (offset) => (offset >= end ? offset + moved : offset); // (the caret is never in the delimiter row)
    return { source: written, caret: at(selection.caret), anchor: at(selection.anchor) };
}

/**
 * Lengths in lowest terms (MaxPad's ReducedLengths, its user's of 2026-09-30: "the fraction that the numbers of dashes
 * represent should reduce to lowest terms by finding their greatest common divisor, and making sure the minimum number
 * of dashes is 3"): divided by their greatest common divisor, then made as long as the least whole multiple of that
 * which makes each at least its `shortest`. 20 and 40 are 1 and 2, and so 3 and 6.
 */
export function reducedLengths(lengths, shortest) {
    const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
    const divisor = lengths.reduce((a, b) => gcd(a, b), 0);
    if (divisor <= 0) return [...lengths];
    const reduced = lengths.map((length) => length / divisor);
    const times = Math.max(1, ...reduced.map((length, c) => Math.ceil(shortest[c] / length)));
    return reduced.map((length) => length * times);
}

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
    if (link?.type === 'wikilink') {
        // (Obsidian's link, whose address is itself without its text, [[Note#Heading]]: given another, a link of the text
        // it shows, as Markdown has it plainly; given none, that text -- MaxPad's SetLink, its 13c3af3)
        if (address === `[[${link.destination}]]`) return null;
        const text = link.textStart === undefined ? null : state.source.slice(link.textStart, link.textEnd);
        const label = wikiShownText(link.destination, text).replace(/[\\[\]*_`<~]/g, '\\$&');
        const written = address ? writtenLink(label, address, title) : label;
        const labelStart = address ? link.start + 1 : link.start;
        const source = state.replaced(link.start, link.end, written);
        return { source, anchor: labelStart, caret: labelStart + label.length };
    }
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
 * The link the caret, or the whole of a selection, is inside of (MaxPad's LinkAt): an inline or a reference link, an
 * autolink or an Obsidian link -- not a picture -- whose syntax is round [a, b] on both sides. Null when there is none.
 */
export function linkAt(state, a, b = a) {
    const block = state.paragraphAt(a)?.block;
    if (!block) return null;
    let found = null;
    const walk = (nodes) => {
        for (const node of nodes ?? []) {
            if (node.end < a || node.start > b) continue;
            if ((node.type === 'link' || node.type === 'autolink' || node.type === 'wikilink') && node.start < a &&
                b < node.end) found = node;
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
    return insertImages(state, selection, [{ address, text: description }]);
}

/**
 * Pictures, `[{ address, text }]`, at the caret in place of the selection, one after another, as `insertImage` writes
 * each (MaxPad's `PastePicture` and `InsertImage` of pictures pasted or dropped); the caret after them.
 */
export function insertImages(state, selection, pictures) {
    const [a, b] = order(selection);
    const images = pictures.map(({ address, text }) => {
        const shown = String(text ?? '').replace(/[\r\n]+/g, ' ').replace(/[\\[\]]/g, '\\$&');
        return `![${shown}](${writtenDestination(String(address))})`;
    }).join('');
    const source = state.replaced(a, b, images);
    return { source, caret: a + images.length, anchor: a + images.length };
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
