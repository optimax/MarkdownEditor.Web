// Obsidian's links (MaxPad's WikiLinks.cs, its 13c3af3; its user's TO-DO "Obsidian's Links and Pictures, Part 1: Links
// Read and Followed"): `[[Note]]`, `[[Note|its text]]`, `[[Note#Heading]]`, `[[Note#^block]]` and `[[#Heading]]`, in
// MaxPad's flavor. What a link's address says, and the address a page is given for it (the user's answer (a) here,
// 2026-12-06): the note's file, its name with ".md", and the heading's slug or the block, as a Markdown link to the file
// would have them -- `Notes.md#plan` -- with Obsidian's own names beside it.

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

/**
 * What an Obsidian link's address says (MaxPad's `WikiAddress`): `{ note, headings, block }` -- the note by its name
 * ('' for this document), the headings given (the one gone to last), the block's name without its "^" (null for none).
 */
export function wikiAddress(address) {
    const [note, ...parts] = address.split('#');
    const headings = [];
    let block = null;
    for (const part of parts.map((each) => each.trim()).filter(Boolean)) {
        if (part[0] === '^') {
            if (part.length > 1) block ??= part.slice(1).trim();
        } else {
            headings.push(part);
        }
    }
    return { note: note.trim(), headings, block };
}

/** Whether an address names anything to go to: a note, a heading or a block. */
export const goesSomewhere = ({ note, headings, block }) => note.length > 0 || headings.length > 0 || block !== null;

/**
 * The link an Obsidian address is (the user's answer (a)): `target`, the address a Markdown link to the same place would
 * have -- the note's file, ".md" added unless its name ends as a Markdown file's, and `#slug` of the heading gone to or
 * `#^block` -- and `wiki`, Obsidian's own names: `{ note, heading, block }`; `headings`, every heading the address gives,
 * the one gone to last (`Note#Part#Section`), which this document's own is found by.
 */
export function wikiLink(address) {
    const { note, headings, block } = wikiAddress(address);
    const heading = headings.at(-1) ?? null;
    const fragment = block ? '#^' + block : heading ? '#' + headingSlug(heading) : '';
    return { target: noteFile(note) + fragment, title: null, wiki: { note, heading, block }, headings };
}

// The address of a note's file: its name with ".md" after it unless it ends as a Markdown file's, percent-encoded as a
// link's address is; '' for this document.
function noteFile(note) {
    const file = !note || /\.(md|markdown|txt|text)$/i.test(note) ? note : note + '.md';
    return encodeURI(file).replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/#/g, '%23');
}

/**
 * What an Obsidian link (`wiki`, `{ note, heading, block }`) is in a copy that reads right (MaxPad's
 * `DocumentExport.ExportedAddress`, its dd39c30): a link to its note's file, the heading's slug after it, as a link to a
 * heading of another document is (`Notes.md#plan`); a heading of this document by its slug alone (`#plan`). A block is
 * the note's file alone, as no file has an anchor of a block. Null, its text alone, where it goes nowhere a file has: a
 * block of this document, a heading with nothing to name it by.
 */
export function exportedAddress({ note, heading, block }) {
    const slug = !block && heading ? headingSlug(heading) : '';
    const anchor = slug ? '#' + slug : '';
    if (!note) return anchor || null;
    return noteFile(note) + anchor;
}

/**
 * What an Obsidian link shows (MaxPad's `WikiLinkInline.ShownText`): its text, where it gives one (null for none), else
 * the parts of its address that have something in them, " > " between them ("Note > Heading"; "Heading" of `[[#Heading]]`).
 */
export const wikiShownText = (address, text = null) =>
    text ?? address.split('#').filter((part) => part.trim()).join(' > ');

// (the view's line break, in a paragraph's text)
const LINE_BREAK = String.fromCharCode(0x2028);

/**
 * What a paragraph of the view shows, in one line (a heading's name): its text, not its syntax, with what is drawn with no
 * source (an Obsidian link's " > "); a line break a space.
 */
export const shownLine = (p) => p.runs.map((run) => (run.before?.text ?? '') + (run.owner === null ? run.text : ''))
    .join('').split(LINE_BREAK).join(' ').trim();

/**
 * The index among `paragraphs` (a projection's) of the heading an Obsidian address names (MaxPad's
 * `NoteParts.HeadingIndex`): `headings` ["Part", "Section"] the "Section" after the "Part". A heading is named by its text
 * as it reads, in capitals or not, or by its slug (how Obsidian writes a heading with a ":" or a "#" in it); the first of
 * that name is taken, and where the headings above it are not there, the first of its name anywhere. Null for none.
 */
export function headingIndex(paragraphs, headings) {
    if (!headings.length) return null;
    const all = [];
    paragraphs.forEach((p, index) => {
        if (p.kind === 'heading') all.push({ index, text: shownLine(p) });
    });
    const names = (text, name) => text.toLowerCase() === name.toLowerCase() ||
        (headingSlug(text).length > 0 && headingSlug(text) === headingSlug(name));
    let found = null, after = -1;
    for (const name of headings) {
        found = all.find((heading) => heading.index > after && names(heading.text, name))?.index ?? null;
        if (found === null) break;
        after = found;
    }
    return found ?? all.find((heading) => names(heading.text, headings.at(-1)))?.index ?? null;
}

/**
 * The paragraphs of the block an Obsidian address names (`Note#^block`; MaxPad's `NoteParts.BlockEndingWith`): the
 * paragraph, heading or cell whose text ends with "^block" (after a space, or alone; in capitals or not); one that is
 * nothing but that, on a line of its own after a list, a table or a quote, names the block before it. `[first, end)`, the
 * indexes of its paragraphs in `state.paragraphs`, or null for none.
 */
export function blockParagraphs(state, block) {
    if (!block) return null;
    const { doc, source } = state;
    const marker = '^' + block.toLowerCase();
    const ends = (text) => {
        const written = text.trimEnd().toLowerCase();
        if (!written.endsWith(marker)) return null;
        if (written.length === marker.length) return 'alone';
        return /\s/.test(written[written.length - marker.length - 1]) ? 'after' : null;
    };
    const textOf = (leaf) => {
        if (leaf.type === 'callout_title' || (leaf.type === 'heading' && !leaf.setext)) {
            return source.slice(leaf.contentStart, leaf.contentEnd);
        }
        const lines = leaf.lines ?? [];
        return lines.length ? source.slice(lines[0].contentStart, doc.lines[lines.at(-1).line].end) : '';
    };
    let cell = null;
    const find = (nodes) => {
        let before = null;
        for (const node of nodes) {
            if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'callout_title') {
                const how = ends(textOf(node));
                if (how) return how === 'alone' && before ? before : node;
            } else if (node.type === 'table') {
                for (const row of node.rows ?? []) {
                    for (const each of row.cells ?? []) {
                        if (ends(source.slice(each.start, each.end))) {
                            cell = each;
                            return node;
                        }
                    }
                }
            }
            const inner = find(node.children ?? []);
            if (inner) return inner;
            before = node;
        }
        return null;
    };
    const found = find(doc.root.children);
    if (!found) return null;
    const paragraphs = state.paragraphs;
    const isIn = (p) => {
        if (cell) return p.block === found && p.start === cell.start;
        for (let node = p.block; node; node = node.parent) if (node === found) return true;
        return false;
    };
    const first = paragraphs.findIndex(isIn);
    if (first < 0) return null;
    let end = first + 1;
    while (end < paragraphs.length && isIn(paragraphs[end])) end++;
    return [first, end];
}

/**
 * Where an Obsidian link of this document goes (`wiki`, `{ headings, block }`, or a `linkclick`'s `{ heading, block }`):
 * the index of the paragraph of its heading, or of its block's first, in `state.paragraphs`; null for none.
 */
export function wikiParagraph(state, wiki) {
    if (wiki.block) return blockParagraphs(state, wiki.block)?.[0] ?? null;
    const headings = wiki.headings ?? (wiki.heading ? [wiki.heading] : []);
    return headingIndex(state.paragraphs, headings);
}

/** Where the text a paragraph shows starts in the source: after its syntax (a heading's hashes, a list's marker). */
export function textStartOf(p) {
    const run = p.runs.find((each) => each.owner === null && each.text.trim());
    return p.start + (run ? run.start : 0);
}
