// Local-first IndexedDB storage for Player Profiles + Workout Sessions.
const DB = 'hoopcoach', VER = 2;

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('sessions')) db.createObjectStore('sessions', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('profiles')) db.createObjectStore('profiles', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
}

export const saveSession = (s) => tx('sessions', 'readwrite', (st) => st.put(s));
export const getSession = (id) => tx('sessions', 'readonly', (st) => st.get(id));
export const deleteSession = (id) => tx('sessions', 'readwrite', (st) => st.delete(id));
export async function listSessions(profileId = null) {
  const all = (await tx('sessions', 'readonly', (st) => st.getAll())) || [];
  const filtered = profileId ? all.filter((s) => s.profileId === profileId) : all;
  return filtered.sort((a, b) => b.id - a.id);
}

export const saveProfile = (p) => tx('profiles', 'readwrite', (st) => st.put(p));
export const deleteProfile = (id) => tx('profiles', 'readwrite', (st) => st.delete(id));
export async function listProfiles() {
  const all = (await tx('profiles', 'readonly', (st) => st.getAll())) || [];
  return all.sort((a, b) => a.createdAt - b.createdAt);
}
