import type { Ball, MatchState } from "./live";

type SavedScore = { match: MatchState; balls: Ball[] };

function openScoreCache() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("krikbuzz-scorecards", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("scorecards");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export async function readScore(): Promise<SavedScore | undefined> {
  const db = await openScoreCache();
  try {
    return await new Promise((resolve, reject) => {
      const request = db
        .transaction("scorecards")
        .objectStore("scorecards")
        .get("demo");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  } finally {
    db.close();
  }
}

export async function writeScore(value: SavedScore) {
  const db = await openScoreCache();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("scorecards", "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
      const store = transaction.objectStore("scorecards");
      const current = store.get("demo");
      current.onsuccess = () => {
        if (!current.result || current.result.match.seq <= value.match.seq)
          store.put(value, "demo");
      };
    });
  } finally {
    db.close();
  }
}
