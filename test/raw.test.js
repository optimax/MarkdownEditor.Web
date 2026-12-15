// The raw Markdown view: its paragraphs, the map between it and the source, and the editor in it.
import { test, equal, ok } from './harness.js';
import { MarkdownState } from '../src/markdown/state.js';
import {
    rawStarts, rawTexts, toRaw, rawToSource, rawFromSource, sourceOfRaw, standInFor,
} from '../src/markdown/rawView.js';
import { MarkdownEditor, SOFT_BREAK } from '../src/index.js';

// (a break of the view written as ↵, to read)
const shown = (texts) => texts.map((text) => text.split(SOFT_BREAK).join('↵'));

test('the raw view\'s paragraphs start where the formatted view\'s do', () => {
    const source = '# T\n\nsome\ntext\n\n- a\n- b\n\n| x | y |\n|---|---|\n| 1 | 2 |\n';
    const state = new MarkdownState(source);
    const starts = rawStarts(state);
    const texts = rawTexts(source, starts);
    equal(shown(texts), ['# T↵', 'some↵text↵', '- a', '- b↵', '| x | y |↵|---|---|', '| 1 | 2 |↵']);
    equal(sourceOfRaw(texts), source, 'the view says the source');
    equal(shown(rawTexts('', rawStarts(new MarkdownState('')))), ['']);
});

test('a place in the source is the same place in the raw view', () => {
    const source = 'ab\n\ncd\nef\n\n> g';
    const state = new MarkdownState(source);
    const starts = rawStarts(state);
    const texts = rawTexts(source, starts);
    for (let offset = 0; offset <= source.length; offset++) {
        const position = toRaw(offset, starts, texts);
        equal(rawToSource(position, texts), offset, `offset ${offset} there and back`);
        equal(rawFromSource(offset, texts), position, `offset ${offset} by the text`);
    }
});

function makeEditor(markdown, options = {}) {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    return new MarkdownEditor(stage, { markdown, toolbar: false, ...options });
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const typeInto = (editor, text) => editor.view.input.dispatchEvent(
    new InputEvent('beforeinput', { inputType: 'insertText', data: text, cancelable: true }));

test('looking at the source changes nothing', () => {
    const editor = makeEditor('# Title\r\n\r\nSome **bold** text.');
    editor.select(14);
    typeInto(editor, 'x');
    const value = editor.value, version = editor.version;
    editor.rawMode = true;
    equal(editor.view.getParagraphText(1), 'Some x**bold** text.', 'the source as it is, nothing hidden');
    equal(editor.selection, { anchor: 15, caret: 15 }, 'the caret where it was');
    editor.rawMode = false;
    equal([editor.value, editor.version, editor.canUndo], [value, version, true]);
    editor.undo();
    equal(editor.value, '# Title\r\n\r\nSome **bold** text.', 'the history as it was');
});

test('text changed in the source is the document, one undo step', async () => {
    const editor = makeEditor('Some text.');
    editor.select(5);
    editor.rawMode = true;
    typeInto(editor, '**');
    editor.select(11);
    typeInto(editor, '**');
    equal(editor.value, 'Some **text**.', 'the value is what the view says');
    equal(editor.isInline('strong'), false, 'no formats in the source');
    editor.undo();
    equal(editor.value, 'Some **text.', 'in the source, an edit at a time');
    editor.redo();
    editor.rawMode = false;
    equal(editor.value, 'Some **text**.');
    equal(editor.view.paragraphs[0].runs.find((run) => run.bold)?.text, 'text', 'formatted again');
    equal(editor.selection.caret, 13, 'the caret where it was in the text');
    editor.undo();
    equal(editor.value, 'Some text.', 'one undo: the document as it was before the source was shown');
    ok(!editor.rawMode);
});

test('a break character of the document\'s own (U+2028) is still one after the source was changed', async () => {
    // (SOFT_BREAK is U+2028, the character the view breaks a paragraph with: here it is in the document itself)
    const source = `one${SOFT_BREAK}two\nthree\n\nfour`;
    const state = new MarkdownState(source);
    const standIn = standInFor(source);
    const texts = rawTexts(source, rawStarts(state), standIn);
    equal(shown(texts), [`one${standIn}two↵three↵`, 'four'], 'the document\'s own break is another character there');
    equal(sourceOfRaw(texts, standIn), source, 'and the view says the source');
    equal(standInFor('no such character'), null, 'none is needed where the source has no U+2028');
    const editor = makeEditor(source, { rawMode: true });
    editor.select(source.length);
    typeInto(editor, '!');
    equal(editor.value, source + '!', 'in the view');
    equal(editor.selection.caret, source.length + 1, 'a place in the view is the same place in the source');
    let copied = null;
    editor.view.clipboard = { writeText: async (text) => (copied = text) };
    editor.select(0, 7);
    await editor.view.copy();
    equal(copied, `one${SOFT_BREAK}two`, 'copied as itself');
    editor.raw.commit();
    equal(editor.controller.getMarkdown(), source + '!', 'made the document');
    editor.rawMode = false;
    equal(editor.value, source + '!', 'and after the view is left');
});

test('commit() in the raw view makes the text the document, and leaves the view where it was scrolled to', () => {
    const source = Array.from({ length: 400 }, (_, i) => `paragraph ${i + 1}`).join('\n\n');
    const editor = makeEditor(source, { rawMode: true });
    const view = editor.view;
    editor.select(source.length);
    view.scrollToLineAt(view.caret, 100);
    ok(view.scroller.scrollTop > 1000, 'scrolled down to the caret, in the last paragraph');
    typeInto(editor, 'x');
    const top = view.lineTopInView(view.caret), version = editor.controller.version;
    editor.raw.commit();
    equal([editor.rawMode, editor.controller.getMarkdown()], [true, source + 'x'], 'the document, and still the raw view');
    ok(editor.controller.version > version, 'a step of the document\'s history');
    ok(Math.abs(view.lineTopInView(view.caret) - top) < 1, 'the caret\'s line where it was on the screen');
    // (the caret out of sight: the view stays where it was scrolled to)
    view.scroller.scrollTop = 500;
    typeInto(editor, 'y');
    view.scroller.scrollTop = 500;
    editor.raw.commit();
    ok(Math.abs(view.scroller.scrollTop - 500) < 1, `scrolled to 500 still, not ${view.scroller.scrollTop}`);
    equal(editor.controller.getMarkdown(), source + 'xy');
});

test('the caret out of sight, the line at the top of the window stays at the top as the views are switched', () => {
    // (MaxPad's since its user's answer (b) of 2026-12-03, "keep the place": the caret's line went to the middle)
    const source = Array.from({ length: 400 }, (_, i) => `paragraph ${i + 1}`).join('\n\n');
    const editor = makeEditor(source);
    const view = editor.view;
    editor.select(0);
    const lineAtTop = () => {
        const box = view.scroller.getBoundingClientRect();
        const position = view.positionFromPoint(box.left + box.width / 2, box.top + 1);
        const offset = editor.offsetAt(position);
        return { line: source.slice(0, offset).split('\n').length, top: view.getCaretRect(position).top - box.top };
    };
    for (const raw of [true, false]) {
        view.scroller.scrollTop = 3000;
        view._layout();
        const before = lineAtTop();
        ok(view.lineTopInView(view.caret) === null && before.line > 10, 'the caret out of sight, far above');
        editor.rawMode = raw;
        const after = lineAtTop();
        equal(after.line, before.line, `the same line at the top (${raw ? 'into' : 'out of'} the raw view)`);
        ok(Math.abs(after.top - before.top) < 1, `as far from the top: ${after.top}, not ${before.top}`);
        equal(editor.selection.caret, 0, 'the caret where it was');
    }
});

test('the paragraph numbers of the two views agree', () => {
    const editor = makeEditor('# T\n\ntext\nmore\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```\nx\n```\n\n- i\n- j',
        { showParagraphNumbers: true });
    const numbersOf = () => {
        const view = editor.view, out = [];
        for (let i = 0; i < view.paragraphCount; i++) {
            const first = view.paragraphs[i].cell ? view.paragraphs[i].cell.column === 0 : true;
            if (first) out.push(view.getParagraphNumber(i));
        }
        return out;
    };
    const formatted = numbersOf();
    editor.rawMode = true;
    equal(numbersOf(), formatted, 'a number for each paragraph of the raw view, as the formatted view has them');
    ok(editor.showParagraphNumbers, 'the gutter stays');
});

test('the paragraph types of the two views agree, and follow the source', () => {
    const editor = makeEditor('# T\n\ntext\nmore\n\n> q\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```\nx\n```\n\n- i\n- j',
        { showParagraphTypes: true });
    const typesOf = () => {
        const view = editor.view, out = [];
        for (let i = 0; i < view.paragraphCount; i++) {
            if (!view.paragraphs[i].cell || view.paragraphs[i].cell.column === 0) out.push(view.getStyleName(i));
        }
        return out;
    };
    const formatted = typesOf();
    equal(formatted, ['Heading 1', 'Paragraph', 'Quote', 'Table header', 'Table row', 'Code fence', 'Code', 'Code fence',
        'Bullet', 'Bullet']);
    editor.rawMode = true;
    equal(typesOf(), formatted, 'each line of the source has the type of the block it begins');
    editor.select(0);
    typeInto(editor, '#');
    equal(editor.view.getStyleName(0), 'Heading 2', 'a line\'s type follows its text');
    editor.rawMode = false;
    equal(editor.view.paragraphLabels, null, 'the formatted view names its paragraphs by their styles');
});

test('the raw view\'s lines in the looks of their kinds, which follow the text and make no step of Undo (MaxPad\'s ' +
    'RawView.Kinds and Restyle, its built-in dark raw look)', async () => {
    const source = '---\na: b\n---\n\n# T\n\n```\nx\n```\n\ntext';
    const editor = makeEditor(source, { theme: 'dark' });
    editor.rawMode = true;
    const view = editor.view;
    const styles = () => Array.from({ length: view.paragraphCount }, (_, i) => view.getParagraph(i).styleId);
    equal(styles(), ['front-matter-fence', 'front-matter', 'front-matter-fence', 'h1', 'code-fence', 'code',
        'code-fence-close', 'p'], 'each line the kind of the block it begins');
    equal(view.styleProvider.getParagraphStyle('h1').className, 'mde-content-raw mde-content-raw-heading mde-content-raw-h1');
    equal(view.styleProvider.getParagraphStyle('raw').className, 'mde-content-raw', 'a line of no kind');
    const code = view.content.querySelector('.mde-content-raw-code-block');
    equal(getComputedStyle(code).color, 'rgb(187, 171, 255)', 'code in the dark theme\'s color, as MaxPad\'s');
    editor.select(source.length - 4);
    typeInto(editor, '#');
    typeInto(editor, ' ');
    await tick();
    const version = editor.version;
    editor.raw.restyle();
    await tick();
    equal(styles()[7], 'h1', 'a line\'s look follows its text');
    equal(editor.version, version, 'restyling changes no text');
    editor.undo();
    editor.undo();
    editor.raw.restyle();
    equal([editor.raw.source(), styles()[7]], [source, 'p'], 'Undo takes the typing back, and the look follows');
});

test('formatting does nothing in the source; setting the value leaves it', () => {
    const editor = makeEditor('word', { rawMode: true });
    ok(editor.rawMode, 'started in the source');
    editor.select(2);
    editor.toggleInline('strong');
    editor.setHeadingLevel(1);
    equal(editor.value, 'word');
    editor.value = '# New';
    ok(!editor.rawMode);
    equal(editor.value, '# New');
});

test('Shift+F12 switches the raw view on and off, as Ctrl+Shift+R does (MaxPad\'s F12, which the browser keeps)',
    async () => {
    const editor = makeEditor('Some **bold** text.');
    editor.select(3);
    const press = (key, modifiers) => editor.view.input.dispatchEvent(
        new KeyboardEvent('keydown', { key, code: key, cancelable: true, ...modifiers }));
    press('F12', { shiftKey: true });
    ok(editor.rawMode, 'on');
    press('F12', { shiftKey: true });
    ok(!editor.rawMode, 'and off');
    press('R', { code: 'KeyR', ctrlKey: true, shiftKey: true });
    ok(editor.rawMode, 'Ctrl+Shift+R still');
    editor.rawMode = false;
    equal(editor.value, 'Some **bold** text.', 'nothing changed');
});
