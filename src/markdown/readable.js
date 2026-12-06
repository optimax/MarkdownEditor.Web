// A copy that reads right (MaxPad's 7426d9d, its user's TO-DO "Copy That Reads Right"; answered (a) here too, 2026-12-06):
// what Copy puts on the clipboard in the formatted view beside the Markdown -- the text as it reads, and the same as HTML,
// which mail and Word take with its headings, bold, links, lists and tables. MaxPad's DocumentExport.ReadableTextOf and
// ClipboardHtmlOf; worked out, as theirs are, from the paragraphs the formatted view shows of the Markdown copied.

import { parseMarkdown } from './parser.js';
import { project, RUN_FORMAT, SOFT_BREAK } from './projection.js';
import { calloutLook } from './callouts.js';
import { exportedAddress } from './wikiLinks.js';

/**
 * Markdown as it reads: the text the formatted view shows, without its marks, a paragraph a line; a list item after its
 * bullet or number ("• ", "2. "), a row's cells separated by tabs; a picture, a task's box, the front matter and a
 * block of code's fences left out. `flavor` is the document's (a part of it says none).
 */
export function readableText(markdown, flavor = null) {
    let text = '', before = null;
    const notes = new Map();
    for (const p of paragraphsOf(markdown, flavor)) {
        // (a footnote's note that a reference cites: at the end, "1. " before it -- MaxPad's 8d0b9e4)
        const note = citedNoteOf(p);
        if (note) {
            if (!notes.has(note)) notes.set(note, []);
            notes.get(note).push(shownText(p).replaceAll(SOFT_BREAK, '\n'));
            continue;
        }
        let line = shownText(p).replaceAll(SOFT_BREAK, '\n');
        if (p.listMarker && p.itemLine) { // (a list item's; a callout's title has its icon there)
            const number = /^\d+/.exec(p.listMarker);
            line = (number ? number[0] + '. ' : '• ') + line;
        }
        const sameRow = p.cell && before?.cell && before.cell.table === p.cell.table && before.cell.row === p.cell.row;
        if (before) text += sameRow ? '\t' : '\n';
        text += line;
        before = p;
    }
    if (notes.size) {
        const lines = [...notes].sort(([a], [b]) => a.number - b.number)
            .map(([note, texts]) => note.number + '. ' + texts.join('\n'));
        text += (text ? '\n\n' : '') + lines.join('\n');
    }
    return text;
}

// The footnote's note a paragraph is of, where a reference cites it (its number not 0); null for any other.
function citedNoteOf(p) {
    for (let up = p.block; up; up = up.parent) if (up.type === 'footnote') return up.number ? up : null;
    return null;
}

/**
 * Markdown as HTML, for mail and Word: its headings, paragraphs, quotes, lists, tables, code and rules as their elements,
 * and its text as the view shows it, with its formats, links and pictures. `base` is the address relative pictures and
 * links are read from (the editor's `imageBase`); without one they stay as they are written.
 */
export function readableHtml(markdown, { flavor = null, base = null } = {}) {
    const writer = new HtmlWriter(base);
    for (const p of paragraphsOf(markdown, flavor)) writer.paragraph(p);
    return writer.finish();
}

// The paragraphs the formatted view shows of the Markdown, but for what is never read: the front matter, a block of
// code's fences, and a comment (MaxPad's 2016c20: the writer's own, left out of what is printed and exported).
function paragraphsOf(markdown, flavor) {
    return project(parseMarkdown(markdown, { flavor: flavor ?? undefined })).paragraphs.filter((p) =>
        !p.styleId.startsWith('front-matter') && p.kind !== 'fence' && p.kind !== 'fence-close' && p.kind !== 'comment');
}

// The text a paragraph shows: its text, and not its syntax, a task's box (and the white space after it) or a picture.
function shownText(p) {
    // (a footnote's reference, its number)
    // (and what is drawn with no source before a run: an Obsidian link's " > ")
    const text = p.runs.map((run) => (run.before?.text ?? '') + (run.note || (run.owner === null && !(run.format &
        (RUN_FORMAT.task | RUN_FORMAT.comment))) ? (run.note ? String(run.note.number) : run.text) : '')).join('');
    return p.task ? text.replace(/^[ \t]+/, '') : text;
}

const escapeHtml = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// A relative address read from `base`; as it is without one, or when it cannot be read.
function address(target, base) {
    if (!base) return target;
    try {
        return new URL(target, base).href;
    } catch {
        return target;
    }
}

// The formats of a run as elements, the innermost first.
const WRAPS = [
    [RUN_FORMAT.code, 'code'], [RUN_FORMAT.sub, 'sub'], [RUN_FORMAT.sup, 'sup'], [RUN_FORMAT.strike, 's'],
    [RUN_FORMAT.underline, 'u'], [RUN_FORMAT.highlight, 'mark'], [RUN_FORMAT.italic, 'em'], [RUN_FORMAT.bold, 'strong'],
];

const CELL_STYLE = 'border: 1px solid #999; padding: 2px 6px';
const QUOTE_STYLE = 'border-left: 3px solid #ccc; margin-left: 0; padding-left: 12px';

// A callout's box, as the view draws it (MaxPad's a49e6d3): its color's bar at its left, and its color faint behind it --
// a tenth of the color over white, written as a color of its own, which mail and Word take where they would not a
// color with an alpha; its title bold in its color.
function calloutStyles(kind) {
    const color = calloutLook(kind).color;
    const [r, g, b] = color.match(/\d+/g).map(Number);
    const faint = '#' + [r, g, b].map((c) => Math.round(255 - (255 - c) * 0.1).toString(16).padStart(2, '0')).join('');
    return {
        box: `border-left: 3px solid ${color}; background-color: ${faint}; padding: 6px 12px; margin: 8px 0`,
        title: `margin: 0 0 4px; font-weight: bold; color: ${color}`,
    };
}

// The blocks a paragraph is in, the outermost first: its quotes, lists and items. (An empty item's paragraph is the
// item's, and an empty line's in a quote the quote's.)
function containersOf(p) {
    const path = [];
    let block = p.block;
    if (block && block.type !== 'item' && block.type !== 'blockquote' && block.type !== 'list') block = block.parent;
    for (; block && block.type !== 'document'; block = block.parent) {
        if (['blockquote', 'list', 'item'].includes(block.type)) path.unshift(block); // (not a footnote's note)
    }
    return path;
}

class HtmlWriter {
    constructor(base) {
        this.base = base;
        this.html = '';
        this.open = []; // (the quotes, lists and items open, the outermost first)
        this.group = null; // ({ kind, block, items }: a block of code's lines, an HTML block's, a table's cells)
    }

    paragraph(p) {
        // (a footnote's note that a reference cites: at the end, in the order of their numbers, as Markdig writes them)
        const note = citedNoteOf(p);
        if (note) {
            this.notes ??= new Map();
            if (!this.notes.has(note)) this.notes.set(note, []);
            this.notes.get(note).push(`<p>${this.runs(p)}</p>`);
            return;
        }
        // (an empty line in a list: the list goes on after it, and HTML has no empty line of its own there)
        if (p.kind === 'blank' && this.open.some((block) => block.type === 'list')) return;
        const kind = p.kind === 'code' ? 'code' : p.kind === 'cell' ? 'table'
            : ['html', 'definition', 'other'].includes(p.kind) ? 'lines' : null;
        if (this.group && (this.group.kind !== kind || this.group.block !== p.block || !p.block)) this.flush();
        this.enter(containersOf(p));
        if (kind) {
            this.group ??= { kind, block: p.block, items: [] };
            this.group.items.push(p);
            return;
        }
        switch (p.kind) {
            case 'heading': {
                const level = p.block.level ?? 1;
                this.html += `<h${level}>${this.runs(p)}</h${level}>`;
                break;
            }
            case 'rule':
                this.html += '<hr>';
                break;
            case 'blank':
                this.html += '<p><br></p>';
                break;
            default: {
                if (p.emptyItem) break; // (its item, opened, is all there is of it)
                if (p.block.type === 'callout_title') {
                    this.html += `<p style="${calloutStyles(p.block.kind).title}">${this.runs(p)}</p>`;
                    break;
                }
                // (an item's text, with nothing after it but lists, as a list item's: no paragraph of its own)
                const item = this.open[this.open.length - 1];
                const bare = item?.type === 'item' && item.children[0] === p.block &&
                    item.children.slice(1).every((block) => block.type === 'list');
                this.html += bare ? this.runs(p) : `<p>${this.runs(p)}</p>`;
            }
        }
    }

    // The quotes, lists and items of `path` open, and those of the paragraph before that are not closed.
    enter(path) {
        let same = 0;
        while (same < this.open.length && same < path.length && this.open[same] === path[same]) same++;
        if (same < this.open.length || same < path.length) this.flush();
        while (this.open.length > same) this.html += closing(this.open.pop());
        for (const block of path.slice(same)) {
            this.html += opening(block);
            this.open.push(block);
        }
    }

    flush() {
        const group = this.group;
        this.group = null;
        if (!group) return;
        if (group.kind === 'code') {
            this.html += `<pre><code>${escapeHtml(group.items.map(shownText).join('\n'))}</code></pre>`;
        } else if (group.kind === 'lines') {
            this.html += `<p>${group.items.map((p) => escapeHtml(shownText(p))).join('<br>')}</p>`;
        } else {
            let html = '<table style="border-collapse: collapse">', row = -1;
            for (const p of group.items) {
                if (p.cell.row !== row) {
                    html += (row >= 0 ? '</tr>' : '') + '<tr>';
                    row = p.cell.row;
                }
                const tag = p.cell.header ? 'th' : 'td';
                const align = p.cell.align ? `; text-align: ${p.cell.align}` : '';
                html += `<${tag} style="${CELL_STYLE}${align}">${this.runs(p)}</${tag}>`;
            }
            this.html += html + (row >= 0 ? '</tr>' : '') + '</table>';
        }
    }

    finish() {
        this.enter([]);
        this.flush();
        if (this.notes?.size) {
            const notes = [...this.notes].sort(([a], [b]) => a.number - b.number);
            this.html += '<hr><ol>' + notes.map(([note, html]) => `<li value="${note.number}">${html.join('')}</li>`)
                .join('') + '</ol>';
        }
        return this.html;
    }

    // A paragraph's text as HTML: its runs with their formats, its links and its pictures; a task's box a box.
    runs(p) {
        let html = p.task ? `<input type="checkbox" disabled${p.task.checked ? ' checked' : ''}> ` : '';
        let link = null, task = !!p.task;
        const close = () => {
            if (link) html += '</a>';
            link = null;
        };
        // (a link opened where the one open is another; an Obsidian link's address the one a copy has, none its text
        // alone -- MaxPad's dd39c30)
        const openLink = (target) => {
            if (target === link) return;
            close();
            const href = !target ? null : target.wiki ? exportedAddress(target.wiki) : target.target;
            if (href === null) return;
            const title = target.title ? ` title="${escapeHtml(target.title)}"` : '';
            html += `<a href="${escapeHtml(address(href, this.base))}"${title}>`;
            link = target;
        };
        for (const run of p.runs) {
            const image = run.image;
            if (run.before?.text) { // (an Obsidian link's " > ", in its link)
                openLink(run.before.link);
                html += escapeHtml(run.before.text);
            }
            if (run.note) { // (a footnote's reference: its number, raised)
                html += `<sup>${run.note.number}</sup>`;
                continue;
            }
            if (!image && (run.owner !== null || run.format & (RUN_FORMAT.task | RUN_FORMAT.comment))) continue;
            // (the white space after a task's box: the box's own, written after the box above)
            const shown = task && !image ? run.text.replace(/^[ \t]+/, '') : run.text;
            if (!image && !shown) continue;
            task = false;
            openLink(image ? image.link : run.link);
            if (image) {
                html += `<img src="${escapeHtml(address(image.src, this.base))}" alt="${escapeHtml(image.alt ?? '')}"` +
                    (image.title ? ` title="${escapeHtml(image.title)}"` : '') +
                    (image.width ? ` width="${image.width}"` : '') + (image.height ? ` height="${image.height}"` : '') +
                    ' style="max-width: 100%">';
                continue;
            }
            let text = escapeHtml(shown).replaceAll(SOFT_BREAK, '<br>');
            for (const [format, tag] of WRAPS) if (run.format & format) text = `<${tag}>${text}</${tag}>`;
            html += text;
        }
        close();
        return html;
    }
}

// (a quote with its bar, and a task with its box and no bullet, as the view shows them)
function opening(block) {
    if (block.type === 'blockquote' && block.callout) return `<div style="${calloutStyles(block.callout.kind).box}">`;
    if (block.type === 'blockquote') return `<blockquote style="${QUOTE_STYLE}">`;
    if (block.type === 'item') return block.task ? '<li style="list-style-type: none">' : '<li>';
    if (!block.ordered) return '<ul>';
    return block.start !== undefined && block.start !== 1 ? `<ol start="${block.start}">` : '<ol>';
}

function closing(block) {
    if (block.type === 'blockquote') return block.callout ? '</div>' : '</blockquote>';
    if (block.type === 'item') return '</li>';
    return block.ordered ? '</ol>' : '</ul>';
}
