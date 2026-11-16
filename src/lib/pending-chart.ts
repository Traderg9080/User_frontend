/** Transfer a selected chart file between public landing and authenticated chat. */
const DB_NAME = "twai-pending-chart";
const STORE = "attachments";
const KEY = "next-chart";

function openChartDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("File transfer is not available in this browser."));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onerror = () => reject(new Error("Browser storage cannot save the selected image."));
    request.onsuccess = () => resolve(request.result);
  });
}

export async function savePendingChart(file: File): Promise<void> {
  const db = await openChartDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(file, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(new Error("Could not transfer the chart image."));
    });
  } finally { db.close(); }
}

export async function consumePendingChart(): Promise<File | null> {
  const db = await openChartDb();
  try {
    const result = await new Promise<File | null>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const get = tx.objectStore(STORE).get(KEY);
      get.onsuccess = () => {
        const file = get.result;
        if (file instanceof Blob) resolve(file instanceof File ? file : new File([file], "chart.png", { type: file.type }));
        else resolve(null);
        tx.objectStore(STORE).delete(KEY);
      };
      get.onerror = () => reject(new Error("Could not restore the selected chart."));
    });
    return result;
  } finally { db.close(); }
}
