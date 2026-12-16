// WebMark's keyboard shortcuts (the example editor's), as MaxMark's Tools > Keyboard Shortcuts has them (its
// OptimaxTools.Keyboard's `ShortcutKey` and `ShortcutAssignments`; MarkPad's `MarkPad.ShortcutService.pas`): which keys
// can be shortcuts, each written one way ("Ctrl+Shift+S"), and which command has which keys -- its defaults unless the
// user gave it others, no key given to two commands -- with what the settings keep of what the user changed, and a file
// of every command's keys to save and to load. No page in it.

import { keyChord } from '../../src/index.js';

// The keys whose name a key event gives as what they type with Shift: by their place, as without it.
const BY_CODE = {
    Equal: '=', Minus: '-', BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Slash: '/', Semicolon: ';',
    Quote: '\'', Backslash: '\\', Backquote: '`', IntlBackslash: '\\',
};

// The names a key is written by, MaxPad's (`ShortcutKey.Text`: "Alt+Left", "Ctrl+Esc"), whatever a file, a setting or
// a key event writes it as (any case).
const NAMES = new Map(Object.entries({
    esc: 'Esc', escape: 'Esc', del: 'Delete', delete: 'Delete', ins: 'Insert', insert: 'Insert', space: 'Space',
    enter: 'Enter', return: 'Enter', backspace: 'Backspace', back: 'Backspace', tab: 'Tab', home: 'Home', end: 'End',
    pageup: 'PageUp', pgup: 'PageUp', pagedown: 'PageDown', pgdn: 'PageDown', up: 'Up', arrowup: 'Up',
    down: 'Down', arrowdown: 'Down', left: 'Left', arrowleft: 'Left', right: 'Right', arrowright: 'Right',
}));

const MODIFIERS = { ctrl: 'Ctrl', control: 'Ctrl', alt: 'Alt', shift: 'Shift' };
const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'OS', 'CapsLock']);

// What the system keeps for itself: never a shortcut, whatever a file says (MaxPad's `Reserved`).
const RESERVED = new Set(['Alt+F4', 'Alt+Space', 'Alt+Tab', 'Alt+Esc', 'Ctrl+Esc']);

const isFunctionKey = (key) => /^F([1-9]|1[0-9]|2[0-4])$/.test(key);

/**
 * A key as a shortcut is written, read from `text` ("ctrl+shift+s", "Control+=", "f5"): its modifiers, Ctrl, Alt and
 * Shift, in that order, then the key, a letter or a character as a capital, a function key, or a key's name
 * ("PageDown"). Null for text that is no key.
 */
export function parseShortcut(text) {
    if (typeof text !== 'string' || !text.trim()) return null;
    let rest = text.trim();
    const held = new Set();
    for (;;) {
        const plus = rest.length > 1 ? rest.indexOf('+', 1) : -1; // (not the key itself: a lone "+")
        const modifier = plus < 0 ? null : MODIFIERS[rest.slice(0, plus).trim().toLowerCase()];
        if (!modifier) break;
        held.add(modifier);
        rest = rest.slice(plus + 1).trim();
    }
    let key = rest;
    if ([...key].length === 1) key = key.toUpperCase();
    else if (/^f\d+$/i.test(key)) key = key.toUpperCase();
    else if (NAMES.has(key.toLowerCase())) key = NAMES.get(key.toLowerCase());
    else if (!/^[A-Za-z][A-Za-z0-9]*$/.test(key)) return null;
    if (!key || MODIFIER_KEYS.has(key)) return null;
    return [...['Ctrl', 'Alt', 'Shift'].filter((name) => held.has(name)), key].join('+');
}

/**
 * Whether a key (as `parseShortcut` writes it) can be a shortcut (MaxPad's `ShortcutKey.IsValid`): a key with Ctrl or
 * Alt, or a function key with anything or nothing, or Shift+Delete or Shift+Insert (Windows' Cut and Paste); not what
 * the system keeps (Alt+F4, Alt+Tab...). Any other key types or moves the caret, which a shortcut must not take from
 * the user. Nor Ctrl and Alt with a character: on Windows that is AltGr, which types one in many layouts (the Polish ł
 * is AltGr+L), and no shortcut may stand in its way.
 */
export function isShortcut(key) {
    const parts = typeof key === 'string' ? key.split(/\+(?=.)/) : [];
    const name = parts[parts.length - 1], held = new Set(parts.slice(0, -1));
    if (!name || RESERVED.has(key)) return false;
    if (held.has('Ctrl') && held.has('Alt') && [...name].length === 1) return false;
    return held.has('Ctrl') || held.has('Alt') || isFunctionKey(name) || key === 'Shift+Delete' || key === 'Shift+Insert';
}

/**
 * The shortcut a key event is (as `parseShortcut` writes it), or null for a key that cannot be one (`isShortcut`): Cmd
 * as Ctrl on a Mac, a letter by the letter the layout types (`keyChord`'s), and a punctuation key by its place, as
 * without Shift ("Ctrl+Shift+=").
 */
export function shortcutOf(event) {
    let key = parseShortcut(keyChord(event));
    if (key && BY_CODE[event.code]) {
        const parts = key.split(/\+(?=.)/);
        parts[parts.length - 1] = BY_CODE[event.code];
        key = parts.join('+');
    }
    return key && isShortcut(key) ? key : null;
}

/**
 * Which keys are whose (MaxPad's `ShortcutAssignments`): each command's keys, its defaults unless the user gave it
 * others, and no key given to two commands. What the user changed is what `overrides` keeps in the settings, so that a
 * command the user left alone takes its defaults as they are in a later version.
 */
export class ShortcutAssignments {
    /**
     * `commands`: `[{ id, text, defaults }]`, in the order the user sees them, each known by its `id`, called by its
     * `text` (a menu's path: "Format > Bold"), with its default keys. `overrides`: the keys the user gave commands in
     * place of their defaults, `{ id: [keys] }` (`overrides()`'s): a key that is none is left out, and an id that is no
     * command's left alone.
     */
    constructor(commands, overrides = null) {
        this.commands = commands;
        this._byId = new Map();
        this._keys = new Map();
        for (const command of commands) {
            if (this._byId.has(command.id)) throw new Error(`Two commands are known by "${command.id}".`);
            this._byId.set(command.id, command);
        }
        // (a key the user gave is the command's before any command's default; among either, the first command's)
        const taken = new Set();
        const claim = (keys) => keys.filter((key) => !taken.has(key) && taken.add(key));
        const given = overrides && typeof overrides === 'object' ? overrides : {};
        for (const command of commands) {
            if (Array.isArray(given[command.id])) this._keys.set(command.id, claim(validKeys(given[command.id])));
        }
        for (const command of commands) {
            if (!this._keys.has(command.id)) this._keys.set(command.id, claim(this._defaultsOf(command)));
        }
    }

    // A command's defaults that can be its shortcuts.
    _defaultsOf(command) {
        return validKeys(command.defaults ?? []);
    }

    /** The default keys of the command known by `id` that can be shortcuts (none for an id that is no command's). */
    defaultKeysOf(id) {
        const command = this.find(id);
        return command ? this._defaultsOf(command) : [];
    }

    /** A copy, to change without changing this (what a dialog edits until the user says OK). */
    clone() {
        const copy = new ShortcutAssignments(this.commands);
        for (const [id, keys] of this._keys) copy._keys.set(id, [...keys]);
        return copy;
    }

    /** The command known by `id`, or null. */
    find(id) {
        return this._byId.get(id) ?? null;
    }

    /** The keys of the command known by `id` (none for an id that is no command's). */
    keysOf(id) {
        return this._keys.get(id) ?? [];
    }

    /** The command `key` is given to, or null. */
    ownerOf(key) {
        return this.commands.find((command) => this._keys.get(command.id).includes(key)) ?? null;
    }

    /** Whether the command known by `id` has keys other than its defaults: the user gave it others, or took them. */
    isChanged(id) {
        const command = this.find(id);
        return !!command && this.keysOf(id).join('\n') !== this._defaultsOf(command).join('\n');
    }

    /** Whether any command has keys other than its defaults (what Reset All gives back). */
    get hasChanges() {
        return this.commands.some((command) => this.isChanged(command.id));
    }

    /** Whether `key` is a default key of any command (whoever has it now). */
    isDefaultOfAny(key) {
        return this.commands.some((command) => this._defaultsOf(command).includes(key));
    }

    /**
     * Gives `key` to the command known by `id`, after the keys it has, and takes it from the command that had it. False,
     * and nothing changed, for a key that cannot be a shortcut or an id that is no command's.
     */
    assign(id, key) {
        const keys = this._keys.get(id);
        if (!keys || !isShortcut(key)) return false;
        if (keys.includes(key)) return true;
        for (const others of this._keys.values()) {
            const at = others.indexOf(key);
            if (at >= 0) others.splice(at, 1);
        }
        keys.push(key);
        return true;
    }

    /** Takes every key from the command known by `id`. */
    clear(id) {
        this._keys.get(id)?.splice(0);
    }

    /** Gives the command known by `id` its default keys again, taken from whoever has them. */
    reset(id) {
        const command = this.find(id);
        if (!command) return;
        this.clear(id);
        for (const key of this._defaultsOf(command)) this.assign(id, key);
    }

    /** Gives every command its default keys again. */
    resetAll() {
        const taken = new Set();
        for (const command of this.commands) {
            this._keys.set(command.id, this._defaultsOf(command).filter((key) => !taken.has(key) && taken.add(key)));
        }
    }

    /**
     * Every command's keys as a file keeps them (Save As), in JSON, as MaxPad writes its own: the keys of each command
     * by its id, in the order the user sees the commands, for `load` to make them so again, here or in another browser.
     */
    toJson() {
        const commands = {};
        for (const command of this.commands) commands[command.id] = [...this._keys.get(command.id)];
        return JSON.stringify({ keyboardShortcuts: 1, commands }, null, 2);
    }

    /**
     * Makes the keys what `json` says (what `toJson` wrote: Load): each command it names has the keys it lists, and every
     * other command its defaults, the keys the file gives coming first. A key that is none, and an id that is no
     * command's, are left out. Gives how many of these commands it named; with none (another program's file), nothing
     * is changed. Throws for text that is no such file.
     */
    load(json) {
        const file = JSON.parse(json);
        const commands = file && typeof file === 'object' && !Array.isArray(file) ? file.commands : null;
        if (!commands || typeof commands !== 'object' || Array.isArray(commands)) {
            throw new Error('It is not a file of keyboard shortcuts.');
        }
        const given = {};
        for (const [id, keys] of Object.entries(commands)) {
            if (Array.isArray(keys)) given[id] = keys.filter((key) => typeof key === 'string');
        }
        const named = Object.keys(given).filter((id) => this._byId.has(id)).length;
        if (!named) return 0;
        const loaded = new ShortcutAssignments(this.commands, given);
        for (const [id, keys] of loaded._keys) this._keys.set(id, keys);
        return named;
    }

    /**
     * What the user changed, as the settings keep it: the keys of each command whose keys are not its defaults (none,
     * for one the user took every key from).
     */
    overrides() {
        const changed = {};
        for (const command of this.commands) {
            if (this.isChanged(command.id)) changed[command.id] = [...this._keys.get(command.id)];
        }
        return changed;
    }
}

// The keys of a list that can be shortcuts, each written one way, each once.
function validKeys(texts) {
    const out = [];
    for (const text of texts) {
        const key = parseShortcut(text);
        if (key && isShortcut(key) && !out.includes(key)) out.push(key);
    }
    return out;
}
