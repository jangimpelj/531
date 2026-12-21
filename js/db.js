// IndexedDB storage. Everything stays on this device.
// Stores: kv (settings, draft), sessions (finished workouts), bodyweight (one per date).

const DB_NAME = 'fivethreeone';
const DB_VERSION = 1;

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('sessions')) db.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
      if (!db.objectStoreNames.contains('bodyweight')) db.createObjectStore('bodyweight', { keyPath: 'date' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function run(storeNames, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    let result;
    Promise.resolve(fn(tx)).then((r) => { result = r; }, reject);
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export const kvGet = (key) => run(['kv'], 'readonly', (tx) => req(tx.objectStore('kv').get(key)));
export const kvSet = (key, value) => run(['kv'], 'readwrite', (tx) => { tx.objectStore('kv').put(value, key); });
export const kvDelete = (key) => run(['kv'], 'readwrite', (tx) => { tx.objectStore('kv').delete(key); });

export const getSessions = () => run(['sessions'], 'readonly', (tx) => req(tx.objectStore('sessions').getAll()));
export const putSession = (s) => run(['sessions'], 'readwrite', (tx) => req(tx.objectStore('sessions').put(s)));
export const deleteSession = (id) => run(['sessions'], 'readwrite', (tx) => { tx.objectStore('sessions').delete(id); });

export const getBodyweights = () => run(['bodyweight'], 'readonly', (tx) => req(tx.objectStore('bodyweight').getAll()));
export const putBodyweight = (entry) => run(['bodyweight'], 'readwrite', (tx) => { tx.objectStore('bodyweight').put(entry); });
export const deleteBodyweight = (date) => run(['bodyweight'], 'readwrite', (tx) => { tx.objectStore('bodyweight').delete(date); });

// Finishing a workout: saves the session, the optional bodyweight and the new
// settings in one transaction, so a crash can't leave them half-written.
export function finishSession(session, settings, bodyweight) {
  return run(['sessions', 'kv', 'bodyweight'], 'readwrite', (tx) => {
    tx.objectStore('sessions').put(session);
    tx.objectStore('kv').put(settings, 'settings');
    tx.objectStore('kv').delete('draft');
    if (bodyweight) tx.objectStore('bodyweight').put(bodyweight);
  });
}

export async function exportAll() {
  const [settings, sessions, bodyweight] = await Promise.all([kvGet('settings'), getSessions(), getBodyweights()]);
  return { app: '531', format: 1, exportedAt: new Date().toISOString(), settings, sessions, bodyweight };
}

// Replaces everything on this device with the contents of an export.
export function importAll(data) {
  if (!data || data.app !== '531' || !data.settings || !Array.isArray(data.sessions) || !Array.isArray(data.bodyweight)) {
    return Promise.reject(new Error('This file is not a 5/3/1 backup.'));
  }
  return run(['kv', 'sessions', 'bodyweight'], 'readwrite', (tx) => {
    tx.objectStore('kv').clear();
    tx.objectStore('sessions').clear();
    tx.objectStore('bodyweight').clear();
    tx.objectStore('kv').put(data.settings, 'settings');
    for (const s of data.sessions) tx.objectStore('sessions').put(s);
    for (const b of data.bodyweight) tx.objectStore('bodyweight').put(b);
  });
}

export function eraseAll() {
  return run(['kv', 'sessions', 'bodyweight'], 'readwrite', (tx) => {
    tx.objectStore('kv').clear();
    tx.objectStore('sessions').clear();
    tx.objectStore('bodyweight').clear();
  });
}
