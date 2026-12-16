// The bookmarks of a document while it is open (MaxPad's SourceBookmarks, MaxMark.Editing; its user, 2026-10-05: "Make
// it possible to create and delete bookmarks in a file ... active while the editing session is in progress"): each a
// name and a place in the Markdown, an offset in the source with "\n" line endings, kept in step with the text as it is
// edited (`edited`, from each change of the source). Markdown has no anchors, so they are nowhere in its text, nor in
// the history: making, renaming and deleting one changes nothing the document says. A name is the bookmark's alone,
// whatever its case.
//
// With them, what MaxPad's BookmarkStream keeps of them to find them again in a text another program has changed
// (`keptBookmarks`, `placedBookmarks`): each with the start of its line and its column there, in the stream's JSON.

/** How much of a bookmark's line is kept to find it by (MaxPad's `LineKept`). */
const LINE_KEPT = 80;

/** The bookmarks of a document: `{ name, offset }`s, in the order of their places; 'change' when one is made, renamed,
 * moved or taken away, or they are cleared (not when an edit moves them). */
export class SourceBookmarks extends EventTarget {
    constructor() {
        super();
        this._items = [];
    }

    /** The bookmarks, `{ name, offset }`, in the order of their places in the Markdown. */
    get items() {
        return [...this._items];
    }

    /** Whether a bookmark has that name, whatever its case. */
    has(name) {
        return this._find(name) >= 0;
    }

    /** A bookmark of that name at `offset`; false if a bookmark has the name already. */
    add(name, offset) {
        if (typeof name !== 'string' || !name.trim()) throw new TypeError('A bookmark needs a name.');
        if (!(offset >= 0)) throw new RangeError('A bookmark is at an offset of 0 or more.');
        if (this.has(name)) return false;
        this._items.push(Object.freeze({ name, offset }));
        this._order();
        this._changed();
        return true;
    }

    /** Puts the bookmark of that name at `offset` instead; false if there is none. */
    move(name, offset) {
        if (!(offset >= 0)) throw new RangeError('A bookmark is at an offset of 0 or more.');
        const at = this._find(name);
        if (at < 0) return false;
        this._items[at] = Object.freeze({ ...this._items[at], offset });
        this._order();
        this._changed();
        return true;
    }

    /** Takes the bookmark of that name away; false if there is none. */
    remove(name) {
        const at = this._find(name);
        if (at < 0) return false;
        this._items.splice(at, 1);
        this._changed();
        return true;
    }

    /** Gives the bookmark of that name another; false if there is none, or another bookmark has that one. */
    rename(name, newName) {
        if (typeof newName !== 'string' || !newName.trim()) throw new TypeError('A bookmark needs a name.');
        const at = this._find(name), taken = this._find(newName);
        if (at < 0 || (taken >= 0 && taken !== at)) return false;
        this._items[at] = Object.freeze({ ...this._items[at], name: newName });
        this._changed();
        return true;
    }

    /** Takes every bookmark away: how many there were. */
    clear() {
        const count = this._items.length;
        this._items = [];
        if (count > 0) this._changed();
        return count;
    }

    /**
     * The source was edited (`{ start, removed, inserted }`, the texts that went and came): each place moves with the
     * text. Only what the edit really changed counts -- what it removed and put back the same at either end is left
     * out -- so that a whole source replaced by another that is mostly the same (the raw Markdown view's text taken
     * back) moves no place but those in what changed. A place before what changed stays, one after it moves by what it
     * took and gave, and one inside it goes to where it starts.
     */
    edited({ start, removed, inserted }) {
        if (!this._items.length) return;
        let same = 0;
        while (same < removed.length && same < inserted.length && removed[same] === inserted[same]) same++;
        let sameEnd = 0;
        while (sameEnd < removed.length - same && sameEnd < inserted.length - same &&
            removed[removed.length - 1 - sameEnd] === inserted[inserted.length - 1 - sameEnd]) sameEnd++;
        const at = start + same, took = removed.length - same - sameEnd, gave = inserted.length - same - sameEnd;
        if (took === 0 && gave === 0) return;
        this._items = this._items.map((item) => {
            const place = item.offset;
            const moved = place <= at ? place : place >= at + took ? place - took + gave : at;
            return moved === place ? item : Object.freeze({ ...item, offset: moved });
        });
    }

    _find(name) {
        const wanted = String(name).trim().toUpperCase();
        return this._items.findIndex((item) => item.name.toUpperCase() === wanted);
    }

    _order() {
        this._items.sort((a, b) => a.offset - b.offset);
    }

    _changed() {
        this.dispatchEvent(new Event('change'));
    }
}

/**
 * What MaxPad's bookmark stream says of `bookmarks` (`{ name, offset }`s, places in `text`, the document's Markdown):
 * `{"version":1,"bookmarks":[{"name","offset","line","column"}]}`, each with the start of its line (80 characters at
 * most) and its column there, to find it by (`placedBookmarks`).
 */
export function keptBookmarks(text, bookmarks) {
    const kept = [];
    for (const bookmark of bookmarks) {
        const offset = Math.max(0, Math.min(bookmark.offset, text.length));
        const start = lineStart(text, offset);
        const line = text.slice(start, lineEnd(text, start));
        kept.push({ name: bookmark.name, offset, line: line.slice(0, LINE_KEPT), column: offset - start });
    }
    return JSON.stringify({ version: 1, bookmarks: kept });
}

/**
 * The bookmarks `json` keeps (`keptBookmarks`), placed in `text`: each at its column of the line that starts with its
 * line's text, the one nearest where it was; where no line does, where it was (in the text). None for JSON that is not
 * such; one with no name, or that is not there, is passed over.
 */
export function placedBookmarks(json, text) {
    let kept;
    try {
        kept = JSON.parse(json);
    } catch {
        return [];
    }
    const placed = [];
    for (const bookmark of Array.isArray(kept?.bookmarks) ? kept.bookmarks : []) {
        if (!bookmark || typeof bookmark.name !== 'string' || !bookmark.name.trim()) continue;
        const was = Math.max(0, Math.min(Number(bookmark.offset) || 0, text.length));
        const column = Math.max(0, Number(bookmark.column) || 0);
        let offset = was;
        const line = typeof bookmark.line === 'string' ? bookmark.line : '';
        const start = line.length ? lineStartingWith(text, line, was - column) : null;
        if (start !== null) offset = Math.min(start + column, lineEnd(text, start));
        placed.push({ name: bookmark.name.trim(), offset });
    }
    return placed;
}

// The start of the line that starts with `line` nearest `near`; null if none does.
function lineStartingWith(text, line, near) {
    let best = null;
    for (let at = text.indexOf(line); at >= 0; at = at + 1 < text.length ? text.indexOf(line, at + 1) : -1) {
        if (lineStart(text, at) !== at) continue;
        if (best === null || Math.abs(at - near) < Math.abs(best - near)) best = at;
        else if (at > near) break; // (each next one is farther)
    }
    return best;
}

// Where the line `offset` is on starts: after the line ending before it (CR LF, LF or CR).
function lineStart(text, offset) {
    let start = offset;
    while (start > 0 && text[start - 1] !== '\n' && text[start - 1] !== '\r') start--;
    return start;
}

// Where the line that starts at `start` ends: at its line ending, or the text's end.
function lineEnd(text, start) {
    for (let at = start; at < text.length; at++) if (text[at] === '\n' || text[at] === '\r') return at;
    return text.length;
}
