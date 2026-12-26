// Saves things in the browser (IndexedDB), so work survives a page reload.
let opening;
const open = () => (opening ??= new Promise((resolve, reject) => {
  const req = indexedDB.open('ai101-lab', 1);
  req.onupgradeneeded = () => {
    for (const store of ['classes', 'samples', 'models']) req.result.createObjectStore(store, { keyPath: 'id' });
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
}));

async function run(store, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = work(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(new Error('This browser could not save your work. Its storage may be full.'));
  });
}

export const getAll = (store) => run(store, 'readonly', (s) => s.getAll());
export const put = (store, items) => run(store, 'readwrite', (s) => { items.forEach((i) => s.put(i)); });
export const remove = (store, ids) => run(store, 'readwrite', (s) => { ids.forEach((id) => s.delete(id)); });
