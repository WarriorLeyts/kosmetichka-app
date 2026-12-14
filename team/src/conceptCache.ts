// One transaction for a catalog and the matching order metadata. Safari's
// localStorage quota is smaller than the full seller catalog.
export async function cache(
  mode: "get" | "save" | "clear",
  meta?: string,
  products?: string,
): Promise<[string?, string?]> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("concept-offline", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("seller");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error("Хранилище занято"));
  });
  try {
    return await new Promise<[string?, string?]>((resolve, reject) => {
      const tx = db.transaction(
        "seller",
        mode === "get" ? "readonly" : "readwrite",
      );
      const bucket = tx.objectStore("seller");
      const result: [string?, string?] = [];
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
      try {
        if (mode === "get") {
          const m = bucket.get("meta"),
            p = bucket.get("products");
          m.onsuccess = () => {
            result[0] = m.result;
          };
          p.onsuccess = () => {
            result[1] = p.result;
          };
        } else if (mode === "clear") bucket.clear();
        else {
          if (products !== undefined) bucket.put(products, "products");
          bucket.put(meta, "meta");
        }
      } catch (e) {
        tx.abort();
        reject(e);
      }
    });
  } finally {
    db.close();
  }
}
