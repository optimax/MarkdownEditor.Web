// <markdown-editor>: the editor as an element of the page, for pages that write HTML rather than script.
//
//   <markdown-editor name="body" theme="dark" style="height: 400px">
//     <script type="text/markdown">
//       # Hello
//
//       Some **bold** text.
//     </script>
//   </markdown-editor>
//
// Attributes: `src` (a Markdown file to load), `theme` ("light" or "dark"), `toolbar` ("false" for none, or the names of
// the items wanted, in order, separated by spaces or commas: "undo redo | strong em"), `readonly`,
// `name` (the field's name in a form: the element is a form field whose value is the Markdown), `image-base`,
// `paragraph-numbers` (each paragraph's number in a gutter), `paragraph-types` (each paragraph's type there),
// `outline` (headings that can be collapsed: marks beside them that fold what they head), `screen-reader` ("auto",
// "on" or "off": the editor's screen reader mode), `front-matter` (the YAML between "---" at the top of the document
// shown: it is hidden without it).
// Properties: `value`, `editor` (the MarkdownEditor). Events: 'input' and 'change' after each of the user's changes (as a
// <textarea>'s: not for a value a script sets, a form's reset or a `src` file), 'linkclick', and 'load' or 'error' when
// the `src` document has been loaded or could not be (as an <img>'s; they do not bubble).

import { MarkdownEditor } from './MarkdownEditor.js';

// The Markdown written inside the element, with the indentation its lines share taken off.
function initialMarkdown(element) {
    const source = element.querySelector('script[type="text/markdown"], template');
    let text = source ? (source instanceof HTMLTemplateElement ? templateText(source.content) : source.textContent)
        : element.textContent;
    text = text.replace(/^\s*\n/, '').replace(/\n\s*$/, '');
    const indents = text.split('\n').filter((line) => line.trim()).map((line) => /^[ \t]*/.exec(line)[0].length);
    const common = indents.length ? Math.min(...indents) : 0;
    if (!common) return text;
    return text.split('\n').map((line) => line.slice(Math.min(common, /^[ \t]*/.exec(line)[0].length))).join('\n');
}

// What a <template> holds, as the Markdown written in it: its text as text (a quote's ">" and an "&" as they are, where
// `innerHTML` gives "&gt;" and "&amp;"), and the elements the page's parser made of the HTML in it written as HTML.
function templateText(node) {
    let text = '';
    for (const child of node.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
            text += child.data;
        } else if (child.nodeType === Node.COMMENT_NODE) {
            text += `<!--${child.data}-->`;
        } else if (child.nodeType === Node.ELEMENT_NODE) {
            const html = child.cloneNode(false).outerHTML; // (its start tag, and its end tag unless it is a void one)
            const end = `</${child.localName}>`;
            const closed = html.endsWith(end);
            const inner = child instanceof HTMLTemplateElement ? child.content : child;
            text += (closed ? html.slice(0, -end.length) : html) + templateText(inner) + (closed ? end : '');
        }
    }
    return text;
}

// The toolbar an attribute asks for: all of it (none given, or "true"), none ("false"), or the items it names.
function toolbarOf(attribute) {
    const text = (attribute ?? '').trim();
    if (!text || text === 'true') return true;
    if (text === 'false') return false;
    return text.split(/[\s,]+/).filter(Boolean);
}

export class MarkdownEditorElement extends HTMLElement {
    static formAssociated = true;
    static observedAttributes = [
        'readonly', 'theme', 'src', 'image-base', 'paragraph-numbers', 'paragraph-types', 'toolbar', 'outline',
        'screen-reader', 'copy-markdown', 'copy-text-as-it-reads', 'front-matter',
    ];

    constructor() {
        super();
        this._internals = this.attachInternals?.() ?? null;
    }

    connectedCallback() {
        if (this.editor) {
            // (in a page again, after it was taken out of one or moved within it: its editor is the one it had, with
            // its document, its history and its caret, and takes up again what it let go of -- `disconnectedCallback`)
            this.editor.connect();
            return;
        }
        if (!this.style.display) this.style.display = 'block';
        const markdown = this.hasAttribute('value') ? this.getAttribute('value') : initialMarkdown(this);
        this._defaultValue = markdown; // (what a form's reset brings back)
        this.replaceChildren();
        this.editor = new MarkdownEditor(this, {
            markdown,
            theme: this.getAttribute('theme') ?? 'light',
            toolbar: toolbarOf(this.getAttribute('toolbar')),
            readOnly: this.hasAttribute('readonly'),
            imageBase: this.getAttribute('image-base') ?? undefined,
            showParagraphNumbers: this.hasAttribute('paragraph-numbers'),
            showParagraphTypes: this.hasAttribute('paragraph-types'),
            showOutline: this.hasAttribute('outline'),
            screenReader: this.getAttribute('screen-reader') ?? 'auto',
            copyMarkdown: this.hasAttribute('copy-markdown'),
            copyTextAsItReads: this.hasAttribute('copy-text-as-it-reads'),
            showFrontMatter: this.hasAttribute('front-matter'),
        });
        this.editor.addEventListener('change', () => {
            this._internals?.setFormValue(this.editor.value);
            // (as a <textarea>'s: the user's changes only, not a value a script sets, a form's reset or a `src` file;
            // the editor's own 'change' is raised for those too)
            if (this._settingValue) return;
            this.dispatchEvent(new Event('input', { bubbles: true }));
            this.dispatchEvent(new Event('change', { bubbles: true }));
        });
        this.editor.addEventListener('linkclick', (event) => {
            const relay = new CustomEvent('linkclick', { bubbles: true, cancelable: true, detail: event.detail });
            if (!this.dispatchEvent(relay)) event.preventDefault();
        });
        this._internals?.setFormValue(this.editor.value);
        if (this.hasAttribute('src')) this._load(this.getAttribute('src'));
    }

    // Out of the page, the element keeps its editor, with its document, its history, its caret and whatever was set on
    // it (the user, 2026-12-02: "keep the history instead" -- of destroying the editor and making another on the way
    // back): a page that takes a view out and puts it back in separate steps, as tab panels and routers do, finds it as
    // it left it. The editor only lets go of what holds it from outside the element (`MarkdownEditor.disconnect`), so
    // that an element dropped for good can be collected with it; a page that makes and drops these elements as its user
    // goes about would else keep an editor for each. Not when the element is in a page again at once: moved, which is a
    // removal and an insertion in one call of the page's.
    disconnectedCallback() {
        queueMicrotask(() => {
            if (!this.isConnected) this.editor?.disconnect();
        });
    }

    attributeChangedCallback(name, _old, value) {
        if (!this.editor) return;
        if (name === 'readonly') this.editor.readOnly = value !== null;
        else if (name === 'theme') this.editor.theme = value ?? 'light';
        else if (name === 'src' && value) this._load(value);
        else if (name === 'image-base') this.editor.imageBase = value;
        else if (name === 'paragraph-numbers') this.editor.showParagraphNumbers = value !== null;
        else if (name === 'paragraph-types') this.editor.showParagraphTypes = value !== null;
        else if (name === 'toolbar') this.editor.toolbarItems = toolbarOf(value);
        else if (name === 'outline') this.editor.showOutline = value !== null;
        else if (name === 'screen-reader') this.editor.screenReader = value ?? 'auto';
        else if (name === 'copy-markdown') this.editor.copyMarkdown = value !== null;
        else if (name === 'copy-text-as-it-reads') this.editor.copyTextAsItReads = value !== null;
        else if (name === 'front-matter') this.editor.showFrontMatter = value !== null;
    }

    // The `src` document loaded and made the element's: 'load' when it is (`detail.src`), 'error' when it cannot be
    // (`detail`: `src`, `status` -- the server's, or null when it gave no answer -- and `error`), the document left as it
    // is. Only the answer to the last `src` asked for counts: an earlier one that comes later is not the document.
    async _load(url) {
        const asked = (this._asked = (this._asked ?? 0) + 1);
        let markdown;
        try {
            const response = await fetch(url);
            if (!response.ok) {
                const error = new Error(`markdown-editor: could not load ${url} (${response.status})`);
                throw Object.assign(error, { status: response.status });
            }
            markdown = await response.text();
        } catch (error) {
            if (asked !== this._asked) return;
            const detail = { src: url, status: error.status ?? null, error };
            this.dispatchEvent(new CustomEvent('error', { detail }));
            return;
        }
        if (asked !== this._asked) return;
        if (!this.hasAttribute('image-base')) this.editor.imageBase = new URL(url, location.href).href;
        this._defaultValue = markdown; // (the document the element was given: a form's reset brings it back)
        this.value = markdown;
        this.dispatchEvent(new CustomEvent('load', { detail: { src: url } }));
    }

    get value() {
        return this.editor ? this.editor.value : '';
    }

    set value(markdown) {
        if (!this.editor) {
            this.setAttribute('value', markdown);
            return;
        }
        this._settingValue = true;
        try {
            this.editor.value = markdown;
        } finally {
            this._settingValue = false;
        }
        this._internals?.setFormValue(this.editor.value);
    }

    get name() {
        return this.getAttribute('name');
    }

    get form() {
        return this._internals?.form ?? null;
    }

    focus() {
        this.editor?.focus();
    }

    // A form's reset: the Markdown the element was given (written in it, its `value` attribute, or its `src` document)
    // comes back, as a <textarea> goes back to the text written in it.
    formResetCallback() {
        this.value = this._defaultValue ?? '';
    }
}

if (typeof customElements !== 'undefined' && !customElements.get('markdown-editor')) {
    customElements.define('markdown-editor', MarkdownEditorElement);
}
