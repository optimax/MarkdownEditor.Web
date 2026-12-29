// The editor in a real view: keys pressed and text typed into it, as the browser would send them, and after every
// command the check MaxPad.Editing.Tests make: the view is what the source says (each paragraph's text and style), and
// only the caret's paragraph shows its syntax.
import { test, equal, ok } from './harness.js';
import { MarkdownEditor, DEFAULT_TOOLBAR, SOFT_BREAK, GutterContent } from '../src/index.js';
import { MarkdownState } from '../src/markdown/state.js';
import { viewRunsOf } from '../src/markdown/projection.js';
import { symbolOf } from '../src/markdown/symbols.js';
import { linkPreview, headingSlug } from '../src/markdown/linkPreview.js';
import { loadEmoji, suggestEmoji, rank, matches, usedEmoji, forgetEmojiUses } from '../src/emojiNames.js';
import { parseNaturalDate, suggestDates, dateText } from '../src/naturalDates.js';
import { vimPattern, vimReplacement, replacementText } from '../src/view/vimPattern.js';

function makeEditor(markdown) {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const editor = new MarkdownEditor(stage, { markdown, toolbar: false, revealUnfocused: true });
    editor.focus();
    return editor;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

async function type(editor, text) {
    for (const ch of text) {
        editor.view.input.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: ch, cancelable: true }));
        await tick();
    }
}

async function press(editor, key, modifiers = {}) {
    const code = key.length === 1 ? 'Key' + key.toUpperCase() : key;
    editor.view.input.dispatchEvent(new KeyboardEvent('keydown', { key, code, cancelable: true, ...modifiers }));
    await tick();
}

// The view is what the source says, and the syntax shown is the caret's paragraph's (and its fence's partner's); a
// paragraph with line breaks waiting at its end shows them after its text, with its syntax (as MaxPad's check does).
function checkView(editor) {
    const source = editor.controller.state.source;
    const state = new MarkdownState(source, { caret: editor.controller.state.caret });
    const view = editor.view;
    equal(view.paragraphCount, state.paragraphs.length, 'the view has the projection\'s paragraphs');
    const caret = editor.controller.selection.caret;
    const shown = new Set(editor.controller._revealed.map((r) => r.index));
    const waiting = editor.controller.waitingBreak;
    for (let i = 0; i < state.paragraphs.length; i++) {
        const p = state.paragraphs[i];
        const breaks = waiting?.paragraph === i ? SOFT_BREAK.repeat(waiting.count) : '';
        equal(view.getParagraphText(i), p.text + breaks, `paragraph ${i}'s text`);
        equal(view.paragraphs[i].styleId, p.styleId, `paragraph ${i}'s style`);
        // (a fence shown as the partner of the one the caret is on shows as though the caret were at its start)
        const partner = (p.kind === 'fence' || p.kind === 'fence-close') && !(caret >= p.start && caret <= p.end);
        const at = breaks ? caret : shown.has(i) ? (partner ? p.start : caret) : null;
        const expected = viewRunsOf(p, at, state.doc).runs.map((run) => [run.text, run.hidden, run.styleId]);
        if (breaks) expected.push([breaks, false, null]);
        const actual = view.paragraphs[i].runs.map((run) => [run.text, !!run.hidden, run.styleId ?? null]);
        equal(actual, expected, `paragraph ${i}'s runs`);
    }
    const index = state.projection.paragraphAt(caret);
    const p = state.paragraphs[index];
    if (!waiting && caret >= p.start && caret <= p.end) ok(shown.has(index), 'the caret\'s paragraph shows its syntax');
}

test('several edits of a page\'s are one step of undo (inOneStep)', async () => {
    const editor = makeEditor('one two one\n\n- one');
    editor.select(18);
    await type(editor, 's');
    const view = editor.view;
    // (a page's Replace All: each match typed over, the last first, so that the places before it stay where they are)
    editor.inOneStep(() => {
        for (const start of [15, 8, 0]) view.typeOver(editor.positionAt(start), editor.positionAt(start + 3), 'three');
    });
    equal(editor.value, 'three two three\n\n- threes');
    checkView(editor);
    editor.undo();
    equal(editor.value, 'one two one\n\n- ones', 'one undo takes the three back, and not the letter typed before them');
    checkView(editor);
    editor.redo();
    equal(editor.value, 'three two three\n\n- threes', 'and one redo makes them again');
    editor.undo();
    editor.undo();
    equal([editor.value, editor.canUndo], ['one two one\n\n- one', false]);
    // (edits that leave the Markdown as it was are no step)
    editor.inOneStep(() => {
        view.typeOver(editor.positionAt(0), editor.positionAt(3), 'two');
        view.typeOver(editor.positionAt(0), editor.positionAt(3), 'one');
    });
    equal([editor.value, editor.canUndo], ['one two one\n\n- one', false]);
    editor.inOneStep(() => {});
    equal(editor.canUndo, false);
    // (in the raw view, whose history is its own, they stay an edit each)
    editor.rawMode = true;
    editor.inOneStep(() => {
        view.typeOver(editor.positionAt(8), editor.positionAt(11), 'four');
        view.typeOver(editor.positionAt(0), editor.positionAt(3), 'four');
    });
    equal(editor.value, 'four two four\n\n- one');
    editor.undo();
    equal(editor.value, 'one two four\n\n- one');
});

test('a position of the view and its offset in the Markdown (offsetAt, positionAt)', () => {
    const editor = makeEditor('# Title\n\nSome **bold** text');
    equal(editor.offsetAt({ paragraph: 0, index: 2 }), 2);
    equal(editor.offsetAt({ paragraph: 1, index: 5 }), 14, 'the paragraph starts at 9');
    equal(editor.positionAt(14), { paragraph: 1, index: 5 });
    equal(editor.positionAt(8), { paragraph: 1, index: 0 }, 'the blank line between two blocks: the next block\'s start');
    equal(editor.offsetAt({ paragraph: 1, index: 999 }), 27, 'a place past a paragraph\'s end is its end');
    // (in the raw view, of the text it shows: a block with the blank line after it is a paragraph there)
    editor.rawMode = true;
    equal(editor.offsetAt({ paragraph: 1, index: 5 }), 14);
    equal(editor.positionAt(14), { paragraph: 1, index: 5 });
    equal(editor.positionAt(3), { paragraph: 0, index: 3 });
});

test('Delete over a selection from an item\'s start of text takes only what it selects, and undo takes it back', async () => {
    // (MaxPad's rule since its df06bf5, this editor's user's answer (a), 2026-12-05)
    const start = '- a\n- b c';
    for (const key of ['Delete', 'Backspace']) {
        const editor = makeEditor(start);
        editor.select(6, 8); // ("b ", from the start of the second item's text)
        await press(editor, key);
        equal(editor.value, '- a\n- c', `${key}: "c" still the item's text`);
        equal(editor.selection, { anchor: 6, caret: 6 }, 'the caret at the start of what is left');
        equal(editor.blockType, 'bullet');
        checkView(editor);
        editor.undo();
        equal([editor.value, editor.selection], [start, { anchor: 6, caret: 8 }], 'one undo: the items, and the selection');
        editor.redo();
        equal(editor.value, '- a\n- c');
        checkView(editor);
    }
    // (from the start of the line, the marker with it: what is left is set apart from the item above)
    const editor = makeEditor(start);
    editor.select(4, 8);
    await press(editor, 'Delete');
    equal(editor.value, '- a\n\nc', 'from the start of the line: "c" a paragraph of its own');
    checkView(editor);
    editor.undo();
    editor.select(6, 8);
    await press(editor, 'Enter');
    equal(editor.value, '- a\n- \n- c', 'Enter: deleted as Delete does, then an item before what is left');
    checkView(editor);
    editor.undo();
    equal(editor.value, start, 'and one undo for both');
});

test('Delete over a selection that ends at the start of the next item\'s text leaves that item an item', async () => {
    const start = '1. one\n2. two\n3. three';
    for (const key of ['Delete', 'Backspace']) {
        const editor = makeEditor(start);
        editor.select(3, 10); // (from the start of the first item's text to the start of the second's: Shift+Down)
        await press(editor, key);
        equal(editor.value, '2. two\n3. three', `${key}: the first item's line goes, and the second keeps its marker`);
        equal(editor.selection, { anchor: 3, caret: 3 }, 'the caret at the start of the second item\'s text');
        equal(editor.blockType, 'number', 'still an item of the numbered list');
        checkView(editor);
        editor.undo();
        equal([editor.value, editor.selection], [start, { anchor: 3, caret: 10 }], 'one undo: the items, and the selection');
        editor.redo();
        equal(editor.value, '2. two\n3. three');
        checkView(editor);
    }
});

// (the user's "BUG: Deleting a Paragraph", 2026-12-19: the middle one of three paragraphs selected and deleted stayed,
// empty, with another empty one under it. Shift+End takes the paragraph's end now, as MaxPad's and MarkPad's do.)
test('Shift+End and Delete on a paragraph, an item or a heading: it goes whole, and undo brings it back', async () => {
    const cases = [
        ['First paragraph.\n\nSecond paragraph.\n\nThird paragraph.', 18, 'First paragraph.\n\nThird paragraph.', 18],
        ['- a\n- b\n- c', 6, '- a\n- c', 6],
        ['# Title\n\ntext', 2, 'text', 0],
        ['First.\n\nSome **bold**\n\nThird.', 8, 'First.\n\nThird.', 8],
    ];
    for (const [start, at, deleted, caret] of cases) {
        const editor = makeEditor(start);
        editor.select(at);
        await press(editor, 'End', { shiftKey: true });
        await press(editor, 'Delete');
        equal(editor.value, deleted, `${JSON.stringify(start)}: the paragraph goes whole`);
        equal(editor.selection.caret, caret, 'the caret at the start of what came up');
        checkView(editor);
        editor.undo();
        equal(editor.value, start, 'one undo brings it back');
        checkView(editor);
    }
});

// (the user's answer (a), 2026-12-19, to "Delete After a Triple Click": a triple click takes the paragraph's end too;
// Delete takes the paragraph whole, and what is typed or pasted over it replaces its text, its kind kept, as in Word)
test('a triple click and Delete take the paragraph whole; typed or pasted over, its text goes and its marker stays',
    async () => {
        const tripleClick = (editor, offset) => {
            const r = editor.view.getCaretRect(editor.positionAt(offset)), x = r.left + 1, y = r.top + r.height / 2;
            editor.view.scroller.dispatchEvent(new MouseEvent('mousedown',
                { clientX: x, clientY: y, button: 0, detail: 3, bubbles: true, cancelable: true }));
            window.dispatchEvent(new MouseEvent('mouseup', { clientX: x, clientY: y, button: 0, bubbles: true }));
        };
        const three = 'First paragraph.\n\nSecond paragraph.\n\nThird paragraph.';
        let editor = makeEditor(three);
        tripleClick(editor, 20);
        await tick();
        equal(editor.selection, { anchor: 18, caret: 37 }, 'the paragraph and its end');
        await press(editor, 'Delete');
        equal(editor.value, 'First paragraph.\n\nThird paragraph.', 'Delete: the paragraph goes whole');
        checkView(editor);
        editor.undo();
        equal(editor.value, three, 'one undo brings it back');
        const cases = [
            [three, 20, 'New', 'First paragraph.\n\nNew\n\nThird paragraph.'],
            ['- one\n- two\n- three', 9, 'X', '- one\n- X\n- three'],
            ['# Title ##\n\ntext', 4, 'H', '# H ##\n\ntext'],
            ['Setext\n======\n\ntext', 2, 'S', 'S\n======\n\ntext'],
            ['> quoted\n\nafter', 4, 'Q', '> Q\n\nafter'],
        ];
        for (const [start, at, typed, expected] of cases) {
            editor = makeEditor(start);
            tripleClick(editor, at);
            await tick();
            await type(editor, typed);
            equal(editor.value, expected, `${JSON.stringify(start)}: typed over, its text replaced, its kind kept`);
            checkView(editor);
        }
        editor = makeEditor('- one\n- two\n- three');
        tripleClick(editor, 9);
        await tick();
        const data = new DataTransfer();
        data.setData('text/plain', 'pasted');
        const paste = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
        editor.view.input.dispatchEvent(paste);
        await tick();
        equal(editor.value, '- one\n- pasted\n- three', 'pasted over: the same');
        checkView(editor);
        editor = makeEditor('before\n\n| a | b |\n|---|---|\n| 1 | 2 |');
        tripleClick(editor, 2);
        await tick();
        equal(editor.selection, { anchor: 0, caret: 6 }, 'before a table: the text alone');
        tripleClick(editor, 10);
        await tick();
        equal(editor.selection, { anchor: 10, caret: 11 }, 'in a cell: its text alone');
    });

test('typing, Enter in a list, and leaving it', async () => {
    const editor = makeEditor('- a');
    editor.select(3);
    await type(editor, 'b');
    await press(editor, 'Enter');
    await type(editor, 'c');
    await press(editor, 'Enter');
    await press(editor, 'Enter');
    await type(editor, 'd');
    equal(editor.value, '- ab\n- c\n\nd');
    checkView(editor);
});

test('in a list item, the hidden indentation of a line after a soft break takes no stop of the caret', async () => {
    // (the user's answer (b) of 2026-12-12 to "Indentation Shown After a Line Ending in a List Item")
    const source = '- a\n\n  second\n  soft';
    const editor = makeEditor(source);
    const soft = source.indexOf('soft'), lineEnd = source.indexOf('\n  soft');
    editor.select(soft);
    checkView(editor);
    await press(editor, 'ArrowLeft');
    equal(editor.controller.selection.caret, lineEnd, 'a step left goes on before the space that the line ending is');
    await press(editor, 'ArrowRight');
    equal(editor.controller.selection.caret, soft, 'a step right goes over that space and the indentation');
    await press(editor, 'ArrowLeft', { shiftKey: true });
    equal(editor.controller.selection, { anchor: soft, caret: lineEnd }, 'a selection too');
    editor.select(lineEnd + 1);
    equal(editor.controller.selection.caret, soft, 'a place inside the indentation is taken to its end');
    await type(editor, 'x');
    equal(editor.value, '- a\n\n  second\n  xsoft', 'and what is typed goes after the indentation');
    checkView(editor);
});

test('undo and redo go back and forth exactly', async () => {
    const editor = makeEditor('# Title\n\nSome *text*.');
    editor.select(16);
    await type(editor, 'more ');
    await press(editor, 'Enter');
    await type(editor, 'x');
    await press(editor, 'b', { ctrlKey: true });
    const after = editor.value;
    while (editor.canUndo) editor.undo();
    equal(editor.value, '# Title\n\nSome *text*.');
    checkView(editor);
    while (editor.canRedo) editor.redo();
    equal(editor.value, after);
    checkView(editor);
});

test('a word typed is one undo step', async () => {
    const editor = makeEditor('');
    await type(editor, 'one two');
    editor.undo();
    equal(editor.value, 'one ');
    editor.undo();
    equal(editor.value, '');
});

test('what is typed after an undo is a step of its own', async () => {
    const editor = makeEditor('');
    await type(editor, 'abc');
    await press(editor, 'Backspace');
    editor.undo();
    equal(editor.value, 'abc');
    await type(editor, 'd');
    editor.undo();
    equal(editor.value, 'abc', 'the d alone was undone, not the word it was typed after');
});

test('the caret moved with the keys is where the next edit goes', async () => {
    const editor = makeEditor('abc\n\ndef');
    editor.select(0);
    await press(editor, 'ArrowDown');
    await press(editor, 'ArrowRight');
    await type(editor, 'X');
    equal(editor.value, 'abc\n\ndXef');
    await press(editor, 'Home');
    await press(editor, 'Backspace');
    equal(editor.value, 'abcdXef');
    checkView(editor);
});

test('Ctrl and a number makes a heading, Ctrl+0 a paragraph; Ctrl+Shift+= and Ctrl+Shift+- step the level', async () => {
    const editor = makeEditor('Title\n\nText');
    editor.select(2);
    await press(editor, '2', { ctrlKey: true, code: 'Digit2' });
    equal(editor.value, '## Title\n\nText');
    await press(editor, '0', { ctrlKey: true, code: 'Digit0' });
    equal(editor.value, 'Title\n\nText');
    await press(editor, '+', { ctrlKey: true, shiftKey: true, code: 'Equal' });
    await press(editor, '+', { ctrlKey: true, shiftKey: true, code: 'Equal' });
    equal(editor.value, '## Title\n\nText');
    await press(editor, '_', { ctrlKey: true, shiftKey: true, code: 'Minus' });
    equal(editor.value, '# Title\n\nText');
    // (Ctrl+= is no key of the editor's, as MaxPad's since its "Toggle Bullet": the browser's zoom has it)
    const zoomIn = new KeyboardEvent('keydown', { key: '=', code: 'Equal', ctrlKey: true, cancelable: true });
    editor.view.input.dispatchEvent(zoomIn);
    await tick();
    equal([editor.value, zoomIn.defaultPrevented], ['# Title\n\nText', false]);
    // (Ctrl+- a bullet, as Ctrl+Shift+8: a toggle, Markdown's bullet)
    await press(editor, '-', { ctrlKey: true, code: 'Minus' });
    equal(editor.value, '- Title\n\nText');
    await press(editor, '-', { ctrlKey: true, code: 'Minus' });
    equal(editor.value, 'Title\n\nText');
    editor.undo();
    editor.undo();
    equal(editor.value, '# Title\n\nText');
    await press(editor, '3', { ctrlKey: true, altKey: true, code: 'Digit3' });
    equal(editor.value, '# Title\n\nText', 'Ctrl+Alt and a digit is no key of the editor\'s: it is AltGr and the digit');
    await press(editor, '3', { ctrlKey: true, code: 'Digit3' });
    equal(editor.value, '### Title\n\nText');
    equal(editor.selection.caret, 6, 'the caret stays in the text');
    equal(editor.zoom, 1, 'the keys no longer zoom');
    checkView(editor);
    // (Ctrl+0 makes any type a paragraph, as MaxPad's: an item taken out of its list, set apart from the items round it)
    editor.value = '- one\n- two\n- three';
    editor.select(8);
    await press(editor, '0', { ctrlKey: true, code: 'Digit0' });
    equal(editor.value, '- one\n\ntwo\n\n- three');
    editor.undo();
    equal(editor.value, '- one\n- two\n- three');
    checkView(editor);
});

test('a row with fewer cells than its table: typing at its end, and in a cell it lacks', async () => {
    const start = '| a | b |\n| - | - |\n';
    const editor = makeEditor(start + '| c');
    const at = () => [editor.view.caret.paragraph, editor.view.caret.index];
    editor.select(start.length + 3); // (the end of "c", which is the end of the row: no pipe closes it)
    equal(at(), [2, 1], 'the end of the cell\'s text, not the cell the row lacks');
    await type(editor, 'xy');
    equal([editor.value, at()], [start + '| cxy', [2, 3]], 'typed at the end of the row\'s text: in its cell');
    // (the cell the row lacks, the view's fourth paragraph: its caret put there, as a click or Tab does)
    editor.view.setCaret({ paragraph: 3, index: 0 });
    await press(editor, 'Backspace');
    await press(editor, 'Delete');
    await press(editor, 'b', { ctrlKey: true });
    equal(editor.value, start + '| cxy', 'nothing in it to take, or to make bold');
    await type(editor, 'zw');
    equal([editor.value, at()], [start + '| cxy | zw |', [3, 2]], 'typed in it: the cell made');
    checkView(editor);
    editor.undo();
    equal(editor.value, start + '| cxy | z |', 'an undo');
});

test('Enter at the end of a line inside a paragraph makes two paragraphs, with no empty one between', async () => {
    const editor = makeEditor('first line\nsecond line');
    editor.select(10);
    await press(editor, 'Enter');
    equal(editor.value, 'first line\n\nsecond line');
    equal(editor.view.paragraphCount, 2, 'two paragraphs in the view');
    checkView(editor);
    editor.undo();
    editor.select(11); // (the start of the second line)
    await press(editor, 'Enter');
    equal(editor.value, 'first line\n\nsecond line');
    checkView(editor);
    editor.undo();
    editor.select(10);
    await press(editor, 'Enter', { shiftKey: true });
    equal(editor.value, 'first line\\\nsecond line', 'Shift+Enter: the line ending made a hard break');
    checkView(editor);
});

test('End, then Delete or Enter, on a setext heading keeps its underline', async () => {
    const editor = makeEditor('Title\n===\n\nbody');
    editor.select(2);
    await press(editor, 'End');
    equal(editor.selection.caret, 5, 'End: the end of the heading\'s text');
    await press(editor, 'Delete');
    equal(editor.value, 'Titlebody\n===');
    checkView(editor);
    await press(editor, 'Enter');
    equal(editor.value, 'Title\n===\n\nbody');
    await press(editor, 'Backspace');
    equal(editor.value, 'Titlebody\n===');
    await press(editor, 'End');
    await press(editor, 'Enter');
    await type(editor, 'x');
    equal(editor.value, 'Titlebody\n===\n\nx');
    checkView(editor);
});

test('a selection across a table\'s cells: Delete, Backspace, Enter and typing leave the table as it is', async () => {
    const table = '| a | b |\n| --- | --- |\n| c | d |';
    const editor = makeEditor(table);
    editor.select(2, 7); // (from "a" to after "b")
    await press(editor, 'Delete');
    await press(editor, 'Backspace');
    await press(editor, 'Enter');
    await type(editor, 'x');
    equal(editor.value, table);
    equal(editor.selection, { anchor: 2, caret: 7 }, 'the selection stays');
    checkView(editor);
});

test('Ctrl and a letter is the letter the layout types: QWERTZ\'s Z undoes, AZERTY\'s A selects all', async () => {
    const editor = makeEditor('abc');
    editor.select(3);
    await type(editor, 'd');
    equal(editor.value, 'abcd');
    await press(editor, 'y', { ctrlKey: true, code: 'KeyZ' }); // (QWERTZ: the key marked Y, where a US keyboard has Z)
    equal(editor.value, 'abcd', 'Ctrl+Y with nothing undone does nothing');
    await press(editor, 'z', { ctrlKey: true, code: 'KeyY' }); // (QWERTZ: the key marked Z)
    equal(editor.value, 'abc', 'Ctrl+Z undoes');
    await press(editor, 'y', { ctrlKey: true, code: 'KeyZ' });
    equal(editor.value, 'abcd', 'Ctrl+Y redoes');
    await press(editor, 'z', { ctrlKey: true, code: 'KeyW' }); // (AZERTY: the key marked Z)
    equal(editor.value, 'abc', 'Ctrl+Z on AZERTY');
    await press(editor, 'a', { ctrlKey: true, code: 'KeyQ' }); // (AZERTY: the key marked A)
    const { anchor, caret } = editor.selection;
    equal([Math.min(anchor, caret), Math.max(anchor, caret)], [0, 3], 'Ctrl+A selects all');
    await press(editor, 'н', { ctrlKey: true, code: 'KeyY' }); // (a Cyrillic layout: the key where a US keyboard has Y)
    equal(editor.value, 'abcd', 'by its place, Ctrl+Y, where the layout types no Latin letter');
    checkView(editor);
});

test('AltGr and a key types its character, and nothing of the editor\'s is on Ctrl and Alt', async () => {
    const editor = makeEditor('Title\n\nb');
    editor.select(1);
    const down = (key, code) => {
        // (Ctrl and Alt together: how Windows gives AltGr to a page)
        const event = new KeyboardEvent('keydown', { key, code, cancelable: true, ctrlKey: true, altKey: true });
        editor.view.input.dispatchEvent(event);
        return event.defaultPrevented;
    };
    equal(down('ł', 'KeyL'), false, 'Polish AltGr+L is left to the browser, which types the letter');
    equal(down('ć', 'KeyC'), false, 'Polish AltGr+C');
    equal(down('@', 'KeyQ'), false, 'German AltGr+Q');
    equal(down('@', 'Digit0'), false, 'French AltGr+0');
    equal(down('|', 'Digit1'), false, 'Spanish AltGr+1');
    // (the letters with nothing typed, on a US keyboard: the line, the block of code and the quote were on them)
    equal([down('l', 'KeyL'), down('c', 'KeyC'), down('q', 'KeyQ')], [false, false, false], 'Ctrl+Alt+L, C and Q');
    // (and the digits, the headings' second keys once: a Spanish and a French keyboard type characters with them)
    const digits = ['0', '1', '2', '3', '4', '5', '6'].map((digit) => down(digit, 'Digit' + digit));
    equal(digits.includes(true), false, 'Ctrl+Alt+0 to 6');
    await tick();
    equal(editor.value, 'Title\n\nb', 'and no command ran');
    equal([...editor.view.keymap.keys()].filter((chord) => chord.includes('Alt+') && chord.includes('Ctrl+')), [],
        'no key of the editor\'s is on Ctrl and Alt');
    await press(editor, '2', { ctrlKey: true, code: 'Digit2' });
    equal(editor.value, '## Title\n\nb', 'Ctrl and the digit is the heading\'s key');
    checkView(editor);
});

test('the quote, the block of code and the line on MaxPad\'s and MarkPad\'s keys: Ctrl+Shift+Q, C and L', async () => {
    const editor = makeEditor('a\n\nb');
    editor.select(1);
    const down = async (letter) => {
        const init = { key: letter, code: 'Key' + letter, cancelable: true, ctrlKey: true, shiftKey: true };
        const event = new KeyboardEvent('keydown', init);
        editor.view.input.dispatchEvent(event);
        await tick();
        return event.defaultPrevented;
    };
    equal([await down('Q'), editor.value], [true, '> a\n\nb'], 'Ctrl+Shift+Q: a quote, the key kept from the browser');
    equal([await down('Q'), editor.value], [true, 'a\n\nb'], 'and a paragraph again');
    equal([await down('C'), editor.value], [true, '```\na\n```\n\nb'], 'Ctrl+Shift+C: a block of code');
    equal([await down('C'), editor.value], [true, 'a\n\nb'], 'and out of it');
    equal([await down('L'), editor.value.startsWith('a\n\n---\n')], [true, true], 'Ctrl+Shift+L: a horizontal line');
    checkView(editor);
    const titles = new MarkdownEditor(document.createElement('div'), { toolbar: ['quote', 'codeblock', 'rule'] });
    equal([...titles.toolbar.querySelectorAll('button')].map((button) => button.title),
        ['Quote (Ctrl+Shift+Q)', 'Code block (Ctrl+Shift+C)', 'Horizontal line (Ctrl+Shift+L)'], 'as the toolbar says');
    titles.destroy();
});

test('CRLF documents keep their line endings', async () => {
    const editor = makeEditor('a\r\n\r\nb');
    editor.select(1);
    await press(editor, 'Enter');
    await type(editor, 'x');
    equal(editor.value, 'a\r\n\r\nx\r\n\r\nb');
});

test('a table: Tab to the next cell, and typing there', async () => {
    const editor = makeEditor('| a | b |\n|---|---|\n| 1 | 2 |');
    editor.select(23);
    await press(editor, 'Tab');
    await type(editor, '9');
    equal(editor.value, '| a | b |\n|---|---|\n| 1 | 9 |');
    checkView(editor);
});

test('an editor without the focus shows no syntax', async () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const editor = new MarkdownEditor(stage, { markdown: '# Title', toolbar: false });
    const shown = () => editor.view.paragraphs[0].runs.some((run) => !run.hidden && run.text.includes('#'));
    // (the events themselves: a page the browser has not given the system's focus is told of no focus at all)
    editor.view.input.dispatchEvent(new FocusEvent('focus'));
    await tick();
    equal(shown(), true, 'focused: the heading\'s hashes show at the caret');
    editor.view.input.dispatchEvent(new FocusEvent('blur'));
    await tick();
    equal(shown(), false, 'not focused: hidden');
});

test('the content is styled by classes of a stylesheet the page can restyle', async () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const editor = new MarkdownEditor(stage, { markdown: '# Title\n\n> quoted *text* and [a](b)', toolbar: false });
    const view = editor.view;
    const box = (selector) => view.content.querySelector(selector);
    ok(view.host.classList.contains('mde-content'), 'the content is .mde-content');
    const heading = box('.vtv-box.mde-content-h1');
    ok(heading && box('.vtv-box.mde-content-in-quote.mde-content-q1'), 'each paragraph has its kind\'s classes');
    equal([heading.getAttribute('style'), box('.mde-content-link').getAttribute('style')], [null, null],
        'no CSS of its own');
    ok(box('.vtv-run.vtv-italic'), 'italic by class');
    equal(getComputedStyle(heading).fontSize, '32px', 'the default stylesheet');
    const page = document.createElement('style');
    page.textContent = '.mde-content-h1 { font-size: 20px; color: rgb(1, 2, 3); }';
    document.head.append(page);
    try {
        editor.view.invalidateStyles();
        await tick();
        const restyled = box('.vtv-box.mde-content-h1');
        equal([getComputedStyle(restyled).fontSize, getComputedStyle(restyled).color], ['20px', 'rgb(1, 2, 3)'],
            'a page\'s rule wins over the default stylesheet\'s, whatever their specificity');
        ok(Math.abs(view.heights[0] - restyled.parentElement.getBoundingClientRect().height) < 1, 'and is laid out so');
    } finally {
        page.remove();
    }
    editor.view.invalidateStyles();
    editor.zoom = 1.5;
    await tick();
    equal(getComputedStyle(box('.vtv-box.mde-content-h1')).fontSize, '48px', 'the zoom scales the em');
    editor.zoom = 1;
    editor.theme = { headingColor: 'rgb(4, 5, 6)' };
    await tick();
    equal(getComputedStyle(box('.vtv-box.mde-content-h1')).color, 'rgb(4, 5, 6)', 'a theme\'s value is a custom property');
    editor.theme = 'dark';
    ok(view.host.classList.contains('mde-dark'), 'the dark theme is a class');
    equal(view.host.style.getPropertyValue('--mde-heading-color'), '', 'and the values given before are gone');
});

test('the outline in a Markdown document: a heading edited stays collapsed', async () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const editor = new MarkdownEditor(stage, { markdown: '# A\n\ntext\n\n## B\n\nmore\n\n# C', toolbar: false });
    const view = editor.view;
    ok(!editor.showOutline, 'off by default: the page offers it if it wants to');
    editor.collapseAll();
    ok(!view.isFolded(1), 'nothing folds while it is off');
    editor.showOutline = true;
    view.setCollapsed(0, true);
    equal(view.paragraphs.map((_, i) => view.isFolded(i)), [false, true, true, true, false]);
    editor.select(3);
    editor.view.input.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: 'x', cancelable: true }));
    await tick();
    equal([editor.value, view.isCollapsed(0)], ['# Ax\n\ntext\n\n## B\n\nmore\n\n# C', true], 'typed in: still collapsed');
    editor.undo();
    await tick();
    equal([editor.value.startsWith('# A\n'), view.isCollapsed(0), view.isFolded(3)], [true, true, true], 'and undone');
    editor.showOutline = false;
    ok(!view.isFolded(1) && !view.isFolded(3), 'turned off, everything shows: no fold is left with no mark to open it');
    ok(!DEFAULT_TOOLBAR.includes('outline'), 'the default toolbar does not offer it');
});

test('where the document goes is the stylesheet\'s: centered, or as a page\'s rule says', async () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    stage.style.width = '1400px';
    try {
        const editor = new MarkdownEditor(stage, { markdown: 'text', toolbar: false });
        const view = editor.view;
        const room = () => {
            const page = view.page.getBoundingClientRect(), host = view.host.getBoundingClientRect();
            return [Math.round(page.left - host.left), Math.round(host.right - page.right)];
        };
        ok(view.page.classList.contains('mde-content-page') && !view.page.style.margin, 'the page has its class, no margin');
        const [left, right] = room();
        ok(left > 100 && Math.abs(left - right) <= 20, 'centered by the default stylesheet');
        const width = view.content.getBoundingClientRect().width;
        ok(Math.abs(width - 720) < 1, 'the text 720 px wide at most');
        const page = document.createElement('style');
        page.textContent = '.mde-content-page { margin: 0; }';
        document.head.append(page);
        try {
            view.invalidateStyles();
            await tick();
            equal(room()[0], 0, 'a page\'s rule puts it at the left');
        } finally {
            page.remove();
        }
        editor.theme = { centered: false, documentWidth: 600 };
        await tick();
        equal(room()[0], 0, 'and so does a theme that is not centered');
        ok(Math.abs(view.content.getBoundingClientRect().width - 600) < 1, 'its width the theme\'s');
    } finally {
        stage.style.width = '';
    }
});

test('the zoom in the toolbar: smaller, larger, and back to 100%', () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const editor = new MarkdownEditor(stage, { markdown: 'x', toolbar: ['zoomout', 'zoom', 'zoomin'] });
    let changes = 0;
    editor.addEventListener('zoomchange', () => changes++);
    const [out, label, into] = [...editor.toolbar.querySelectorAll('button')];
    equal(label.textContent, '100%');
    into.click();
    into.click();
    equal([editor.zoom, label.textContent], [1.2, '120%'], 'ten percent a step');
    out.click();
    equal(label.textContent, '110%');
    editor.zoom = 1.034; // (as Ctrl and the wheel do)
    equal(label.textContent, '103%', 'the label follows any zoom');
    into.click();
    equal(editor.zoom, 1.13, 'a step from the whole percent');
    label.click();
    equal([editor.zoom, label.textContent, changes], [1, '100%', 6], 'the label puts it back at 100%');
    editor.zoom = 5;
    ok(into.disabled && !out.disabled, 'no larger than the largest');
    editor.readOnly = true;
    ok(!out.disabled && !label.disabled, 'on in a read-only document too');
});

test('the page\'s own toolbar buttons, and the items it chooses', () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    let on = false, clicks = 0, events = [];
    const mine = {
        name: 'mine', title: 'Mine', icon: '<path d="M4 4h16"/>', pressed: () => on, onClick: (editor) => {
            on = !on;
            clicks += editor instanceof MarkdownEditor ? 1 : 0;
        },
    };
    const text = { name: 'hello', label: 'Hi', enabled: (editor) => !editor.readOnly };
    const editor = new MarkdownEditor(stage, { markdown: 'x', toolbar: ['strong', '|', mine, text] });
    editor.addEventListener('toolbarclick', (event) => events.push(event.detail.name));
    const buttons = () => [...editor.toolbar.querySelectorAll('button')];
    equal(buttons().length, 3, 'only the items asked for');
    const [, button, hello] = buttons();
    equal([button.title, !!button.querySelector('svg path'), hello.textContent], ['Mine', true, 'Hi']);
    equal(button.getAttribute('aria-pressed'), 'false');
    button.click();
    equal([on, clicks, button.getAttribute('aria-pressed')], [true, 1, 'true'], 'its click is the page\'s; pressed');
    hello.click();
    equal(events, ['mine', 'hello'], 'and each raises toolbarclick');
    editor.readOnly = true;
    ok(hello.disabled, 'enabled as the page says');
    editor.toolbarItems = ['undo', 'redo'];
    equal(buttons().length, 2, 'the items changed');
    equal(editor.toolbarItems, ['undo', 'redo']);
    editor.toolbarItems = false;
    equal(editor.toolbar, null, 'no toolbar');
});

test('a toolbar item\'s name is written as text, never as markup', () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const markup = '<img src="data:," onerror="window.toolbarMarkupRan = true">';
    const editor = new MarkdownEditor(stage, { markdown: 'x', toolbar: [markup, 'h2', 'constructor', 'strong'] });
    const [unknown, heading, inherited, strong] = editor.toolbar.querySelectorAll('button');
    equal([unknown.childElementCount, unknown.textContent, unknown.title.includes(markup)], [0, markup, true],
        'a name that is no command');
    equal(editor.toolbar.querySelector('img'), null, 'no element made of it');
    equal([heading.textContent, heading.childElementCount], ['h2', 0], 'a command with no icon: its name');
    equal([inherited.textContent, inherited.disabled], ['constructor', true], 'nothing of Object\'s for a name');
    equal([!!strong.querySelector('svg path'), strong.title], [true, 'Bold (Ctrl+B)'], 'the editor\'s own icon and label');
    heading.click();
    equal(editor.value, '## x', 'the command runs');
    equal(window.toolbarMarkupRan, undefined, 'and no script of the name\'s ran');
    // (the element's `toolbar` attribute: its words are names)
    editor.toolbarItems = '<b>bold</b> undo'.split(' ');
    equal([editor.toolbar.querySelector('b'), editor.toolbar.querySelectorAll('button').length], [null, 2]);
});

test('a toolbar item whose name is no command is shown disabled, and stays so', async () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const editor = new MarkdownEditor(stage, { markdown: 'x', toolbar: ['bolld', 'h2', 'strong', 'raw'] });
    const [misspelt, heading, strong] = editor.toolbar.querySelectorAll('button');
    const errors = [];
    const onError = (event) => errors.push(event.message);
    window.addEventListener('error', onError);
    equal([misspelt.disabled, misspelt.textContent, misspelt.title], [true, 'bolld',
        '"bolld" is not a command of the editor\'s'], 'its name still, and why it is off');
    misspelt.click();
    misspelt.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    equal([editor.value, errors], ['x', []], 'no click: nothing done, and nothing thrown');
    equal([heading.disabled, strong.disabled], [false, false], 'a command with no icon, and one with one');
    heading.click();
    equal(editor.value, '## x', 'h2 works');
    // (whatever turns the toolbar's commands on and off leaves it off: a read-only document, the raw view, and back)
    editor.readOnly = true;
    equal([misspelt.disabled, heading.disabled], [true, true], 'read-only');
    editor.readOnly = false;
    editor.rawMode = true;
    editor.rawMode = false;
    editor.select(1);
    equal([misspelt.disabled, heading.disabled], [true, false], 'and after');
    // (the keyboard's way through the toolbar steps over it)
    const press = (key) => document.activeElement.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    editor.focusToolbar();
    press('Home');
    equal(document.activeElement === heading, true, 'Home: the first control that can be used, not the one that is off');
    press('ArrowLeft');
    equal(document.activeElement === editor.buttons.get('raw'), true, 'Left from it goes round to the last, not onto it');
    equal(misspelt.tabIndex, -1, 'and it is no Tab stop');
    // (the one list of the names: `execute` and the toolbar cannot differ)
    equal([MarkdownEditor.isCommand('bolld'), MarkdownEditor.isCommand('h2'), MarkdownEditor.isCommand('constructor')],
        [false, true, false]);
    let thrown = null;
    try {
        editor.execute('bolld');
    } catch (error) {
        thrown = error.message;
    }
    equal(thrown, 'MarkdownEditor: no command "bolld".', 'execute still throws for a name that is none');
    for (const name of DEFAULT_TOOLBAR) {
        if (name !== '|' && name !== 'block') equal(MarkdownEditor.isCommand(name), true, `${name} is a command`);
    }
    window.removeEventListener('error', onError);
});

test('a read-only editor shows no syntax at the caret', async () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const editor = new MarkdownEditor(stage, { markdown: '# Title\n\n**bold**', toolbar: false });
    const shown = (i) => editor.view.paragraphs[i].runs.some((run) => !run.hidden && /[#*]/.test(run.text));
    editor.view.input.dispatchEvent(new FocusEvent('focus'));
    await tick();
    equal(shown(0), true, 'editable: shown at the caret');
    editor.readOnly = true;
    await tick();
    equal(shown(0), false, 'made read-only: hidden');
    editor.select(10);
    await tick();
    equal(shown(1), false, 'and not shown where the caret goes');
    editor.readOnly = false;
    await tick();
    equal(shown(1), true, 'editable again: shown');
});

test('Ctrl+K in a link asks with its address and changes it; an empty answer takes the link away', async () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const asked = [];
    let answer = 'https://new.org';
    const prompt = async (question, value) => {
        asked.push(value);
        return answer;
    };
    const editor = new MarkdownEditor(stage, {
        markdown: 'see [docs](https://old.org) here', toolbar: false, revealUnfocused: true, prompt,
    });
    editor.focus();
    editor.select(6);
    await press(editor, 'k', { ctrlKey: true });
    await tick();
    equal([asked, editor.value], [['https://old.org'], 'see [docs](https://new.org) here'], 'the address changed');
    equal(editor.selection, { anchor: 5, caret: 9 }, 'the link\'s text selected');
    answer = null;
    await press(editor, 'k', { ctrlKey: true });
    await tick();
    equal(editor.value, 'see [docs](https://new.org) here', 'cancelled: nothing');
    answer = '';
    await press(editor, 'k', { ctrlKey: true });
    await tick();
    equal(editor.value, 'see docs here', 'an empty address: the text left');
    checkView(editor);
    editor.undo();
    equal(editor.value, 'see [docs](https://new.org) here', 'one step each');
});

test('Tab on a numbered item nests it, numbered 1', async () => {
    const editor = makeEditor('1. a\n2. b');
    editor.select(8);
    await press(editor, 'Tab');
    equal(editor.value, '1. a\n   1. b');
    checkView(editor);
    await press(editor, 'Tab', { shiftKey: true });
    equal(editor.value, '1. a\n2. b', 'and Shift+Tab takes it out again');
});

// A document written with ¦ for the caret, as the command tests write theirs, in an editor, the caret there.
function editorAt(marked) {
    const at = marked.indexOf('¦');
    const editor = makeEditor(marked.replace('¦', ''));
    editor.select(at);
    return editor;
}

const markedValue = (editor) => {
    const { caret } = editor.selection;
    return editor.value.slice(0, caret) + '¦' + editor.value.slice(caret);
};

test('Enter on a folded list item: the new item after what is folded, the item still folded, Undo and Redo too ' +
    '(MaxPad\'s NewItemAfterFolded, its ListFoldTests)', async () => {
    const cases = [
        ['- a¦\n  - b\n  - c\n- d', '- a\n  - b\n  - c\n- ¦\n- d'],
        ['1. a¦\n   1. b\n2. d', '1. a\n   1. b\n2. ¦\n2. d'],
        ['- a¦\n\n  more\n- d', '- a\n\n  more\n- ¦\n- d'],
        ['- [ ] a¦\n  - b', '- [ ] a\n  - b\n- [ ] ¦'],
        ['> - a¦\n>   - b', '> - a\n>   - b\n> - ¦'],
        // (in the middle of the item's line: the rest of it is the new item's)
        ['- a¦bc\n  - b\n- d', '- a\n  - b\n- ¦bc\n- d'],
    ];
    for (const [before, after] of cases) {
        const editor = editorAt(before);
        editor.view.setCollapsed(0, true);
        await press(editor, 'Enter');
        equal(markedValue(editor), after, JSON.stringify(before));
        equal(editor.view.isCollapsed(0), true, `${JSON.stringify(before)}: still folded`);
        checkView(editor);
        editor.undo();
        equal(markedValue(editor), before, `${JSON.stringify(before)}: undone`);
        equal(editor.view.isCollapsed(0), true, `${JSON.stringify(before)}: undone, still folded`);
        editor.redo();
        equal(markedValue(editor), after, `${JSON.stringify(before)}: redone`);
        equal(editor.view.isCollapsed(0), true, `${JSON.stringify(before)}: redone, still folded`);
    }
    // (before the item's text: an empty item before it, the item still folded)
    let editor = editorAt('- ¦a\n  - b\n- d');
    editor.view.setCollapsed(0, true);
    await press(editor, 'Enter');
    equal(markedValue(editor), '- \n- ¦a\n  - b\n- d');
    equal([editor.view.isCollapsed(1), editor.view.isFolded(2)], [true, true], 'the item is still folded');
    // (an item folded under an empty first line is no empty item: the next one, after what is folded)
    editor = editorAt('- x\n- ¦\n  - b');
    editor.view.setCollapsed(1, true);
    await press(editor, 'Enter');
    equal(markedValue(editor), '- x\n- \n  - b\n- ¦');
    equal(editor.view.isCollapsed(1), true);
    // (an open item: as before, the new item before what was under it)
    editor = editorAt('- a¦\n  - b\n- d');
    await press(editor, 'Enter');
    equal(markedValue(editor), '- a\n- ¦\n  - b\n- d');
    // (Backspace on an empty paragraph after a folded item: to the end of the item's line, which is what is seen)
    editor = editorAt('- a\n  - b\n\n¦');
    editor.view.setCollapsed(0, true);
    await press(editor, 'Backspace');
    equal(markedValue(editor), '- a¦\n  - b\n');
    equal(editor.view.isCollapsed(0), true);
});

test('front matter hidden by default, folded away, the caret stepping over it; shown on asking; Paragraph > Front ' +
    'Matter; a page\'s front matter (MaxPad\'s View > YAML Front Matter and FrontMatter, its user\'s of 2026-09-22 and ' +
    '23; the user\'s answer (a) of 2026-12-15)', async () => {
    const source = '---\ntitle: Notes\n---\n\nNotes here\n';
    const editor = makeEditor(source);
    const view = editor.view;
    const folded = () => Array.from({ length: view.paragraphCount }, (_, i) => view.isFolded(i));
    equal([folded(), editor.showFrontMatter, editor.hasFrontMatter], [[true, true, true, false], false, true],
        'its lines folded away');
    editor.select(5);
    equal(editor.selection.caret, 22, 'a caret put in it goes on to the text after it');
    await press(editor, 'ArrowUp');
    await press(editor, 'Home', { ctrlKey: true });
    equal(editor.selection.caret, 22, 'the keys step over it');
    await press(editor, 'Backspace');
    equal(editor.value, source, 'Backspace at the start of the text changes nothing');
    editor.showFrontMatter = true;
    equal(folded(), [false, false, false, false], 'shown');
    editor.select(9);
    equal(editor.selection.caret, 9, 'the caret goes in it');
    editor.showFrontMatter = false;
    await tick();
    equal(editor.selection.caret, 22, 'hidden again, a caret in it goes on to the text');
    checkView(editor);
    editor.editFrontMatter();
    equal([editor.showFrontMatter, editor.selection.caret], [true, 16],
        'Paragraph > Front Matter: shown, the caret at the end of its first line');
    const none = makeEditor('Body');
    none.editFrontMatter();
    equal([none.value, none.selection.caret], ['---\ntitle: \n---\n\nBody', 11], 'none: a title line to fill in');
    none.undo();
    equal(none.value, 'Body', 'one step of Undo');
    none.frontMatter = 'title: X\nmarkdown: gfm';
    equal([none.value, none.flavor, none.frontMatter],
        ['---\ntitle: X\nmarkdown: gfm\n---\n\nBody', 'gfm', 'title: X\nmarkdown: gfm'], 'a page\'s front matter');
    none.frontMatter = null;
    equal([none.value, none.hasFrontMatter], ['Body', false], 'none');
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const shown = new MarkdownEditor(stage, { markdown: '---\na: b\n---\n\nx', toolbar: false, showFrontMatter: true });
    equal(shown.view.isFolded(1), false, 'the option shows it');
});

test('Vim keys, part 1: Normal mode\'s motions with their counts, and Insert mode by i, a, I, A, o and O (MaxPad\'s ' +
    'VirtualTextView.Vim.cs)', async () => {
    const source = 'one two three\n\nfour (five) six';
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const editor = new MarkdownEditor(stage, { markdown: source, toolbar: false, vimKeys: true });
    editor.focus();
    const vim = (keys, from = null) => {
        if (from !== null) editor.select(from);
        editor.view._vim.type(keys);
        editor.controller._syncFromView(); // (as the view's selectionchange, a moment later)
        return editor.selection.caret;
    };
    equal([editor.vimKeys, editor.vimMode, editor.vimStatus], [true, 'normal', '-- NORMAL --'], 'Normal mode at first');
    equal([vim('w', 0), vim('2w', 0), vim('b', 8), vim('e', 0), vim('$', 4), vim('0', 9), vim('^', 9)],
        [4, 8, 4, 2, 13, 0, 0], 'w, 2w, b, e, $, 0, ^');
    equal([vim('fe', 0), vim(';'), vim(';'), vim(','), vim('tw', 0), vim('Fo', 6)], [2, 11, 12, 11, 4, 0], 'f t F ; ,');
    equal([vim('%', 15), vim('%')], [25, 20], '% to the bracket that pairs, and back');
    equal([vim('G', 0), vim('gg'), vim('2G', 0), vim('}', 0), vim('{', 20)], [15, 0, 15, 15, 15], 'G gg 2G } {');
    equal([vim('j', 1), vim('k')], [16, 1], 'j and k');
    equal([vim('3l', 0), vim('h'), vim('20l', 0)], [3, 2, 13], 'l h, never out of the line');
    vim('2', 0);
    equal(editor.vimStatus, '-- NORMAL -- 2', 'a count typed so far');
    vim('A', 0);
    equal([editor.vimMode, editor.vimStatus], ['insert', '-- INSERT --'], 'A: Insert mode');
    vim('X');
    await press(editor, 'Escape');
    equal([editor.value.split('\n')[0], editor.vimMode, editor.selection.caret], ['one two threeX', 'normal', 13],
        'typed at the end of the line; Escape back, the caret on the character typed last');
    vim('o', 0);
    vim('new');
    await press(editor, 'Escape');
    equal(editor.value, 'one two threeX\n\nnew\n\nfour (five) six', 'o: a paragraph opened after');
    vim('O', editor.value.indexOf('four'));
    vim('up');
    await press(editor, 'Escape');
    equal(editor.value, 'one two threeX\n\nnew\n\nup\n\nfour (five) six', 'O: one opened before');
    vim('I', 2);
    vim('>');
    await press(editor, 'Escape');
    equal(editor.value.split('\n')[0], '>one two threeX', 'I: before the first character');
    editor.undo();
    // (the letters come as text, as the keyboard types them: commands, not typed)
    editor.select(0);
    editor.view.input.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: 'w', cancelable: true }));
    editor.controller._syncFromView();
    equal([editor.selection.caret, editor.value.startsWith('one')], [4, true], 'a key typed is a command');
    editor.vimKeys = false;
    equal([editor.vimMode, editor.vimStatus], [null, ''], 'off');
});

test('Vim keys, part 2: the operators with a motion or a text object, the lines, the register, J, r, ~, u, Ctrl+R, . ' +
    'and R (MaxPad\'s VirtualTextView.Vim.cs)', async () => {
    const stage = document.getElementById('stage');
    let editor;
    const clipboard = { text: '', async writeText(text) { this.text = text; }, async readText() { return this.text; } };
    const make = (markdown) => {
        stage.replaceChildren();
        editor = new MarkdownEditor(stage, { markdown, toolbar: false, vimKeys: true });
        editor.view.clipboard = clipboard;
        editor.focus();
    };
    const vim = async (keys, from = null) => {
        if (from !== null) editor.select(from);
        editor.view._vim.type(keys);
        await tick();
        editor.controller._syncFromView();
        return editor.value;
    };
    const escape = async () => {
        await press(editor, 'Escape');
        editor.controller._syncFromView();
        return editor.value;
    };
    const line = 'one two three';
    const cases = [
        ['dw', 0, 'two three'], ['d2w', 0, 'three'], ['2dw', 4, 'one '], ['x', 0, 'ne two three'], ['3x', 0, ' two three'],
        ['X', 2, 'oe two three'], ['D', 3, 'one'], ['d$', 4, 'one '], ['d0', 4, 'two three'], ['dfw', 0, 'o three'],
        ['dtw', 0, 'wo three'], ['de', 0, ' two three'], ['db', 4, 'two three'], ['diw', 5, 'one  three'],
        ['daw', 5, 'one three'], ['rX', 0, 'Xne two three'], ['3rZ', 0, 'ZZZ two three'], ['~', 0, 'One two three'],
        ['3~', 4, 'one TWO three'],
    ];
    for (const [keys, at, expected] of cases) {
        make(line);
        equal(await vim(keys, at), expected, keys);
    }
    make('four (five) six "seven" end');
    equal(await vim('di(', 7), 'four () six "seven" end', 'di(');
    make('four (five) six "seven" end');
    equal(await vim('da"', 0), 'four (five) six  end', 'da" the next pair in the line');
    make(line);
    await vim('cwNEW', 0);
    equal([await escape(), editor.vimMode], ['NEW two three', 'normal'], 'cw changes to the end of the word');
    make(line);
    await vim('ccall', 4);
    equal(await escape(), 'all', 'cc the line');
    make('a\n\nb\n\nc');
    equal(await vim('dd', 3), 'a\n\nc', 'dd a paragraph');
    make('a\n\nb\n\nc');
    equal(await vim('2dd', 0), 'c', '2dd');
    make('a\n\nb\n\nc');
    equal(await vim('dj', 0), 'c', 'dj: two lines');
    make('a\n\nb\n\nc');
    await vim('yy', 3);
    equal([clipboard.text, await vim('p')], ['b', 'a\n\nb\n\nb\n\nc'], 'yy onto the clipboard, p a line below');
    equal(await vim('P', 0), 'b\n\na\n\nb\n\nb\n\nc', 'P a line above');
    make(line);
    await vim('yw', 0);
    equal(await vim('P', 8), 'one two one three', 'a word pasted before the caret');
    make('one\n\ntwo');
    equal(await vim('J', 0), 'one two', 'J');
    make(line);
    await vim('x', 0);
    equal(await vim('.'), 'e two three', '. the change again');
    equal(await vim('u'), 'ne two three', 'u');
    await press(editor, 'r', { ctrlKey: true });
    editor.controller._syncFromView();
    equal(editor.value, 'e two three', 'Ctrl+R');
    make(line);
    await vim('Rab', 0);
    equal([editor.vimStatus, await escape(), editor.vimMode], ['-- REPLACE --', 'abe two three', 'normal'], 'R types over');
    equal(editor.overwrite, false, 'and overwrite mode is as it was');
    make(line);
    await vim('aX', 2);
    await escape();
    equal(await vim('.', 7), 'oneX twoX three', '. an insertion again');
});

test('Vim keys, part 3: v and V, the motions moving what is selected, o, the operators, p, J and the text objects on ' +
    'it (MaxPad\'s VirtualTextView.Vim.cs)', async () => {
    const stage = document.getElementById('stage');
    let editor;
    const clipboard = { text: '', async writeText(text) { this.text = text; }, async readText() { return this.text; } };
    const make = (markdown) => {
        stage.replaceChildren();
        editor = new MarkdownEditor(stage, { markdown, toolbar: false, vimKeys: true });
        editor.view.clipboard = clipboard;
        editor.focus();
    };
    const vim = async (keys, from = null) => {
        if (from !== null) editor.select(from);
        editor.view._vim.type(keys);
        await tick();
        editor.controller._syncFromView();
        return editor.value;
    };
    const selected = () => {
        const { anchor, caret } = editor.selection;
        return editor.value.slice(Math.min(anchor, caret), Math.max(anchor, caret));
    };
    make('one two three');
    await vim('v', 0);
    equal([editor.vimStatus, selected()], ['-- VISUAL --', 'o'], 'v: the character at the caret');
    await vim('w');
    equal(selected(), 'one ', 'w moves its end');
    await vim('o');
    equal(editor.selection.caret, 0, 'o: the other end');
    equal(await vim('d'), 'two three', 'd what is selected');
    equal([editor.vimMode, editor.selection.anchor === editor.selection.caret], ['normal', true], 'Normal mode again');
    make('one two three');
    await vim('viw', 5);
    equal(selected(), 'two', 'iw selected');
    await vim('y');
    equal([clipboard.text, editor.vimMode], ['two', 'normal'], 'y');
    make('one two three');
    await vim('ve', 0);
    await press(editor, 'Escape');
    equal([editor.vimMode, editor.selection.anchor === editor.selection.caret], ['normal', true], 'Escape');
    make('a\n\nb\n\nc');
    await vim('V', 3);
    equal([editor.vimStatus, selected()], ['-- VISUAL LINE --', 'b'], 'V: the line');
    equal(await vim('d'), 'a\n\nc', 'd the line');
    make('a\n\nb\n\nc');
    equal(await vim('Vjd', 0), 'c', 'Vj two lines');
    make('a\n\nb\n\nc');
    await vim('yy', 0);
    equal(await vim('viwp', 6), 'a\n\nb\n\na', 'p in place of what is selected');
    make('one\n\ntwo\n\nthree');
    equal(await vim('VjJ', 0), 'one two\n\nthree', 'J the lines selected');
    make('one two three');
    await vim('vw', 0);
    equal(await vim('c'), 'two three', 'c what is selected');
    equal(editor.vimMode, 'insert', 'and type');
});

test('Vim keys, part 4: a block (Ctrl+V, Ctrl+Q), its columns of several lines: d, y, c, I and A typed on every line, ' +
    'r, ~, U, $ (MaxPad\'s VirtualTextView.VimBlock.cs)', async () => {
    const stage = document.getElementById('stage');
    let editor;
    const clipboard = { text: '', async writeText(text) { this.text = text; }, async readText() { return this.text; } };
    const source = 'abcd\n\nefgh\n\nijkl';
    const block = async (keys, after = '') => {
        stage.replaceChildren();
        editor = new MarkdownEditor(stage, { markdown: source, toolbar: false, vimKeys: true });
        editor.view.clipboard = clipboard;
        editor.focus();
        editor.select(1);
        await press(editor, 'q', { ctrlKey: true });
        editor.view._vim.type(keys);
        if (after) {
            editor.view._vim.type(after);
            await press(editor, 'Escape');
        }
        await tick();
        editor.controller._syncFromView();
        return editor.value;
    };
    await block('jjl');
    equal([editor.vimStatus, editor.view._vim.blockRanges().length], ['-- VISUAL BLOCK --', 3], 'three lines of it drawn');
    equal(await block('jjld'), 'ad\n\neh\n\nil', 'd its columns of each line');
    await block('jjly');
    equal(clipboard.text, 'bc\nfg\njk', 'y as a block');
    equal(await block('jjI', 'X'), 'aXbcd\n\neXfgh\n\niXjkl', 'I typed before it on every line');
    equal(await block('jj$A', '!'), 'abcd!\n\nefgh!\n\nijkl!', '$ A after every line');
    equal(await block('jlr*'), 'a**d\n\ne**h\n\nijkl', 'r');
    equal(await block('jjlU'), 'aBCd\n\neFGh\n\niJKl', 'U');
    equal(await block('jlc', 'Z'), 'aZd\n\neZh\n\nijkl', 'c typed in its place on every line');
    equal(editor.vimMode, 'normal', 'Normal mode after');
});

test('Vim keys, part 5: the ":" and "/" lines, a line gone to by its number, the page\'s commands and searches (ZZ, ' +
    'ZQ, gt, gT, n, N, * and #), and ":s" worked out and given to the page to replace, with its range and its flags ' +
    '(MaxPad\'s VimRunLine and VirtualTextView.VimSubstitute.cs)', async () => {
    const stage = document.getElementById('stage');
    let editor, commands, searches, substitutions, takes;
    const start = (markdown, caret = 0) => {
        stage.replaceChildren();
        editor = new MarkdownEditor(stage, { markdown, toolbar: false, vimKeys: true });
        [commands, searches, substitutions, takes] = [[], [], [], true];
        editor.addEventListener('vimcommand', (event) => {
            commands.push(event.detail.command);
            if (['w', 'q', 'x', 'q!', 'tabnext', 'tabprevious'].includes(event.detail.command)) event.preventDefault();
        });
        editor.addEventListener('vimsearch', (event) => {
            searches.push([event.detail.text, event.detail.forward, event.detail.wholeWord]);
            event.preventDefault();
        });
        // (a page's ":s", but for the replacing: the matches counted, each line of the range a text of its own)
        editor.addEventListener('vimsubstitute', (event) => {
            const asked = event.detail;
            substitutions.push(asked);
            if (!takes) return;
            event.preventDefault();
            for (let p = asked.start.paragraph; p <= asked.end.paragraph; p++) {
                const text = editor.view.getParagraphText(p);
                const from = p === asked.start.paragraph ? asked.start.index : 0;
                const to = p === asked.end.paragraph ? asked.end.index : text.length;
                for (const line of text.slice(from, to).split(SOFT_BREAK)) {
                    const found = [...line.matchAll(asked.regExp)].length;
                    if (!found) continue;
                    asked.count += asked.everyMatch ? found : 1;
                    asked.lines++;
                    asked.last = { paragraph: p, index: from };
                }
            }
        });
        editor.focus();
        editor.select(caret);
    };
    const vim = (keys) => editor.view._vim.type(keys);
    const line = async (keys) => { // (typed as the keyboard types it, and Enter)
        await type(editor, keys);
        await press(editor, 'Enter');
    };
    const caret = () => [editor.view.caret.paragraph, editor.view.caret.index];
    const range = (asked = substitutions[substitutions.length - 1]) =>
        [asked.start.paragraph, asked.start.index, asked.end.paragraph, asked.end.index];

    start('one\n\ntwo\n\nthree');
    await type(editor, ':');
    equal(editor.vimStatus, ':', 'the ":" line');
    await type(editor, '3');
    equal(editor.vimStatus, ':3', 'what is typed on it');
    await press(editor, 'Enter');
    equal(caret(), [2, 0], ':3 to the third paragraph');
    await line(':2');
    equal(caret(), [1, 0], ':2 to the second');
    await line(':1');
    await line(':$');
    equal(caret(), [2, 0], ':$ to the last');
    await line(':-1');
    equal(caret(), [1, 0], ':-1 to the line before');
    await type(editor, ':wx');
    await press(editor, 'Backspace');
    await press(editor, 'Enter');
    equal([commands, editor.vimStatus], [['w'], '-- NORMAL --'], 'a key taken back; the page\'s command');
    await line(':nonsense');
    equal(editor.vimStatus, 'Not an editor command: nonsense', 'a command the page does not do');
    await type(editor, ':q');
    await press(editor, 'Escape');
    equal([commands, editor.vimStatus], [['w', 'nonsense'], '-- NORMAL --'], 'Escape leaves the line, nothing done');
    vim('ZZZQgtgT');
    equal(commands, ['w', 'nonsense', 'x', 'q!', 'tabnext', 'tabprevious'], 'ZZ, ZQ, gt and gT');
    equal(editor.value, 'one\n\ntwo\n\nthree', 'what is typed on the line is not typed in the text');

    start('one two three', 4);
    await line('/thr');
    await line('?on');
    vim('nN*#');
    equal(searches, [['thr', true, false], ['on', false, false], [null, true, false], [null, false, false],
        ['two', true, true], ['two', false, true]], '/, ?, n, N, * and # ask the page');
    stage.replaceChildren();
    editor = new MarkdownEditor(stage, { markdown: 'one', toolbar: false, vimKeys: true });
    editor.focus();
    await line('/x');
    equal(editor.vimStatus, 'No search here', 'a page that does not search');

    start('one\n\nfoo boo\n\nzoo', 5);
    await line(':s/o/0/');
    equal([substitutions.length, range()], [1, [1, 0, 1, 7]], ':s on the caret\'s line');
    const asked = substitutions[0];
    equal([asked.regExp.source, asked.regExp.flags, asked.replace(['o']), asked.everyMatch, asked.countOnly],
        ['o', 'gu', '0', false, false], 'its pattern, as JavaScript reads it, its replacement and its flags');
    equal(editor.vimStatus, '1 substitution on 1 line', 'what came of it');
    for (const [keys, expected] of [
        [':%s/o/0/g', [0, 0, 2, 3]], [':2,3s/o/0/', [1, 0, 2, 3]], [':.,$s/o/0/', [1, 0, 2, 3]],
        [':.+1s/o/0/', [2, 0, 2, 3]], [':-1,.s/o/0/', [0, 0, 1, 7]], [':3,1s/o/0/', [0, 0, 2, 3]],
        [':s/o/0/ 2', [1, 0, 2, 3]],
    ]) {
        editor.select(5);
        await line(keys);
        equal(range(), expected, `${keys}: the lines it names`);
    }
    start('one\n\ntwo\n\nthree', 1);
    vim('Vj');
    await type(editor, ':');
    equal(editor.vimStatus, ':\'<,\'>', '":" in a Visual mode: the lines selected');
    await line('s/o/0/g');
    equal([range(), editor.vimMode, editor.vimStatus.includes(' substitution')], [[0, 0, 1, 3], 'normal', true],
        'their lines replaced in; Normal mode, what was said kept');
    start('one\n\ntwo\n\nthree', 1);
    vim('vjh');
    await line(':s/o/0/');
    equal(range(), [0, 0, 1, 3], 'characters selected: their lines');

    start('foo boo\n\nzoo');
    await line(':%s/o/0/g');
    equal([editor.vimStatus, caret()[0]], ['6 substitutions on 2 lines', 1], 'said; the caret on the last line replaced in');
    for (const [keys, said] of [
        [':s/o/0/gn', '2 matches on 1 line'], [':s/x/y/', 'Pattern not found: x'], [':s/x/y/e', '-- NORMAL --'],
        [':s/o/0/c', 'c: asking about each replacement is not supported here'], [':s/\\zso/0/', '\\zs: not supported here'],
        [':s/o/\\u&/', '\\u: a change of case in the replacement is not supported here'],
        [':s/o/0/q', 'Trailing characters: q'], [':s/\\(o/0/', 'Not a pattern here: \\(o'],
    ]) {
        await line(keys);
        equal(editor.vimStatus, said, keys);
    }

    start('foo boo\n\nzoo');
    await line('/oo');
    await line(':s//0/');
    equal(substitutions[0].regExp.source, 'oo', 'an empty pattern: the last looked for');
    await line(':s/b/B/g');
    await line(':&&');
    equal([substitutions[2].regExp.source, substitutions[2].replace(['b']), substitutions[2].everyMatch], ['b', 'B', true],
        ':&& the last again, with its flags');
    await line(':s');
    equal([substitutions[3].regExp.source, substitutions[3].everyMatch], ['b', false], ':s alone, without them');
    vim('*');
    await line(':s//x/');
    const whole = new RegExp(substitutions[4].regExp.source, 'u');
    ok(whole.test('foo') && !whole.test('food'), '* then ":s//": the word, whole');
    for (const [keys, pattern, replacement] of [
        [':s#/#-#', '\\/', '-'], [':s/a\\/b/c/', 'a\\/b', 'c'], [':s/a/b', 'a', 'b'], [':substitute/a/b/', 'a', 'b'],
        [':s/\\cA/&&/', 'A', 'xx'],
    ]) {
        await line(keys);
        const last = substitutions[substitutions.length - 1];
        equal([last.regExp.source, last.replace(['x'])], [pattern, replacement], `${keys}: the delimiter after s`);
    }
    equal(substitutions[substitutions.length - 1].regExp.flags, 'giu', '\\c: any case');

    start('foo');
    takes = false;
    await line(':s/o/0/');
    equal(editor.vimStatus, 'Not an editor command: s/o/0/', 'a page that does not replace');
    takes = true;
    editor.readOnly = true;
    await line(':s/o/0/');
    equal(editor.vimStatus, 'The document is only read: nothing is changed', 'only read');
    await line(':s/o/0/n');
    equal(editor.vimStatus, '1 match on 1 line', 'counting changes nothing');
});

test('Vim keys, part 5: Vim\'s patterns as JavaScript\'s regular expressions, its replacements, and what has no like ' +
    'here (MaxPad\'s VimPattern.cs)', () => {
    const W = '[\\p{L}\\p{N}_]';
    for (const [vim, source, literal] of [
        ['word', 'word', 'word'], ['a.b', 'a.b', null], ['a\\.b', 'a\\.b', 'a.b'], ['\\(ab\\)\\+', '(ab)+', null],
        ['(x)+?{', '\\(x\\)\\+\\?\\{', '(x)+?{'], ['a\\|b', 'a|b', null], ['a\\=', 'a?', null],
        ['\\<the\\>', `(?<!${W})(?=${W})the(?<=${W})(?!${W})`, null], ['^foo$', '^foo$', null],
        ['a^b$c', 'a\\^b\\$c', 'a^b$c'], ['\\(^a\\|b$\\)', '(^a|b$)', null], ['*a', '\\*a', '*a'],
        ['x\\{2,3}', 'x{2,3}', null], ['x\\{-1,}', 'x{1,}?', null], ['x\\{}', 'x*', null], ['x\\{3\\}', 'x{3}', null],
        ['x\\{,2}', 'x{0,2}', null], ['\\v(a|b)+<', `(a|b)+(?<!${W})(?=${W})`, null], ['\\v\\(a\\)', '\\(a\\)', '(a)'],
        ['\\Va.b*', 'a\\.b\\*', 'a.b*'], ['\\Ma.b\\*', 'a\\.b*', null], ['\\d\\+\\s\\w', '\\d+\\s\\w', null],
        ['\\a\\l\\u\\x\\h', '[A-Za-z][a-z][A-Z][0-9A-Fa-f][A-Za-z_]', null], ['[a-z]*', '[a-z]*', null],
        ['[^]x]', '[^\\]x]', null], ['[[:digit:][:upper:]]', '[0-9A-Z]', null], ['[ab', '\\[ab', '[ab'],
        ['\\%(a\\|b\\)c', '(?:a|b)c', null], ['a\\/b\\\\c', 'a\\/b\\\\c', 'a/b\\c'], ['\\(a\\)\\1', '(a)\\1', null],
        ['a\\tb', 'a\tb', 'a\tb'],
    ]) {
        const translated = vimPattern(vim);
        equal([translated.error, translated.source, translated.literal], [undefined, source, literal], vim);
        new RegExp(translated.source, 'u'); // (one JavaScript reads)
    }
    equal(['\\cWord', 'Wo\\Crd', 'Word'].map((vim) => [vimPattern(vim).source, vimPattern(vim).matchCase]),
        [['Word', false], ['Word', true], ['Word', null]], '\\c and \\C');
    for (const [vim, text, at] of [
        ['\\<the\\>', 'bathe the theme', 6], ['o\\{2}', 'a oo', 2], ['\\(ab\\)\\1', 'abab', 0], ['b$', 'abab', 3],
        ['^a', 'abab', 0], ['\\<été\\>', 'l\'été', 2],
    ]) {
        equal(new RegExp(vimPattern(vim).source, 'u').exec(text)?.index, at, `${vim} in "${text}"`);
    }
    for (const [vim, said] of [
        ['\\zsfoo', '\\zs'], ['foo\\ze', '\\ze'], ['\\(a\\)\\@=', '@'], ['a\\_sb', '\\_'], ['\\%^a', '\\%^'],
        ['\\{2}', '{'], ['a\\{x}', 'not a count'], ['[[:graph:]]', '[:graph:]'],
    ]) {
        const error = vimPattern(vim).error ?? '';
        ok(error.includes(said), `${vim}: ${error}`);
    }
    const match = Object.assign(['a.b'], { index: 0 });
    for (const [vim, text] of [
        ['x&y', 'xa.by'], ['\\0', 'a.b'], ['\\1-\\2', '-'], ['a\\&b', 'a&b'], ['$5', '$5'], ['a\\tb\\\\c\\/d', 'a\tb\\c/d'],
    ]) {
        equal(replacementText(vimReplacement(vim).parts, match), text, `the replacement ${vim}`);
    }
    equal(replacementText(vimReplacement('<\\2\\1>').parts, ['ab', 'a', 'b']), '<ba>', 'the groups');
    for (const [vim, said] of [
        ['a\\rb', 'line break'], ['a\\nb', 'line break'], ['\\u&', 'case'], ['\\=1+1', 'expression'],
    ]) {
        ok((vimReplacement(vim).error ?? '').includes(said), `the replacement ${vim}`);
    }
});

test('Obsidian\'s embedded notes: "![[Notes]]" alone on its line the note\'s text in a box under its name, a heading\'s ' +
    'part, a block; a link where the page gives no such note (MaxPad\'s, its "Obsidian\'s Links and Pictures, Part 3")',
async () => {
    const notes = {
        Notes: '---\ntitle: x\n---\n\n# Notes\n\nIntro.\n\n## Plan\n\nStep one.\n\n### Detail\n\nMore.\n\n## Other\n\n' +
            'Else. ^summary\n\n%%\nhidden\n%%',
    };
    const stage = document.getElementById('stage');
    const embedded = (markdown) => {
        stage.replaceChildren();
        const editor = new MarkdownEditor(stage, {
            markdown, toolbar: false, revealUnfocused: true, readNote: (name) => notes[name] ?? null,
        });
        const box = editor.view.content.querySelector('.vtv-embed');
        const texts = box ? [...box.querySelectorAll('.vtv-embed-box')]
            .map((inner) => inner._paragraph.runs.filter((run) => !run.hidden).map((run) => run.text).join('')) : null;
        return { editor, box, title: box?.querySelector('.vtv-embed-title').textContent ?? null, texts };
    };
    let shown = embedded('Before\n\n![[Notes#Plan]]\n\nAfter');
    equal([shown.title, shown.texts], ['Notes > Plan', ['Plan', 'Step one.', 'Detail', 'More.']], 'a heading\'s part');
    equal(embedded('![[Notes]]').texts, ['Notes', 'Intro.', 'Plan', 'Step one.', 'Detail', 'More.', 'Other', 'Else. ^summary'],
        'all of it, no front matter or comment');
    equal(embedded('![[Notes#^summary]]').texts, ['Else. ^summary'], 'a block');
    shown = embedded('![[Nothing]]');
    equal([shown.title, shown.texts, shown.box.querySelector('.vtv-embed-missing') !== null], ['Nothing', [], true],
        'a note the page does not give: its link');
    for (const text of ['> ![[Notes]]', 'x ![[Notes]]', '- ![[Notes]]', '![[#Heading]]']) {
        equal(embedded(text).box, null, text);
    }
    equal(new MarkdownState('![[cat.png]]').paragraphs[0].embed, undefined, 'a picture is the parser\'s');
    equal(new MarkdownState('---\nmarkdown: gfm\n---\n\n![[Notes]]').paragraphs.at(-1).embed, undefined,
        'not in GitHub\'s flavor');
    shown = embedded('![[Notes#Other]]');
    notes.Notes = notes.Notes.replace('Else.', 'Changed.');
    shown.editor.refreshEmbeds();
    equal(embedded('![[Notes#Other]]').texts, ['Other', 'Changed. ^summary'], 'drawn again as the note is now');
    let clicked = null;
    shown = embedded('![[Notes#Plan]]');
    shown.editor.addEventListener('linkclick', (event) => (clicked = event.detail));
    shown.box.querySelector('.vtv-embed-title').dispatchEvent(new MouseEvent('mousedown', {
        bubbles: true, cancelable: true, ctrlKey: true, button: 0, clientX: 1, clientY: 1,
    }));
    equal([clicked?.wiki?.note, clicked?.wiki?.heading], ['Notes', 'Plan'], 'Ctrl+click on its name: the page told');
    checkView(shown.editor);
});

test('focus mode: every paragraph but the caret\'s, or those the selection touches, faded; a table\'s row as its cells ' +
    'all are; off by default (MaxPad\'s View > Focus Mode)', async () => {
    const source = 'one\n\ntwo\n\nthree\n\n| a | b |\n|---|---|\n| 1 | 2 |';
    const editor = makeEditor(source);
    const view = editor.view;
    const faded = () => [...view.content.children].filter((element) => !element._boxes)
        .map((element) => element.classList.contains('vtv-faded'));
    const rows = () => [...view.content.querySelectorAll('.vtv-table tr')].map((row) => row.classList.contains('vtv-faded'));
    equal([editor.focusMode, faded()], [false, [false, false, false]], 'off by default');
    editor.focusMode = true;
    editor.select(source.indexOf('two'));
    await tick();
    equal([faded(), rows()], [[true, false, true], [true, true]], 'the caret\'s paragraph stands out');
    editor.select(source.indexOf('one'), source.indexOf('two'));
    await tick();
    equal(faded(), [false, false, true], 'those the selection touches');
    editor.select(source.indexOf('2'));
    await tick();
    equal([faded(), rows()], [[true, true, true], [true, false]], 'a table\'s row in focus with its cell');
    editor.focusMode = false;
    equal([faded(), rows()], [[false, false, false], [false, false]], 'off: nothing faded');
});

test('a table\'s columns drawn in proportion to its delimiter row, and a drag of the line between two written there, ' +
    'one step of Undo (MaxPad\'s Proportions and ResizeColumns)', async () => {
    const source = '| a | b | c |\n|---|-----|-|\n| 1 | 2 | 3 |\n\nafter';
    const editor = makeEditor(source);
    const shares = () => [...editor.view.content.querySelectorAll('.vtv-table col')]
        .map((col) => Math.round(parseFloat(col.style.width) * 9 / 100));
    equal(shares(), [3, 5, 1], 'three, five and one');
    ok(editor.view.content.querySelector('.vtv-table').classList.contains('vtv-table-shares'), 'across the text');
    editor.select(source.length);
    editor.view.dispatchEvent(new CustomEvent('tablecolumnsresize', {
        detail: { position: { paragraph: 0, index: 0 }, column: 0, widths: [100, 100, 200] },
    }));
    equal(editor.value, '| a | b | c |\n|---|---|------|\n| 1 | 2 | 3 |\n\nafter');
    equal(editor.selection.caret, editor.value.length, 'the caret moved with the text after it');
    equal(shares(), [2, 2, 5], 'drawn so');
    editor.undo();
    equal(editor.value, source, 'one step of Undo');
    ok(editor.view.columnResizing, 'the editor lets the lines be dragged');
});

test('a table of contents: "[TOC]" drawn as the list of the headings, which follows their edits, each a link to its ' +
    'heading (MaxPad\'s)', async () => {
    const editor = makeEditor('# Title\n\n## Contents\n\n[TOC 2]\n\n## First\n\n### Detail\n\n## Second\n\nend');
    const lines = () => [...editor.view.content.querySelectorAll('.vtv-toc-line')].map((line) => line.textContent);
    equal(lines(), ['First', 'Detail', 'Second'], 'Heading 1 left out by "2", and its own title above it');
    checkView(editor);
    const at = editor.value.indexOf('First') + 5;
    editor.controller.replace(at, at, 'ly');
    equal(lines(), ['Firstly', 'Detail', 'Second'], 'it follows an edit of a heading');
    const plain = makeEditor('> [TOC]\n\nx [TOC]');
    equal(plain.view.content.querySelectorAll('.vtv-toc').length, 0, 'in a quote, or with text, it is text');
    const inserted = makeEditor('# Title\n\n## A\n\ntext');
    inserted.select(inserted.value.length);
    inserted.insertToc();
    ok(inserted.value.includes('\n[TOC 2]'), 'Insert > Table of Contents: [TOC 2] under a title');
});

test('links by typing "[[": this document\'s headings after "#", a page\'s documents, "|" for the text, the closing ' +
    '"]]" (MaxPad\'s LinkSuggestions)', async () => {
    let editor = makeEditor('# Plan\n\n## Next steps\n\n');
    editor.select(editor.value.length);
    await type(editor, '[[#ne');
    ok(editor.suggestions.isOpen, 'the list is open');
    await press(editor, 'Enter');
    ok(editor.value.endsWith('[Next steps](#next-steps)'), 'a heading of this document');
    const documents = [{ name: 'Project Plan.md', headings: ['Goals', 'Risks'] }, { name: 'Notes.md', headings: [] }];
    const typed = async (text, enter = true) => {
        editor = editorAt('¦');
        editor.options.linkDocuments = documents;
        await type(editor, text);
        if (enter) await press(editor, 'Enter');
        return editor.value;
    };
    equal(await typed('[[proj'), '[Project Plan](Project%20Plan.md)', 'a document');
    equal(await typed('[[Project Plan#ris'), '[Risks](Project%20Plan.md#risks)', 'its heading');
    equal(await typed('[[Notes|my notes'), '[my notes](Notes.md)', 'the link\'s own text');
    equal(await typed('[[notes]]', false), '[notes](Notes.md)', 'the closing brackets take what is named in full');
    equal(await typed('[[nothing]]', false), '[[nothing]]', 'and leave anything else as typed');
});

test('dates said in English, read as MaxPad reads them (its NaturalDates)', () => {
    const now = new Date(2026, 11, 15, 10, 30); // (a Tuesday)
    const said = (phrase) => {
        const date = parseNaturalDate(phrase, now);
        return date && dateText(date);
    };
    const cases = [
        ['today', '2026-12-15'], ['tomorrow', '2026-12-16'], ['yesterday', '2026-12-14'], ['now', '2026-12-15 10:30'],
        ['friday', '2026-12-18'], ['fri', '2026-12-18'], ['this monday', '2026-12-14'], ['next friday', '2026-12-25'],
        ['last friday', '2026-12-11'], ['next week', '2026-12-22'], ['last month', '2026-11-15'],
        ['in 3 days', '2026-12-18'], ['2 weeks ago', '2026-12-01'], ['in a month', '2027-01-15'],
        ['in 2 hours', '2026-12-15 12:30'], ['end of month', '2026-12-31'], ['start of week', '2026-12-14'],
        ['end of next month', '2027-01-31'], ['nov 9', '2026-11-09'], ['25 december', '2026-12-25'],
        ['march 3rd, 2027', '2027-03-03'], ['2026-12-25', '2026-12-25'], ['tomorrow at 5pm', '2026-12-16 17:00'],
        ['friday 17:30', '2026-12-18 17:30'], ['today at noon', '2026-12-15 12:00'], ['blah', null], ['feb 30', null],
    ];
    for (const [phrase, date] of cases) equal(said(phrase), date, phrase);
    equal(suggestDates('tom', now).map((each) => each.phrase), ['tomorrow']);
    equal(suggestDates('3', now).map((each) => each.phrase).slice(0, 2), ['in 3 days', '3 days ago']);
    equal(suggestDates('nov 9', now).map((each) => each.phrase), ['nov 9'], 'what is typed, where it names a day');
});

test('a date by typing "@": a list of the dates the words say, Enter putting one in (MaxPad\'s DateSuggestions)',
    async () => {
        const editor = editorAt('Due ¦');
        await type(editor, '@tom');
        ok(editor.suggestions.isOpen, 'the list is open');
        await press(editor, 'Enter');
        equal(editor.value, 'Due ' + dateText(parseNaturalDate('tomorrow')));
        editor.undo();
        equal(editor.value, 'Due @tom', 'one step of Undo');
        const mail = editorAt('name¦');
        await type(mail, '@tom');
        equal(mail.suggestions.isOpen, false, 'after a letter, an address\'s "@": no list');
    });

test('Auto-correct: a typo put right as a space, punctuation, Enter or Tab ends it, in its capitals, one step of ' +
    'Undo; not in code (MaxPad\'s and MarkPad\'s)', async () => {
    let editor = editorAt('¦');
    await type(editor, 'teh ');
    equal(editor.value, 'the ');
    editor.undo();
    equal(editor.value, 'teh', 'Undo takes the correction back with the space');
    editor = editorAt('¦');
    await type(editor, 'Teh adn TEH, dont.');
    equal(editor.value, "The and THE, don't.");
    editor = editorAt('wich¦');
    await press(editor, 'Enter');
    ok(editor.value.startsWith('which\n'), 'Enter ends a word too');
    editor = editorAt('`teh¦');
    await type(editor, ' ');
    equal(editor.value, '`teh ', 'not in a code span');
    editor = editorAt('```\nteh¦\n```');
    await type(editor, ' ');
    equal(editor.value, '```\nteh \n```', 'nor in a block of code');
    editor = editorAt('¦');
    editor.autoCorrect = false;
    await type(editor, 'teh ');
    equal(editor.value, 'teh ', 'off');
    editor = editorAt('¦');
    editor.autoCorrections = [['mkae', 'make']];
    await type(editor, 'mkae teh ');
    equal(editor.value, 'make teh ', 'a list of the page\'s own');
});

test('overwrite mode: Insert switches it, and what is typed takes the place of what follows the caret, in its ' +
    'paragraph (MaxPad\'s and MarkPad\'s)', async () => {
    const editor = makeEditor('abcd\n\nef');
    let changes = 0;
    editor.addEventListener('overwritechange', () => changes++);
    editor.select(1);
    await press(editor, 'Insert');
    equal([editor.overwrite, changes], [true, 1], 'Insert switches it on');
    await type(editor, 'XY');
    equal(markedValue(editor), 'aXY¦d\n\nef');
    await type(editor, 'Z12');
    equal(markedValue(editor), 'aXYZ12¦\n\nef', 'at the paragraph\'s end, put in as ever');
    checkView(editor);
    editor.select(0, 2);
    await type(editor, 'q');
    equal(markedValue(editor), 'q¦YZ12\n\nef', 'a selection replaced as ever');
    await press(editor, 'Insert', { shiftKey: true });
    equal(editor.overwrite, true, 'Shift+Insert is the browser\'s paste: no switch');
    await press(editor, 'Insert');
    equal([editor.overwrite, changes], [false, 2], 'and Insert switches it off');
    editor.select(1);
    await type(editor, 'k');
    equal(markedValue(editor), 'qk¦YZ12\n\nef');
});

test('Clear Formatting, Ctrl+Space: every format of how the selected text looks taken off, code and links kept, one ' +
    'step of Undo (MaxPad\'s ClearInline)', async () => {
    const before = 'a **b *c* ~~d~~** `e` [f](g) ==h== ++i++ ~j~ ^k^';
    const editor = makeEditor(before);
    editor.select(0, before.length);
    await press(editor, ' ', { ctrlKey: true });
    equal(editor.value, 'a b c d `e` [f](g) h i j k');
    equal(editor.selection, { anchor: 0, caret: editor.value.length }, 'the selection on the same text');
    checkView(editor);
    editor.undo();
    equal(editor.value, before, 'one step');
    const plain = makeEditor('plain `code`');
    plain.select(0, 12);
    equal(plain.clearInline(), false, 'nothing to take off');
    plain.select(2);
    equal(plain.clearInline(), false, 'no selection');
});

test('a format asked for on a line of no text waits for what is typed next (MaxPad\'s Pending.cs)', async () => {
    let editor = editorAt('a\n\n¦');
    await press(editor, 'b', { ctrlKey: true });
    equal([editor.value, editor.isInline('strong')], ['a\n\n', true], 'nothing written; it shows as on');
    await type(editor, 'xy');
    equal(markedValue(editor), 'a\n\n**xy¦**', 'what is typed is in it, and what follows too');
    checkView(editor);
    // (asked for twice: taken back)
    editor = editorAt('a\n\n¦');
    await press(editor, 'b', { ctrlKey: true });
    await press(editor, 'b', { ctrlKey: true });
    await type(editor, 'x');
    equal(markedValue(editor), 'a\n\nx¦');
    // (several, the outermost first)
    editor = editorAt('a\n\n¦');
    await press(editor, 'i', { ctrlKey: true });
    await press(editor, 'b', { ctrlKey: true });
    await type(editor, 'x');
    equal(markedValue(editor), 'a\n\n***x¦***');
    // (strikethrough and subscript take each other's place)
    editor = editorAt('a\n\n¦');
    editor.toggleInline('strike');
    editor.toggleInline('sub');
    await type(editor, 'x');
    equal(markedValue(editor), 'a\n\n~x¦~');
    // (an empty heading and an empty item; white space typed first, the formats waiting after it)
    editor = editorAt('# ¦');
    await press(editor, 'b', { ctrlKey: true });
    await type(editor, 'x');
    equal(markedValue(editor), '# **x¦**');
    editor = editorAt('- ¦');
    await press(editor, 'i', { ctrlKey: true });
    await type(editor, ' x');
    equal(markedValue(editor), '-  *x¦*');
    // (only the delimiters' own characters: typed as they are, and nothing waits)
    editor = editorAt('a\n\n¦');
    await press(editor, 'i', { ctrlKey: true });
    await type(editor, '*');
    equal(markedValue(editor), 'a\n\n*¦');
    // (the caret moved first: nothing waits)
    editor = editorAt('a\n\n¦');
    await press(editor, 'b', { ctrlKey: true });
    await press(editor, 'ArrowUp');
    await type(editor, 'z');
    equal(editor.value, 'za\n\n');
});

test('a fence typed above a block of code: Enter right after makes its own block, its language typed too (MaxPad\'s ' +
    '_fenceTypedAt, its EnterTests)', async () => {
    const cases = [
        ['intro¦\n\nlater\n\n```js\ncode\n```', '```', 'intro\n\n```\n¦\n```\n\nlater\n\n```js\ncode\n```'],
        ['intro¦\n\nlater\n\n```\ncode\n```\n\nend', '```', 'intro\n\n```\n¦\n```\n\nlater\n\n```\ncode\n```\n\nend'],
        ['intro¦\n\n~~~\ncode\n~~~', '~~~py', 'intro\n\n~~~py\n¦\n~~~\n\n~~~\ncode\n~~~'],
    ];
    for (const [before, typed, after] of cases) {
        const editor = editorAt(before);
        await press(editor, 'Enter');
        await type(editor, typed);
        await press(editor, 'Enter');
        equal(markedValue(editor), after, JSON.stringify(before));
        checkView(editor);
    }
    // (the fence of a block that was there is the block's own: its language typed, then Enter, a line of code)
    const editor = editorAt('```¦\ncode\n```');
    await type(editor, 'js');
    await press(editor, 'Enter');
    equal(markedValue(editor), '```js\n¦\ncode\n```');
});

test('Enter in the last cell of a table leaves it, one step of Undo (MaxPad\'s EnterInCell)', async () => {
    const editor = makeEditor('| a | b |\n|---|---|\n| c | d |');
    editor.select(27);
    await press(editor, 'Enter');
    equal(editor.value, '| a | b |\n|---|---|\n| c | d |\n\n', 'out of the table');
    equal(editor.selection.caret, 31);
    checkView(editor);
    editor.undo();
    equal(editor.value, '| a | b |\n|---|---|\n| c | d |', 'one step');
    checkView(editor);
});

test('Tab on an empty item under the text of the item above: a blank line before it, which the first letter typed ' +
    'into it takes out, and Shift+Tab right after with it (MaxPad\'s IsEmptyUnderText)', async () => {
    // ("- a", "  - " is a heading: "a" over its underline, and the item was gone)
    const editor = makeEditor('- a\n- ');
    editor.select(6);
    await press(editor, 'Tab');
    equal(editor.value, '- a\n\n  - ', 'a blank line keeps it an item');
    checkView(editor);
    await type(editor, 'xy');
    equal(editor.value, '- a\n  - xy', 'the first letter takes the blank line out');
    checkView(editor);
    editor.value = '- a\n- ';
    editor.select(6);
    await press(editor, 'Tab');
    await press(editor, 'Tab', { shiftKey: true });
    equal(editor.value, '- a\n- ', 'Shift+Tab right after takes it out with the indentation');
    checkView(editor);
    editor.value = '- a\n- ';
    editor.select(6);
    await press(editor, 'Tab');
    await press(editor, 'ArrowUp');
    await press(editor, 'End');
    await type(editor, 'b');
    equal(editor.value, '- ab\n\n  - ', 'typed elsewhere: the blank line stays');
});

test('a read-only editor undoes and redoes nothing', async () => {
    const editor = makeEditor('abc');
    editor.select(3);
    await type(editor, 'd');
    editor.undo();
    editor.redo();
    editor.readOnly = true;
    await press(editor, 'z', { ctrlKey: true });
    equal(editor.value, 'abcd', 'Ctrl+Z');
    editor.undo();
    equal(editor.value, 'abcd', 'undo()');
    const menu = new InputEvent('beforeinput', { inputType: 'historyUndo', cancelable: true });
    editor.view.input.dispatchEvent(menu);
    await tick();
    equal(editor.value, 'abcd', 'the browser\'s Edit menu');
    editor.readOnly = false;
    editor.undo();
    equal(editor.value, 'abc', 'editable again: undone');
    editor.readOnly = true;
    await press(editor, 'y', { ctrlKey: true });
    equal(editor.value, 'abc', 'Ctrl+Y');
    editor.readOnly = false;
});

test('screen reader mode: auto, on and off, Shift+Alt+F1; the text area holds the formatted text', async () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const auto = new MarkdownEditor(stage, { markdown: 'a' });
    equal([auto.screenReader, auto.view.screenReader], ['auto', matchMedia('(pointer: fine)').matches], 'auto');
    auto.destroy();
    const editor = new MarkdownEditor(stage, { markdown: '# Title\n\nSome **bold** text', screenReader: 'on' });
    editor.select(11);
    const input = editor.view.input;
    equal([input.value, input.selectionStart], ['Title\nSome bold text', 8], 'on: the text as shown, the caret in it');
    const toggle = async () => {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'F1', code: 'F1', altKey: true, shiftKey: true,
            cancelable: true }));
        await new Promise((resolve) => setTimeout(resolve, 100));
        return [editor.screenReader, input.value, editor.view.status.textContent];
    };
    equal(await toggle(), ['off', '', 'Screen reader mode off'], 'Shift+Alt+F1: off, and said so');
    equal(await toggle(), ['on', 'Title\nSome bold text', 'Screen reader mode on'], 'and on again');
    editor.screenReader = 'off';
    equal([editor.view.screenReader, input.value], [false, ''], 'off');
    editor.destroy();
});

// What the Chrome extension Google Input Tools does with a key (version 110, seen in Chrome 159): it takes the browser's
// `keydown`, sends one of its own, writes into the text area that has the focus, `back` characters before its caret
// replaced, and says so with `textInput`, `input` and `keyup` events of its own. No `beforeinput` comes.
async function scriptType(editor, text, back = 0) {
    const input = editor.view.input;
    for (const ch of back || !text ? [text] : text) {
        const key = (type) => new KeyboardEvent(type, { key: ch, bubbles: true, cancelable: true });
        input.dispatchEvent(key('keydown'));
        const { value, selectionStart, selectionEnd } = input, start = Math.max(0, selectionStart - back);
        input.value = value.slice(0, start) + ch + value.slice(selectionEnd);
        input.setSelectionRange(start + ch.length, start + ch.length);
        input.dispatchEvent(new CustomEvent('textInput', { detail: { data: ch }, bubbles: true, cancelable: true }));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(key('keyup'));
        await tick();
    }
}

function makeScripted(markdown, options = {}) {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const editor = new MarkdownEditor(stage, { markdown, toolbar: false, revealUnfocused: true, ...options });
    editor.focus();
    return editor;
}

test('text a script writes into the text area (Google Input Tools) is typed, screen reader mode on or off', async () => {
    for (const screenReader of ['on', 'off']) {
        const editor = makeScripted('one two\n\n- three', { screenReader });
        const says = (value, caret, what) => {
            equal([editor.value, editor.selection], [value, { anchor: caret, caret }], `${what}, ${screenReader}`);
            checkView(editor);
        };
        editor.select(3);
        await scriptType(editor, 'żó');
        says('oneżó two\n\n- three', 5, 'in the middle of a line');
        editor.undo();
        says('one two\n\n- three', 3, 'one step of undo');
        editor.redo();
        await type(editor, 'x');
        says('oneżóx two\n\n- three', 6, 'and the browser\'s own typing once, after it');
        editor.select(7, 10);
        await scriptType(editor, 'ы');
        says('oneżóx ы\n\n- three', 8, 'over a selection');
        editor.select(7, 8);
        await scriptType(editor, 'ы');
        says('oneżóx ы\n\n- three', 8, 'over a selection of the same letter');
        editor.select(3, editor.value.length - 1);
        await scriptType(editor, 'ż');
        says('oneże', 4, 'over paragraphs');
        await scriptType(editor, '😀');
        says('oneż😀e', 6, 'a character of two halves');
        editor.view.input.dispatchEvent(new Event('input', { bubbles: true }));
        says('oneż😀e', 6, 'nothing written, nothing typed');
        editor.destroy();
    }
});

test('a script\'s letter in place of the ones before the caret (an accent, a transliteration)', async () => {
    const editor = makeScripted('a **bold** e', { screenReader: 'on' });
    const says = (value, caret, what) => {
        equal([editor.value, editor.selection.caret], [value, caret], what);
        checkView(editor);
    };
    editor.select(12);
    await scriptType(editor, 'é', 1);
    says('a **bold** é', 12, 'the letter before the caret');
    await scriptType(editor, 'sh');
    await scriptType(editor, 'ш', 2);
    says('a **bold** éш', 13, 'two of them');
    editor.undo();
    says('a **bold** ésh', 14, 'taken back, the two letters selected, as after anything typed over');
    editor.select(14);
    await scriptType(editor, '', 1);
    says('a **bold** és', 13, 'taken out');
    editor.select(8);
    await scriptType(editor, 'ł', 2);
    says('a **boł** és', 7, 'in a bold word');
    await scriptType(editor, 'o');
    await scriptType(editor, '😁');
    await scriptType(editor, '😀', 2);
    says('a **boło😀** és', 10, 'half of a character is never left');
    editor.destroy();
});

test('a script\'s letter replaced with hidden syntax between it and the caret, or before a selection', async () => {
    const editor = makeScripted('x **ae** y\n\nz', { screenReader: 'on', revealSyntax: false });
    editor.select(8);
    await scriptType(editor, 'é', 1);
    equal(editor.value, 'x **aé** y\n\nz', 'the syntax is left as it is');
    editor.select(9, 10);
    await scriptType(editor, 'w', 1);
    equal(editor.value, 'x **aé**w\n\nz', 'the selection, and the letter before it');
    // (a write that is no typing: the text after the caret, or the paragraph before)
    const input = editor.view.input, held = input.value;
    for (const value of [held + '!', 'other']) {
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        equal([editor.value, input.value], ['x **aé**w\n\nz', held], 'put back');
    }
    editor.select(editor.value.length - 1);
    await scriptType(editor, 'q', 1);
    equal([editor.value, input.value], ['x **aé**w\n\nz', held], 'the paragraph before: put back');
    editor.destroy();
});

test('a script\'s typing goes where the browser\'s does: formats that wait, overwrite, Vim, read-only, raw, a cell', async () => {
    let editor = makeScripted('a(\n\n| c | d |\n|---|---|\n| e | f |', { screenReader: 'on' });
    editor.select(2);
    await press(editor, 'b', { ctrlKey: true });
    await scriptType(editor, 'żó');
    equal(editor.value.split('\n')[0], 'a(**żó**', 'the bold that waits');
    checkView(editor);
    editor.select(0);
    await press(editor, 'Insert');
    await scriptType(editor, 'ф');
    equal(editor.value.split('\n')[0], 'ф(**żó**', 'overwrite mode');
    await press(editor, 'Insert');
    editor.select(editor.value.indexOf('e |') + 1);
    await scriptType(editor, 'я|');
    ok(editor.value.includes('| eя\\|'), 'a pipe in a cell is escaped');
    checkView(editor);
    editor.readOnly = true;
    const { value, selection } = editor;
    await scriptType(editor, 'n');
    await scriptType(editor, 'n', 1);
    await scriptType(editor, '', 1);
    equal([editor.value, editor.selection], [value, selection], 'read-only: nothing changed, nor selected');
    editor.destroy();

    editor = makeScripted('one two', { screenReader: 'on', vimKeys: true });
    editor.select(0);
    await scriptType(editor, 'w');
    equal([editor.value, editor.selection.caret], ['one two', 4], 'Vim\'s Normal mode: a command');
    await scriptType(editor, 'iae');
    await scriptType(editor, 'é', 1);
    equal(editor.value, 'one aétwo', 'Insert mode: typed');
    await press(editor, 'Escape');
    await scriptType(editor, '$.');
    equal(editor.value, 'one aétwoaé', 'and "." types what was left of it');
    editor.destroy();

    editor = makeScripted('**ab**\n\nc', { screenReader: 'on', rawMode: true });
    editor.select(6);
    await scriptType(editor, 'же');
    await scriptType(editor, 'ё', 1);
    editor.select(10, 11);
    await scriptType(editor, 'ц');
    await type(editor, 'x');
    editor.rawMode = false;
    equal(editor.value, '**ab**жё\n\nцx', 'the raw view');
    editor.undo();
    equal(editor.value, '**ab**\n\nc', 'one step of undo, as the raw view\'s changes are');
    editor.destroy();
});

test('a Mac\'s Cmd with the arrows, Backspace and Delete: the ends of the line and of the document', async () => {
    const editor = makeEditor('one two\n\nthree four');
    editor.view.mac = true;
    editor.select(4);
    const caret = () => editor.selection.caret;
    await press(editor, 'ArrowRight', { metaKey: true });
    equal(caret(), 7, 'Cmd+Right: the line\'s end');
    await press(editor, 'ArrowLeft', { metaKey: true });
    equal(caret(), 0, 'Cmd+Left: its start');
    await press(editor, 'ArrowDown', { metaKey: true });
    equal(caret(), 19, 'Cmd+Down: the document\'s end');
    await press(editor, 'ArrowUp', { metaKey: true, shiftKey: true });
    equal(editor.selection, { anchor: 19, caret: 0 }, 'Cmd+Shift+Up: selected to its start');
    editor.select(15);
    await press(editor, 'Backspace', { metaKey: true });
    equal(editor.value, 'one two\n\nfour', 'Cmd+Backspace: the line before the caret');
    await press(editor, 'Delete', { metaKey: true });
    equal(editor.value, 'one two\n\n', 'Cmd+Delete: the line after it');
    checkView(editor);
    editor.view.mac = false;
    editor.value = 'ab';
    editor.select(2);
    await press(editor, 'Backspace', { metaKey: true });
    equal(editor.value, 'a', 'not on a Mac: a Backspace');
});

test('the clipboard\'s events: copy and cut give the Markdown as their text (or the text as it reads), its HTML and its ' +
    'Markdown; paste reads the Markdown; in a table cell, read-only', async () => {
    const original = 'Some **bold** text\n\n| a | b |\n| --- | --- |\n| 1 | 2 |';
    const editor = makeEditor(original);
    let data = null;
    const clip = (type, text = null) => {
        data = new DataTransfer();
        if (text !== null) data.setData('text/plain', text);
        editor.view.input.dispatchEvent(new ClipboardEvent(type, { clipboardData: data, bubbles: true, cancelable: true }));
        return data.getData('text/plain');
    };
    editor.select(7, 11);
    // (the Markdown as the text that programs taking plain text paste, as MaxMark's and MarkPad's Copy gives it: their
    // user's "BUG: Copy and Paste Loses Formatting", 2026-12-18, "Default is copy as markdown")
    equal([clip('copy'), data.getData('text/html'), data.getData('text/markdown')], ['**bold**',
        '<p><strong>bold</strong></p>', '**bold**'], 'copy: the word in **bold** as its Markdown, taken with its syntax, ' +
        'as HTML, and as Markdown');
    editor.copyTextAsItReads = true;
    equal([clip('copy'), data.getData('text/html'), data.getData('text/markdown')], ['bold', '<p><strong>bold</strong></p>',
        '**bold**'], 'copyTextAsItReads: its text as it reads, its HTML and its Markdown as they were');
    equal([clip('cut'), data.getData('text/markdown'), editor.value.split('\n')[0]], ['bold', '**bold**', 'Some  text'], 'cut');
    // (a paste of it: its Markdown, which the copy event's data keeps, or, where the clipboard gives back its text
    // alone, the Markdown copied last that reads as that text)
    const paste = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
    editor.view.input.dispatchEvent(paste);
    equal(editor.value, original, 'pasted back: the Markdown');
    editor.undo();
    clip('paste', 'bold');
    equal(editor.value, original, 'its text alone: the Markdown copied last');
    editor.undo();
    clip('paste', 'bolder');
    equal(editor.value.split('\n')[0], 'Some bolder text', 'other text: the text');
    editor.undo();
    editor.undo();
    editor.select(18);
    clip('paste', '\r\n\r\n## Pasted\r\n\r\n- item');
    equal(editor.value.split('\n\n').slice(0, 3), ['Some **bold** text', '## Pasted', '- item'], 'pasted Markdown');
    checkView(editor);
    editor.undo();
    equal(editor.value, original, 'a paste undone in one step');
    editor.select(original.indexOf('| 1 |') + 3);
    clip('paste', 'x|y\nz');
    equal(editor.value.split('\n')[4], '| 1x\\|y z | 2 |', 'in a cell: a line break a space, a pipe text');
    editor.undo();
    // (a clipboard with no text -- a copied picture, a file: the selection is not typed over, and the host is told)
    let other = 0;
    editor.controller.addEventListener('pasteother', () => other++);
    editor.select(7, 11);
    const picture = new DataTransfer();
    picture.items.add(new File(['x'], 'picture.png', { type: 'image/png' }));
    const pasted = new ClipboardEvent('paste', { clipboardData: picture, bubbles: true, cancelable: true });
    editor.view.input.dispatchEvent(pasted);
    clip('paste');
    editor.view.clipboard = { readText: async () => '', writeText: async () => {} };
    await editor.view.paste(); // (Ctrl+Shift+V: the clipboard read, and no text on it)
    editor.view.clipboard = null;
    equal([editor.value, editor.selection, other], [original, { anchor: 7, caret: 11 }, 3], 'a paste with no text');
    editor.readOnly = true;
    editor.select(7, 11);
    equal(clip('copy'), 'bold', 'read-only: copy');
    clip('cut');
    clip('paste', 'nope');
    equal(editor.value, original, 'read-only: no cut, no paste');
    editor.readOnly = false;
    editor.copyMarkdown = true;
    editor.select(7, 11);
    equal([clip('copy'), data.types.includes('text/html')], ['**bold**', false], 'copyMarkdown: the Markdown as the text');
});

test('Copy and Cut from a page\'s menu: the Markdown as their text (or the text as it reads), its HTML and its Markdown; ' +
    'Paste the Markdown', async () => {
    const editor = makeEditor('Some **bold** text');
    let item = null, text = null;
    const blobOf = async (type) => item[type]?.text();
    editor.view.clipboard = {
        write: async ([written]) => {
            item = Object.fromEntries(await Promise.all(written.types.map(async (type) => [type, await written.getType(type)])));
            text = null;
        },
        writeText: async (written) => {
            item = null;
            text = written;
        },
        read: async () => [{ types: Object.keys(item), getType: async (type) => item[type] }],
        readText: async () => text ?? blobOf('text/plain'),
    };
    editor.select(5, 13);
    equal(await editor.view.copy(), true, 'copied');
    equal([await blobOf('text/plain'), await blobOf('text/html')], ['**bold**', '<p><strong>bold</strong></p>'],
        'its Markdown as its text, and its HTML');
    const own = ClipboardItem.supports?.('web text/markdown') ? '**bold**' : undefined;
    equal(await blobOf('web text/markdown'), own, 'its Markdown, where the browser keeps a page\'s own format');
    editor.select(18);
    await editor.view.paste();
    equal(editor.value, 'Some **bold** text**bold**', 'Paste: the Markdown');
    editor.undo();
    await editor.view.paste({ plain: true });
    equal(editor.value, 'Some **bold** text**bold**', 'Paste as Plain Text: the plain text, the Markdown');
    editor.undo();
    editor.copyTextAsItReads = true;
    editor.select(5, 13);
    await editor.view.copy();
    equal([await blobOf('text/plain'), await blobOf('text/html')], ['bold', '<p><strong>bold</strong></p>'],
        'copyTextAsItReads: its text as it reads, and its HTML');
    editor.select(18);
    await editor.view.paste({ plain: true });
    equal(editor.value, 'Some **bold** textbold', 'Paste as Plain Text: the text as it reads');
    editor.undo();
    editor.select(5, 13);
    equal([await editor.view.cut(), editor.value, await blobOf('text/plain')], [true, 'Some  text', 'bold'], 'Cut');
    editor.view.clipboard = null;
});

test('a paste of formatted text is Markdown in the document\'s marks; Paste as Plain Text and Ctrl+Shift+V its text',
    async () => {
    // (MaxPad's Paste of text copied from a web page, Word or a mail program, and its Paste as Plain Text)
    const editor = makeEditor('Some _em_ here.\n\n* item\n\nEnd');
    const paste = (text, html) => {
        const data = new DataTransfer();
        data.setData('text/plain', text);
        if (html) data.setData('text/html', html);
        const event = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
        editor.view.input.dispatchEvent(event);
    };
    const end = 'Some _em_ here.\n\n* item\n\n'.length;
    editor.select(end);
    paste('Title\nan item', '<h2>Title</h2><ul><li>an <i>item</i></li></ul>');
    equal(editor.value, 'Some _em_ here.\n\n* item\n\n## Title\n\n* an _item_End', 'the HTML, in the document\'s own marks');
    editor.undo();
    editor.select(end);
    paste('just words', '<p>just words</p>');
    equal(editor.value, 'Some _em_ here.\n\n* item\n\njust wordsEnd', 'HTML that says no more than its text: the text');
    editor.undo();
    // (Paste and Paste as Plain Text from a page's menu, and Ctrl+Shift+V: the clipboard read with read(), or with
    // readText() alone)
    const blob = (type, text) => new Blob([text], { type });
    editor.view.clipboard = {
        readText: async () => 'Title',
        read: async () => [{ types: ['text/plain', 'text/html'], getType: async (type) =>
            blob(type, type === 'text/html' ? '<h2>Title</h2>' : 'Title') }],
        writeText: async () => {},
    };
    editor.select(end);
    await editor.view.paste();
    equal(editor.value, 'Some _em_ here.\n\n* item\n\n## TitleEnd', 'Paste: the HTML');
    editor.undo();
    editor.select(end);
    await editor.view.paste({ plain: true });
    equal(editor.value, 'Some _em_ here.\n\n* item\n\nTitleEnd', 'Paste as Plain Text: the text');
    editor.undo();
    editor.select(end);
    await press(editor, 'V', { ctrlKey: true, shiftKey: true, code: 'KeyV' });
    await tick();
    equal(editor.value, 'Some _em_ here.\n\n* item\n\nTitleEnd', 'Ctrl+Shift+V: the text alone');
    editor.view.clipboard = null;
    checkView(editor);
});

test('rows from a spreadsheet pasted: a table, or a table\'s cells filled, before its HTML; Paste as Plain Text as text', async () => {
    const editor = makeEditor('Text.');
    const paste = (text, html) => {
        const data = new DataTransfer();
        data.setData('text/plain', text);
        if (html) data.setData('text/html', html);
        editor.view.input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    };
    editor.select(5);
    paste('a\tb\n1\t2\n');
    equal(editor.value, 'Text.\n\n| a | b |\n| --- | --- |\n| 1 | 2 |', 'outside a table: a table');
    editor.undo();
    equal(editor.value, 'Text.', 'one step');
    editor.value = '| a | b |\n| --- | --- |\n| 1 | 2 |';
    editor.select(editor.value.indexOf('1'));
    paste('x\ty\nz\tw', '<table><tr><td>x</td><td>y</td></tr><tr><td>z</td><td>w</td></tr></table>');
    equal(editor.value, '| a | b |\n| --- | --- |\n| x | y |\n| z | w |', 'in a table, rows with HTML too: its cells');
    editor.undo();
    editor.view.clipboard = { readText: async () => 'x\ty', writeText: async () => {} };
    editor.select(editor.value.indexOf('1'));
    await editor.view.paste({ plain: true });
    equal(editor.value, '| a | b |\n| --- | --- |\n| x\ty1 | 2 |', 'Paste as Plain Text: the text');
    editor.view.clipboard = null;
    checkView(editor);
});

test('typewriter scrolling holds the caret\'s line at the middle, the last one too; off, as before', async () => {
    // (MaxPad's View > Typewriter Scrolling, its user's answers of 2026-12-03)
    const source = Array.from({ length: 200 }, (_, i) => `paragraph ${i + 1}`).join('\n\n');
    const editor = makeEditor(source);
    const view = editor.view;
    const fromMiddle = () => {
        const box = view.scroller.getBoundingClientRect();
        const rect = view.getCaretRect(view.caret);
        return Math.round(rect.top + rect.height / 2 - box.top - view.scroller.clientHeight / 2);
    };
    const pageHeight = () => view.page.getBoundingClientRect().height;
    const off = pageHeight();
    editor.select(source.indexOf('paragraph 2'));
    await press(editor, 'ArrowDown');
    ok(fromMiddle() < -20, `off: a key leaves the line where it is, near the top (${fromMiddle()} from the middle)`);
    editor.typewriterScrolling = true;
    equal(Math.round(pageHeight() - off), Math.floor(view.scroller.clientHeight / 2), 'half the view of room below the end');
    editor.select(source.indexOf('paragraph 50'));
    ok(Math.abs(fromMiddle()) <= 2, `a jump: at the middle (${fromMiddle()})`);
    await press(editor, 'ArrowDown');
    ok(Math.abs(fromMiddle()) <= 2, `a key: at the middle (${fromMiddle()})`);
    await type(editor, 'x');
    ok(Math.abs(fromMiddle()) <= 2, `typing: at the middle (${fromMiddle()})`);
    editor.select(editor.value.length);
    ok(Math.abs(fromMiddle()) <= 2, `the last line, at the middle too (${fromMiddle()})`);
    editor.typewriterScrolling = false;
    equal(Math.round(pageHeight()), Math.round(off), 'off: no room below the end');
    editor.select(source.indexOf('paragraph 2'));
    await press(editor, 'ArrowDown');
    ok(fromMiddle() < -20, `off again: near the top (${fromMiddle()})`);
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const given = new MarkdownEditor(stage, { markdown: 'a', toolbar: false, typewriterScrolling: true });
    equal([given.typewriterScrolling, given.view.typewriterScrolling], [true, true], 'the option');
});

test('a picture clicked is chosen, with handles; a handle dragged writes its width, one step; a key lets it go', async () => {
    // (MaxPad's, its user's "A Picture's Own Size", part 3)
    const editor = makeEditor('Text.\n\n![A floppy](/TO-DO.images/pasted-2.png "Save")\n\nAfter.');
    const view = editor.view;
    const image = view.content.querySelector('.vtv-image');
    if (!image.complete) await new Promise((resolve) => image.addEventListener('load', resolve, { once: true }));
    await tick();
    const shown = view.content.querySelector('.vtv-image');
    const at = shown.getBoundingClientRect();
    const mouse = (target, type, x, y) => target.dispatchEvent(new MouseEvent(type,
        { clientX: x, clientY: y, button: 0, detail: 1, bubbles: true, cancelable: true }));
    mouse(shown, 'mousedown', at.left + at.width / 2, at.top + at.height / 2);
    mouse(shown, 'mouseup', at.left + at.width / 2, at.top + at.height / 2);
    equal([view.chosenPicture, view.frame.style.display], [{ paragraph: 1, after: 1 }, 'block'], 'chosen, its frame shown');
    const corner = view.frame.querySelector('[data-handle="se"]');
    mouse(corner, 'mousedown', at.right, at.bottom);
    mouse(window, 'mousemove', at.right + 50, at.bottom + 7);
    mouse(window, 'mouseup', at.right + 50, at.bottom + 7);
    await tick();
    const width = Math.round(at.width + 50);
    equal(editor.value, `Text.\n\n<img src="/TO-DO.images/pasted-2.png" alt="A floppy" title="Save" width="${width}">\n\nAfter.`);
    equal(view.chosenPicture, { paragraph: 1, after: 1 }, 'still chosen');
    equal(Math.round(view.content.querySelector('.vtv-image').getBoundingClientRect().width), width, 'drawn at it');
    editor.undo();
    equal(editor.value, 'Text.\n\n![A floppy](/TO-DO.images/pasted-2.png "Save")\n\nAfter.', 'one step');
    view.chosenPicture = { paragraph: 1, after: 1 };
    await press(editor, 'ArrowRight');
    equal([view.chosenPicture, view.frame.style.display], [null, ''], 'a key lets it go');
    checkView(editor);
});

test('commands by typing "/": a list narrowed as you type; Enter runs one where the "/" was; Escape leaves the text', async () => {
    // (MaxPad's, its 18134b1)
    const editor = makeEditor('Text.\n\n');
    const list = () => editor.suggestions.isOpen ? editor.suggestions.items.map((item) => item.label) : null;
    editor.select(editor.value.length);
    await type(editor, '/');
    equal(list()?.slice(0, 3), ['Heading 1', 'Heading 2', 'Heading 3'], 'a "/" at a line\'s start: the blocks first');
    await type(editor, 'h2');
    equal(list(), ['Heading 2'], 'narrowed');
    await press(editor, 'Enter');
    equal([editor.value, list()], ['Text.\n\n## ', null], 'the "/h2" taken out, a Heading 2 there');
    editor.undo();
    equal(editor.value, 'Text.\n\n/h2', 'one step of Undo');
    editor.value = 'Text.\n\n';
    editor.select(editor.value.length);
    await type(editor, '/bul');
    await press(editor, 'ArrowDown');
    await press(editor, 'ArrowUp');
    await press(editor, 'Tab');
    equal(editor.value, 'Text.\n\n- ', 'Tab takes the one marked');
    editor.value = 'See ';
    editor.select(4);
    await type(editor, '/');
    ok(list(), 'after a space');
    await press(editor, 'Escape');
    equal([editor.value, list()], ['See /', null], 'Escape: the "/" as typed');
    await type(editor, 'x');
    equal(list(), null, 'and it stays closed');
    editor.value = 'See ';
    editor.select(4);
    await type(editor, '/qqq');
    equal([editor.value, list()], ['See /qqq', null], 'typing past what matches: the text as typed');
    editor.value = 'and';
    editor.select(3);
    await type(editor, '/');
    equal(list(), null, 'after a letter: nothing');
    editor.value = '```\ncode\n```';
    editor.select(8);
    await type(editor, ' /');
    equal(list(), null, 'in code: nothing');
    editor.slashCommands = false;
    editor.value = '';
    await type(editor, '/');
    equal(list(), null, 'off');
    checkView(editor);
});

test('commands by typing "/": a page\'s own commands after the blocks, in place of the editor\'s others, with where ' +
    'each is; one of a block\'s name or not enabled left out; taken, the "/" out and the command run (MaxPad\'s ' +
    'CommandSuggestions, every command of its menus)', async () => {
    const editor = makeEditor('Text.\n\n');
    const ran = [];
    let findEnabled = true;
    editor.pageCommands = () => [
        { label: 'Save', detail: 'File · Ctrl+S', run: (given) =>
            ran.push(['save', given === editor, editor.value, document.activeElement === editor.view.input]) },
        { label: 'Find', detail: 'Search · Ctrl+F', also: 'search', enabled: () => findEnabled,
            run: () => ran.push(['find']) },
        { label: 'Paragraph', detail: 'Paragraph · Ctrl+0', run: () => ran.push(['paragraph']) },
        { label: 'Table...', detail: 'Insert', run: () => ran.push(['table']) },
        { label: 'Bold', detail: 'Format · Ctrl+B', run: () => ran.push(['bold']) },
    ];
    const list = () => editor.suggestions.isOpen ? editor.suggestions.items.map((item) => item.label) : null;
    const details = () => editor.suggestions.items.map((item) => item.detail ?? '');
    editor.select(editor.value.length);
    await type(editor, '/');
    const shown = list();
    equal(shown.slice(0, 7), ['Heading 1', 'Heading 2', 'Heading 3', 'Heading 4', 'Heading 5', 'Heading 6', 'Paragraph'],
        'the blocks first');
    equal(shown.slice(-3), ['Save', 'Find', 'Bold'], 'then the page\'s, in its order, but those of a block\'s name');
    ok(!shown.includes('Italic') && !shown.some((label) => label.startsWith('Callout')), 'not the editor\'s others');
    equal(shown.filter((label) => ['Paragraph', 'Table', 'Table...'].includes(label)), ['Paragraph', 'Table'],
        'a block once, as the editor has it');
    await type(editor, 'sea');
    equal([list(), details()], [['Find'], ['Search · Ctrl+F']], 'found by its other words; where it is and its key');
    await press(editor, 'Backspace');
    await press(editor, 'Backspace');
    await press(editor, 'Backspace');
    findEnabled = false;
    await type(editor, 'fi');
    equal(list(), null, 'one not enabled: not listed');
    editor.value = 'Text.\n\n';
    editor.select(editor.value.length);
    await type(editor, '/sav');
    await press(editor, 'Enter');
    equal([ran, list()], [[['save', true, 'Text.\n\n', true]], null],
        'Enter: the "/sav" taken out, the keyboard put back in the text, then the command run, given the editor');
    editor.pageCommands = null;
    await type(editor, '/ital');
    equal(list(), ['Italic'], 'none given: the editor\'s own');
    await press(editor, 'Escape');
});

test('a link to a heading of the document followed, the heading at the top of the view; \'linkfollowed\' with where ' +
    'the user was, for a page\'s Go Back; the place gone back to (MaxPad\'s LinkService: GoToHeading, Followed, Here, ' +
    'GoTo)', async () => {
    const markdown = '# Top\n\nSee [the plan](#plan), [[#Plan]] and a note[^1].\n\n' + 'Filler.\n\n'.repeat(40) +
        '## Plan\n\nStep.\n\n## Plan\n\nAgain.\n\n[^1]: The note.';
    const editor = makeEditor(markdown);
    const followed = [];
    editor.addEventListener('linkfollowed', (event) => followed.push(event.detail.from));
    const click = (target, more = {}) => editor.view.dispatchEvent(
        new CustomEvent('hyperlinkclick', { detail: { link: { target, title: null, ...more } } }));
    const first = editor.value.indexOf('## Plan') + 3, second = editor.value.indexOf('## Plan', first) + 3;
    editor.select(10, 14);
    const before = editor.place;
    equal(before, { anchor: 10, caret: 14, scrollTop: editor.view.scroller.scrollTop },
        'the place: the selection, the scroll');
    click('#plan');
    equal([editor.selection.caret, followed], [first, [before]], '"#plan": to its heading, and where it was told of');
    ok(editor.view.scroller.scrollTop > before.scrollTop, 'scrolled to it');
    click('#plan-1');
    equal([editor.selection.caret, followed.length], [second, 2], '"#plan-1": the second of that name');
    click('#nothing');
    equal([editor.selection.caret, followed.length], [second, 2], 'a heading the document has not: nothing');
    click('#fn:1');
    equal([editor.selection.caret, followed.length], [editor.value.indexOf('The note.'), 3],
        'a note\'s reference: to the note');
    click('#Plan', { wiki: { note: '', headings: ['Plan'], block: null }, headings: ['Plan'] });
    equal([editor.selection.caret, followed.length], [first, 4], 'an Obsidian link of the document');
    editor.addEventListener('linkclick', (event) => event.preventDefault(), { once: true });
    editor.select(0);
    click('#plan');
    equal([editor.selection.caret, followed.length], [0, 4], 'a page that follows it itself');
    editor.goToPlace(before);
    equal([editor.selection, editor.view.scroller.scrollTop], [{ anchor: 10, caret: 14 }, before.scrollTop], 'gone back to');
    equal([editor.goToHeading('plan-1'), editor.selection.caret, editor.goToHeading('#plan'), editor.selection.caret,
        editor.goToHeading('nothing'), followed.length], [true, second, true, first, false, 4],
    'goToHeading: a heading by its slug, for a page that follows another document\'s link here; no event');
});

test('the outline\'s section commands on the editor: by a heading\'s paragraph of the view, one step of Undo each; ' +
    'Select Section; none in a read-only document (MaxPad\'s outline panel)', () => {
    const markdown = '# A\n\n## B\n\nb.\n\n## C\n\nc.\n';
    const editor = makeEditor(markdown);
    const b = editor.positionAt(markdown.indexOf('## B')).paragraph;
    const c = editor.positionAt(markdown.indexOf('## C')).paragraph;
    equal([editor.demoteSection(b), editor.value], [true, '# A\n\n### B\n\nb.\n\n## C\n\nc.\n'], 'Demote');
    editor.undo();
    equal(editor.value, markdown, 'one step of Undo');
    equal([editor.moveSection(c, -1), editor.value], [true, '# A\n\n## C\n\nc.\n\n## B\n\nb.\n'], 'Move Up');
    editor.undo();
    equal([editor.promoteSection(0), editor.moveSection(b, -1), editor.value], [false, false, markdown],
        'what cannot be done');
    equal([editor.selectSection(b), editor.selection],
        [true, { anchor: markdown.indexOf('## B'), caret: markdown.indexOf('## C') }], 'Select Section: its lines');
    equal([editor.selectSection([b, c]), editor.selection],
        [true, { anchor: markdown.indexOf('## B'), caret: markdown.length }], 'several that follow one another');
    equal([editor.selectSection([0, c]), editor.sectionsMarkdown([b, c])], [true, '## B\n\nb.\n\n## C\n\nc.\n'],
        'a heading inside another\'s section, its section once; the Markdown of several');
    equal([editor.deleteSection(b), editor.value], [true, '# A\n\n## C\n\nc.\n'], 'Delete Section');
    editor.readOnly = true;
    equal(editor.deleteSection(0), false, 'not in a read-only document');
});

test('Generate Internal Link: a link to the heading of the caret\'s part, its text the selection\'s or the heading\'s, ' +
    'the second of a name "-1"; a heading of an outline; none before the first heading, for a heading of no letters, or ' +
    'in the raw view (MaxPad\'s LinkService.CopyLinkToCaret and CopyLinkToHeading)', () => {
    const markdown = 'Before.\n\n# Top\n\nIntro.\n\n## The **plan**\n\nStep one and [two].\n\n## The plan\n\nAgain.\n\n' +
        '## !!!\n\nNone.';
    const editor = makeEditor(markdown);
    const at = (text, length = 0) => {
        const offset = editor.value.indexOf(text);
        editor.select(offset, offset + length);
        return editor.internalLink();
    };
    equal([at('Intro.'), at('Step'), at('Again.')], ['[Top](#top)', '[The plan](#the-plan)', '[The plan](#the-plan-1)'],
        'the heading the caret\'s part is under, by its text as it reads; the second of a name "-1"');
    equal([at('The **plan**'), at('The **plan**', 3)], ['[The plan](#the-plan)', '[The](#the-plan)'],
        'on the heading itself: its text, or the part selected');
    equal(at('one and', 7), '[one and](#the-plan)', 'the selected text as the link\'s');
    equal(at('and [two]', 9), '[and \\[two\\]](#the-plan)', 'its brackets escaped');
    equal(at('Step', 30), '[The plan](#the-plan)', 'a selection over paragraphs: the heading\'s text');
    equal([at('Before.'), at('None.')], [null, null], 'none before the first heading, nor for one of no letters or digits');
    const second = editor.positionAt(editor.value.indexOf('## The plan')).paragraph;
    equal([editor.internalLink(second), editor.internalLink(0)], ['[The plan](#the-plan-1)', null],
        'a heading given by its paragraph, as an outline has it; not a paragraph that is none');
    editor.rawMode = true;
    equal(at('Intro.'), null, 'not in the raw view');
});

test('a link to another document previewed, where the page gives it (`readNote`): its beginning, its heading\'s ' +
    'part, an Obsidian link\'s note, heading and block (MaxPad\'s LinkService.TipOf and WikiPreview)', () => {
    const notes = {
        notes: new MarkdownState('---\ntitle: x\n---\n\n# Notes\n\nIntro.\n\n## Plan\n\nStep one.\n\n## Other\n\nElse. ^end'),
    };
    const noteOf = (name) => notes[name.split('/').pop().replace(/\.md$/i, '').toLowerCase()] ?? null;
    const here = new MarkdownState('# Here\n\nText.');
    equal([linkPreview(here, 'Notes.md', null, noteOf), linkPreview(here, 'docs/notes.md#plan', null, noteOf)],
        ['Notes\nIntro.\nPlan\nStep one.\nOther\nElse. ^end', 'Plan\nStep one.'],
        'a Markdown file: its beginning, no front matter; its heading\'s part');
    equal([linkPreview(here, '', { note: 'Notes', headings: ['Plan'], block: null }, noteOf),
        linkPreview(here, '', { note: 'Notes', headings: [], block: null }, noteOf),
        linkPreview(here, '', { note: 'Notes', headings: [], block: 'end' }, noteOf)],
    ['Plan\nStep one.', 'Notes\nIntro.\nPlan\nStep one.\nOther\nElse. ^end', 'Else. ^end'], 'an Obsidian link to a note');
    equal([linkPreview(here, 'Missing.md', null, noteOf), linkPreview(here, 'notes.md#nothing', null, noteOf),
        linkPreview(here, 'notes.md'), linkPreview(here, 'https://example.com/notes.md', null, noteOf)],
    [null, null, null, null], 'none for a note not given, a heading it has not, no page\'s notes, the web');
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const editor = new MarkdownEditor(stage, { markdown: '[see](notes.md#plan)', toolbar: false,
        readNote: (name) => (name.toLowerCase().startsWith('notes') ? '## Plan\n\nStep one.' : null) });
    equal(editor.view.linkTip({ target: 'notes.md#plan' }), 'Plan\nStep one.', 'the editor\'s tooltip, from `readNote`');
});

test('a link previewed: with Ctrl over it, a heading\'s part, in a tooltip of the view\'s own that fades away', async () => {
    // (MaxPad's LinkServiceTests.ALinksTip_IsItsPreview_WithCtrl, its a0d863f)
    const source = 'See [the plan](#the-plan) and [web](https://example.com).\n\n## The Plan!\n\nFirst **step**.\n\n' +
        '### Detail\n\nMore.\n\n## Next\n\nNot in it.\n\n## The Plan!\n\nSecond.';
    const state = new MarkdownState(source);
    equal(headingSlug('The Plan! (draft)_1'), 'the-plan-draft_1', 'GitHub\'s slug');
    equal(linkPreview(state, '#the-plan'), 'The Plan!\nFirst step.\nDetail\nMore.', 'down to the next heading of its level');
    equal(linkPreview(state, '#the-plan-1'), 'The Plan!\nSecond.', 'the second of a name "-1"');
    equal([linkPreview(state, 'https://example.com'), linkPreview(state, '#none')], [null, null], 'the web, none: nothing');
    equal(linkPreview(new MarkdownState('# T\n\n' + 'word '.repeat(200)), '#t').length <= 401, true, 'cut at a word');
    const editor = makeEditor(source);
    const link = editor.view.content.querySelector('.vtv-link');
    const hover = (ctrlKey) => link.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, ctrlKey,
        clientX: link.getBoundingClientRect().left + 2, clientY: link.getBoundingClientRect().top + 2 }));
    const tip = () => editor.view.host.querySelector('.vtv-link-tip');
    hover(false);
    equal(tip(), null, 'without Ctrl, none');
    hover(true);
    equal([tip()?.textContent, link.title], ['The Plan!\nFirst step.\nDetail\nMore.', ''], 'with Ctrl, the preview');
    ok(tip().getBoundingClientRect().width <= 350, 'no wider than 350 pixels');
    editor.view.scroller.dispatchEvent(new MouseEvent('mouseleave'));
    await new Promise((resolve) => setTimeout(resolve, 200));
    equal([tip(), link.title.length > 0], [null, true], 'gone when the pointer leaves, the link\'s own title back');
});

test('a footnote\'s number: Ctrl+click goes to its note\'s text', async () => {
    // (MaxPad's LinkServiceTests.AFootnotesReference_GoesToItsNote, its d18836f)
    const editor = makeEditor('Text[^n].\n\n[^n]: The note.');
    const badge = editor.view.content.querySelector('.vtv-note');
    equal([badge?.textContent, badge?.title], ['1', 'The note.'], 'its number, raised, saying its note');
    badge.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, ctrlKey: true,
        clientX: badge.getBoundingClientRect().left + 1, clientY: badge.getBoundingClientRect().top + 2 }));
    equal(editor.selection, { anchor: 'Text[^n].\n\n[^n]: '.length, caret: 'Text[^n].\n\n[^n]: '.length });
});

test('emoji by name: a word of the name starting so, case and accents aside; the most used first, then the name, ' +
    'then those that start so, in Unicode\'s order', async () => {
    // (MaxPad's EmojiSuggestionsTests, its 33cbce1)
    equal([rank('sparkles', 'sparkles'), rank('sparkles', 'Spar'), rank('sparkling heart', 'heart'), rank('dog', 'cat')],
        [0, 1, 2, -1], 'the name, its start, a later word, none');
    ok(matches('thumbs up: light skin tone', 'thumbs up') && matches('thumbs up', 'thumbsup'), 'what follows a word, '
        + 'and the name without its spaces');
    ok(matches('piñata', 'pinata') && !matches('cat face', 'at'), 'accents aside; not inside a word');
    forgetEmojiUses();
    const list = await loadEmoji();
    ok(list.length > 3900, 'Unicode\'s emoji, flags and skin tones among them');
    ok(list.some((entry) => entry.name === 'keycap: #'), 'the keycap #, whose line begins with "#"');
    const names = (typed) => suggestEmoji(list, typed).map((entry) => entry.emoji + ' ' + entry.name);
    equal(names('s'), [], 'one letter: none');
    equal(names('sparkles')[0], '✨ sparkles', 'the one of that name first');
    ok(names('spar').includes('✨ sparkles'), 'and among those whose names start so');
    equal(names('thumbs_up')[0], '\u{1F44D} thumbs up', 'an underscore a space');
    equal(suggestEmoji(list, 'face').length, 30, 'thirty at most');
    usedEmoji('\u{1F389}');
    equal(names('pa')[0], '\u{1F389} party popper', 'the one used first');
    forgetEmojiUses();
});

test('emoji by name after ":": a list from the second letter, the emoji itself taken, one step of Undo; Escape, past ' +
    'what matches, after a digit, in code, off: nothing', async () => {
    // (MaxPad's, its 33cbce1)
    forgetEmojiUses();
    await loadEmoji();
    const editor = makeEditor('Text.\n\n');
    const list = () => editor.suggestions.isOpen ? editor.suggestions.items.map((item) => item.label) : null;
    editor.select(editor.value.length);
    await type(editor, ':s');
    equal(list(), null, 'one letter: no list yet');
    await type(editor, 'parkles');
    equal(list()?.[0], '✨  sparkles', 'two letters or more: the emoji whose names have a word starting so');
    await press(editor, 'Enter');
    equal([editor.value, list()], ['Text.\n\n✨', null], 'the emoji itself in place of ":sparkles"');
    editor.undo();
    equal(editor.value, 'Text.\n\n:sparkles', 'one step of Undo');
    editor.value = 'A ';
    editor.select(2);
    await type(editor, ':thumbs_up');
    equal(list()?.[0], '\u{1F44D}  thumbs up', 'an underscore a space');
    await press(editor, 'Escape');
    equal([editor.value, list()], ['A :thumbs_up', null], 'Escape: the text as typed');
    editor.value = 'At 10';
    editor.select(5);
    await type(editor, ':30');
    equal(list(), null, 'after a digit: nothing');
    editor.value = 'See ';
    editor.select(4);
    await type(editor, ':qqqq');
    equal([editor.value, list()], ['See :qqqq', null], 'typing past what matches: the text as typed');
    editor.value = '```\ncode\n```';
    editor.select(8);
    await type(editor, ' :sp');
    equal(list(), null, 'in code: nothing');
    editor.value = 'Raw ';
    editor.rawMode = true;
    editor.select(4);
    await type(editor, ':sparkles');
    equal(list()?.[0], '✨  sparkles', 'in the raw view');
    await press(editor, 'Tab');
    equal([editor.value, list()], ['Raw ✨', null], 'taken there too');
    editor.rawMode = false;
    editor.emojiSuggestions = false;
    editor.value = '';
    await type(editor, ':sparkles');
    equal(list(), null, 'off');
    checkView(editor);
    forgetEmojiUses();
});

test('a flavor\'s commands: what GitHub\'s or CommonMark\'s has not is off, in the toolbar and the "/" list', async () => {
    // (MaxPad's a8d914b, "Markdown Flavor", part 2)
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const gfm = '---\nmarkdown: gfm\n---\n\nText';
    const editor = new MarkdownEditor(stage, { markdown: gfm, revealUnfocused: true,
        toolbar: ['highlight', 'underline', 'strike', 'strong', 'task', 'table'] });
    editor.focus();
    const off = () => [...editor.toolbar.querySelectorAll('button')].map((button) => button.disabled);
    editor.select(editor.value.length); // (in the text, not the front matter, where nothing is formatted)
    equal([editor.flavor, editor.hasMarks('highlight'), editor.hasMarks('strike')], ['gfm', false, true]);
    equal(off(), [true, true, false, false, false, false], 'GitHub\'s: highlight and underline off');
    editor.select(editor.value.length - 2, editor.value.length);
    editor.toggleInline('highlight');
    editor.toggleInline('sup');
    equal(editor.value, gfm, 'Highlight and Superscript do nothing');
    editor.toggleInline('strike');
    equal(editor.value, '---\nmarkdown: gfm\n---\n\nTe~~xt~~', 'Strikethrough as ever');
    const commonmark = '---\nmarkdown: commonmark\n---\n\nText';
    editor.value = commonmark;
    editor.select(editor.value.length);
    equal(editor.flavor, 'commonmark');
    equal(off(), [true, true, true, false, true, true], 'CommonMark\'s: strikethrough, the task list and the table too');
    editor.select(editor.value.length);
    editor.setBlockType('task');
    editor.insertTable();
    editor.toggleInline('strike');
    equal(editor.value, commonmark, 'they do nothing');
    editor.setBlockType('bullet');
    equal(editor.value, '---\nmarkdown: commonmark\n---\n\n- Text', 'a list as ever');
    editor.value = 'Text\n\n';
    editor.select(0);
    equal([editor.flavor, off()], ['maxmark', [false, false, false, false, false, false]], 'MaxPad\'s own: all of them');
    const list = () => editor.suggestions.isOpen ? editor.suggestions.items.map((item) => item.label) : [];
    editor.value = '---\nmarkdown: commonmark\n---\n\n';
    editor.select(editor.value.length);
    await type(editor, '/');
    const labels = list();
    ok(labels.includes('Heading 1') && labels.includes('Bullet List'), 'the "/" list has the blocks');
    equal(['Task List', 'Table', 'Strikethrough', 'Highlight', 'Underline', 'Subscript', 'Superscript']
        .filter((label) => labels.includes(label)), [], 'and leaves out what CommonMark has not');
    await press(editor, 'Escape');
    checkView(editor);
});

test('Shift+Enter at the end of a paragraph: the break waits for what is typed next (MaxPad\'s SoftBreakTests)', async () => {
    // (MaxPad's 5dbea0a, its user's "BUG: Press Shift+Enter at End of Para")
    const editor = makeEditor('Some **text**\n\nNext.');
    const view = editor.view;
    const shift = () => press(editor, 'Enter', { shiftKey: true });
    editor.select(13);
    await shift();
    equal([editor.value, view.getParagraphText(0), view.caret, editor.selection.caret],
        ['Some **text**\n\nNext.', 'Some **text**' + SOFT_BREAK, { paragraph: 0, index: 14 }, 13],
        'the source as it was; the view shows the break, the caret on the new line');
    checkView(editor);
    equal(editor.canUndo, true, 'Undo can take it back');
    await type(editor, 'x');
    equal(editor.value, 'Some **text**\\\nx\n\nNext.', 'typing writes it, after the bold');
    checkView(editor);
    await type(editor, 'yz');
    editor.undo();
    editor.undo();
    equal(editor.value, 'Some **text**\n\nNext.', 'the break and the first letter one step');
    await shift();
    await press(editor, 'Backspace');
    equal([editor.value, view.getParagraphText(0), editor.selection.caret], ['Some **text**\n\nNext.', 'Some **text**', 13],
        'Backspace takes it back');
    checkView(editor);
    await shift();
    editor.undo();
    equal([editor.value, editor.controller.waitingBreak], ['Some **text**\n\nNext.', null], 'and so does Undo');
    await shift();
    await shift();
    equal(view.getParagraphText(0), 'Some **text**' + SOFT_BREAK + SOFT_BREAK, 'two of them');
    await press(editor, 'ArrowUp');
    equal([editor.value, editor.controller.waitingBreak, view.getParagraphText(0)], ['Some **text**\n\nNext.', null,
        'Some **text**'], 'a move of the caret drops them');
    checkView(editor);
    editor.select(13);
    await shift();
    await shift();
    await type(editor, 'x');
    equal(editor.value, 'Some **text**\\\n\\\nx\n\nNext.', 'two written');
    editor.value = 'Some text\n\nNext.';
    editor.select(9);
    await shift();
    await press(editor, 'Enter');
    equal(editor.value, 'Some text\n\n\nNext.', 'Enter drops it, and makes its own paragraph');
    checkView(editor);
    editor.value = '> - an item\n\nNext.';
    editor.select(11);
    await shift();
    await type(editor, 'x');
    equal(editor.value, '> - an item\\\n>   x\n\nNext.', 'in the paragraph\'s quote and item');
    checkView(editor);
    editor.value = 'Some text';
    editor.select(5, 9);
    await shift();
    equal([editor.value, view.getParagraphText(0)], ['Some ', 'Some ' + SOFT_BREAK], 'a selection to the end: taken out, then it waits');
    editor.undo();
    editor.undo();
    equal(editor.value, 'Some text', 'Undo: the break, then the text');
    editor.select(2);
    await shift();
    equal(editor.value, 'So\\\nme text', 'inside the text: written at once, as ever');
    checkView(editor);
});

test('Ctrl+Insert and Shift+Insert left to the browser, which copies and pastes with them as with Ctrl+C and Ctrl+V ' +
    '(Windows\' own keys, MaxPad\'s too); a pen\'s selection, made by the mouse events the browser sends for a pen, ' +
    'gets the formatting bar as a mouse\'s does', async () => {
    const editor = makeEditor('One two three');
    const view = editor.view;
    editor.select(4, 7);
    const taken = (key, modifiers) => {
        const event = new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true, ...modifiers });
        view.input.dispatchEvent(event);
        return event.defaultPrevented;
    };
    equal([taken('Insert', { ctrlKey: true }), taken('Insert', { shiftKey: true })], [false, false], 'not taken');
    equal([editor.overwrite, editor.value, editor.selection], [false, 'One two three', { anchor: 4, caret: 7 }],
        'nothing done with them: not overwrite mode, as Insert alone');
    const copied = new DataTransfer();
    view.input.dispatchEvent(new ClipboardEvent('copy', { clipboardData: copied, bubbles: true, cancelable: true }));
    equal(copied.getData('text/plain'), 'two', 'the copy the browser makes of Ctrl+Insert, as of Ctrl+C');
    const pasted = new DataTransfer();
    pasted.setData('text/plain', 'six');
    view.input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: pasted, bubbles: true, cancelable: true }));
    equal(editor.value, 'One six three', 'and its paste of Shift+Insert, as of Ctrl+V');
    // (a pen: its pointer events, and the mouse events the browser sends after them, which the view selects with)
    const a = view.getCaretRect(editor.positionAt(0)), b = view.getCaretRect(editor.positionAt(3)), y = a.top + a.height / 2;
    const pen = (target, type, x, buttons) => target.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(
        type, { clientX: x, clientY: y, button: 0, buttons, detail: 1, pointerType: 'pen', pointerId: 2, isPrimary: true,
            bubbles: true, cancelable: true }));
    pen(view.scroller, 'pointerdown', a.left + 1, 1);
    pen(view.scroller, 'mousedown', a.left + 1, 1);
    pen(view.scroller, 'pointermove', b.left, 1);
    pen(window, 'mousemove', b.left, 1);
    pen(view.scroller, 'pointerup', b.left, 0);
    pen(window, 'mouseup', b.left, 0);
    await tick();
    equal([editor.selection.anchor, editor.selection.caret, !!editor.body.querySelector('.mde-selection-bar')], [0, 3, true],
        'a word drawn over with a pen: selected, and the bar');
});

test('a formatting bar beside a selection let go with the mouse: its formats run, it fades, a key puts it away', async () => {
    // (MaxPad's MainWindowTests.SelectionBar, its 8a5ed4c)
    const editor = makeEditor('First.\n\nSecond.\n\nThird.\n\nOne two three\n\nAfter.');
    const view = editor.view, at = editor.value.indexOf('One');
    const bar = () => editor.body.querySelector('.mde-selection-bar');
    const mouse = (target, type, x, y) => target.dispatchEvent(new MouseEvent(type,
        { clientX: x, clientY: y, button: 0, detail: 1, bubbles: true, cancelable: true }));
    let up = null;
    const drag = async (from, to) => {
        const a = view.getCaretRect(editor.positionAt(at + from)), b = view.getCaretRect(editor.positionAt(at + to));
        up = { x: b.left, y: b.top + b.height / 2 };
        mouse(view.scroller, 'mousedown', a.left + 1, a.top + a.height / 2);
        mouse(window, 'mousemove', up.x, up.y);
        mouse(window, 'mouseup', up.x, up.y);
        await tick();
    };
    await drag(4, 7);
    equal([editor.selection.anchor - at, editor.selection.caret - at, !!bar()], [4, 7, true], 'the word dragged over: the bar');
    equal([...bar().querySelectorAll('button')].map((button) => button.getAttribute('aria-label')),
        ['Bold', 'Italic', 'Link', 'Heading 2', 'Bullet list'], 'its buttons, as MaxPad\'s');
    const place = bar().getBoundingClientRect();
    // (within a pixel: where the screen's pixels are not whole ones of the page's -- a zoom of 108% -- the bar is drawn on
    // the nearest, and the two rounded apart; seen 2026-12-17)
    const off = [place.bottom - (up.y - 12), (place.left + place.right) / 2 - up.x];
    ok(off.every((by) => Math.abs(by) <= 1),
        `12 pixels above where it was let go, in the middle of it (off by ${off.map((by) => by.toFixed(2)).join(', ')})`);
    bar().querySelector('[data-command="strong"]').click();
    equal([editor.value.slice(at), !!bar(), editor.view.hasSelection], ['One **two** three\n\nAfter.', true, true],
        'Bold runs on the selection, which stays, and so does the bar');
    mouse(window, 'mousemove', place.right + 84, place.top);
    ok(Math.abs(editor.formatBar.opacity - (1 - 76 / 152)) < 0.01, 'fading as the pointer goes away');
    mouse(window, 'mousemove', place.right, place.top + 4);
    equal(editor.formatBar.opacity, 1, 'wholly there near it');
    mouse(window, 'mousemove', place.right + 200, place.top);
    equal(bar(), null, 'gone when the pointer is far');
    await drag(4, 7);
    await press(editor, 'Shift');
    equal(bar(), null, 'a key puts it away');
    await drag(4, 7);
    editor.select(at + 2);
    equal(bar(), null, 'and the selection gone');
    await drag(4, 7);
    editor.body.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true }));
    equal(bar(), null, 'and the wheel');
    await drag(4, 4);
    equal(bar(), null, 'a click, which selects nothing: none');
    const first = view.getCaretRect({ paragraph: 0, index: 0 }), end = view.getCaretRect({ paragraph: 0, index: 5 });
    mouse(view.scroller, 'mousedown', first.left + 1, first.top + first.height / 2);
    mouse(window, 'mousemove', end.left, end.top + end.height / 2);
    mouse(window, 'mouseup', end.left, end.top + end.height / 2);
    await tick();
    equal(Math.round(bar().getBoundingClientRect().top), Math.round(editor.body.getBoundingClientRect().top),
        'let go on the first line: held at the top of the editor');
    editor.selectionBar = false;
    await drag(4, 7);
    equal([editor.view.hasSelection, bar()], [true, null], 'off');
    editor.selectionBar = true;
    editor.readOnly = true;
    await drag(4, 7);
    equal(bar(), null, 'not in a read-only document');
    editor.readOnly = false;
    editor.rawMode = true;
    mouse(view.scroller, 'mousedown', 0, 0);
    mouse(window, 'mouseup', 0, 0);
    editor.select(0, 3);
    await tick();
    equal(bar(), null, 'nor in the raw view');
    editor.rawMode = false;
    checkView(editor);
});

test('symbols as you type: a space after -> makes it →; not at a line\'s start, in code or a word; Ctrl+Z takes it back', async () => {
    // (MaxPad's SymbolReplacements, its 1b42d42)
    equal([symbolOf('->'), symbolOf('Wait...'), symbolOf('word--'), symbolOf('(tm)'), symbolOf(':-)')],
        ['→', 'Wait…', 'word—', '™', '🙂']);
    equal([symbolOf('x->y'), symbolOf('|--|'), symbolOf('-->'), symbolOf('a(c)'), symbolOf('word')],
        [null, null, null, null, null], 'inside something else, or no sequence');
    const editor = makeEditor('Text.');
    editor.select(5);
    await type(editor, ' a -> b... ');
    equal(editor.value, 'Text. a → b… ');
    editor.undo();
    equal(editor.value, 'Text. a → b... ', 'Ctrl+Z right after takes it back');
    editor.value = '';
    await type(editor, '-> x');
    equal(editor.value, '-> x', 'at the start of a line: as typed');
    editor.value = 'See `a ';
    editor.select(7);
    await type(editor, '-> ');
    equal(editor.value, 'See `a -> ', 'in a code span, its closing backtick not typed yet');
    editor.value = '```\nx\n```';
    editor.select(5);
    await type(editor, ' -> ');
    equal(editor.value, '```\nx -> \n```', 'in code');
    editor.value = 'a';
    editor.select(1);
    editor.symbolReplacements = false;
    await type(editor, ' -> ');
    equal(editor.value, 'a -> ', 'off');
    checkView(editor);
});

test('Shift+Delete with a clipboard that refuses: the page is told, and nothing is taken out', async () => {
    const editor = makeEditor('one two');
    let told = 0;
    editor.addEventListener('clipboardunavailable', () => told++);
    editor.view.clipboard = { writeText: () => Promise.reject(new Error('Not allowed.')) };
    editor.select(0, 3);
    await press(editor, 'Delete', { shiftKey: true });
    await tick();
    equal([told, editor.value], [1, 'one two']);
});

test('the toolbar is one Tab stop, its arrows going from control to control; Alt+F10 and Escape', () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const toolbar = ['undo', 'redo', '|', 'block', 'strong', 'em', 'raw'];
    const editor = new MarkdownEditor(stage, { markdown: 'abc', toolbar });
    editor.select(1);
    const controls = [...editor.toolbar.querySelectorAll('button, select')];
    const stop = () => controls.map((control) => control.tabIndex).indexOf(0);
    const focused = () => controls.indexOf(document.activeElement);
    const key = (target, key, more = {}) => {
        const event = new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true, ...more });
        target.dispatchEvent(event);
        return event.defaultPrevented;
    };
    equal(stop(), 2, 'the Tab stop: the first control that can be used (nothing to undo or redo)');
    key(editor.view.input, 'F10', { altKey: true });
    equal(focused(), 2, 'Alt+F10 in the text');
    const moves = ['ArrowRight', 'End', 'ArrowRight', 'ArrowLeft', 'Home'].map((name) => {
        key(document.activeElement, name);
        return [focused(), stop()];
    });
    equal(moves, [[3, 3], [5, 5], [2, 2], [5, 5], [2, 2]], 'the arrows, End, Home, round the ends');
    key(document.activeElement, 'ArrowRight');
    key(document.activeElement, 'Escape');
    equal(document.activeElement === editor.view.input, true, 'Escape: back to the text');
    key(editor.view.input, 'F10', { altKey: true });
    equal(focused(), 3, 'Alt+F10 again: the control last in use');
    editor.focus();
    equal(key(editor.view.input, 'Tab'), true, 'Tab is the text\'s');
    key(editor.view.input, 'Escape');
    equal(key(editor.view.input, 'Tab'), false, 'Escape, then Tab: the browser\'s, out of the text');
    equal(key(editor.view.input, 'Tab'), true, 'and the text\'s again after');
    editor.destroy();
});

test('the frame and the toolbar are dark on a dark background however its color is written', () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    stage.style.setProperty('--page-dark', '#202124');
    const editor = new MarkdownEditor(stage, { markdown: 'abc' });
    const dark = (background) => {
        editor.theme = { background };
        return editor.root.style.getPropertyValue('--mde-bar') === '#25272b';
    };
    const colors = ['#111', '#1e1f22', 'black', 'rgb(20, 20, 30)', 'hsl(220 10% 12%)', 'oklch(0.2 0 0)',
        'var(--page-dark)', '#fff', 'white', 'rgb(250 250 250)', 'transparent', 'not a color'];
    equal(colors.map(dark), [true, true, true, true, true, true, true, false, false, false, false, false]);
    editor.theme = 'dark';
    equal(editor.root.style.getPropertyValue('--mde-bar'), '#25272b', 'the dark theme');
    stage.style.removeProperty('--page-dark');
    editor.destroy();
    const away = new MarkdownEditor(document.createElement('div'), { theme: 'dark' });
    equal(away.root.style.getPropertyValue('--mde-bar'), '#25272b', 'made out of the page');
});

test('a file dropped on the editor is not opened in place of the page; a page may take it', () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const editor = new MarkdownEditor(stage, { markdown: 'abc' });
    const drag = (target, type) => {
        const data = new DataTransfer();
        data.items.add(new File(['x'], 'x.png', { type: 'image/png' }));
        data.dropEffect = 'copy';
        const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data });
        target.dispatchEvent(event);
        return [event.defaultPrevented, data.dropEffect];
    };
    const text = editor.view.content, bar = editor.toolbar;
    equal(drag(text, 'dragover'), [true, 'none'], 'over the text');
    equal(drag(text, 'drop')[0], true, 'dropped on the text');
    equal(drag(bar, 'dragover'), [true, 'none'], 'over the toolbar');
    equal(drag(bar, 'drop')[0], true, 'dropped on the toolbar');
    // (a page that takes drops on the editor sets the drop effect in its own listener, which runs after the editor's;
    // a script's DataTransfer takes no effect but 'none', so what is checked here is that it runs after)
    let seen = null;
    const take = (event) => (seen = event.dataTransfer.dropEffect);
    stage.addEventListener('dragover', take);
    drag(text, 'dragover');
    stage.removeEventListener('dragover', take);
    equal(seen, 'none', 'the page\'s own listener, after the editor\'s');
    equal(editor.value, 'abc');
    editor.destroy();
});

// Random commands on documents of every kind: the view stays what the source says, and everything undoes to the
// document it began as and redoes to the one it ended as.
const DOCUMENTS = [
    '# Heading\n\nA paragraph with **bold** and *italic*.\n\n- one\n- two\n  - three\n\n> quote\n> more',
    '```js\nlet a = 1;\n\nlet b = 2;\n```\n\ntext after\n\n---\n\n1. a\n2. b',
    '| a | b |\n|---|---|\n| 1 | 2 |\n\nAfter the table, [a link](http://x.y) and `code`.',
    'plain\n\n\n\nblank lines\n\n- [ ] task\n- [x] done',
];

// (each command, with the share of the steps it takes up to: typing 30%, Enter 12%...)
const COMMANDS = [[0.3, 'type'], [0.42, 'Enter'], [0.5, 'Shift+Enter'], [0.62, 'Backspace'], [0.7, 'Delete'],
    [0.78, 'ArrowLeft'], [0.84, 'ArrowUp'], [0.9, 'ArrowDown'], [0.95, 'Tab'], [1, 'Ctrl+B']];

function random(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

test('random commands keep the view right, and undo and redo', async () => {
    const steps = Number(new URLSearchParams(location.search).get('steps') ?? 40);
    for (let d = 0; d < DOCUMENTS.length; d++) {
        for (let seed = 1; seed <= 3; seed++) {
            const next = random(seed * 7919 + d);
            const editor = makeEditor(DOCUMENTS[d]);
            editor.select(Math.floor(next() * DOCUMENTS[d].length));
            const done = [];
            for (let step = 0; step < steps; step++) {
                const r = next();
                const what = COMMANDS.find(([limit]) => r < limit)[1];
                done.push(what);
                try {
                    if (what === 'type') await type(editor, 'ab '[Math.floor(next() * 3)]);
                    else if (what === 'Shift+Enter') await press(editor, 'Enter', { shiftKey: true });
                    else if (what === 'Ctrl+B') await press(editor, 'b', { ctrlKey: true });
                    else await press(editor, what);
                    checkView(editor);
                } catch (error) {
                    const where = `document ${d}, seed ${seed}, after ${done.join(', ')}`;
                    throw new Error(`${where}: ${error.message}\n${JSON.stringify(editor.value)}`);
                }
            }
            const final = editor.value;
            while (editor.canUndo) editor.undo();
            equal(editor.value, DOCUMENTS[d], `document ${d}, seed ${seed}: undone to the start`);
            while (editor.canRedo) editor.redo();
            equal(editor.value, final, `document ${d}, seed ${seed}: redone to the end`);
            checkView(editor);
        }
    }
});

test('Obsidian\'s links: Ctrl+click goes to a heading or a block of this document, and tells the page of one to ' +
    'another note, its names beside its address (MaxPad\'s 13c3af3; the user\'s answer (a))', async () => {
    const source = 'See [[#Plan]], [[#^sum]], [[Notes#The Plan!|notes]] and [[Notes#Plan]].\n\n## Plan\n\nA summary. ^sum';
    const editor = makeEditor(source);
    const spans = () => [...editor.view.content.querySelectorAll('.vtv-link')];
    const ctrlClick = (text) => {
        const span = spans().find((each) => each.textContent === text);
        const box = span.getBoundingClientRect();
        span.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, ctrlKey: true,
            clientX: box.left + 2, clientY: box.top + 2 }));
    };
    ctrlClick('Plan');
    equal(editor.selection.caret, source.indexOf('## Plan') + 3, 'to its heading\'s text');
    ctrlClick('^sum');
    equal(editor.selection.caret, source.indexOf('A summary'), 'to its block');
    let told = null;
    editor.addEventListener('linkclick', (event) => (told = event.detail), { once: true });
    const opened = [], open = window.open;
    window.open = (...args) => opened.push(args);
    try {
        ctrlClick('notes');
    } finally {
        window.open = open;
    }
    equal([told, opened.length], [{ href: 'Notes.md#the-plan', title: null,
        wiki: { note: 'Notes', heading: 'The Plan!', block: null } }, 0], 'another note\'s: the page is told');
    const before = editor.view.content.querySelector('.vtv-before');
    equal([before?.textContent, before?.classList.contains('vtv-link')], [' > ', true], 'its " > ", in its link');
    const link = (text) => spans().find((each) => each.textContent === text)._run.link;
    equal([editor.view.linkTip(link('Plan')), editor.view.linkTip(link('^sum')), editor.view.linkTip(link('notes'))],
        ['Plan\nA summary. ^sum', 'A summary. ^sum', null], 'previewed: this document\'s, not another note\'s');
    editor.select(source.indexOf('Notes#Plan') + 2);
    equal(editor.controller.linkAtCaret().destination, '[[Notes#Plan]]', 'its address itself, as Ctrl+K shows it');
    checkView(editor);
});

test('the Table menu, part 3: a whole table selected typed over and taken away, a row selected, a column selected, ' +
    'copied, emptied and let go (MaxPad\'s SelectTable and ColumnSelection)', async () => {
    const table = 'Before.\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\nAfter.';
    const editor = makeEditor(table);
    const value = () => editor.value.replace(/\r\n?/g, '\n');
    const caretAt = (text) => editor.select(value().indexOf(text), value().indexOf(text));
    caretAt('1');
    ok(editor.selectTable(), 'Select Table');
    await type(editor, 'x');
    equal(value(), 'Before.\n\nx\n\nAfter.', 'typed over: the table replaced whole');
    checkView(editor);
    editor.undo();
    equal(value(), table, 'undone');
    caretAt('1');
    editor.selectTable();
    await press(editor, 'Backspace');
    equal(value(), 'Before.\n\n\nAfter.', 'Backspace: the table taken away, one empty paragraph where it was');
    editor.undo();
    caretAt('2');
    ok(editor.selectTableRow(), 'Select Table Row');
    await tick();
    const { anchor, caret } = editor.selection;
    equal(value().slice(Math.min(anchor, caret), Math.max(anchor, caret)), '1 | 2', 'from its first cell to its last');
    await type(editor, 'z');
    equal(value(), table, 'a row is not typed over: the table keeps its pipes');
    caretAt('b');
    ok(editor.selectTableColumn(), 'Select Table Column');
    const column = editor.view.selectedTableColumn;
    equal(column?.cells.length, 2, 'its cells, top to bottom');
    ok(editor.view.hasSelection && !editor.view.selection, 'a selection of its own');
    equal(editor.view._copied().text, 'b\n2', 'Copy: its cells, one to a line');
    await press(editor, 'Delete');
    equal(value(), 'Before.\n\n| a |  |\n| --- | --- |\n| 1 |  |\n\nAfter.', 'Delete: its cells emptied');
    ok(editor.view.selectedTableColumn, 'and still selected');
    checkView(editor);
    await press(editor, 'ArrowDown');
    equal(editor.view.selectedTableColumn, null, 'a key that moves the caret lets it go');
    editor.undo();
    equal(value(), table, 'the cells back, in one step');
});

test('Compare with saved version: the paragraphs marked as added and changed, the new words, what was there before ' +
    'before them, again as the document changes, and the places that differ in turn (MaxPad\'s Compare)', async () => {
    const saved = 'Same.\n\nThe quick brown fox.\n\nGone.\n\nEnd.';
    const editor = makeEditor('Same.\n\nThe quick red fox.\n\nNew one.\n\nEnd.');
    editor.compareWith(saved, 'the saved version');
    const marks = editor.view.diffMarks;
    equal([...marks.paragraphs.entries()], [[1, 'changed'], [2, 'added']], 'a paragraph changed, one added');
    equal(marks.words.map((w) => [w.start.paragraph, w.start.index, w.end.index]), [[1, 10, 13]], 'its new words');
    equal(marks.before.get(1).map((b) => [b.text, b.removed]), [['The quick brown fox.', [{ start: 10, length: 5 }]]],
        'the old paragraph before it, its words gone');
    equal(marks.before.get(2).map((b) => b.text), ['Gone.'], 'one removed, before the paragraph after it');
    equal(editor.comparison, { label: 'the saved version', changed: 1, added: 1, removed: 1, endings: false });
    editor.select(0, 0);
    ok(editor.nextDifference(1) && editor.view.caret.paragraph === 1, 'Next Difference');
    ok(editor.nextDifference(1) && editor.view.caret.paragraph === 2, 'and the next');
    ok(editor.nextDifference(1) && editor.view.caret.paragraph === 1, 'round the end');
    editor.value = saved;
    await tick();
    equal(editor.comparison, { label: 'the saved version', changed: 0, added: 0, removed: 0, endings: false },
        'marked again as it changes: the same');
    equal(editor.view.diffMarks.paragraphs.size, 0, 'nothing marked');
    editor.compareWith(null);
    equal([editor.comparison, editor.view.diffMarks], [null, null], 'turned off');
});

test('a finger: a long press selects the word under it, with a handle at either end and the formatting bar; a ' +
    'handle dragged moves its end; a finger that moves is a scroll, and a tap puts the caret (as phones\' text ' +
    'boxes do)', async () => {
    const editor = makeEditor('The quick brown fox jumps.\n\nSecond paragraph here.');
    const view = editor.view;
    const finger = (type, point, id = 7, target = window) => {
        const event = new PointerEvent(type, { pointerType: 'touch', isPrimary: true, pointerId: id, bubbles: true,
            cancelable: true, clientX: point.x, clientY: point.y });
        target.dispatchEvent(event);
        return event;
    };
    const at = (index, paragraph = 0) => {
        const rect = view.getCaretRect({ paragraph, index });
        return { x: rect.left + 1, y: rect.top + rect.height / 2 };
    };
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const handles = () => [...view.host.querySelectorAll('.vtv-touch-handle')].filter((h) => h.style.display === 'block');
    const bar = () => editor.root.querySelector('.mde-selection-bar');
    // (a finger drawn over the text: the page moves, nothing is selected)
    editor.select(0);
    finger('pointerdown', at(12), 6, document.elementFromPoint(at(12).x, at(12).y));
    finger('pointermove', { x: at(12).x, y: at(12).y + 30 }, 6);
    await wait(600);
    finger('pointerup', { x: at(12).x, y: at(12).y + 30 }, 6);
    equal([editor.selection, handles().length], [{ anchor: 0, caret: 0 }, 0], 'a finger that moves: no press');
    // (held still: the word selected, its handles, the bar)
    finger('pointerdown', at(12), 7, document.elementFromPoint(at(12).x, at(12).y));
    await wait(600);
    finger('pointerup', at(12));
    equal(editor.selection, { anchor: 10, caret: 15 }, 'a long press: the word under the finger');
    equal(handles().map((h) => h.dataset.end), ['start', 'end'], 'a handle at either end');
    const first = view.getCaretRect({ paragraph: 0, index: 10 });
    const start = handles()[0].getBoundingClientRect();
    ok(Math.abs(start.left + start.width / 2 - first.left) < 2 && Math.abs(start.top - (first.top + first.height)) < 2,
        'the start\'s handle under the start of the word');
    ok(bar(), 'the formatting bar');
    const box = bar().getBoundingClientRect();
    ok(box.bottom <= first.top + 1 || box.top >= first.top + first.height - 1, 'over or under the line, not on it');
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: at(12).x, clientY: at(12).y });
    view.scroller.dispatchEvent(menu);
    ok(menu.defaultPrevented, 'the browser\'s menu of a long press not shown');
    // (the end's handle dragged to the end of "jumps")
    const end = handles()[1], from = end.getBoundingClientRect();
    const grip = { x: from.left + from.width / 2, y: from.top + 18 };
    finger('pointerdown', grip, 8, end);
    ok(!bar(), 'the bar away while a handle is dragged');
    const by = view.getCaretRect({ paragraph: 0, index: 25 }).left - view.getCaretRect({ paragraph: 0, index: 15 }).left;
    finger('pointermove', { x: grip.x + by, y: grip.y }, 8);
    finger('pointerup', { x: grip.x + by, y: grip.y }, 8);
    await wait(30); // (the view tells of its selection when it has drawn it)
    equal(editor.selection, { anchor: 10, caret: 25 }, 'the end moved, the start where it was');
    ok(bar(), 'and the bar again');
    // (a tap: the caret, the handles gone)
    finger('pointerdown', at(4, 1), 9, document.elementFromPoint(at(4, 1).x, at(4, 1).y));
    finger('pointerup', at(4, 1), 9);
    view.scroller.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, detail: 1,
        clientX: at(4, 1).x, clientY: at(4, 1).y }));
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0, clientX: at(4, 1).x, clientY: at(4, 1).y }));
    await tick();
    equal([editor.selection.caret === editor.selection.anchor, handles().length], [true, 0], 'a tap: the caret, no handles');
});

test('savePicture: a picture pasted, dropped or given by the page (insertPictures) handed to the page, which keeps it and ' +
    'answers with its address, put in ' +
    'at the caret or where it was dropped, one step; refused without it, and a paste with text the text\'s (MaxPad\'s ' +
    'PastePicture and pictures dropped)', async () => {
    const editor = makeEditor('One two.\n\nThree.');
    const given = [];
    let answer = (picture) => `pictures/${picture.name}`;
    editor.savePicture = async (picture) => {
        given.push({ ...picture, bytes: [...picture.bytes] });
        return answer(picture);
    };
    const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
    const data = (...files) => {
        const transfer = new DataTransfer();
        for (const file of files) transfer.items.add(file);
        return transfer;
    };
    const png = (name) => new File([new Uint8Array([137, 80, 78, 71])], name, { type: 'image/png' });
    const paste = (transfer) => editor.view.input.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }));
    editor.select(4, 7);
    paste(data(png('image.png')));
    await settle();
    equal(given, [{ bytes: [137, 80, 78, 71], type: 'image/png', name: 'image.png', kind: 'paste' }], 'given to the page');
    equal(editor.value, 'One ![image](pictures/image.png).\n\nThree.', 'put in for the selection, its name the text');
    equal(editor.selection.caret, 'One ![image](pictures/image.png)'.length, 'the caret after it');
    editor.undo();
    equal(editor.value, 'One two.\n\nThree.', 'one step of Undo');
    const url = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42' +
        'mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    answer = () => ({ address: 'my shots/a.png', text: 'A [shot]', url });
    editor.select(0);
    paste(data(png('a.png'), png('b.png')));
    await settle();
    equal(editor.value.split('\n')[0], '![A \\[shot\\]](<my shots/a.png>)![A \\[shot\\]](<my shots/a.png>)One two.',
        'several, one after another; the text the page gives, its brackets escaped; an address with a space in <>');
    editor.select(editor.value.length); // (the caret away: the pictures drawn)
    await settle();
    const shown = [...editor.view.host.querySelectorAll('img')].map((image) => image.getAttribute('src'));
    ok(shown.includes(url), 'shown from the URL the page gave');
    editor.undo();
    const count = given.length;
    const textAndPicture = data(png('c.png'));
    textAndPicture.setData('text/plain', 'words');
    editor.select(0);
    paste(textAndPicture);
    await settle();
    equal([editor.value.slice(0, 5), given.length], ['words', count], 'a paste with text: the text');
    editor.undo();
    answer = () => null;
    paste(data(png('d.png')));
    await settle();
    equal(editor.value, 'One two.\n\nThree.', 'nothing where the page answers nothing');
    // a drop: where it was dropped; not a file that is no picture
    answer = (picture) => `pictures/${picture.name}`;
    const at = editor.view.getCaretRect({ paragraph: 1, index: 3 });
    const point = { clientX: at.left + 1, clientY: at.top + at.height / 2 };
    const drag = (type, transfer) => {
        const event = new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true, ...point });
        editor.view.host.dispatchEvent(event);
        return event;
    };
    // (the page round the editor, which may take files dropped: told of a drag only where the editor does not take it;
    // a browser lets no script but its own drag's set what a drop does, `dropEffect`)
    let page = 0;
    const stage = document.getElementById('stage');
    const toPage = () => page++;
    stage.addEventListener('dragover', toPage);
    ok(drag('dragover', data(png('e.png'))).defaultPrevented && page === 0, 'a picture dragged over: taken');
    const text = new File(['# x'], 'notes.md', { type: 'text/markdown' });
    drag('dragover', data(text));
    equal(page, 1, 'a file that is no picture: left to the page');
    drag('drop', data(png('e.png')));
    await settle();
    equal([editor.value, given.at(-1).kind], ['One two.\n\nThr![e](pictures/e.png)ee.', 'drop'], 'where it was dropped');
    editor.undo();
    // a page's own (Insert > Image From File...'s, say): as a paste is, its kind 'insert'
    editor.select(3);
    await editor.insertPictures([png('i.png')]);
    equal([editor.value.split('\n')[0], given.at(-1).kind], ['One![i](pictures/i.png) two.', 'insert'], 'insertPictures');
    editor.undo();
    // the raw view: its Markdown typed in
    editor.rawMode = true;
    editor.view.setCaret({ paragraph: 0, index: 3 });
    paste(data(png('f.png')));
    await settle();
    editor.rawMode = false;
    equal(editor.value, 'One![f](pictures/f.png) two.\n\nThree.', 'in the raw view');
    // read-only, and without the page's function: refused, as before
    editor.value = 'Plain.';
    editor.readOnly = true;
    drag('drop', data(png('g.png')));
    await settle();
    editor.readOnly = false;
    editor.savePicture = null;
    editor.select(0);
    paste(data(png('h.png')));
    drag('dragover', data(png('h.png')));
    stage.removeEventListener('dragover', toPage);
    equal(page, 2, 'no drop without it');
    await settle();
    equal([editor.value, editor.savePicture], ['Plain.', null], 'refused read-only, and without the page\'s function');
});

test('loadPicture: a picture\'s address given to the page, which answers with a URL to show it from, asked once; ' +
    'refreshPictures() asks again for those it gave nothing for (MaxPad shows a document\'s pictures from the disk)',
async () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42' +
        'mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const known = new Map([['pics/a.png', png]]), asked = [];
    const editor = new MarkdownEditor(stage, {
        markdown: '![a](pics/a.png) ![b](pics/b.png)\n\nText.', toolbar: false,
        loadPicture: async (address) => {
            asked.push(address);
            return known.get(address) ?? null;
        },
    });
    const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
    editor.select(editor.value.length); // (the caret away from the pictures: drawn)
    await settle();
    const drawn = () => [...editor.view.host.querySelectorAll('img')].map((image) => image.getAttribute('src'));
    const missing = () => [...editor.view.host.querySelectorAll('.vtv-image-missing')].map((box) => box.title);
    equal([...asked].sort(), ['pics/a.png', 'pics/b.png'], 'each address asked for');
    ok(drawn().includes(png), 'one the page answers for shown from its URL');
    equal(missing(), ['pics/b.png'], 'one it does not, loaded as ever');
    editor.select(0);
    editor.select(editor.value.length);
    await settle();
    equal(asked.length, 2, 'asked once: not again as they are drawn again');
    known.set('pics/b.png', png);
    editor.refreshPictures();
    await settle();
    equal([asked.length, asked.at(-1), missing().length], [3, 'pics/b.png', 0], 'refreshPictures: asked again, shown');
    editor.loadPicture = null;
    equal(editor.loadPicture, null);
    editor.destroy();
});

test('codeLanguages: a page\'s own languages for its blocks of code, given at the start or set, one of a built-in\'s ' +
    'name in its place, the selection and the history kept, one that is no language refused (MaxPad\'s languages ' +
    'folder)', async () => {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const toy = { name: 'Toy', aliases: ['toy'], rules: [{ token: 'keyword', words: ['return'] }] };
    const editor = new MarkdownEditor(stage, {
        markdown: '```toy\nreturn 1\n```\n\nText.\n\n```cs\nclass frob\n```', toolbar: false, codeLanguages: [toy],
    });
    editor.focus();
    const view = editor.view;
    const at = (text) => {
        for (let i = 0; i < view.paragraphCount; i++) if (view.getParagraphText(i) === text) return i;
        return -1;
    };
    const tokens = (text) => view.getParagraph(at(text)).runs.filter((run) => /^token-/.test(run.styleId ?? ''))
        .map((run) => [run.text, run.styleId]);
    equal(tokens('return 1'), [['return', 'token-keyword']], 'given at the start');
    equal(tokens('class frob'), [['class', 'token-keyword']], 'the built-in ones as ever');
    equal(editor.codeLanguages, [toy]);
    editor.select(editor.value.indexOf('Text'), editor.value.indexOf('Text') + 2);
    await type(editor, 'N');
    const selection = editor.selection, canUndo = editor.canUndo;
    const own = '{ "name": "c#", "aliases": ["cs"], "rules": [ { "token": "keyword", "words": ["frob"] }, ] }';
    editor.codeLanguages = [toy, own];
    equal(tokens('class frob'), [['frob', 'token-keyword']], 'set: one of a built-in\'s name in its place');
    equal([editor.selection, editor.canUndo, editor.value.includes('Nxt.')], [selection, canUndo, true],
        'the selection and the history as they were');
    let error = null;
    try {
        editor.codeLanguages = [{ aliases: ['x'] }];
    } catch (thrown) {
        error = thrown;
    }
    equal([error?.name, error?.message], ['TypeError', 'A language needs a name.'], 'one that is no language refused');
    equal(editor.codeLanguages.length, 2, 'and the languages as they were');
    editor.rawMode = true;
    editor.codeLanguages = [];
    editor.rawMode = false;
    equal([tokens('class frob'), tokens('return 1')], [[['class', 'token-keyword']], []], 'set in the raw view, taken up');
    editor.destroy();
});

// (the user's "BUG: Code Unreadable in the Dark Theme", 2026-12-18: eight kinds of token kept the light theme's colors,
// dark red, navy and black, on the dark theme's dark code; now Visual Studio's dark theme's, as MaxMark's and MarkPad's
// dark stylesheets have them, and MaxMark's StylesheetServiceTests check so, at 3:1)
test('highlighted code in the dark theme: every kind of token in a color that reads on the code, 3:1 at least, an ' +
    'operator in the code\'s own', async () => {
    const editor = makeEditor('```xml\n<a b="c">d</a>\n```');
    editor.theme = 'dark';
    await tick();
    const block = editor.view.content.querySelector('.vtv-box.mde-content-code-block');
    const luminance = (color) => {
        const [r, g, b] = color.match(/[\d.]+/g).slice(0, 3).map((value) => {
            const v = value / 255;
            return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a, b) => {
        const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
        return (light + 0.05) / (dark + 0.05);
    };
    const background = getComputedStyle(block).backgroundColor;
    const kinds = ['keyword', 'type', 'string', 'comment', 'number', 'function', 'constant', 'preprocessor', 'attribute',
        'tag', 'property', 'variable', 'operator'];
    const colors = {}, low = [];
    for (const kind of kinds) {
        const span = document.createElement('span');
        span.className = 'vtv-run mde-content-token-' + kind;
        block.append(span);
        colors[kind] = getComputedStyle(span).color;
        span.remove();
        const ratio = contrast(colors[kind], background);
        if (ratio < 3) low.push(`${kind} ${colors[kind]} (${ratio.toFixed(2)})`);
    }
    equal(low, [], `each 3:1 at least against the code's background, ${background}`);
    equal(colors.operator, getComputedStyle(block).color, "an operator in the code's own color");
    equal([colors.type, colors.tag, colors.attribute], ['rgb(78, 201, 176)', 'rgb(86, 156, 214)', 'rgb(156, 220, 254)'],
        "MaxMark's and MarkPad's");
    editor.destroy();
});

test('Bookmarks: places that move with the text as it is typed, undone and edited in the raw view, a ribbon left of ' +
    'the first line of each paragraph with one, saying their names, and none for a document loaded (MaxPad\'s)',
async () => {
    const editor = makeEditor('# Title\n\nFirst paragraph.\n\nSecond paragraph.');
    const bookmarks = editor.bookmarks, second = editor.value.indexOf('Second');
    const where = (name) => bookmarks.items.find((item) => item.name === name)?.offset;
    ok(bookmarks.add('second', second) && bookmarks.add('title', 2), 'made');
    equal(bookmarks.items.map((item) => item.name), ['title', 'second'], 'in the order of their places');
    equal(editor.view.paragraphMarks, [0, 2], 'their paragraphs marked');
    equal([editor.view.paragraphMarkLabel(2), editor.view.paragraphMarkLabel(1)], ['second', null], 'their names');
    const ribbons = () => [...editor.view.page.querySelectorAll('.vtv-paragraph-mark')]
        .filter((mark) => mark.style.display !== 'none');
    equal(ribbons().length, 2, 'a ribbon beside each');
    const text = editor.view.content.getBoundingClientRect(), ribbon = ribbons()[1].getBoundingClientRect();
    const line = editor.view.getCaretRect({ paragraph: 2, index: 0 });
    ok(ribbon.right <= text.left && ribbon.right > text.left - 4, 'just left of the text');
    ok(ribbon.top >= line.top - 1 && ribbon.bottom <= line.top + line.height + 1, 'level with its first line');
    editor.view.leftGutterContent = GutterContent.ParagraphNumbers;
    await tick();
    const numbers = editor.view.gutter.getBoundingClientRect(), beside = ribbons()[1].getBoundingClientRect();
    ok(beside.right <= editor.view.content.getBoundingClientRect().left && beside.left >= numbers.right - 7,
        'beside the paragraph numbers: between their column and the text');
    editor.view.leftGutterContent = GutterContent.None;
    editor.select(9, 9);
    await type(editor, 'Very ');
    equal([where('title'), where('second')], [2, second + 5], 'moved with what was typed before it');
    editor.undo();
    equal(where('second'), second, 'and back with Undo');
    editor.rawMode = true;
    await tick();
    equal([editor.view.paragraphMarks, ribbons().length], [[], 0], 'none in the raw view');
    const at = editor.positionAt(9);
    editor.view.typeOver(at, at, 'The ');
    editor.rawMode = false;
    await tick();
    equal([where('title'), where('second')], [2, second + 4], 'moved by the raw view\'s edit, taken back');
    equal(editor.view.paragraphMarks, [0, 2], 'marked again');
    ok(bookmarks.rename('second', 'later') && editor.view.paragraphMarkLabel(2) === 'later', 'renamed');
    bookmarks.remove('title');
    equal(editor.view.paragraphMarks, [2], 'one taken away');
    editor.value = 'Another document.';
    equal([bookmarks.items, editor.view.paragraphMarks, ribbons().length], [[], [], 0], 'a document loaded has none');
});
