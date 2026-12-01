import type { SongTrackMeta } from './songLogic';

const DB_NAME = 'iconic_ai_songs_db';
const DB_VERSION = 1;
const STORE_NAME = 'songs';

export interface StoredSongRecord {
  id: string;
  title: string;
  artist: string;
  isPresetSlot: boolean;
  blob: Blob;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  addedAt: string;
}

function openSongsDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadAllStoredSongs(): Promise<StoredSongRecord[]> {
  const db = await openSongsDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? (req.result as StoredSongRecord[]) : [];
        resolve(
          items.filter(
            (item) =>
              Boolean(item) &&
              typeof item.id === 'string' &&
              typeof item.title === 'string' &&
              item.blob instanceof Blob,
          ),
        );
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function saveStoredSong(
  meta: SongTrackMeta,
  blob: Blob,
  fileName: string,
): Promise<boolean> {
  const db = await openSongsDb();
  if (!db) return false;

  const record: StoredSongRecord = {
    id: meta.id,
    title: meta.title,
    artist: meta.artist,
    isPresetSlot: meta.isPresetSlot,
    blob,
    fileName,
    mimeType: blob.type || 'audio/mpeg',
    sizeBytes: blob.size,
    addedAt: meta.addedAt || new Date().toISOString(),
  };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function deleteStoredSong(id: string): Promise<boolean> {
  const db = await openSongsDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve(false);
    }
  });
}
