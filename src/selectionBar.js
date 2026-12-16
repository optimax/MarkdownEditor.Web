// A small bar of the common formats beside a selection made with the mouse (MaxPad's `SelectionBar`, its 8a5ed4c; its
// user's TO-DO "A Formatting Bar Beside the Selection", an idea from Beauty and Word's mini toolbar; MarkPad's the same):
// buttons of the toolbar's look, which run the editor's commands on the text. It shows just above where the selection
// was let go, and fades as the pointer goes away from it, gone when the pointer is far. The bar is the editor's: drawn
// in its frame, never taking the focus, so that the text keeps the keyboard and its selection. The editor says when it
// shows and when it goes (`MarkdownEditor`'s `selectionBar`).

const CSS = `
.mde-selection-bar { position: absolute; z-index: 20; display: flex; gap: 1px; padding: 2px; box-sizing: border-box;
  border: 1px solid var(--mde-line); border-radius: 4px; background: var(--mde-bg); color: var(--mde-ink);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); }
.mde-selection-bar button { all: unset; box-sizing: border-box; display: inline-flex; align-items: center;
  justify-content: center; width: 27px; height: 24px; border-radius: 4px; cursor: pointer; color: var(--mde-ink); }
.mde-selection-bar button:hover { background: var(--mde-hover); }
.mde-selection-bar svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 2;
  stroke-linecap: round; stroke-linejoin: round; }
`;

let injected = false;
function injectStyles() {
    if (injected || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    injected = true;
}

export class SelectionBar {
    /** How far, in pixels, the pointer goes from the bar before the bar is gone; nearer, it fades. */
    static REACH = 160;

    /** How near the pointer is for the bar to be wholly there. */
    static NEAR = 8;

    /**
     * How much of the bar is there with the pointer `distance` pixels from it: wholly within NEAR, none from REACH on,
     * and in between in proportion.
     */
    static opacityAt(distance) {
        const { NEAR, REACH } = SelectionBar;
        return distance <= NEAR ? 1 : distance >= REACH ? 0 : 1 - (distance - NEAR) / (REACH - NEAR);
    }

    /**
     * @param {HTMLElement} container The element the bar is drawn in (positioned: the editor's body).
     * @param {Array} items The buttons, in their order: `{ name, label, icon }` (the icon an SVG's content, 24 by 24).
     * @param {Function} run Called with a button's name when it is clicked.
     */
    constructor(container, items, run) {
        injectStyles();
        this.container = container;
        this.element = document.createElement('div');
        this.element.className = 'mde-selection-bar';
        this.element.setAttribute('role', 'toolbar');
        this.element.setAttribute('aria-label', 'Formatting of the selection');
        // (the caret stays in the text: a press on the bar does not take the focus)
        this.element.addEventListener('mousedown', (event) => event.preventDefault());
        for (const { name, label, icon } of items) {
            const button = document.createElement('button');
            button.type = 'button';
            button.tabIndex = -1;
            button.dataset.command = name;
            button.title = label;
            button.setAttribute('aria-label', label.replace(/ \(.*\)$/, ''));
            button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;
            button.addEventListener('click', () => run(name));
            this.element.append(button);
        }
        this._onMove = (event) => this.fade(event.clientX, event.clientY);
    }

    get isOpen() {
        return this.element.isConnected;
    }

    /** How much of it is there: 1 wholly, less as the pointer goes away. */
    get opacity() {
        return Number(this.element.style.opacity || 1);
    }

    /**
     * The bar shown just above the point (`clientX`, `clientY`), in the middle of it, inside the container; where there
     * is no room above it, and `under` is given (a client y), below that.
     */
    showAt(clientX, clientY, under = null) {
        this.element.style.opacity = '1';
        if (!this.isOpen) {
            this.container.append(this.element);
            window.addEventListener('mousemove', this._onMove, true);
        }
        const box = this.container.getBoundingClientRect();
        const width = this.element.offsetWidth, height = this.element.offsetHeight;
        const left = Math.min(clientX - box.left - width / 2, this.container.clientWidth - width);
        this.element.style.left = `${Math.max(0, left)}px`;
        const top = clientY - box.top - height - 12;
        this.element.style.top = `${top < 0 && under !== null ? under - box.top + 4 : Math.max(0, top)}px`;
    }

    /** Puts the bar away. */
    close() {
        if (!this.isOpen) return;
        window.removeEventListener('mousemove', this._onMove, true);
        this.element.remove();
    }

    /** The bar faded as far as the pointer, at (`clientX`, `clientY`), is from it; gone at the end. */
    fade(clientX, clientY) {
        if (!this.isOpen) return;
        const place = this.element.getBoundingClientRect();
        const dx = Math.max(0, place.left - clientX, clientX - place.right);
        const dy = Math.max(0, place.top - clientY, clientY - place.bottom);
        const opacity = SelectionBar.opacityAt(Math.hypot(dx, dy));
        if (opacity <= 0) this.close();
        else this.element.style.opacity = String(opacity);
    }
}
