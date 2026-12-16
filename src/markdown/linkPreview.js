// A link previewed (MaxPad's LinkService.Previews, its a0d863f; its user's TO-DO "A Link Previewed", answered 2026-12-06:
// "5, show in a tooltip popup that fades quickly on exit"): what a link leads to, as its tooltip shows it while Ctrl is
// held over it -- a heading of this document, the text of its part. A page reads no file of the computer, and the web
// shows nothing, as MaxPad's does not either.

import { blockParagraphs, headingIndex, headingSlug, shownLine as shown } from './wikiLinks.js';
import { parseStyleId } from './projection.js';

export { headingSlug };

/** How long a preview is at most, cut at a word. */
export const PREVIEW_LENGTH = 400;

/**
 * What a link of a document (`state`, a MarkdownState) leads to, for its tooltip: for "#slug", the heading of that slug
 * (the second of the same name "-1", the third "-2", as GitHub has them), then what follows it down to the next heading
 * of its level or a higher one, a paragraph a line, at most PREVIEW_LENGTH characters cut at a word; null for any other.
 * An Obsidian link (`wiki`, as `wikiLink` gives it) of this document finds its heading or its block as following it does
 * (MaxPad's WikiPreview): the heading's part, or the block's text; one to another note, nothing (a page reads no file).
 */
export function linkPreview(state, target, wiki = null, noteOf = null) {
    // (another document, where `noteOf(name)` gives it, a MarkdownState: a page's notes -- MaxPad's TipOf and WikiPreview,
    // which read the file: its beginning, its heading's part, its block)
    if (wiki?.note) {
        const other = noteOf?.(wiki.note);
        if (!other) return null;
        const named = wiki.block || wiki.headings?.length || wiki.heading;
        return named ? wikiPreview(other, { ...wiki, note: '' }) : beginning(other);
    }
    if (wiki) return wikiPreview(state, wiki);
    const at = headingOfLink(state, target);
    if (at !== null) return headingPart(state.paragraphs, at);
    const file = documentOfLink(target);
    const other = file && noteOf?.(file.name);
    if (!other) return null;
    if (file.heading === null) return beginning(other);
    const there = headingOfLink(other, '#' + file.heading);
    return there === null ? null : headingPart(other.paragraphs, there);
}

/**
 * The Markdown file a link's address names, as MaxPad previews one (`IsMarkdownFile`: .md, .markdown, .txt, .text):
 * `{ name, heading }`, its path as written (its %20 a space) and the heading after its "#" (null for none); null for an
 * address of anything else.
 */
export function documentOfLink(target) {
    if (typeof target !== 'string' || /^[a-z][a-z0-9+.-]*:/i.test(target.trim())) return null;
    const hash = target.indexOf('#');
    const path = (hash < 0 ? target : target.slice(0, hash)).trim(), fragment = hash < 0 ? null : target.slice(hash + 1);
    if (!/\.(md|markdown|txt|text)$/i.test(path)) return null;
    const decoded = (text) => {
        try {
            return decodeURIComponent(text);
        } catch {
            return text;
        }
    };
    return { name: decoded(path), heading: fragment ? decoded(fragment) : null };
}

// A document's beginning as it reads: its paragraphs a line each, no front matter and no comment, shortened; null for
// one with no text.
function beginning(state) {
    const text = state.paragraphs.filter((p) => !/^(front-matter|comment)/.test(parseStyleId(p.styleId).kind))
        .map(shown).filter(Boolean).join('\n');
    return text ? shortened(text) : null;
}

/**
 * The heading a link of the document names, "#slug" (the second of the same name "-1", the third "-2", as GitHub has
 * them): its paragraph's index in `state`, or null for none, or for a link of another kind (MaxPad's `HeadingOffset`).
 */
export function headingOfLink(state, target) {
    if (!target?.startsWith('#') || target.startsWith('#fn:')) return null;
    let wanted;
    try {
        wanted = decodeURIComponent(target.slice(1)).toLowerCase();
    } catch {
        wanted = target.slice(1).toLowerCase();
    }
    const paragraphs = state.paragraphs;
    const seen = new Map();
    for (let i = 0; i < paragraphs.length; i++) {
        if (paragraphs[i].kind !== 'heading') continue;
        let slug = headingSlug(shown(paragraphs[i]));
        if (!slug) continue;
        const count = seen.get(slug) ?? 0;
        seen.set(slug, count + 1);
        if (count) slug += '-' + count;
        if (slug === wanted) return i;
    }
    return null;
}

// A heading's part (the heading at `i`, and what follows it down to the next heading of its level or a higher one), a
// paragraph a line, shortened.
function headingPart(paragraphs, i) {
    const level = paragraphs[i].block.level;
    const lines = [shown(paragraphs[i])];
    for (let j = i + 1; j < paragraphs.length; j++) {
        if (paragraphs[j].kind === 'heading' && paragraphs[j].block.level <= level) break;
        const line = shown(paragraphs[j]);
        if (line) lines.push(line);
    }
    return shortened(lines.join('\n'));
}

// What an Obsidian link of this document leads to: its block's text, or its heading's part; null for another note's.
function wikiPreview(state, { note, heading, block, headings = heading ? [heading] : [] }) {
    if (note) return null;
    if (block) {
        const found = blockParagraphs(state, block);
        if (!found) return null;
        const text = state.paragraphs.slice(...found).map(shown).filter(Boolean).join('\n');
        return text ? shortened(text) : null;
    }
    const i = headingIndex(state.paragraphs, headings);
    return i === null ? null : headingPart(state.paragraphs, i);
}

// Text cut at a word to PREVIEW_LENGTH at most, "…" ending it where it was cut.
function shortened(text) {
    if (text.length <= PREVIEW_LENGTH) return text;
    const cut = Math.max(text.lastIndexOf(' ', PREVIEW_LENGTH), text.lastIndexOf('\n', PREVIEW_LENGTH));
    return text.slice(0, cut > PREVIEW_LENGTH / 2 ? cut : PREVIEW_LENGTH).trimEnd() + '…';
}
