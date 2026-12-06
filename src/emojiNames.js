// Emoji offered by name for what is typed after ":" (MaxPad's EmojiSuggestions, its 33cbce1; its user's TO-DO "Emoji by
// Name", answered (a) here too, 2026-12-05): ":" and at least two letters of a name (":spar") list the emoji with a word
// of their names starting so, the ones used most first, and the one taken goes into the text itself ("✨"), not its
// name, so that the Markdown stays plain and every program shows it. The names are Unicode's (`emoji.js`, loaded the
// first time they are asked for).

/** How many are listed at most. */
export const MOST = 30;

/** How many letters of a name are typed before the list opens. */
export const SHORTEST = 2;

/** How many of the emoji used are remembered, with how often each was (the most used kept). */
export const REMEMBERED = 100;

let all = null, loading = null;

/** Every emoji and its name, `[{ emoji, name }]` in Unicode's order, once they are loaded (`loadEmoji`); else null. */
export const loadedEmoji = () => all;

/** Loads the emoji and their names (`emoji.js`), once: a promise of them. */
export function loadEmoji() {
    return loading ??= import('./emoji.js').then((module) => (all = parseEmoji(module.default)));
}

/** The emoji of a list as `emoji.js` has it: an emoji a line, a tab, and its name. */
export function parseEmoji(text) {
    const list = [];
    for (const line of text.split(/\r?\n/)) {
        const tab = line.indexOf('\t');
        if (tab > 0) list.push({ emoji: line.slice(0, tab), name: line.slice(tab + 1) });
    }
    return list;
}

// (case and accents aside: "piñata" is "pinata")
const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const isWordCharacter = (character) => /[\p{L}\p{N}]/u.test(character);

/**
 * How well a name matches what is typed: 0 it is the name, 1 the name starts so, 2 a later word of it does (`matches`);
 * -1 not at all. Case and accents aside.
 */
export function rank(name, typed) {
    const a = fold(name), b = fold(typed);
    if (a === b) return 0;
    if (a.startsWith(b)) return 1;
    return matches(name, typed) ? 2 : -1;
}

/**
 * Whether `typed` is the start of a word of the name, and of what follows it ("thumbs up" of "thumbs up: light skin
 * tone"), or of the name without its spaces ("thumbsup"); case and accents aside.
 */
export function matches(name, typed) {
    const a = fold(name), b = fold(typed);
    for (let i = 0; i < a.length; i++) {
        if (isWordCharacter(a[i]) && (i === 0 || !isWordCharacter(a[i - 1])) && a.startsWith(b, i)) return true;
    }
    return a.replaceAll(' ', '').startsWith(b.replaceAll(' ', ''));
}

// How often each emoji was taken, on this page (MaxPad keeps them in its settings).
const uses = new Map();

/**
 * The emoji of `list` for what is typed after ":" (an underscore a space: ":thumbs_up"): those used most first; then the
 * one of that name, those whose names start so, the others, each in Unicode's order; `MOST` at most.
 */
export function suggestEmoji(list, typed) {
    if (typed.length < SHORTEST) return [];
    const wanted = typed.replaceAll('_', ' ');
    return list
        .map((entry, order) => ({ ...entry, order, rank: rank(entry.name, wanted) }))
        .filter((entry) => entry.rank >= 0)
        .sort((a, b) => (uses.get(b.emoji) ?? 0) - (uses.get(a.emoji) ?? 0) || a.rank - b.rank || a.order - b.order)
        .slice(0, MOST)
        .map(({ emoji, name }) => ({ emoji, name }));
}

/** One more use of an emoji, which lists it before those used less; past the most remembered, the least used goes. */
export function usedEmoji(emoji) {
    uses.set(emoji, (uses.get(emoji) ?? 0) + 1);
    while (uses.size > REMEMBERED) {
        let least = null;
        for (const [other, count] of uses) if (other !== emoji && (least === null || count < uses.get(least))) least = other;
        uses.delete(least);
    }
}

/** Forgets the emoji used (for a test). */
export function forgetEmojiUses() {
    uses.clear();
}
