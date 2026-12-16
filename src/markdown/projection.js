// The projection: the Markdown DOM as the paragraphs a VirtualTextView shows, and the map between a position in the view
// and a place in the source. The web counterpart of MaxPad.Projection, by its rules (Documents/maxpad-projection.md):
//
// - A paragraph's text is the source of the lines of its block, with the Markdown syntax in it as hidden runs. A line
//   ending inside a paragraph is one character of the view: a space for a soft break, the control's line break
//   (U+2028) for a hard one. So a position in a paragraph is its start in the source plus the position: the map is
//   offset arithmetic. (A picture is drawn by the run of its "!", never as a character of its own.)
// - Every character of a block's lines that no inline covers is syntax: hashes, delimiters, a link's address, a quote's
//   "> ", an item's marker, indentation. Each stretch of syntax knows whose it is: an inline construct's, a line's, a
//   code fence's or a rule's -- which is what the syntax shown at the caret is worked out from (`runsAt`).
// - The first blank line after a block only separates it from what follows and is in no paragraph; each further blank
//   line is an empty paragraph. Inside a quote or a list the same, the empty paragraph being the container's own.
// - Code is one paragraph per line; a fence's line is hidden until the caret is on either fence of its block.
// - A table is one paragraph per cell, row by row; its pipes and its delimiter row are in no paragraph.

import { isEmphasis } from './inlines.js';
import { htmlImage } from './htmlImage.js';
import { calloutLook, calloutTitle } from './callouts.js';
import { wikiLink, wikiShownText, wikiAddress } from './wikiLinks.js';
import { highlighterFor, tokenClassName } from './highlighting.js';

export const SOFT_BREAK = '\u2028';

const F_BOLD = 1, F_ITALIC = 2, F_UNDERLINE = 4, F_STRIKE = 8, F_SUB = 16, F_SUP = 32, F_CODE = 64, F_HTML = 128,
    F_TASK = 256, F_TASK_DONE = 512, F_HIGHLIGHT = 1024, F_COMMENT = 2048;

/** The bits of a run's `format`: what the text of the run is (a task's box is a run of its own, `task`). */
export const RUN_FORMAT = Object.freeze({
    bold: F_BOLD, italic: F_ITALIC, underline: F_UNDERLINE, strike: F_STRIKE, sub: F_SUB, sup: F_SUP, code: F_CODE,
    html: F_HTML, task: F_TASK, taskDone: F_TASK_DONE, highlight: F_HIGHLIGHT, comment: F_COMMENT,
});
const FORMAT_OF = {
    strong: F_BOLD, em: F_ITALIC, highlight: F_HIGHLIGHT, underline: F_UNDERLINE, strike: F_STRIKE, sub: F_SUB, sup: F_SUP,
};
const STYLE_NAMES = [[F_CODE, 'code'], [F_HIGHLIGHT, 'highlight'], [F_UNDERLINE, 'underline'], [F_STRIKE, 'strike'],
    [F_SUB, 'sub'], [F_SUP, 'sup'], [F_HTML, 'html'], [F_TASK, 'task'], [F_TASK_DONE, 'task-done'],
    [F_COMMENT, 'comment']];

// (a callout's title's marker: room for its kind's icon, which the stylesheet draws over it -- an em space)
const CALLOUT_ICON = String.fromCharCode(0x2003);

const BULLETS = ['\u2022', '\u25E6', '\u25AA'];

/** The paragraph style ID of a paragraph of `kind` in `quotes` quotes and `lists` lists: "p", "h2", "bullet.q1.l2". */
export function styleIdOf(kind, quotes, lists) {
    return kind + (quotes > 0 ? '.q' + quotes : '') + (lists > 0 ? '.l' + lists : '');
}

/**
 * Takes a paragraph style ID apart again: `{ kind, quotes, lists, callout }`. A paragraph in a callout has the callout's
 * kind after them, and whether it begins its box (`^`) and ends it (`_`): "callout.q1.ctip^", "p.q1.ctip_"; `callout`
 * is `{ kind, first, last }` for it, and null for any other.
 */
export function parseStyleId(id) {
    const match = /^([a-z0-9-]+)(?:\.q(\d+))?(?:\.l(\d+))?(?:\.c([a-z]+)(\^?)(_?))?$/.exec(id ?? '');
    if (!match) return { kind: id ?? 'p', quotes: 0, lists: 0, callout: null };
    const callout = match[4] ? { kind: match[4], first: match[5] === '^', last: match[6] === '_' } : null;
    return { kind: match[1], quotes: +(match[2] ?? 0), lists: +(match[3] ?? 0), callout };
}

// The callout a block is in, the innermost: a quote whose first line is a callout's (the parser's `callout`).
function calloutOf(block) {
    for (let up = block; up; up = up.parent) if (up.type === 'blockquote' && up.callout) return up;
    return null;
}

/**
 * Projects a parsed document. `options.caret` (a source offset) is where the caret is: a table cell with nothing but
 * spaces between its text and the caret shows them, so that a space typed at the end of a cell's text can be seen.
 * `options.languages` (a `CodeLanguages`, highlighting.js) are the languages its blocks of code are highlighted in: the
 * built-in ones where there are none.
 */
export function project(doc, options = {}) {
    return new Projector(doc, options).run();
}

/**
 * The projection of a document read again in part (`reparseMarkdown`'s `{ doc, window }`), from the old one's: the
 * paragraphs of the lines read again are projected, those before them kept as they are, those after them kept and moved
 * with the change (their offsets and lines; their runs' places are their paragraph's, and their keys are of what they
 * show, so the view sees them unchanged). A table that the caret was or is at the end of a cell of, outside the lines
 * read again, is projected again too (spaces at the end of a cell show while the caret is after them).
 */
export function reproject(old, doc, window, options = {}) {
    const { from, to, oldTo, delta, lineDelta } = window;
    const projector = new Projector(doc, options);
    projector.tables = old.tableCount ?? 0;
    projector.cover = coverOf(doc);
    const paragraphs = old.paragraphs;
    const firstAt = (line) => {
        let low = 0, high = paragraphs.length;
        while (low < high) {
            const middle = (low + high) >> 1;
            if (paragraphs[middle].firstLine < line) low = middle + 1;
            else high = middle;
        }
        return low;
    };
    // (a blank line the window begins with may go on a run of blank lines before it: which of them is the one that
    // separates blocks is worked out from the run's first, so the run is projected again whole)
    const blankLine = (line) => !projector.cover[line] && !projector.itemStartingOn(line) && projector.isBlank(line);
    let start = from;
    if (blankLine(start)) {
        const quote = projector.quoteOf(start);
        while (start > 0 && blankLine(start - 1) && projector.quoteOf(start - 1) === quote) start--;
    }
    const a = firstAt(start), b = firstAt(oldTo);
    const after = paragraphs.slice(b);
    if (delta || lineDelta) {
        const owners = new Set();
        for (const paragraph of after) {
            paragraph.start += delta;
            paragraph.end += delta;
            paragraph.contentStart += delta;
            paragraph.firstLine += lineDelta;
            paragraph.lastLine += lineDelta;
            if (paragraph.task) paragraph.task.start += delta;
            for (const run of paragraph.runs) {
                const owner = run.owner;
                if (owner && (owner.kind === 'line' || owner.kind === 'rule') && !owners.has(owner)) {
                    owners.add(owner);
                    owner.line += lineDelta;
                }
            }
        }
    }
    projector.runLines(start, to);
    let out = [...paragraphs.slice(0, a), ...projector.out, ...after];
    // (a table outside the lines read again whose projection depends on the caret: the old caret's, or the new one's)
    const tables = new Set();
    if (old.caretTable && !inWindow(old.caretTable, from, to)) tables.add(old.caretTable);
    const caret = options.caret ?? -1;
    if (caret >= 0) {
        const leaf = projector.cover[projector.lineAt(caret)];
        if (leaf?.type === 'table' && !inWindow(leaf, from, to)) tables.add(leaf);
    }
    for (const table of tables) {
        if (!doc.leaves.includes(table)) continue;
        const first = out.findIndex((paragraph) => paragraph.block === table);
        if (first < 0) continue;
        let last = first;
        while (last + 1 < out.length && out[last + 1].block === table) last++;
        const mark = projector.out.length;
        projector.table(table);
        out = [...out.slice(0, first), ...projector.out.slice(mark), ...out.slice(last + 1)];
    }
    projector.out = out; // (its caretTable: the table projected here, if any, that the caret is at the end of a cell of)
    return projector.finish();
}

const inWindow = (block, from, to) => block.firstLine >= from && block.lastLine < to;

// The leaf each line is in (null for a line in none).
function coverOf(doc) {
    const cover = new Array(doc.lines.length).fill(null);
    for (const leaf of doc.leaves) {
        for (let line = leaf.firstLine; line <= leaf.lastLine; line++) cover[line] ??= leaf;
    }
    return cover;
}

class Projector {
    constructor(doc, options) {
        this.doc = doc;
        this.source = doc.source;
        this.lines = doc.lines;
        this.caret = options.caret ?? -1;
        this.languages = options.languages ?? null;
        this.out = [];
        this.lineOwners = [];
        this.tables = 0;
    }

    lineOwner(line) {
        return this.lineOwners[line] ??= { kind: 'line', line };
    }

    run() {
        this.cover = coverOf(this.doc);
        this.runLines(0, this.lines.length);
        if (this.out.length === 0) this.blank(0, null);
        return this.finish();
    }

    finish() {
        const projection = new Projection(this.doc, this.out);
        projection.tableCount = this.tables;
        projection.caretTable = this.caretTable ?? null;
        projection.cover = this.cover;
        return projection;
    }

    // The paragraphs of lines [from, to): every leaf that begins on them, and every line in no leaf. (`to` is the end
    // of the document, or a line a block begins on, so that a run of blank lines never goes past it.)
    runLines(from, to) {
        const { lines, cover } = this;
        let i = from;
        while (i < to) {
            const leaf = cover[i];
            if (leaf && leaf.firstLine === i) {
                this.projectLeaf(leaf);
                i = leaf.lastLine + 1;
                continue;
            }
            if (leaf) {
                i++; // (a line of a leaf that began on a line already projected: never, but never stuck either)
                continue;
            }
            const item = this.itemStartingOn(i);
            if (item) {
                this.emptyItem(i, item);
                i++;
                continue;
            }
            if (!this.isBlank(i)) {
                this.other(i);
                i++;
                continue;
            }
            const quote = this.quoteOf(i);
            let end = i;
            while (end + 1 < lines.length && !cover[end + 1] && !this.itemStartingOn(end + 1) && this.isBlank(end + 1) &&
                this.quoteOf(end + 1) === quote) end++;
            const separated = quote ? i > quote.firstLine : i > 0;
            for (let line = separated ? i + 1 : i; line <= end; line++) this.blank(line, quote);
            i = end + 1;
        }
    }

    // ---- What a line is ------------------------------------------------------------------------------------------

    marksOf(line) {
        return this.doc.lineMarks[line] ?? [];
    }

    // Where the containers' marks of a line end (its content starts).
    prefixEnd(line) {
        const marks = this.marksOf(line);
        return marks.length ? marks[marks.length - 1].end : this.lines[line].start;
    }

    isBlank(line) {
        const text = this.source.slice(this.prefixEnd(line), this.lines[line].end);
        return !/\S/.test(text);
    }

    itemStartingOn(line) {
        const marks = this.marksOf(line);
        for (let m = marks.length - 1; m >= 0; m--) if (marks[m].kind === 'item') return marks[m].block;
        return null;
    }

    quoteOf(line) {
        const marks = this.marksOf(line);
        for (let m = marks.length - 1; m >= 0; m--) if (marks[m].kind === 'quote') return marks[m].block;
        return null;
    }

    // How many quotes and lists a block is in, and the kind its paragraphs take from the innermost item. A quote is in
    // itself, for its own lines; an item is in its list, which the way up from it counts already (counted again, an
    // empty item was drawn a level deeper than the items beside it, until something was typed in it).
    placeOf(block) {
        let quotes = 0, lists = 0, item = null, note = null;
        for (let up = block.parent; up; up = up.parent) {
            if (up.type === 'blockquote') quotes++;
            else if (up.type === 'list') lists++;
            else if (up.type === 'item' && !item) item = up;
            else if (up.type === 'footnote') note = up;
        }
        if (block.type === 'blockquote') quotes++;
        if (block.type === 'item') item = block;
        return { quotes, lists, item, note };
    }

    // The text of a footnote's note, as its reference's tooltip says it: its paragraphs' plain text, a line each.
    noteText(label) {
        this.noteTexts ??= new Map();
        if (!this.noteTexts.has(label)) {
            const note = this.doc.footnotes?.get(label);
            const leaves = [];
            const collect = (block) => (block.children.length ? block.children.forEach(collect) : leaves.push(block));
            if (note) note.children.forEach(collect);
            this.noteTexts.set(label, leaves.map((leaf) => plainText(leaf.inlines ?? [], this.source)).join('\n'));
        }
        return this.noteTexts.get(label);
    }

    itemKind(item) {
        if (item.task) return 'check';
        return item.parent.ordered ? 'list' : 'bullet';
    }

    // ---- Paragraphs ----------------------------------------------------------------------------------------------

    // A paragraph projected; in a callout, its style ID says so, and whether it begins or ends the callout's box (MaxPad's
    // `StyleIds.CalloutPlace`): the box is drawn round the paragraphs from the one on its first line to the one on its last.
    add(paragraph) {
        const callout = calloutOf(paragraph.block);
        if (callout) {
            paragraph.styleId += '.c' + calloutLook(callout.callout.kind).name +
                (paragraph.firstLine <= callout.firstLine ? '^' : '') + (paragraph.lastLine >= callout.lastLine ? '_' : '');
            // (a foldable callout's title heads its other paragraphs, those of the callouts in it too)
            for (let up = callout; up; up = calloutOf(up.parent)) {
                const title = this.calloutTitles?.get(up);
                if (title && title !== paragraph) title.foldsNext++;
            }
        }
        // (a list item with something under it folds, its first paragraph heading the rest of it down to its last
        // paragraph, the empty lines after that left out -- MaxPad's `FoldItem`, its 2002e12; its mark shows while it is
        // folded or pointed at)
        const index = this.out.length;
        for (let up = paragraph.block; up; up = up.parent) {
            if (up.type !== 'item') continue;
            const head = this.itemHeads?.get(up);
            if (head && head.paragraph !== paragraph) head.paragraph.foldsNext = index - head.index;
        }
        if (paragraph.itemLine && paragraph.kind === 'paragraph' || paragraph.itemLine && paragraph.kind === 'heading') {
            (this.itemHeads ??= new Map()).set(paragraph.itemLine, { paragraph, index });
            paragraph.foldMark = 'hover';
        }
        this.out.push(paragraph);
        return paragraph;
    }

    // A paragraph over [start, end) of the source: every character syntax of its line to begin with.
    builder(start, end) {
        const builder = new Builder(this, start, end);
        for (let line = this.lineAt(start); line < this.lines.length && this.lines[line].start <= end; line++) {
            const from = Math.max(start, this.lines[line].start), to = Math.min(end, this.lines[line].end + 1);
            builder.syntax(from, to, this.lineOwner(line));
        }
        for (let at = start; at < end; at++) if (this.source[at] === '\n') builder.display[at - start] = SOFT_BREAK;
        // (what each line after the first starts with -- its containers' marks, and the white space after them, which is
        // no part of the paragraph's text -- stays the line's syntax whatever goes over it: a code span or an HTML tag
        // that runs over a line ending showed a quote's marker as its own text)
        for (let line = this.lineAt(start) + 1; line < this.lines.length && this.lines[line].start < end; line++) {
            let content = Math.min(end, this.prefixEnd(line));
            while (content < end && (this.source[content] === ' ' || this.source[content] === '\t')) content++;
            builder.keep(this.lines[line].start, content);
            if (content > this.lines[line].start) (builder.leads ??= []).push([this.lines[line].start - start, content - start]);
        }
        // (what the containers put at the start of each line -- a quote's marker, a list item's indentation --, which in
        // a list item hangs left of the text while it is shown: viewRunsOf)
        for (let line = this.lineAt(start); line < this.lines.length && this.lines[line].start < end; line++) {
            const from = this.lines[line].start, to = Math.min(end, this.prefixEnd(line));
            if (from >= start && to > from) (builder.prefixes ??= []).push([from - start, to - start]);
        }
        return builder;
    }

    lineAt(offset) {
        let low = 0, high = this.lines.length - 1;
        while (low < high) {
            const middle = (low + high + 1) >> 1;
            if (this.lines[middle].start <= offset) low = middle;
            else high = middle - 1;
        }
        return low;
    }

    projectLeaf(leaf) {
        switch (leaf.type) {
            case 'paragraph': return this.textBlock(leaf, 'p');
            case 'heading': return this.textBlock(leaf, 'h' + leaf.level);
            case 'thematic_break': return this.rule(leaf);
            case 'callout_title': return this.calloutTitle(leaf);
            case 'comment_block': return this.commentBlock(leaf, '%%', '%%');
            case 'code_block': return leaf.fenced ? this.fencedCode(leaf) : this.indentedCode(leaf);
            case 'html_block': return this.htmlBlock(leaf);
            case 'definitions': return this.verbatim(leaf, 'definition');
            case 'table': return this.table(leaf);
            case 'front_matter': return this.frontMatter(leaf);
            default: return this.verbatim(leaf, 'other');
        }
    }

    textBlock(leaf, kind) {
        const { quotes, lists, item, note } = this.placeOf(leaf);
        const first = leaf.firstLine, last = leaf.lastLine;
        const start = this.lines[first].start, end = this.lines[last].end;
        const builder = this.builder(start, end);
        builder.inlines(leaf.inlines ?? []);
        let contentStart = kind === 'p' ? leaf.lines[0].contentStart : leaf.contentStart ?? leaf.lines[0].contentStart;
        let listMarker = null;
        let styleKind = kind;
        if (item) {
            if (kind === 'p') styleKind = this.itemKind(item);
            if (item.firstLine === first && kind === 'p' && leaf === firstLeafOf(item)) {
                const task = this.taskBox(leaf, builder);
                if (task) {
                    item.task = true;
                    styleKind = 'check';
                    contentStart = task;
                } else {
                    listMarker = this.markerOf(item, lists);
                }
            }
        }
        if (kind === 'p' && !item && isImageOnly(leaf.inlines ?? [], this.source)) styleKind = 'image';
        // (a table of contents, MaxPad's: `[TOC]` -- or `[TOC 2]`, `[TOC 2-4]`, the levels listed -- a paragraph of its
        // own at the top level, its text syntax of the line, shown with the caret on it; the list of the headings is
        // the controller's to draw, which knows them all: `toc` says which levels)
        const toc = kind === 'p' && !item && !note && !quotes.length && !lists.length && first === last
            ? /^\[TOC(?: ([1-6])(?:-([1-6]))?)?\]$/.exec(this.source.slice(start, end)) : null;
        if (toc) builder.syntax(start, end, this.lineOwner(first));
        // (an Obsidian note embedded, MaxPad's: `![[Notes]]`, `![[Notes#Plan]]`, `![[Notes#^summary]]` alone on its line,
        // at the top level, in MaxPad's flavor, of another note -- a picture is the parser's -- its line syntax, shown
        // with the caret on it; the note's text is the controller's to draw, which a page gives it: `embed`, the address)
        const embedded = !toc && kind === 'p' && !item && !note && !quotes.length && !lists.length && first === last &&
            (this.doc.flavor ?? 'maxmark') === 'maxmark' && !(leaf.inlines ?? []).some((node) => node.type === 'image')
            ? /^!\[\[([^\]|\n]+?)(?:\|[^\]\n]*)?\]\]$/.exec(this.source.slice(start, end)) : null;
        const embed = embedded ? wikiAddress(embedded[1]) : null;
        if (embed?.note) builder.syntax(start, end, this.lineOwner(first));
        // (a footnote's note: its paragraphs as a list item's text, its first after its number, as its marker -- none
        // where no reference cites it; its "[^label]: " syntax of the line -- MaxPad's `ProjectFootnote`, its d18836f)
        if (note && !item && styleKind === 'p') {
            styleKind = 'footnote';
            if (note.firstLine === first && leaf === firstLeafOf(note) && note.number) listMarker = String(note.number);
        }
        const paragraph = builder.finish({
            kind: kind === 'p' ? 'paragraph' : 'heading', styleId: styleIdOf(styleKind, quotes, lists), block: leaf,
            firstLine: first, lastLine: last, listMarker, contentStart,
            itemLine: item && item.firstLine === first ? item : null,
        });
        // (content that is nothing but syntax keeps its line: an empty heading. A picture alone has its line, the
        // picture's, and its syntax is hidden: kept at its size, a long address made the paragraph as tall as it would be
        // wrapped -- found with WebMark's tour, 2026-12-06)
        if (!paragraph.runs.some((run) => run.owner === null || run.image)) paragraph.keepsLine = true;
        if (toc) {
            paragraph.toc = { from: Number(toc[1] ?? 1), to: Number(toc[2] ?? (toc[1] ? 6 : 6)) };
            paragraph.keepsLine = false;
        }
        if (embed?.note) {
            paragraph.embed = { ...embed, address: embedded[1].trim() };
            paragraph.keepsLine = false;
        }
        return this.add(paragraph);
    }

    // A callout's first line (MaxPad's, its 3ac9bc3): its title, after the kind's icon (the paragraph's marker, which the
    // stylesheet draws as the kind's icon); the marker "[!tip]" syntax of the line, as a quote's "> " is, shown with it
    // while the caret is on the line. With no title, the kind's name is its title, a capital and then small letters as
    // Obsidian writes it ("[!NOTE]" is "Note"), each letter the source's own.
    calloutTitle(leaf) {
        const { quotes, lists } = this.placeOf(leaf);
        const line = leaf.firstLine;
        const start = this.lines[line].start, end = this.lines[line].end;
        const builder = this.builder(start, end);
        builder.inlines(leaf.inlines ?? []);
        if (leaf.contentStart >= leaf.contentEnd) {
            const title = calloutTitle(leaf.kind);
            builder.shown(leaf.kindStart, leaf.kindEnd, 0, null);
            for (let at = leaf.kindStart; at < leaf.kindEnd; at++) builder.display[at - start] = title[at - leaf.kindStart];
        }
        const paragraph = builder.finish({
            kind: 'paragraph', styleId: styleIdOf('callout', quotes, lists), block: leaf, firstLine: line, lastLine: line,
            contentStart: leaf.contentStart < leaf.contentEnd ? leaf.contentStart : leaf.kindStart, listMarker: CALLOUT_ICON,
        });
        // (one written "-" or "+" folds: its title heads its other paragraphs, which `add` counts, and one written "-"
        // shows folded -- MaxPad's 68e57a0)
        if (leaf.fold) {
            Object.assign(paragraph, { foldsNext: 0, startsCollapsed: leaf.fold === '-' });
            (this.calloutTitles ??= new Map()).set(leaf.parent, paragraph);
        }
        return this.add(paragraph);
    }

    // A task's box ("[ ]" or "[x]" and a space) at the start of an item's first paragraph: drawn as a box; returns where
    // the task's text starts, or 0 when there is none.
    taskBox(leaf, builder) {
        if (this.doc.flavor === 'commonmark') return 0; // (CommonMark has no task lists: "[ ]" is text)
        const at = leaf.lines[0].contentStart;
        const match = /^\[([ xX])\](?=[ \t]|$)/.exec(this.source.slice(at, at + 4));
        if (!match) return 0;
        builder.shown(at, at + 3, match[1] === ' ' ? F_TASK : F_TASK | F_TASK_DONE, null);
        builder.task = { start: at, checked: match[1] !== ' ' };
        let end = at + 3;
        while (this.source[end] === ' ' || this.source[end] === '\t') end++;
        return end;
    }

    markerOf(item, depth) {
        if (item.parent.ordered) {
            const number = (item.parent.start ?? 1) + item.parent.children.indexOf(item);
            return number + (item.delimiter ?? '.');
        }
        return BULLETS[(Math.max(1, depth) - 1) % BULLETS.length];
    }

    rule(leaf) {
        const { quotes, lists } = this.placeOf(leaf);
        const line = leaf.firstLine;
        const builder = this.builder(this.lines[line].start, this.lines[line].end);
        builder.syntax(this.lines[line].start, this.lines[line].end, { kind: 'rule', line });
        return this.add(builder.finish({
            kind: 'rule', styleId: styleIdOf('hr', quotes, lists), block: leaf, firstLine: line, lastLine: line,
        }));
    }

    fencedCode(leaf) {
        const { quotes, lists } = this.placeOf(leaf);
        const fence = { kind: 'fence', block: leaf };
        const fenceLine = (line, kind, style) => {
            const builder = this.builder(this.lines[line].start, this.lines[line].end);
            builder.syntax(this.lines[line].start, this.lines[line].end, fence);
            this.add(builder.finish({
                kind, styleId: styleIdOf(style, quotes, lists), block: leaf, firstLine: line, lastLine: line,
            }));
        };
        fenceLine(leaf.openLine, 'fence', 'code-fence');
        // (its code in the colors of the language its info string names, a line at a time, a span such as a block
        // comment carried from line to line: MaxPad's AddCodeLine, its CodeHighlighter)
        const highlighter = highlighterFor(leaf.info, this.languages), state = { open: -1 };
        for (const entry of leaf.lines) this.codeLine(leaf, entry, 'code', quotes, lists, highlighter, state);
        if (leaf.closeLine !== undefined) fenceLine(leaf.closeLine, 'fence-close', 'code-fence-close');
    }

    indentedCode(leaf) {
        const { quotes, lists } = this.placeOf(leaf);
        for (const entry of leaf.lines) this.codeLine(leaf, entry, 'code-indented', quotes, lists);
    }

    codeLine(leaf, entry, style, quotes, lists, highlighter = null, state = null) {
        const { start, end } = this.lines[entry.line];
        const builder = this.builder(start, end);
        const content = Math.min(entry.contentStart, end);
        builder.shown(content, end, 0, null);
        if (highlighter) {
            for (const token of highlighter.line(this.source.slice(content, end), state)) {
                builder.token(content + token.start, content + token.start + token.length, tokenClassName(token.token));
            }
        }
        this.add(builder.finish({
            kind: 'code', styleId: styleIdOf(style, quotes, lists), block: leaf, firstLine: entry.line,
            lastLine: entry.line, contentStart: Math.min(entry.contentStart, end),
        }));
    }

    // HTML, definitions and whatever else: each line as written (what the containers put in front of it hidden).
    // An HTML block of one img element and nothing else, on one line, is a picture paragraph, as `![]()` alone is: the
    // line's source all syntax, and the picture at its size (MaxPad's `ProjectHtmlPicture`, its user's "A Picture's Own
    // Size", (b)). Any other is shown as it is written.
    htmlBlock(leaf) {
        if (leaf.htmlType === 2) return this.commentBlock(leaf, '<!--', '-->'); // (an HTML comment: a comment)
        const { start, end } = this.lines[leaf.firstLine];
        const content = Math.min(this.prefixEnd(leaf.firstLine), end);
        const picture = leaf.firstLine === leaf.lastLine ? htmlImage(this.source.slice(content, end)) : null;
        if (!picture) return this.verbatim(leaf, 'html');
        const { quotes, lists } = this.placeOf(leaf);
        const builder = this.builder(start, end);
        const owner = { kind: 'html-picture', start: content, end };
        builder.syntax(content, end, owner);
        builder.picture(content, picture, null);
        this.add(builder.finish({
            kind: 'paragraph', styleId: styleIdOf('image', quotes, lists), block: leaf, firstLine: leaf.firstLine,
            lastLine: leaf.firstLine, contentStart: content,
        }));
    }

    // A block of comment (MaxPad's, its 2016c20): Obsidian's "%%" lines, or an HTML comment: each line a paragraph of
    // style `comment`, its text shown as written, the delimiter it opens with and the one it closes with syntax of their
    // lines, shown with the caret on them.
    commentBlock(leaf, open, close) {
        const { quotes, lists } = this.placeOf(leaf);
        const firstStart = Math.min(this.prefixEnd(leaf.firstLine), this.lines[leaf.firstLine].end);
        const opening = this.source.indexOf(open, firstStart);
        const lastLine = this.lines[leaf.lastLine];
        const closing = this.source.lastIndexOf(close, lastLine.end);
        for (let line = leaf.firstLine; line <= leaf.lastLine; line++) {
            const { start, end } = this.lines[line];
            const builder = this.builder(start, end);
            const content = Math.min(this.prefixEnd(line), end);
            builder.shown(content, end, 0, null);
            const owner = this.lineOwner(line);
            if (line === leaf.firstLine && opening >= content && opening < end) {
                builder.syntax(opening, opening + open.length, owner);
            }
            if (line === leaf.lastLine && closing >= content && closing + close.length <= end &&
                (line !== leaf.firstLine || closing >= opening + open.length)) {
                builder.syntax(closing, closing + close.length, owner);
            }
            this.add(builder.finish({
                kind: 'comment', styleId: styleIdOf('comment', quotes, lists), block: leaf, firstLine: line, lastLine: line,
                contentStart: content,
            }));
        }
    }

    verbatim(leaf, kind) {
        const { quotes, lists } = this.placeOf(leaf);
        for (let line = leaf.firstLine; line <= leaf.lastLine; line++) {
            const { start, end } = this.lines[line];
            const builder = this.builder(start, end);
            const content = Math.min(this.prefixEnd(line), end);
            builder.shown(content, end, 0, null);
            this.add(builder.finish({
                kind, styleId: styleIdOf(kind, quotes, lists), block: leaf, firstLine: line, lastLine: line,
                contentStart: content,
            }));
        }
    }

    frontMatter(leaf) {
        const fence = { kind: 'fence', block: leaf };
        for (let line = leaf.firstLine; line <= leaf.lastLine; line++) {
            const { start, end } = this.lines[line];
            const builder = this.builder(start, end);
            const isFence = line === leaf.firstLine || line === leaf.lastLine;
            if (isFence) builder.syntax(start, end, fence);
            else builder.shown(start, end, 0, null);
            this.add(builder.finish({
                kind: isFence ? (line === leaf.firstLine ? 'fence' : 'fence-close') : 'code',
                styleId: isFence ? 'front-matter-fence' : 'front-matter', block: leaf, firstLine: line, lastLine: line,
                contentStart: start,
            }));
        }
    }

    table(leaf) {
        const { quotes, lists } = this.placeOf(leaf);
        const table = {
            id: ++this.tables, columns: leaf.columns, alignments: leaf.alignments, block: leaf,
            proportions: columnProportions(leaf),
        };
        let rowIndex = 0;
        for (const row of leaf.rows) {
            if (row.delimiter) continue;
            const lineEnd = this.lines[row.line].end;
            for (let column = 0; column < leaf.columns; column++) {
                const cell = row.cells[column];
                let start, end;
                if (cell) {
                    start = cell.start;
                    end = cell.end;
                    if (start === end && cell.left < cell.right) start = end = cell.left + 1; // (after a space of padding)
                    if (this.caret > end && this.caret <= cell.right && !/\S/.test(this.source.slice(end, this.caret))) {
                        end = this.caret; // (spaces typed at the end of the cell's text, shown while the caret is after them)
                        this.caretTable = leaf; // (a projection of this table holds only while the caret is there)
                    }
                } else {
                    start = end = lineEnd; // (a cell the row does not have: empty, at the row's end)
                }
                const builder = this.builder(start, end);
                builder.inlines(cell?.inlines ?? []);
                if (end > (cell?.end ?? end)) builder.shown(cell.end, end, 0, null);
                const header = rowIndex === 0;
                this.add(builder.finish({
                    kind: 'cell', styleId: styleIdOf(header ? 'table-header' : 'table-cell', quotes, lists), block: leaf,
                    firstLine: row.line, lastLine: row.line, contentStart: start,
                    cell: { table, row: rowIndex, column, align: leaf.alignments[column] ?? null, header, missing: !cell },
                }));
            }
            rowIndex++;
        }
    }

    emptyItem(line, item) {
        const { quotes, lists } = this.placeOf(item);
        const { start, end } = this.lines[line];
        const builder = this.builder(start, end);
        const paragraph = builder.finish({
            kind: 'paragraph', styleId: styleIdOf(this.itemKind(item), quotes, lists), block: item, firstLine: line,
            lastLine: line, listMarker: this.markerOf(item, lists), contentStart: end, itemLine: item, emptyItem: true,
        });
        paragraph.keepsLine = true;
        this.add(paragraph);
    }

    other(line) {
        const { start, end } = this.lines[line];
        const builder = this.builder(start, end);
        builder.shown(this.prefixEnd(line), end, 0, null);
        this.add(builder.finish({ kind: 'other', styleId: 'other', block: null, firstLine: line, lastLine: line }));
    }

    // An empty paragraph: a blank line more than the one that separates blocks. Its white space is its text; what a
    // quote puts in front of it is syntax, concealed, so that the line keeps its height.
    blank(line, quote) {
        const { start, end } = this.lines[line];
        const builder = this.builder(start, end);
        const content = Math.min(this.prefixEnd(line), end);
        builder.shown(content, end, 0, null);
        let styleId = 'blank';
        if (quote) {
            const { quotes, lists, item } = this.placeOf(quote);
            styleId = styleIdOf(item ? this.itemKind(item) : 'p', quotes, lists);
        } else {
            const list = this.listAround(line);
            if (list) {
                const { quotes, lists } = this.placeOf(list);
                styleId = styleIdOf(list.ordered ? 'list' : 'bullet', quotes, lists + 1);
            }
        }
        const paragraph = builder.finish({
            kind: 'blank', styleId, block: quote, firstLine: line, lastLine: line, contentStart: content,
        });
        paragraph.keepsLine = true;
        this.add(paragraph);
    }

    // The list a blank line is a paragraph of, if any: one between two blocks of an item of it, or between two of its
    // items when the line's white space reaches the text of the outermost item it is in. An empty line between two
    // items that does not reach it is no paragraph of the list: text typed on it ends every list, so it is an empty
    // paragraph of the top level, as the one after a list is. (MaxPad's `ProjectBlankLinesIn`, its "BUG: List
    // Persists" of 2026-10-28: Enter on an empty item in the middle of a list left a paragraph drawn as the list's,
    // further in, which went to the margin when something was typed in it.)
    listAround(line) {
        let before = line - 1, after = line + 1;
        while (before >= 0 && !this.cover[before] && !this.itemStartingOn(before)) before--;
        while (after < this.lines.length && !this.cover[after] && !this.itemStartingOn(after)) after++;
        if (before < 0 || after >= this.lines.length) return null;
        const blockOn = (at) => this.cover[at] ?? this.itemStartingOn(at);
        const listsOf = (at) => {
            const lists = [];
            for (let block = blockOn(at); block; block = block.parent) if (block.type === 'list') lists.push(block);
            return lists;
        };
        const above = listsOf(before), below = new Set(listsOf(after));
        const list = above.find((each) => below.has(each)) ?? null;
        if (!list) return null;
        const itemOn = (at) => {
            let block = blockOn(at);
            while (block && block.parent !== list) block = block.parent;
            return block;
        };
        if (itemOn(before) === itemOn(after)) return list;
        // (the outermost item the line before is in; one that a quote is round is left the list's, as MaxPad's)
        let outermost = null, quoted = false;
        for (let block = blockOn(before); block; block = block.parent) {
            if (block.type === 'item') {
                outermost = block;
                quoted = false;
            } else if (block.type === 'blockquote') {
                quoted = true;
            }
        }
        if (!outermost || quoted) return list;
        let columns = 0;
        for (const ch of this.source.slice(this.lines[line].start, this.lines[line].end)) {
            columns += ch === '\t' ? 4 - (columns % 4) : 1;
        }
        return columns >= outermost.markerOffset + outermost.padding ? list : null;
    }
}

function firstLeafOf(block) {
    let child = block.children[0];
    while (child && child.children.length) child = child.children[0];
    return child ?? null;
}

/**
 * The plain text of inlines, as CommonMark reads a picture's description for its `alt`: the text without its syntax --
 * an escape's character, a code span's or an autolink's content, the text of emphasis, of a link and of a picture in
 * it -- and a line break a space.
 */
export function plainText(nodes, source) {
    let text = '';
    for (const node of nodes) {
        switch (node.type) {
            case 'text':
            case 'html':
                text += source.slice(node.start, node.end);
                break;
            case 'escape':
                text += source.slice(node.end - 1, node.end);
                break;
            case 'code':
            case 'autolink':
                text += source.slice(node.contentStart, node.contentEnd);
                break;
            case 'softbreak':
            case 'hardbreak':
                text += ' ';
                break;
            case 'wikilink':
                text += wikiShownText(node.destination,
                    node.textStart === undefined ? null : source.slice(node.textStart, node.textEnd));
                break;
            default:
                if (node.children) text += plainText(node.children, source);
        }
    }
    return text;
}

// A paragraph of one picture and nothing else (a link around it, and white space, allowed); an img element alone is one.
function isImageOnly(inlines, source) {
    const meaningful = inlines.filter((node) => !(node.type === 'text' && node.start === node.end));
    if (meaningful.length !== 1) return false;
    const [node] = meaningful;
    if (node.type === 'image') return true;
    if (node.type === 'html') return !!htmlImage(source.slice(node.start, node.end));
    return node.type === 'link' && node.children.length === 1 && node.children[0].type === 'image';
}

// What a paragraph is made of, character by character, before it is made runs: who owns each character of syntax
// (null for text), its formats, its link.
class Builder {
    constructor(projector, start, end) {
        this.projector = projector;
        this.source = projector.source;
        this.start = start;
        this.end = end;
        const length = end - start;
        this.owner = new Array(length).fill(null);
        this.format = new Uint16Array(length);
        this.link = new Array(length).fill(null);
        this.display = new Array(length).fill(null);
        this.images = new Map(); // (the index of an image's "!", and the image, drawn after it)
        this.notes = new Map(); // (the index of a footnote reference's "]", and its note's number, drawn after it)
        this.befores = new Map(); // (the index of a character, and text with no source drawn before it)
        this.task = null;
    }

    // [from, to) a token of highlighted code (`keyword`, `string`...): a run of its own, its style `token-` and its name.
    token(from, to, name) {
        this.tokens ??= new Array(this.end - this.start).fill(null);
        for (let at = Math.max(from, this.start); at < Math.min(to, this.end); at++) this.tokens[at - this.start] = name;
    }

    // [from, to) stays what it is now, whatever is said of it later: what a line starts with, its line's syntax.
    keep(from, to) {
        this.kept ??= new Uint8Array(this.end - this.start);
        this.kept.fill(1, Math.max(0, from - this.start), Math.max(0, Math.min(to, this.end) - this.start));
    }

    syntax(from, to, owner) {
        for (let at = Math.max(from, this.start); at < Math.min(to, this.end); at++) {
            if (!this.kept?.[at - this.start]) this.owner[at - this.start] = owner;
        }
    }

    // A picture, drawn after the character of syntax at `at` (a Markdown picture's "!", an img element's "<"), where it is
    // in the paragraph: `{ src, alt, title, width, height }`, its size in pixels where the element gives one.
    picture(at, picture, link) {
        if (at < this.start || at >= this.end) return;
        const { src, alt = null, title = null, width = null, height = null } = picture;
        this.images.set(at - this.start, { src, alt: alt ?? '', title, width, height, link });
    }

    shown(from, to, format, link) {
        for (let at = Math.max(from, this.start); at < Math.min(to, this.end); at++) {
            const k = at - this.start;
            if (this.kept?.[k]) continue;
            this.owner[k] = null;
            this.format[k] |= format;
            if (link) this.link[k] = link;
        }
    }

    inlines(nodes, format = 0, link = null) {
        for (const node of nodes) this.inline(node, format, link);
    }

    inline(node, format, link) {
        switch (node.type) {
            case 'text':
                this.shown(node.start, node.end, format, link);
                break;
            case 'code':
                this.syntax(node.start, node.contentStart, node);
                this.shown(node.contentStart, node.contentEnd, format | F_CODE, link);
                this.syntax(node.contentEnd, node.end, node);
                // (a line ending inside code is a space, as CommonMark reads it)
                for (let at = Math.max(node.contentStart, this.start); at < Math.min(node.contentEnd, this.end); at++) {
                    if (this.source[at] === '\n') this.display[at - this.start] = ' ';
                }
                break;
            case 'escape':
                this.syntax(node.start, node.start + 1, node);
                this.shown(node.start + 1, node.end, format, link);
                break;
            case 'comment':
                // (a comment, Obsidian's "%%...%%": its delimiters syntax, its text in the quieter look -- MaxPad's 2016c20)
                this.syntax(node.start, node.contentStart, node);
                this.shown(node.contentStart, node.contentEnd, format | F_COMMENT, link);
                this.syntax(node.contentEnd, node.end, node);
                break;
            case 'html': {
                // (an HTML comment, "<!-- -->", is a comment as Obsidian's is)
                if (this.source.startsWith('<!--', node.start) && this.source.startsWith('-->', node.end - 3) &&
                    node.end - node.start >= 7) {
                    this.syntax(node.start, node.start + 4, node);
                    this.shown(node.start + 4, node.end - 3, format | F_COMMENT, link);
                    this.syntax(node.end - 3, node.end, node);
                    break;
                }
                // (an img element alone is a picture at its size: MaxPad's, its user's "A Picture's Own Size", (b))
                const picture = htmlImage(this.source.slice(node.start, node.end));
                if (picture) {
                    this.syntax(node.start, node.end, node);
                    this.picture(node.start, picture, link);
                } else {
                    this.shown(node.start, node.end, format | F_HTML, link);
                }
                break;
            }
            case 'autolink': {
                const target = { target: node.destination, title: null };
                this.syntax(node.start, node.contentStart, node);
                this.shown(node.contentStart, node.contentEnd, format, target);
                this.syntax(node.contentEnd, node.end, node);
                break;
            }
            case 'softbreak':
                this.shown(node.start, node.end, format, link);
                this.display[node.start - this.start] = ' ';
                break;
            case 'hardbreak':
                this.syntax(node.start, node.end - 1, node);
                this.shown(node.end - 1, node.end, format, link);
                this.display[node.end - 1 - this.start] = SOFT_BREAK;
                break;
            case 'link': {
                const target = { target: node.destination ?? '', title: node.title ?? null };
                this.syntax(node.start, node.textStart, node);
                this.inlines(node.children ?? [], format, target);
                this.syntax(node.textEnd, node.end, node);
                break;
            }
            case 'footnote_ref':
                // (a reference to a note: its syntax, and then its note's number, raised, which says the note's text
                // when the pointer rests on it -- MaxPad's `ProjectFootnoteReference`)
                this.syntax(node.start, node.end, node);
                if (node.end - 1 >= this.start && node.end - 1 < this.end) {
                    this.notes.set(node.end - 1 - this.start,
                        { label: node.label, number: node.number, text: this.projector.noteText(node.label) });
                }
                break;
            case 'wikilink':
                this.wikiLink(node, format);
                break;
            case 'image':
                this.syntax(node.start, node.end, node);
                this.picture(node.start, {
                    src: node.destination ?? '', alt: plainText(node.children ?? [], this.source), title: node.title ?? null,
                    width: node.width ?? null, height: node.height ?? null, // (an Obsidian picture's size)
                }, link);
                break;
            default:
                if (isEmphasis(node.type)) {
                    this.syntax(node.start, node.start + node.delimiter, node);
                    this.inlines(node.children ?? [], format | FORMAT_OF[node.type], link);
                    this.syntax(node.end - node.delimiter, node.end, node);
                }
        }
    }

    // Obsidian's link (MaxPad's ProjectWikiLink, its 13c3af3): a link to its note's file (`wikiLink`), which shows the text
    // it gives after "|", else its note's name and each heading after it, as Obsidian shows them ("Note > Heading"), the
    // " > " the view's own, with no source, before the "#" (where the name ends). Its brackets, its "#"s and what it does
    // not show are syntax, shown while the caret is in it.
    wikiLink(node, format) {
        const link = wikiLink(node.destination);
        this.syntax(node.start, node.end, node);
        if (node.textStart !== undefined) {
            this.shown(node.textStart, node.textEnd, format, link);
            return;
        }
        const source = this.source, end = node.contentEnd;
        const blank = (from, to) => source.slice(from, to).trim() === '';
        let part = node.contentStart, anyShown = false;
        for (let at = part; at <= end; at++) {
            if (at < end && source[at] !== '#') continue;
            this.shown(part, at, format, link);
            anyShown ||= !blank(part, at);
            if (at === end) break;
            let next = at + 1;
            while (next < end && source[next] !== '#') next++;
            if (anyShown && !blank(at + 1, next) && at >= this.start && at < this.end) {
                this.befores.set(at - this.start, { text: ' > ', format, link });
            }
            part = at + 1;
        }
    }

    finish(properties) {
        const runs = [];
        const length = this.end - this.start;
        let k = 0;
        while (k < length) {
            const owner = this.owner[k], format = this.format[k], link = this.link[k];
            const token = this.tokens?.[k] ?? null;
            let j = k + 1;
            if (!this.images.has(k) && !this.notes.has(k)) { // (an image's "!" is a run of its own, drawn after it)
                while (j < length && !this.images.has(j) && !this.notes.has(j) && !this.befores.has(j) &&
                    this.owner[j] === owner && this.format[j] === format && this.link[j] === link &&
                    (this.tokens?.[j] ?? null) === token) j++;
            }
            let text = '';
            for (let at = k; at < j; at++) text += this.display[at] ?? this.source[this.start + at];
            const run = { text, start: k, owner, format, link, image: this.images.get(k) ?? null,
                note: this.notes.get(k) ?? null, before: this.befores.get(k) ?? null };
            if (token) run.token = token; // (a token of highlighted code)
            runs.push(run);
            k = j;
        }
        return new ProjectedParagraph({
            start: this.start, end: this.end, runs, task: this.task, listMarker: null, contentStart: this.start,
            prefixes: this.prefixes ?? null, leads: this.leads ?? null, ...properties,
        });
    }
}

/**
 * One paragraph of the view: [start, end) of the source, its runs (each `{ text, start, owner, format, link, image }`,
 * owner null for text and the owner of the syntax otherwise), its style, and what it is (`kind`: paragraph, heading,
 * code, fence, fence-close, rule, html, definition, cell, blank, other). `prefixes` are the stretches, from the start of
 * the paragraph, that its containers put at the start of its lines (`[from, to)`), or null; `leads` what each line after
 * the first starts with up to its text (the containers' part and the white space after it), or null.
 */
export class ProjectedParagraph {
    constructor(properties) {
        Object.assign(this, properties);
        this.keepsLine ??= false;
    }

    get length() {
        return this.end - this.start;
    }

    /** The text the view shows (line endings as the view's characters). */
    get text() {
        return this.runs.map((run) => run.text).join('');
    }

    /** Whether the paragraph's own text (not its syntax) is empty. */
    get isEmpty() {
        return !this.runs.some((run) => run.owner === null && run.text.length > 0) && !this.runs.some((run) => run.image);
    }

    /** What makes the paragraph look as it does, to tell one that changed from one that did not. */
    get key() {
        return this._key ??= JSON.stringify([this.styleId, this.listMarker, this.keepsLine, this.foldsNext ?? 0, this.foldMark,
            !!this.startsCollapsed, this.cell ? [this.cell.row,
            this.cell.column, this.cell.align, this.cell.table.columns, this.cell.table.proportions ?? null] : null, this.runs.map((run) => [run.text,
            run.owner ? 1 : 0, run.format, run.link?.target ?? null, run.note?.number ?? null, run.note?.text ?? null,
            run.before?.text ?? null, run.token ?? null,
            run.image?.src ?? null, run.image?.width ?? null,
            run.image?.height ?? null])]);
    }
}

/**
 * How a table's columns share its width (MaxPad's Proportions, its user's of 2026-09-29: "|---|-----|-|" is 3, 5 and 1,
 * as WPF's star sizing has it): as long as the cells of its delimiter row are; a column the row has no cell for has as
 * much as the others have on average.
 */
function columnProportions(leaf) {
    const widths = leaf.delimiterWidths ?? [];
    const given = widths.filter((width) => width > 0);
    const usual = given.length ? given.reduce((a, b) => a + b, 0) / given.length : 1;
    return Array.from({ length: leaf.columns }, (_, c) => (widths[c] > 0 ? widths[c] : usual));
}

/** The projected document: its paragraphs, and the map between view positions and source offsets. */
export class Projection {
    constructor(doc, paragraphs) {
        this.doc = doc;
        this.paragraphs = paragraphs;
    }

    get source() {
        return this.doc.source;
    }

    /** The source offset of a view position `{ paragraph, index }` (clamped to the paragraph). */
    toSource(position) {
        const paragraph = this.paragraphs[Math.max(0, Math.min(position.paragraph, this.paragraphs.length - 1))];
        return paragraph.start + Math.max(0, Math.min(position.index, paragraph.length));
    }

    /**
     * The view position of a source offset. A place the view has nothing for (the blank line that separates two blocks,
     * a table's pipes) goes to the start of the next paragraph; one past the last paragraph to the end of it.
     */
    toView(offset) {
        const paragraphs = this.paragraphs;
        let low = 0, high = paragraphs.length - 1;
        while (low < high) {
            const middle = (low + high + 1) >> 1;
            if (paragraphs[middle].start <= offset) low = middle;
            else high = middle - 1;
        }
        // (the cells a table's row does not have are at the row's end, and so is the end of the text of its last cell
        // when no pipe closes it: that place is the text's end, so that what is typed there stays in its cell. A cell
        // the row lacks is reached by the view's own moves -- Tab, an arrow, a click -- and the place is the first of
        // them where a pipe closes the row)
        while (low > 0 && paragraphs[low].cell?.missing && paragraphs[low].start === offset) {
            const before = paragraphs[low - 1];
            if (before.firstLine !== paragraphs[low].firstLine || !(before.cell?.missing || before.end === offset)) break;
            low--;
        }
        const paragraph = paragraphs[low];
        if (offset < paragraph.start) return { paragraph: low, index: 0 };
        if (offset <= paragraph.end) return { paragraph: low, index: offset - paragraph.start };
        if (low + 1 < paragraphs.length) return { paragraph: low + 1, index: 0 };
        return { paragraph: low, index: paragraph.length };
    }

    /** The index of the paragraph a source offset is in (or the next one, between paragraphs). */
    paragraphAt(offset) {
        return this.toView(offset).paragraph;
    }
}

// ---- Runs for the view, with the syntax at the caret shown ---------------------------------------------------------

/**
 * Whether the syntax of `owner` is shown with the caret at source offset `caret` (null: no caret): an inline construct's
 * while the caret is in it or at either end of it; a line's while the caret is on that line; a code fence's while the
 * caret is on either fence of its block.
 */
export function isRevealed(owner, caret, doc) {
    if (caret === null || caret === undefined || !owner) return false;
    switch (owner.kind) {
        case 'line':
        case 'rule': {
            const line = doc.lines[owner.line];
            return caret >= line.start && caret <= line.end;
        }
        case 'fence':
            return owner.block.fenceLines.some((line) => caret >= doc.lines[line].start && caret <= doc.lines[line].end);
        default:
            return caret >= owner.start && caret <= owner.end;
    }
}

/**
 * The runs the view shows for `paragraph` with the caret at source offset `caret` (null for none), its list marker,
 * and how many characters of its leading syntax hang where the marker is drawn: `{ runs, listMarker, markerTextLength }`.
 * A view run is `{ text, bold, italic, hidden, styleId, link, image }`.
 */
export function viewRunsOf(paragraph, caret, doc, options = {}) {
    const reveal = options.revealSyntax !== false;
    const onLine = caret !== null && caret !== undefined && caret >= doc.lines[paragraph.firstLine].start &&
        caret <= doc.lines[paragraph.lastLine].end;
    const runs = [];
    let listMarker = paragraph.listMarker, markerTextLength = 0;
    if (listMarker && paragraph.itemLine && reveal && onLine && caret <= doc.lines[paragraph.firstLine].end) {
        listMarker = null; // (the item's own marker is shown as text, where the drawn one was)
        markerTextLength = Math.max(0, paragraph.contentStart - paragraph.start);
    }
    // (in a list item, what the containers put at the start of a line, shown -- the item's indentation on a line that
    // goes on, after a break or in the item's next paragraph -- hangs left of the text, as the item's marker shown does,
    // so that the text stays where it is; not the item's own marker, which hangs as `markerTextLength`, nor in a cell)
    const prefixes = paragraph.prefixes && paragraph.kind !== 'cell' && inItem(paragraph.block) ? paragraph.prefixes : null;
    // (and the white space a line starts with after a line ending that is no line break, which the view shows as a
    // space, stays hidden with the caret on the line: shown, it opened a gap in the middle of the line -- `gapsOf`)
    const gaps = gapsOf(paragraph, doc);
    let lineStart = true, at = 0;
    for (const run of paragraph.runs) {
        const revealed = reveal && run.owner !== null && isRevealed(run.owner, caret, doc);
        const styles = [];
        for (const [flag, name] of STYLE_NAMES) if (run.format & flag) styles.push(name);
        if (run.token) styles.push('token-' + run.token); // (highlighted code's: the stylesheet's mde-content-token-...)
        const formatStyle = styles.length ? styles.join('+') : null;
        let hidden = false;
        if (run.owner !== null) {
            if (revealed) styles.push(run.owner.kind === 'rule' ? 'rule-syntax' : 'syntax');
            else if (paragraph.keepsLine) styles.push('concealed');
            else hidden = true;
        }
        const ranges = revealed ? [prefixes, gaps.length ? gaps : null] : [null, null];
        for (const [text, prefix, gap, first, final] of piecesOf(run, ...ranges)) {
            const viewRun = {
                text,
                bold: (run.format & F_BOLD) !== 0,
                italic: (run.format & F_ITALIC) !== 0,
                hidden: hidden || gap,
                styleId: gap ? formatStyle : styles.length ? styles.join('+') : null,
                link: run.link ?? null,
                image: final ? run.image ?? null : null,
                note: final ? run.note ?? null : null,
                before: first && run.before ? viewRunOf(run.before) : null,
            };
            if (prefix && !gap && lineStart && at >= markerTextLength) viewRun.hang = true;
            if (text.length || viewRun.image) lineStart = !viewRun.hidden && !viewRun.image && text.endsWith(SOFT_BREAK);
            at += text.length;
            const last = runs[runs.length - 1];
            if (last && !last.image && !viewRun.image && !last.note && !viewRun.note && !viewRun.before &&
                last.bold === viewRun.bold &&
                last.italic === viewRun.italic &&
                last.hidden === viewRun.hidden && last.styleId === viewRun.styleId && last.link === viewRun.link &&
                !last.hang && !viewRun.hang) {
                last.text += viewRun.text;
            } else {
                runs.push(viewRun);
            }
        }
    }
    return { runs, listMarker, markerTextLength };
}

/**
 * The stretches of `paragraph` (`[from, to)`, from its start) that the view never shows, the caret on their line or not:
 * in a list item, the white space a line starts with up to its text, after a line ending that is no line break (a soft
 * break, which the view shows as a space, or one inside a code span). Shown, it opened a gap in the middle of the line
 * (the user's answer (b) of 2026-12-12 to "Indentation Shown After a Line Ending in a List Item"). A quote's marker on
 * such a line still shows. The caret never rests inside one (the controller's `_outOfGaps`).
 */
export function gapsOf(paragraph, doc) {
    if (!paragraph.leads || paragraph.kind === 'cell' || !inItem(paragraph.block)) return [];
    const text = paragraph.text;
    const gaps = [];
    for (const [from, to] of paragraph.leads) {
        if (from === 0 || text[from - 1] === SOFT_BREAK) continue; // (a line of the view begins there: it hangs)
        if (/^[ \t]*$/.test(doc.source.slice(paragraph.start + from, paragraph.start + to))) gaps.push([from, to]);
    }
    return gaps;
}

// Whether a block is in a list item.
function inItem(block) {
    for (let up = block; up; up = up.parent) if (up.type === 'item') return true;
    return false;
}

// A run's text cut where what the containers put at the start of a line (`prefixes`, from the paragraph's start), and
// the white space the view never shows (`gaps`), begin and end: `[text, inPrefix, inGap, first, final]` for each
// piece. A run with a picture or a note is not cut.
function piecesOf(run, prefixes, gaps) {
    const end = run.text.length;
    if (!prefixes && !gaps || run.owner === null || run.image || run.note) return [[run.text, false, false, true, true]];
    const cuts = new Set([0, end]);
    for (const [from, to] of [...prefixes ?? [], ...gaps ?? []]) {
        for (const at of [from - run.start, to - run.start]) if (at > 0 && at < end) cuts.add(at);
    }
    const points = [...cuts].sort((x, y) => x - y);
    const inside = (ranges, a, b) => !!ranges?.some(([from, to]) => a >= from - run.start && b <= to - run.start);
    const pieces = [];
    for (let i = 0; i + 1 < points.length; i++) {
        const a = points[i], b = points[i + 1];
        pieces.push([run.text.slice(a, b), inside(prefixes, a, b), inside(gaps, a, b), i === 0, i + 2 === points.length]);
    }
    return pieces.length ? pieces : [[run.text, false, false, true, true]];
}

// Text with no source drawn before a run (an Obsidian link's " > "), as the view draws it: `{ text, bold, italic, styleId,
// link }`, its look its format's.
function viewRunOf({ text, format, link }) {
    const styles = [];
    for (const [flag, name] of STYLE_NAMES) if (format & flag) styles.push(name);
    return { text, bold: (format & F_BOLD) !== 0, italic: (format & F_ITALIC) !== 0,
        styleId: styles.length ? styles.join('+') : null, link: link ?? null };
}
