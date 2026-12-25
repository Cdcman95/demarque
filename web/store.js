// Mémoire de l'appareil : swipes, réglages et articles trouvés en direct (IndexedDB).
const request = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let db;

export async function open() {
  const r = indexedDB.open('demarque', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('swipes', {keyPath: 'id'}); r.result.createObjectStore('kv'); };
  db = await request(r);
  // Première version de l'app : tout était dans localStorage.
  const old = globalThis.localStorage?.getItem('swipes');   // absent quand l'app est fermée
  if (old) {
    const store = db.transaction('swipes', 'readwrite').objectStore('swipes');
    for (const [id, s] of Object.entries(JSON.parse(old))) store.put({id, ...s});
    await new Promise((ok, no) => { store.transaction.oncomplete = ok; store.transaction.onerror = () => no(store.transaction.error); });
    const settings = localStorage.getItem('settings');
    if (settings) await set('settings', JSON.parse(settings));
    localStorage.removeItem('swipes');
    localStorage.removeItem('settings');
  }
}
const at = (name, mode = 'readonly') => db.transaction(name, mode).objectStore(name);
export const get = key => request(at('kv').get(key));
export const set = (key, value) => request(at('kv', 'readwrite').put(value, key));
export const swipes = () => request(at('swipes').getAll());
export const putSwipe = s => request(at('swipes', 'readwrite').put(s));
export const deleteSwipe = id => request(at('swipes', 'readwrite').delete(id));
