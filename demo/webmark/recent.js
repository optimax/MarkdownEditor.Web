// WebMark's recent documents (MaxMark's File > Open Recent and Tools > Reopen last document at startup: its
// DocumentService's recent files, the shared RecentFiles, OptimaxTools' ReopenRecentFiles, MainWindow's StartDocuments
// and RememberDocuments; MarkPad's the same), apart from the page that shows them. A page knows a file again only by its
// handle (the File System Access API: Chrome and Edge), which the browser's own storage keeps (WebMark's database, as
// recovery.js opens it), so a browser that gives no handles has no recent documents. A place that cannot be read or
// written costs itself, never a document.

import { PLACES } from './recovery.js';

/** How many recent files are kept: MaxMark's, as they are at first (its shell settings' DefaultRecentFiles). */
export const RECENT_FILES = 15;

/** The recent files `list` (`[{ name, handle }]`, newest first) without the file of `handle` (MaxMark's `Remove`). */
export async function withoutRecent(list, handle, same) {
    const kept = [];
    for (const entry of list) if (!(await same(entry.handle, handle))) kept.push(entry);
    return kept;
}

/**
 * The recent files `list` with `entry` (`{ name, handle }`) put first, wherever it was, and the oldest that no longer
 * fit dropped, one at least kept (MaxMark's `RecentFiles.Add`). `same(a, b)`: whether two handles are of one file, as
 * the browser tells it (`files.sameFile`).
 */
export async function withRecent(list, entry, same, most = RECENT_FILES) {
    return [entry, ...await withoutRecent(list, entry.handle, same)].slice(0, Math.max(1, most));
}

/** What is said of recent files that are gone, by their names (MaxMark's `ReopenRecentFiles.MissingText`). */
export function missingText(names) {
    return names.length === 1 ? `${names[0]} no longer exists, and is taken off the list.`
        : `These files no longer exist, and are taken off the list:\n\n${names.join('\n')}`;
}

/** What the bar at the top of the page says of the last visit's documents that wait for the browser's leave. */
export function reopenText(names) {
    return names.length === 1 ? `Reopen ${names[0]}, the document of your last visit`
        : `Reopen the ${names.length} documents of your last visit`;
}

/**
 * WebMark's places, in its database (`openDatabase`): `'recent'`, the recent files, a list as `withRecent` gives it;
 * `'last'`, the documents open when the page was last left, `{ documents: [{ name, handle, place }], front }`, each
 * document's `place` the editor's (`{ anchor, caret, scrollTop }`) and `front` the index of the one in front. Each
 * read and written whole.
 */
export class PlacesStore {
    constructor(db) {
        this.db = db;
    }

    /** The place of `key` as it was written last, or `fallback` where there is none, or it cannot be read. */
    read(key, fallback = null) {
        return new Promise((resolve) => {
            try {
                const request = this.db.transaction(PLACES, 'readonly').objectStore(PLACES).get(key);
                request.onsuccess = () => resolve(request.result ?? fallback);
                request.onerror = () => resolve(fallback);
            } catch {
                resolve(fallback);
            }
        });
    }

    /** Writes the place of `key`, begun before this returns; the promise says whether it was written. */
    write(key, value) {
        return new Promise((resolve) => {
            try {
                const request = this.db.transaction(PLACES, 'readwrite').objectStore(PLACES).put(value, key);
                request.onsuccess = () => resolve(true);
                request.onerror = () => resolve(false);
            } catch {
                resolve(false); // (a handle the browser cannot keep, or a database let go)
            }
        });
    }
}
