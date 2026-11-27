export type OfflineOrder = { id: string; customerCode: string; customer: string; items: Array<{ productSku: string; product: string; quantity: number }>; createdAt: string; state: "queued" | "syncing" | "needs-review" };
const DB = "malar-ops-offline";
const STORE = "orders";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function listOfflineOrders(): Promise<OfflineOrder[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as OfflineOrder[]);
    request.onerror = () => reject(request.error);
  });
}
export async function saveOfflineOrder(order: OfflineOrder): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(order);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
export async function deleteOfflineOrder(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
