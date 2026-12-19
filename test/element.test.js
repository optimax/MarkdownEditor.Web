// <markdown-editor>: the Markdown written in it, and the form field it is.
import { test, equal } from './harness.js';
import '../src/element.js';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

async function staged(html) {
    const stage = document.getElementById('stage');
    stage.innerHTML = html;
    await tick();
    return stage;
}

test('a <template> is read as the Markdown written in it: a quote\'s ">", an "&", and its HTML', async () => {
    const stage = await staged('<markdown-editor style="height: 200px"><template>\n' +
        '  > A quote\n\n  R&D, a < b, <kbd>Ctrl</kbd><br> <!-- a note -->\n</template></markdown-editor>');
    equal(stage.querySelector('markdown-editor').value, '> A quote\n\nR&D, a < b, <kbd>Ctrl</kbd><br> <!-- a note -->');
});

test('the element\'s attributes, at first and changed; its linkclick passed on to the page', async () => {
    const stage = await staged('<markdown-editor readonly theme="dark" toolbar="undo redo | strong" paragraph-numbers ' +
        'screen-reader="on" copy-text-as-it-reads value="[a](https://x.y)" style="height: 200px"></markdown-editor>');
    const element = stage.querySelector('markdown-editor');
    const editor = element.editor;
    const state = () => [editor.readOnly, editor.theme.background, editor.toolbarItems, editor.showParagraphNumbers,
        editor.screenReader, editor.copyTextAsItReads];
    equal(state(), [true, '#1e1f22', ['undo', 'redo', '|', 'strong'], true, 'on', true], 'at first');
    equal(element.value, '[a](https://x.y)', 'its value attribute');
    element.removeAttribute('readonly');
    element.setAttribute('theme', 'light');
    element.setAttribute('toolbar', 'false');
    element.removeAttribute('paragraph-numbers');
    element.setAttribute('screen-reader', 'off');
    element.removeAttribute('copy-text-as-it-reads');
    equal(state(), [false, '#ffffff', [], false, 'off', false], 'changed');
    let href = null;
    stage.addEventListener('linkclick', (event) => {
        href = event.detail.href;
        event.preventDefault();
    }, { once: true });
    const opened = [], open = window.open;
    window.open = (...args) => opened.push(args);
    try {
        const link = { target: 'https://x.y', title: null };
        editor.view.dispatchEvent(new CustomEvent('hyperlinkclick', { detail: { link } }));
    } finally {
        window.open = open;
    }
    equal([href, opened.length], ['https://x.y', 0], 'the page took the link: nothing opened');
    stage.replaceChildren();
});

test('input and change follow the user\'s changes only, as a <textarea>\'s: not a script\'s, a reset, a src file', async () => {
    const stage = await staged('<form><markdown-editor name="body" style="height: 200px"></markdown-editor></form>');
    const form = stage.querySelector('form'), element = form.querySelector('markdown-editor');
    const events = [];
    for (const type of ['input', 'change']) stage.addEventListener(type, () => events.push(type));
    let changes = 0;
    element.editor.addEventListener('change', () => changes++);
    element.value = '# Set';
    form.reset();
    equal([events, changes], [[], 2], 'a script\'s value and a form\'s reset: the editor\'s change only');
    element.editor.select(0);
    element.editor.view.input.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: 'x',
        cancelable: true }));
    equal([events, element.value, new FormData(form).get('body')], [['input', 'change'], 'x', 'x'], 'typed');
    events.length = 0;
    element.setAttribute('src', '../demo/sample.md');
    for (let i = 0; i < 100 && !element.value.startsWith('# Markdown'); i++) await new Promise((r) => setTimeout(r, 20));
    equal([events, new FormData(form).get('body') === element.value], [[], true], 'a src file loaded');
    stage.replaceChildren();
});

test('a form\'s reset brings back the Markdown the element was given, and the form sends it', async () => {
    const stage = await staged('<form><markdown-editor name="body" style="height: 200px">' +
        '<script type="text/markdown">\n# Initial\n</script></markdown-editor>' +
        '<markdown-editor name="other" value="*x*" style="height: 200px"></markdown-editor></form>');
    const form = stage.querySelector('form');
    const [body, other] = form.querySelectorAll('markdown-editor');
    body.value = '# Changed';
    other.value = 'y';
    equal(new FormData(form).get('body'), '# Changed');
    form.reset();
    equal([body.value, other.value], ['# Initial', '*x*']);
    equal(new FormData(form).get('body'), '# Initial');
    stage.replaceChildren();
});

test('a src document: load when it has come, error when it cannot be loaded, and only the last one asked for', async () => {
    const stage = await staged('<markdown-editor value="start" style="height: 200px"></markdown-editor>');
    const element = stage.querySelector('markdown-editor');
    const events = [], rejections = [];
    element.addEventListener('load', (event) => events.push(['load', event.detail.src]));
    element.addEventListener('error', (event) => events.push(['error', event.detail.src, event.detail.status]));
    const onRejection = (event) => {
        rejections.push(String(event.reason?.message ?? event.reason));
        event.preventDefault();
    };
    window.addEventListener('unhandledrejection', onRejection);
    const realFetch = window.fetch;
    const pending = [];
    const answer = (text, status = 200) => ({ ok: status === 200, status, text: async () => text });
    window.fetch = (url) => new Promise((resolve, reject) => pending.push({ url, resolve, reject }));
    try {
        // (a file that is not there, and a server that does not answer: the page is told, the document stays)
        element.setAttribute('src', 'nosuch.md');
        pending[0].resolve(answer('Not found', 404));
        await tick();
        element.setAttribute('src', 'unreachable.md');
        pending[1].reject(new TypeError('Failed to fetch'));
        await tick();
        equal(events, [['error', 'nosuch.md', 404], ['error', 'unreachable.md', null]]);
        equal(element.value, 'start', 'the document as it was');
        // (two asked for one after the other, the first one's answer coming last: the second is the document)
        events.length = 0;
        element.setAttribute('src', 'first.md');
        element.setAttribute('src', 'second.md');
        pending[3].resolve(answer('# Second'));
        await tick();
        pending[2].resolve(answer('# First'));
        await tick();
        equal([element.value, events], ['# Second', [['load', 'second.md']]]);
        // (and its failure is not told, a later one having been asked for)
        element.setAttribute('src', 'third.md');
        element.setAttribute('src', 'fourth.md');
        pending[4].resolve(answer('', 500));
        pending[5].resolve(answer('# Fourth'));
        await tick();
        equal([element.value, events.slice(1)], ['# Fourth', [['load', 'fourth.md']]]);
    } finally {
        window.fetch = realFetch;
        await tick();
        window.removeEventListener('unhandledrejection', onRejection);
    }
    equal(rejections, [], 'no rejection left for the page to find unhandled');
    stage.replaceChildren();
});

test('an element taken out of the page keeps its editor: its document, its history and what was set on it', async () => {
    const stage = await staged('<form><markdown-editor name="body" value="one" theme="dark" style="height: 200px">' +
        '</markdown-editor></form><div id="elsewhere"></div>');
    const form = stage.querySelector('form'), element = stage.querySelector('markdown-editor');
    const editor = element.editor, view = editor.view;
    const type = (text) => view.input.dispatchEvent(
        new InputEvent('beforeinput', { inputType: 'insertText', data: text, cancelable: true }));
    // (what holds the editor from outside the element: its listener of the pointer's kind, the view's observer of its
    // size; each call to take one up or to let go of it is noted)
    const calls = [];
    const noted = (object, method, name) => {
        const original = object[method].bind(object);
        object[method] = (...args) => {
            calls.push(name);
            return original(...args);
        };
    };
    noted(editor._finePointer, 'addEventListener', 'listen');
    noted(editor._finePointer, 'removeEventListener', 'unlisten');
    noted(view._resizeObserver, 'observe', 'observe');
    noted(view._resizeObserver, 'disconnect', 'unobserve');
    editor.select(3);
    type(' two');
    editor.theme = { base: 'dark', background: '#101010' }; // (set on the editor itself: no attribute says it)
    equal(element.value, 'one two');
    // (moved within the page, which is a removal and an insertion at once: nothing let go of)
    stage.querySelector('#elsewhere').append(element);
    await tick();
    equal([element.editor === editor, calls.filter((call) => call !== 'observe')], [true, []], 'moved');
    // (taken out: the editor kept, and a moment later what holds it from outside let go of)
    calls.length = 0;
    element.remove();
    equal(calls, [], 'not before the page has had the chance to put it back');
    await tick();
    equal([element.editor === editor, calls, element.value], [true, ['unlisten', 'unobserve'], 'one two'], 'taken out');
    // (out of the page it is the editor still: an attribute changed is the editor's, text typed is its document's)
    element.setAttribute('readonly', '');
    equal(editor.readOnly, true, 'an attribute changed while it is out of the page');
    element.removeAttribute('readonly');
    type('!');
    equal(element.value, 'one two!', 'typed while it is out of the page');
    // (put back: the same editor, which takes up again what it let go of, with its history, its caret, its theme)
    calls.length = 0;
    form.append(element);
    await tick();
    equal([element.editor === editor, calls], [true, ['listen', 'observe']], 'back');
    equal([editor.theme.background, editor.selection.caret, editor.canUndo], ['#101010', 8, true], 'as it was');
    equal(view.getCaretRect(view.caret).height > 0, true, 'laid out again');
    editor.undo(); // (what was typed, before it left the page and while it was out, is one step of typing)
    equal([element.value, new FormData(form).get('body')], ['one', 'one'], 'undo after the return: the history kept');
    editor.redo();
    equal(element.value, 'one two!', 'and redo');
    const events = [];
    element.addEventListener('input', () => events.push('input'));
    editor.select(0);
    type('x');
    equal([events, element.value, new FormData(form).get('body')], [['input'], 'xone two!', 'xone two!'], 'typed in it');
    form.reset();
    equal(element.value, 'one', 'a reset: the Markdown the element was given at first');
    stage.replaceChildren();
    await tick();
    equal(element.editor === editor, true, 'dropped by the page with its editor, which holds on to nothing outside it');
});

test('a long document scrolled, its element taken out of the page and put back: scrolled to where it was', async () => {
    const source = Array.from({ length: 80 }, (_, i) => `paragraph ${i + 1}`).join('\n\n');
    const stage = await staged('<markdown-editor toolbar="false" style="height: 200px"></markdown-editor>' +
        '<div id="narrow" style="width: 300px"></div>');
    const element = stage.querySelector('markdown-editor'), narrow = stage.querySelector('#narrow');
    element.value = source;
    const view = element.editor.view;
    element.editor.select(source.length);
    const scrolled = view.scroller.scrollTop, top = view.lineTopInView(view.caret);
    equal(scrolled > 500, true, 'scrolled down to the caret, in the last paragraph');
    element.remove();
    await tick();
    stage.prepend(element);
    await tick();
    equal([Math.round(view.scroller.scrollTop), Math.round(view.lineTopInView(view.caret))], [Math.round(scrolled),
        Math.round(top)], 'put back: where it was');
    // (moved at once into a narrower place: laid out for it, the caret's paragraph still in sight)
    narrow.append(element);
    await tick();
    equal([view.scroller.clientWidth <= 300, view.lineTopInView(view.caret) !== null], [true, true], 'moved, and narrower');
    stage.replaceChildren();
});
