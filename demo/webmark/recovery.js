// WebMark's copies of unsaved changes, for recovery (MaxMark's RecoveryService and its RecoveryStore; MarkPad's
// MarkPad.Recovery and MarkPad.RecoveryStore), apart from the page that shows them: kept in the browser's own storage
// (IndexedDB), never in the files. Each page is a session of its own, which holds a lock (the Web Locks API) while it is
// open: the copies of a session whose lock nobody holds are those of a page that did not close properly, which the next
// page offers. A page that closes properly says so in a list of sessions ended (`localStorage`, written at once, where
// the browser need not finish what is begun in the database as a page goes), and the next page takes their copies away.
// A store that cannot be opened or written costs the recovery, never the document. The database holds WebMark's places
// too (recent.js: the recent files, and the documents open when the page was last left).

const DATABASE = 'webmark';
const VERSION = 2; // (2: the places)
const COPIES = 'recovery';
/** The store of WebMark's places, in its database: recent.js's. */
export const PLACES = 'places';
const LOCK = 'webmark-session-';
const ENDED = 'webmark-recovery-ended';

const done = (request) => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
});

/** Opens WebMark's database (`name` another, for a test): null where the browser has none, or refuses it. */
export function openDatabase(name = DATABASE) {
    return new Promise((resolve) => {
        let request;
        try {
            request = indexedDB.open(name, VERSION);
        } catch {
            resolve(null);
            return;
        }
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(COPIES)) db.createObjectStore(COPIES, { keyPath: 'id' });
            if (!db.objectStoreNames.contains(PLACES)) db.createObjectStore(PLACES);
        };
        request.onsuccess = () => {
            // (a page of a later version opening it: this one lets it go, its copies and places lost, not the other's)
            request.result.onversionchange = () => request.result.close();
            resolve(request.result);
        };
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
    });
}

/**
 * The copies of one page's documents (`session`), in a database `openDatabase` gave, the sessions ended in `storage`
 * (`localStorage`, or a test's). A copy is what the page gives `write` (`{ id, name, text, ... }`, the document's own
 * fields: its file's handle where it has one), with the session and the time it was written put in (`savedAt`,
 * milliseconds).
 */
export class RecoveryStore {
    constructor(db, session = crypto.randomUUID(), storage = localStorage) {
        this.db = db;
        this.session = session;
        this.storage = storage;
        this.written = new Set(); // (the ids this session has copies of)
        this._release = null;
    }

    _ended() {
        try {
            const list = JSON.parse(this.storage.getItem(ENDED) ?? '[]');
            return Array.isArray(list) ? list : [];
        } catch {
            return [];
        }
    }

    /** Holds this session's lock while the page is open: true once it is held, false where there are no locks. */
    hold() {
        if (!navigator.locks) return Promise.resolve(false);
        return new Promise((resolve) => {
            navigator.locks.request(LOCK + this.session, () => {
                resolve(true);
                return new Promise((release) => (this._release = release));
            }).catch(() => resolve(false));
        });
    }

    /** Lets this session's lock go (for a test: a page's is let go when the page closes). */
    release() {
        this._release?.();
        this._release = null;
    }

    _copies(mode) {
        return this.db.transaction(COPIES, mode).objectStore(COPIES);
    }

    /**
     * Writes a document's copy, in place of the one before. The writing is begun before this returns (so that a page
     * being hidden or closed has it under way); the promise says whether it was written. A handle that cannot be kept is
     * left out of the copy.
     */
    write(copy) {
        const record = { ...copy, session: this.session, savedAt: Date.now() };
        this.written.add(copy.id);
        let request;
        try {
            request = this._copies('readwrite').put(record);
        } catch (error) {
            if (error?.name !== 'DataCloneError' || !record.handle) return Promise.resolve(false);
            request = this._copies('readwrite').put({ ...record, handle: null });
        }
        return done(request).then(() => true, () => false);
    }

    /** Deletes a document's copy (its changes saved, or let go); begun before this returns, as `write`. */
    delete(id) {
        this.written.delete(id);
        try {
            return done(this._copies('readwrite').delete(id)).then(() => true, () => false);
        } catch {
            return Promise.resolve(false);
        }
    }

    /**
     * The page closes properly, every document's changes saved or let go: this session's copies go, begun at once, and
     * the session is written down as ended, so that the next page takes them away if they were not.
     */
    endSession() {
        const ids = [...this.written];
        this.written.clear();
        if (!ids.length) return Promise.resolve(true);
        try {
            this.storage.setItem(ENDED, JSON.stringify([...new Set([...this._ended(), this.session])]));
        } catch {
            // (no storage: the copies are taken away as they are, or offered)
        }
        try {
            const store = this._copies('readwrite');
            for (const id of ids) store.delete(id);
            return new Promise((resolve) => {
                store.transaction.oncomplete = () => resolve(true);
                store.transaction.onerror = () => resolve(false);
            });
        } catch {
            return Promise.resolve(false);
        }
    }

    /**
     * The copies a page that did not close properly left behind: those of a session whose lock nobody holds, the oldest
     * first; those of a session that ended properly are taken away. None where they cannot be read.
     */
    async interrupted() {
        try {
            const all = await done(this._copies('readonly').getAll());
            const held = new Set(((await navigator.locks?.query())?.held ?? []).map((lock) => lock.name));
            const ended = new Set(this._ended());
            for (const copy of all) if (ended.has(copy.session)) this.delete(copy.id);
            // (an ended session is forgotten once none of its copies is left)
            const left = [...ended].filter((session) => all.some((copy) => copy.session === session));
            if (left.length < ended.size) this.storage.setItem(ENDED, JSON.stringify(left));
            return all.filter((copy) => copy.session !== this.session && !held.has(LOCK + copy.session) &&
                !ended.has(copy.session)).sort((a, b) => a.savedAt - b.savedAt);
        } catch {
            return [];
        }
    }
}
