// 폰 브라우저 안(IndexedDB)에 혜택 목록과 스크린샷을 저장한다. 서버에는 저장하지 않는다.
// localStorage 는 용량이 작아(보통 5MB) 이미지를 여러 장 담기 어려워서 IndexedDB 를 쓴다.

const DB_NAME = 'coupon-benefit-manager';
const STORE = 'items';
let dbPromise = null;
let memory = null; // IndexedDB 를 쓸 수 없는 환경(일부 사생활 보호 모드)용 임시 저장

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('no indexedDB'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function withStore(mode, fn) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const result = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(result?.result ?? result);
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB 를 쓸 수 없어 이 화면에서만 임시로 저장합니다.', err);
    memory ??= new Map();
    return null;
  }
}

export const isPersistent = async () => {
  try {
    await openDb();
    return true;
  } catch {
    return false;
  }
};

export async function getAll() {
  if (memory) return [...memory.values()];
  const r = await withStore('readonly', (s) => s.getAll());
  return memory ? [...memory.values()] : r ?? [];
}

export async function put(item) {
  if (memory) return memory.set(item.id, item);
  await withStore('readwrite', (s) => s.put(item));
  if (memory) memory.set(item.id, item);
}

export async function remove(id) {
  if (memory) return memory.delete(id);
  await withStore('readwrite', (s) => s.delete(id));
}
