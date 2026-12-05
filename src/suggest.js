// A list of suggestions under the caret, for what is being typed: MaxPad's lists of what can be put in, its "/" commands
// (its 18134b1) and its ":" emoji (its 33cbce1), built as its `@` and `[[` lists are. The list is the editor's: a popup
// in its frame, under the caret's line, never taking the focus (the caret stays in the text, and typing goes on). The
// arrows move in it, Enter or Tab takes the item marked, a click takes the one clicked, Escape closes it.

const CSS = `
.mde-suggest { position: absolute; z-index: 20; min-width: 180px; max-width: 320px; max-height: 260px; overflow-y: auto;
  box-sizing: border-box; padding: 4px; border: 1px solid var(--mde-line); border-radius: 8px; background: var(--mde-bg);
  color: var(--mde-ink); box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18); font: 13px system-ui, -apple-system, "Segoe UI",
  sans-serif; }
.mde-suggest-item { display: flex; align-items: baseline; gap: 12px; padding: 4px 8px; border-radius: 5px; cursor: pointer;
  white-space: nowrap; }
.mde-suggest-item[aria-selected="true"] { background: var(--mde-pressed); color: var(--mde-accent); }
.mde-suggest-label { flex: 1; overflow: hidden; text-overflow: ellipsis; }
.mde-suggest-detail { opacity: 0.6; font-size: 12px; }
`;

let injected = false;
function injectStyles() {
    if (injected || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    injected = true;
}

let lists = 0;

export class SuggestionList {
    /**
     * @param {HTMLElement} container The element the list is drawn in (positioned: the editor's body).
     * @param {Function} onPick Called with the item taken: `{ label, detail }` and whatever else it carries.
     */
    constructor(container, onPick) {
        injectStyles();
        this.container = container;
        this.onPick = onPick;
        this.items = [];
        this.index = 0;
        this.element = null;
        this.id = `mde-suggest-${++lists}`;
    }

    get isOpen() {
        return !!this.element;
    }

    /** The item marked, which Enter or Tab takes. */
    get marked() {
        return this.items[this.index] ?? null;
    }

    /** Shows `items` under `rect` (the caret's, in client coordinates), the first marked; none closes the list. */
    show(items, rect) {
        if (!items.length) {
            this.close();
            return;
        }
        this.items = items;
        this.index = 0;
        if (!this.element) {
            this.element = document.createElement('div');
            this.element.className = 'mde-suggest';
            this.element.id = this.id;
            this.element.setAttribute('role', 'listbox');
            // (the caret stays in the text: a press on the list does not take the focus)
            this.element.addEventListener('mousedown', (event) => event.preventDefault());
            this.container.append(this.element);
        }
        this.element.replaceChildren(...items.map((item, index) => {
            const row = document.createElement('div');
            row.className = 'mde-suggest-item';
            row.id = `${this.id}-${index}`;
            row.setAttribute('role', 'option');
            const label = document.createElement('span');
            label.className = 'mde-suggest-label';
            label.textContent = item.label;
            row.append(label);
            if (item.detail) {
                const detail = document.createElement('span');
                detail.className = 'mde-suggest-detail';
                detail.textContent = item.detail;
                row.append(detail);
            }
            row.addEventListener('click', () => this.pick(index));
            return row;
        }));
        this._mark();
        this._place(rect);
    }

    close() {
        this.element?.remove();
        this.element = null;
        this.items = [];
    }

    /** The mark moved `by` items, round the list's ends. */
    step(by) {
        if (!this.items.length) return;
        this.index = (this.index + by + this.items.length) % this.items.length;
        this._mark();
    }

    /** The item at `index` (the marked one) taken: the list closes, and `onPick` is called with it. */
    pick(index = this.index) {
        const item = this.items[index];
        this.close();
        if (item) this.onPick(item);
    }

    _mark() {
        [...this.element.children].forEach((row, index) => row.setAttribute('aria-selected', String(index === this.index)));
        this.element.children[this.index]?.scrollIntoView({ block: 'nearest' });
    }

    // Under the caret's line, or over it where there is no room under it; inside the container's width.
    _place(rect) {
        const box = this.container.getBoundingClientRect();
        const element = this.element;
        let left = rect.left - box.left, top = rect.top - box.top + rect.height + 2;
        element.style.left = '0px';
        element.style.top = '0px';
        const width = element.offsetWidth, height = element.offsetHeight;
        left = Math.max(0, Math.min(left, box.width - width));
        if (top + height > box.height && rect.top - box.top - height - 2 >= 0) top = rect.top - box.top - height - 2;
        element.style.left = left + 'px';
        element.style.top = top + 'px';
    }
}
