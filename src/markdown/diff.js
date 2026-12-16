// The differences between two texts (MaxPad's OptimaxTools.Diff: SequenceDiff and TextDiff), for Compare: line by line
// -- a "line" whatever the caller compares as one, a line of a file or a paragraph of a document -- with what differs
// inside the lines that were changed, word by word. Its own, as MaxPad's is: Eugene Myers' algorithm ("An O(ND)
// Difference Algorithm and Its Variations", 1986), in its linear-space form.

/** How far the search for the shortest list goes before it settles for a longer one (MaxPad's `MaximumCost`). */
const MAXIMUM_COST = 4096;
/** How much alike two lines must be to count as one line changed (MaxPad's `PairingSimilarity`). */
export const PAIRING_SIMILARITY = 0.4;
const MOST_PAIRS_WEIGHED = 4096; // (a longer changed stretch is lines removed and lines added, none paired)

/**
 * Which items of `old` the new sequence does not have, and which of `next` the old one does not (MaxPad's
 * `SequenceDiff.Marks`): `{ removed, added }`, arrays of booleans; the items not marked are the same, in order, in both.
 * Items are compared with `===` (strings, as MaxPad compares them, ordinally).
 */
export function sequenceMarks(old, next) {
    const numbers = new Map(), numbered = (items) => items.map((item) => {
        if (!numbers.has(item)) numbers.set(item, numbers.size);
        return numbers.get(item);
    });
    const a = numbered(old), b = numbered(next);
    const removed = new Array(a.length).fill(false), added = new Array(b.length).fill(false);
    if (a.length || b.length) {
        const size = 2 * (a.length + b.length + 1) + 2;
        search(a, b, removed, added, new Int32Array(size), new Int32Array(size), 0, a.length, 0, b.length);
    }
    return { removed, added };
}

// Myers' search, in linear space: the middle of a shortest path found from both corners at once, then each half.
function search(a, b, removed, added, down, up, aLow, aHigh, bLow, bHigh) {
    while (aLow < aHigh && bLow < bHigh && a[aLow] === b[bLow]) [aLow, bLow] = [aLow + 1, bLow + 1];
    while (aLow < aHigh && bLow < bHigh && a[aHigh - 1] === b[bHigh - 1]) [aHigh, bHigh] = [aHigh - 1, bHigh - 1];
    if (aLow === aHigh) return added.fill(true, bLow, bHigh);
    if (bLow === bHigh) return removed.fill(true, aLow, aHigh);
    const middle = middleOf(a, b, down, up, aLow, aHigh, bLow, bHigh);
    if (!middle) { // (too far apart to search further: the stretch replaced whole)
        removed.fill(true, aLow, aHigh);
        return added.fill(true, bLow, bHigh);
    }
    search(a, b, removed, added, down, up, aLow, middle[0], bLow, middle[1]);
    return search(a, b, removed, added, down, up, middle[0], aHigh, middle[1], bHigh);
}

function middleOf(a, b, down, up, aLow, aHigh, bLow, bHigh) {
    const n = aHigh - aLow, m = bHigh - bLow, downK = aLow - bLow, upK = aHigh - bHigh, odd = ((n - m) & 1) !== 0;
    const middle = a.length + b.length + 1, downOffset = middle - downK, upOffset = middle - upK;
    const most = Math.min(Math.floor((n + m) / 2) + 1, MAXIMUM_COST);
    down[downOffset + downK + 1] = aLow;
    up[upOffset + upK - 1] = aHigh;
    for (let d = 0; d <= most; d++) {
        for (let k = downK - d; k <= downK + d; k += 2) {
            let x = k === downK - d || (k !== downK + d && down[downOffset + k - 1] < down[downOffset + k + 1])
                ? down[downOffset + k + 1] : down[downOffset + k - 1] + 1;
            let y = x - k;
            while (x < aHigh && y < bHigh && a[x] === b[y]) [x, y] = [x + 1, y + 1];
            down[downOffset + k] = x;
            if (odd && k > upK - d && k < upK + d && up[upOffset + k] <= x) return [x, y];
        }
        for (let k = upK - d; k <= upK + d; k += 2) {
            let x = k === upK + d || (k !== upK - d && up[upOffset + k - 1] < up[upOffset + k + 1])
                ? up[upOffset + k - 1] : up[upOffset + k + 1] - 1;
            let y = x - k;
            while (x > aLow && y > bLow && a[x - 1] === b[y - 1]) [x, y] = [x - 1, y - 1];
            up[upOffset + k] = x;
            if (!odd && k >= downK - d && k <= downK + d && x <= down[downOffset + k]) return [x, y];
        }
    }
    return null;
}

/**
 * The marks as stretches (MaxPad's `SequenceDiff.Compare`): `[{ kind, oldStart, oldCount, newStart, newCount }]`, in
 * order, covering both whole, `kind` 'same', 'removed', 'added', or 'changed' where a removal and an addition meet.
 */
export function sequenceSpans(old, next) {
    const { removed, added } = sequenceMarks(old, next), spans = [];
    let i = 0, j = 0;
    while (i < removed.length || j < added.length) {
        const oldStart = i, newStart = j;
        while (i < removed.length && j < added.length && !removed[i] && !added[j]) [i, j] = [i + 1, j + 1];
        if (i > oldStart) {
            spans.push({ kind: 'same', oldStart, oldCount: i - oldStart, newStart, newCount: j - newStart });
            continue;
        }
        while (i < removed.length && removed[i]) i++;
        while (j < added.length && added[j]) j++;
        const oldCount = i - oldStart, newCount = j - newStart;
        const kind = !oldCount ? 'added' : !newCount ? 'removed' : 'changed';
        spans.push({ kind, oldStart, oldCount, newStart, newCount });
    }
    return spans;
}

/**
 * What became of each line of `old` and of `next` (MaxPad's `TextDiff.Lines`), in the order a reader meets them:
 * `[{ kind, oldIndex, newIndex, inline }]`, `kind` 'same', 'removed' (`newIndex` -1), 'added' (`oldIndex` -1), or
 * 'changed' where a removed line and an added one are enough alike, with what differs inside it (`inline`, as `within`
 * gives it). Removed lines come before the added ones of a stretch, but for a changed line, which stands where its new
 * line does.
 */
export function lineChanges(old, next) {
    const changes = [];
    for (const span of sequenceSpans(old, next)) {
        if (span.kind === 'same') {
            for (let i = 0; i < span.oldCount; i++) {
                changes.push({ kind: 'same', oldIndex: span.oldStart + i, newIndex: span.newStart + i });
            }
        } else if (span.kind === 'removed') {
            for (let i = 0; i < span.oldCount; i++) {
                changes.push({ kind: 'removed', oldIndex: span.oldStart + i, newIndex: -1 });
            }
        } else if (span.kind === 'added') {
            for (let i = 0; i < span.newCount; i++) {
                changes.push({ kind: 'added', oldIndex: -1, newIndex: span.newStart + i });
            }
        } else {
            changed(changes, old, next, span);
        }
    }
    return changes;
}

// A stretch where lines were removed and lines added: each removed line paired with the added one most like it, in order
// (the pairing that has the most in common), the pair one changed line; the lines left over removed, or added.
function changed(changes, old, next, span) {
    const m = span.oldCount, n = span.newCount;
    let inline = [], paired = [];
    if (m * n <= MOST_PAIRS_WEIGHED) {
        inline = Array.from({ length: m }, () => new Array(n));
        const best = Array.from({ length: m + 1 }, () => new Float64Array(n + 1));
        for (let i = 1; i <= m; i++) {
            for (let j = 1; j <= n; j++) {
                const inside = within(old[span.oldStart + i - 1], next[span.newStart + j - 1]);
                inline[i - 1][j - 1] = inside;
                const together = inside.similarity >= PAIRING_SIMILARITY ? best[i - 1][j - 1] + inside.similarity : -1;
                best[i][j] = Math.max(together, best[i - 1][j], best[i][j - 1]);
            }
        }
        for (let i = m, j = n; i > 0 && j > 0;) {
            const here = inline[i - 1][j - 1];
            if (here.similarity >= PAIRING_SIMILARITY && best[i][j] === best[i - 1][j - 1] + here.similarity) {
                paired.push([i - 1, j - 1]);
                [i, j] = [i - 1, j - 1];
            } else if (best[i][j] === best[i - 1][j]) {
                i--;
            } else {
                j--;
            }
        }
        paired = paired.reverse();
    }
    let oldAt = 0, newAt = 0;
    const flush = (oldEnd, newEnd) => {
        for (; oldAt < oldEnd; oldAt++) changes.push({ kind: 'removed', oldIndex: span.oldStart + oldAt, newIndex: -1 });
        for (; newAt < newEnd; newAt++) changes.push({ kind: 'added', oldIndex: -1, newIndex: span.newStart + newAt });
    };
    for (const [oldLine, newLine] of paired) {
        flush(oldLine, newLine);
        changes.push({
            kind: 'changed', oldIndex: span.oldStart + oldLine, newIndex: span.newStart + newLine,
            inline: inline[oldLine][newLine],
        });
        [oldAt, newAt] = [oldLine + 1, newLine + 1];
    }
    flush(m, n);
}

const WORD = /[\p{L}\p{Nd}\p{Nl}\p{M}\p{Pc}]/u;

// The pieces of a text: each run of letters and digits (with the marks that combine with them), each run of white space,
// and every other character by itself (MaxPad's `Pieces`).
function piecesOf(text) {
    const pieces = [], chars = [...text];
    let at = 0, k = 0;
    while (k < chars.length) {
        const start = at;
        if (WORD.test(chars[k])) {
            while (k < chars.length && WORD.test(chars[k])) at += chars[k++].length;
        } else if (/\s/.test(chars[k])) {
            while (k < chars.length && /\s/.test(chars[k])) at += chars[k++].length;
        } else {
            at += chars[k++].length;
        }
        pieces.push({ start, length: at - start });
    }
    return pieces;
}

/**
 * What differs between two versions of a line, word by word (MaxPad's `TextDiff.Within`): `{ removed, added,
 * similarity }`, the stretches (`{ start, length }`) of the old one the new does not have and of the new one the old
 * does not, and how alike the two are, from 0 to 1 (white space counting for little).
 */
export function within(old, next) {
    if (old === next) return { removed: [], added: [], similarity: 1 };
    const oldPieces = piecesOf(old), newPieces = piecesOf(next);
    const text = (source, piece) => source.substr(piece.start, piece.length);
    const marks = sequenceMarks(oldPieces.map((piece) => text(old, piece)), newPieces.map((piece) => text(next, piece)));
    const weight = (source, piece) => (/\s/.test(source[piece.start]) ? 0.1 : piece.length);
    let common = 0, all = 0;
    oldPieces.forEach((piece, i) => {
        all += weight(old, piece);
        if (!marks.removed[i]) common += 2 * weight(old, piece);
    });
    for (const piece of newPieces) all += weight(next, piece);
    return {
        removed: stretches(oldPieces, marks.removed), added: stretches(newPieces, marks.added),
        similarity: all ? common / all : 0,
    };
}

// The marked pieces as stretches of the text, those side by side as one.
function stretches(pieces, marked) {
    const out = [];
    pieces.forEach((piece, i) => {
        if (!marked[i]) return;
        const last = out[out.length - 1];
        if (last && last.start + last.length === piece.start) last.length += piece.length;
        else out.push({ ...piece });
    });
    return out;
}
