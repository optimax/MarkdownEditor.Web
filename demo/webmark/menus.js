// WebMark's menus (the example editor's): a menu bar, its drop-down menus with their submenus, and a menu opened at
// the pointer (a right click's). A menu is a list of items, '-' for a separator between them, each item
//
//   { label, key, run, enabled, checked, items, plain }
//
// `label` with a _ before its access key, as MaxMark's own are written ("Save _As..."), or as it is when `plain` is
// true; `key` the keys shown beside it; `run()` what it does; `enabled()` and `checked()`, asked when the menu opens,
// whether it can be chosen and whether it has a check mark; `items` a submenu, a list or a function that gives one when
// the submenu opens.
//
// The menus never take the keyboard focus: the caret stays in the document, and the keys go to an open menu first
// (arrows, Enter, Escape, Home, End, an item's access key). F10 opens the first menu.

function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

/** A label's text without its _, and its access key (a small letter), if it has one. */
export function labelParts(label) {
    const at = label.indexOf('_');
    if (at < 0 || at === label.length - 1) return { text: label, key: null, at: -1 };
    return { text: label.slice(0, at) + label.slice(at + 1), key: label[at + 1].toLowerCase(), at };
}

function setLabel(element, label) {
    const { text, at } = labelParts(label);
    if (at < 0) {
        element.textContent = text;
        return;
    }
    element.append(text.slice(0, at), el('u', null, text[at]), text.slice(at + 1));
}

const listOf = (items) => (typeof items === 'function' ? items() : items) ?? [];

export class Menus {
    /**
     * @param {HTMLElement} bar The element the menu bar's titles go into.
     * @param {Array} menus `[{ label, items }]`, the menus in order.
     * @param {object} [options] `blocked()`: true while the keys are another's (a dialog is open), so F10 opens nothing.
     */
    constructor(bar, menus, options = {}) {
        this.bar = bar;
        this.menus = menus;
        this.options = options;
        // (the open menus: the first the bar's or the pointer's, each after it a submenu of the one before)
        this.popups = [];
        this.openIndex = -1; // (which of the bar's menus is open)
        this.titles = [];
        bar.setAttribute('role', 'menubar');
        menus.forEach((menu, index) => {
            const title = el('div', 'menu-title');
            setLabel(title, menu.label);
            title.setAttribute('role', 'menuitem');
            title.setAttribute('aria-haspopup', 'menu');
            title.addEventListener('mousedown', (event) => {
                event.preventDefault(); // (the caret stays in the document)
                if (this.openIndex === index) this.close();
                else this.openMenu(index);
            });
            title.addEventListener('mouseenter', () => {
                if (this.openIndex >= 0 && this.openIndex !== index) this.openMenu(index);
            });
            bar.append(title);
            this.titles.push(title);
        });
        document.addEventListener('keydown', (event) => this._onKey(event), true);
        document.addEventListener('mousedown', (event) => {
            if (this.isOpen && !this._holds(event.target)) this.close();
        }, true);
        window.addEventListener('blur', () => this.close());
        window.addEventListener('resize', () => this.close());
    }

    get isOpen() {
        return this.popups.length > 0;
    }

    /** Opens the bar's menu `index`, with its first item marked when the keyboard opened it. */
    openMenu(index, byKeyboard = false) {
        this.close();
        const title = this.titles[index];
        if (!title) return;
        this.openIndex = index;
        title.classList.add('open');
        const box = title.getBoundingClientRect();
        this._open(listOf(this.menus[index].items), { left: box.left, top: box.bottom });
        if (byKeyboard) this._step(0, 1);
    }

    /** Opens a menu of `items` at a point of the window (a right click's). */
    openAt(x, y, items) {
        this.close();
        this._open(listOf(items), { left: x, top: y });
    }

    close() {
        for (const popup of this.popups) popup.element.remove();
        this.popups = [];
        this.titles[this.openIndex]?.classList.remove('open');
        this.openIndex = -1;
    }

    _holds(target) {
        return target instanceof Node &&
            (this.bar.contains(target) || this.popups.some((popup) => popup.element.contains(target)));
    }

    // Shows a menu of `items` at `place` ({ left, top }, or beside the item of the menu before it: { beside }), kept
    // inside the window.
    _open(items, place) {
        const level = this.popups.length;
        const element = el('div', 'menu');
        element.setAttribute('role', 'menu');
        element.addEventListener('mousedown', (event) => event.preventDefault());
        element.addEventListener('contextmenu', (event) => event.preventDefault());
        const popup = { element, items, rows: [], index: -1 };
        items.forEach((item, index) => {
            if (item === '-') {
                element.append(el('div', 'menu-separator'));
                popup.rows.push(null);
                return;
            }
            const row = el('div', 'menu-item');
            const enabled = item.enabled ? !!item.enabled() : true;
            const checked = item.checked ? !!item.checked() : false;
            row.setAttribute('role', item.checked ? 'menuitemcheckbox' : 'menuitem');
            if (item.checked) row.setAttribute('aria-checked', String(checked));
            if (!enabled) row.setAttribute('aria-disabled', 'true');
            const label = el('span', 'menu-label');
            if (item.plain) label.textContent = item.label; // (a name, a file's say: a _ in it is its own)
            else setLabel(label, item.label);
            row.append(el('span', 'menu-check', checked ? '✓' : ''), label, el('span', 'menu-key', item.key ?? ''),
                el('span', 'menu-arrow', item.items ? '›' : ''));
            row.addEventListener('mouseenter', () => this._mark(level, index, true));
            row.addEventListener('click', () => this._choose(level, index));
            popup.rows.push(enabled ? row : null);
            element.append(row);
        });
        document.body.append(element);
        const box = element.getBoundingClientRect(), width = window.innerWidth, height = window.innerHeight;
        let left, top;
        if (place.beside) {
            const beside = place.beside.getBoundingClientRect();
            left = beside.right - 2;
            if (left + box.width > width) left = Math.max(0, beside.left - box.width + 2);
            top = beside.top - 4;
        } else {
            ({ left, top } = place);
            if (left + box.width > width) left = Math.max(0, width - box.width);
        }
        if (top + box.height > height) top = Math.max(0, height - box.height);
        element.style.left = `${Math.round(left)}px`;
        element.style.top = `${Math.round(top)}px`;
        element.style.maxHeight = `${height - Math.round(top)}px`;
        this.popups.push(popup);
    }

    // Marks item `index` of menu `level` as the one the keys act on, and closes the submenus after that menu; with the
    // pointer, an item with a submenu opens it.
    _mark(level, index, byPointer = false) {
        while (this.popups.length > level + 1) this.popups.pop().element.remove();
        const popup = this.popups[level];
        if (!popup) return;
        popup.rows[popup.index]?.classList.remove('marked');
        popup.index = popup.rows[index] ? index : -1;
        popup.rows[popup.index]?.classList.add('marked');
        popup.rows[popup.index]?.scrollIntoView({ block: 'nearest' });
        if (byPointer && popup.index >= 0 && popup.items[index].items) this._submenu(level, index, false);
    }

    _submenu(level, index, byKeyboard) {
        const popup = this.popups[level];
        this._open(listOf(popup.items[index].items), { beside: popup.rows[index] });
        if (byKeyboard) this._step(level + 1, 1);
    }

    // The next item that can be chosen, `by` 1 after the marked one or -1 before it, round the ends.
    _step(level, by, from = null) {
        const popup = this.popups[level];
        const count = popup.rows.length;
        let index = from ?? popup.index;
        for (let tried = 0; tried < count; tried++) {
            index = (index + by + count) % count;
            if (popup.rows[index]) return this._mark(level, index);
        }
        return undefined;
    }

    _choose(level, index) {
        const popup = this.popups[level];
        const item = popup?.items[index];
        if (!item || !popup.rows[index]) return;
        if (item.items) {
            this._mark(level, index);
            this._submenu(level, index, true);
            return;
        }
        this.close();
        item.run?.();
    }

    _onKey(event) {
        if (!this.isOpen) {
            const plain = !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
            if (event.key === 'F10' && plain && !this.options.blocked?.()) {
                event.preventDefault();
                event.stopImmediatePropagation();
                this.openMenu(0, true);
            }
            return;
        }
        if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return;
        // (every other key is the menu's while one is open: none reaches the document)
        event.preventDefault();
        event.stopImmediatePropagation();
        const level = this.popups.length - 1, popup = this.popups[level];
        const fromBar = this.openIndex >= 0;
        const beside = (by) => this.openMenu((this.openIndex + by + this.menus.length) % this.menus.length, true);
        switch (event.key) {
            case 'ArrowDown': return this._step(level, 1);
            case 'ArrowUp': return this._step(level, -1, popup.index < 0 ? 0 : null);
            case 'Home': return this._step(level, 1, -1);
            case 'End': return this._step(level, -1, 0);
            case 'ArrowRight':
                if (popup.index >= 0 && popup.items[popup.index].items) return this._submenu(level, popup.index, true);
                return fromBar ? beside(1) : undefined;
            case 'ArrowLeft':
                if (level > 0) return this._mark(level - 1, this.popups[level - 1].index);
                return fromBar ? beside(-1) : undefined;
            case 'Escape':
                if (level > 0) return this._mark(level - 1, this.popups[level - 1].index);
                return this.close();
            case 'Tab': return this.close();
            case 'Enter':
            case ' ':
                return popup.index >= 0 ? this._choose(level, popup.index) : undefined;
            default: {
                if (event.key.length !== 1 || event.ctrlKey || event.altKey || event.metaKey) return undefined;
                const key = event.key.toLowerCase();
                const index = popup.items.findIndex((item, at) => popup.rows[at] && !item.plain &&
                    labelParts(item.label).key === key);
                return index >= 0 ? this._choose(level, index) : undefined;
            }
        }
    }
}
