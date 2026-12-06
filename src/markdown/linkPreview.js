// A link previewed (MaxPad's LinkService.Previews, its a0d863f; its user's TO-DO "A Link Previewed", answered 2026-12-06:
// "5, show in a tooltip popup that fades quickly on exit"): what a link leads to, as its tooltip shows it while Ctrl is
// held over it -- a heading of this document, the text of its part. A page reads no file of the computer, and the web
// shows nothing, as MaxPad's does not either.

import { SOFT_BREAK } from './projection.js';

/** How long a preview is at most, cut at a word. */
export const PREVIEW_LENGTH = 400;

/**
 * The name a link gives a heading of its own document ("#getting-started"), as GitHub makes it and MaxPad does (its
 * HeadingSlug): the letters and digits of its text, small, spaces as hyphens, hyphens and underscores kept, everything
 * else dropped.
 */
export function headingSlug(text) {
    let slug = '';
    for (const character of text.trim()) {
        if (/[\p{L}\p{N}]/u.test(character)) slug += character.toLowerCase();
        else if (character === ' ') slug += '-';
        else if (character === '-' || character === '_') slug += character;
    }
    return slug;
}

// A paragraph's text as the view shows it: its text, not its syntax; a line break a space.
const shown = (p) => p.runs.filter((run) => run.owner === null).map((run) => run.text).join('').split(SOFT_BREAK)
    .join(' ').trim();

/**
 * What a link of a document (`state`, a MarkdownState) leads to, for its tooltip: for "#slug", the heading of that slug
 * (the second of the same name "-1", the third "-2", as GitHub has them), then what follows it down to the next heading
 * of its level or a higher one, a paragraph a line, at most PREVIEW_LENGTH characters cut at a word; null for any other.
 */
export function linkPreview(state, target) {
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
        if (slug !== wanted) continue;
        const level = paragraphs[i].block.level;
        const lines = [shown(paragraphs[i])];
        for (let j = i + 1; j < paragraphs.length; j++) {
            if (paragraphs[j].kind === 'heading' && paragraphs[j].block.level <= level) break;
            const line = shown(paragraphs[j]);
            if (line) lines.push(line);
        }
        return shortened(lines.join('\n'));
    }
    return null;
}

// Text cut at a word to PREVIEW_LENGTH at most, "…" ending it where it was cut.
function shortened(text) {
    if (text.length <= PREVIEW_LENGTH) return text;
    const cut = Math.max(text.lastIndexOf(' ', PREVIEW_LENGTH), text.lastIndexOf('\n', PREVIEW_LENGTH));
    return text.slice(0, cut > PREVIEW_LENGTH / 2 ? cut : PREVIEW_LENGTH).trimEnd() + '…';
}
