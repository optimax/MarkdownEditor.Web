// Callouts (MaxPad's Callouts.cs and CalloutKinds.cs, its 3ac9bc3; its user's TO-DO "Callouts", from "Review Obsidian",
// answered 2026-12-06: "1 with option to choose Obsidian or MarDig's version, title always optional"): a quote whose
// first line names its kind. How each flavor reads one:
//
// - MaxPad's own, as Obsidian reads one: `[!kind]`, then `+` or `-` (open or folded) or neither, then a title or none,
//   on the first line of any quote (a quote's, a list item's).
// - GitHub's (`markdown: gfm`), as GitHub and Markdig read one: `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or
//   `[!CAUTION]`, in any case, alone on the first line of a quote that is in no other block.
// - CommonMark's: none.
//
// The kinds and their colors are Obsidian's, the same in a light theme and a dark one; one not known is a note, as in
// Obsidian. MaxPad's icons are glyphs of Windows' own icon font; these are small drawings of the same things.

const BLUE = 'rgb(8, 109, 221)', CYAN = 'rgb(0, 191, 188)', GREEN = 'rgb(8, 185, 78)', ORANGE = 'rgb(236, 117, 0)',
    RED = 'rgb(233, 49, 71)', PURPLE = 'rgb(120, 82, 238)', GRAY = 'rgb(158, 158, 158)';

const CIRCLE = "<circle cx='8' cy='8' r='6.3'/>";

/** Every kind, in Obsidian's order: its name, its color, and its icon (the body of a 16 by 16 SVG, drawn in black). */
export const CALLOUT_KINDS = Object.freeze([
    { name: 'note', color: BLUE, icon: "<path d='M10.8 2.6l2.6 2.6-7.9 7.9H2.9v-2.6z'/><path d='M9.3 4.1l2.6 2.6'/>" },
    { name: 'abstract', color: CYAN,
        icon: "<rect x='3' y='2.8' width='10' height='11.7' rx='1.5'/><path d='M6 2.2h4v2H6zM5.6 8h4.8M5.6 11h3.2'/>" },
    { name: 'info', color: BLUE, icon: CIRCLE + "<path d='M8 7.3v4.2M8 4.8v.1'/>" },
    { name: 'todo', color: BLUE, icon: CIRCLE + "<path d='M5.3 8.2l1.9 1.9 3.6-4'/>" },
    { name: 'tip', color: CYAN, icon: "<path d='M8 1.8a4.1 4.1 0 0 0-2.5 7.4c.5.4.8 1 .8 1.6v.9h3.4v-.9c0-.6.3-1.2.8-1.6" +
        "A4.1 4.1 0 0 0 8 1.8z'/><path d='M6.4 14.2h3.2'/>" },
    { name: 'success', color: GREEN, icon: "<path d='M2.8 8.6l3.3 3.3 7.1-7.4'/>" },
    { name: 'question', color: ORANGE,
        icon: CIRCLE + "<path d='M6.2 6.3a1.9 1.9 0 1 1 2.5 1.8c-.5.2-.7.6-.7 1.1v.4M8 11.5v.1'/>" },
    { name: 'warning', color: ORANGE, icon: "<path d='M8 2l6.3 11.4H1.7z'/><path d='M8 6.3v3.4M8 11.4v.1'/>" },
    { name: 'failure', color: RED, icon: "<path d='M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4'/>" },
    { name: 'danger', color: RED, icon: "<path d='M9.2 1.6L3.6 9.2h4.1l-1 5.2 5.7-7.7H8.3z'/>" },
    { name: 'bug', color: RED, icon: "<ellipse cx='8' cy='9.4' rx='3.2' ry='4.3'/><path d='M8 6.6v7.1M4.8 8H2.2M11.2 8" +
        "h2.6M4.9 11.4l-2.1 1.4M11.1 11.4l2.1 1.4M5.8 5.6L4.4 3.9M10.2 5.6l1.4-1.7'/>" },
    { name: 'example', color: PURPLE, icon: "<path d='M6 4h7.5M6 8h7.5M6 12h7.5M2.6 4h.1M2.6 8h.1M2.6 12h.1'/>" },
    { name: 'quote', color: GRAY, icon: "<path d='M3 9.2c0-2.8 1.3-4.6 3.6-5.4l.4.9C5.8 5.3 5.1 6.3 5 7.4h1.8V12H3zM9 9.2" +
        "c0-2.8 1.3-4.6 3.6-5.4l.4.9c-1.2.6-1.9 1.6-2 2.7h1.8V12H9z' fill='black' stroke='none'/>" },
]);

/** GitHub's kinds of alert, which are all its form knows. */
export const GITHUB_KINDS = Object.freeze(['note', 'tip', 'important', 'warning', 'caution']);

// (the other names of a kind, Obsidian's: GitHub's IMPORTANT and CAUTION among them)
const OTHER_NAMES = {
    summary: 'abstract', tldr: 'abstract', hint: 'tip', important: 'tip', check: 'success', done: 'success',
    help: 'question', faq: 'question', caution: 'warning', attention: 'warning', fail: 'failure', missing: 'failure',
    error: 'danger', cite: 'quote',
};

const BY_NAME = new Map(CALLOUT_KINDS.map((kind) => [kind.name, kind]));

/** The look of a kind as written ("NOTE", "faq", "my-kind"): a note's for one not known. */
export function calloutLook(written) {
    const name = written.toLowerCase();
    return BY_NAME.get(OTHER_NAMES[name] ?? name) ?? BY_NAME.get('note');
}

/** What a callout with no title is called, as Obsidian calls it: its kind as written, a capital and then small letters. */
export const calloutTitle = (written) => (written ? written[0].toUpperCase() + written.slice(1).toLowerCase() : '');

const MARKER = /^\[!([A-Za-z0-9_-]+)\]([+-]?)[ \t]*/;

/**
 * A callout's marker at the start of `text` (a quote's first line, after its "> "): `{ kind, fold, length }` -- its kind
 * as written, its fold mark ('', '+' or '-'), and how long the marker is with the white space after it, where the title
 * starts -- or null if the line starts no callout of the form (Obsidian's, or GitHub's when `obsidian` is false).
 */
export function readCalloutMarker(text, obsidian) {
    const match = MARKER.exec(text);
    if (!match) return null;
    const [whole, kind, fold] = match;
    // (GitHub's: one of its kinds, folded never, and nothing after it)
    if (!obsidian && (fold || !GITHUB_KINDS.includes(kind.toLowerCase()) || /\S/.test(text.slice(whole.length)))) return null;
    return { kind, fold, length: whole.length };
}
