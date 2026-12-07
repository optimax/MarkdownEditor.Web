// The minified copies that WebMark loads (tools\minify.bat, with esbuild: the user, 2026-12-06, "minify all js files
// that make sense to minify"): every module of src\ minified into dist\, by the same name, and every module of WebMark's
// beside it as .min.js, each made from its module as it is now; and WebMark's page loading them. The modules are found
// as the browser finds them: from src\index.js and WebMark's app.js, by their imports.
import { test, equal, ok } from './harness.js';

const src = new URL('../src/', import.meta.url).href;
const dist = new URL('../dist/', import.meta.url).href;
const webmark = new URL('../demo/webmark/', import.meta.url).href;

const textOf = async (url) => {
    const response = await fetch(url, { cache: 'no-store' });
    return response.ok ? response.text() : null;
};
const withLf = (text) => text.replace(/\r\n?/g, '\n');
// (an import, an export from, or a dynamic import, and what it names)
const reImport = /^(?:import|export)\b[^;]*?\bfrom\s*'([^']+)'|\bimport\('([^']+)'\)/gm;

async function sha256(text) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// The modules `entry` brings in, by their imports, exports from and dynamic imports, those in `within` alone, and
// theirs: their addresses, `entry`'s among them.
async function modulesFrom(entry, within) {
    const seen = new Set(), next = [entry];
    while (next.length) {
        const url = next.pop();
        if (seen.has(url) || !url.startsWith(within)) continue;
        seen.add(url);
        const text = (await textOf(url)) ?? '';
        for (const [, from, dynamic] of text.matchAll(reImport)) {
            next.push(new URL(from ?? dynamic, url).href);
        }
    }
    return [...seen].sort();
}

// The copy WebMark loads of a module: under src\, the same path under dist\; in WebMark's folder, .min.js beside it.
const copyOf = (url) => (url.startsWith(src) ? dist + url.slice(src.length) : url.replace(/\.js$/, '.min.js'));

test('each module\'s minified copy is made from the module as it is (else run tools\\minify.bat), emoji.js copied ' +
    'as it is', async () => {
    const modules = [...await modulesFrom(src + 'index.js', src), ...await modulesFrom(webmark + 'app.js', webmark)];
    ok(modules.includes(src + 'view/VirtualTextView.js') && modules.includes(src + 'emoji.js') &&
        modules.includes(webmark + 'menus.js'), 'the modules found by their imports, the one loaded when asked too');
    const stale = [];
    for (const url of modules) {
        const source = withLf(await textOf(url));
        const copy = await textOf(copyOf(url));
        const current = url === src + 'emoji.js' ? copy !== null && withLf(copy) === source
            : /LF line endings: ([0-9a-f]{64})\)/.exec(copy ?? '')?.[1] === await sha256(source);
        if (!current) stale.push(url.slice(new URL('../', import.meta.url).href.length));
    }
    equal(stale, [], 'none stale or missing');
});

test('WebMark loads the minified copies: dist\\ for src\\, and its own modules\' .min.js', async () => {
    const page = await textOf(new URL('../demo/webmark.html', import.meta.url));
    const imports = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(page)?.[1] ?? '{}').imports ?? {};
    equal(imports['../src/'], '../dist/', 'the editor\'s modules');
    for (const url of await modulesFrom(webmark + 'app.js', webmark)) {
        const name = url.slice(webmark.length);
        if (name === 'app.js') ok(page.includes(`<script type="module" src="webmark/app.min.js">`), 'its app.min.js');
        else equal(imports[`./webmark/${name}`], `./webmark/${name.replace(/\.js$/, '.min.js')}`, name);
    }
});
