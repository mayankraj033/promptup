// IndexedDB storage for offline functionality
import type { OfflineQueueItem, CachedConversation } from './types';

// Keep the original database name so existing conversations and queue entries survive upgrades.
const DB_NAME = 'OpenFiestaOffline';
const DB_VERSION = 1;
const CONVERSATIONS_STORE = 'conversations';
const QUEUE_STORE = 'offlineQueue';

export class OfflineStorage {
  private db: IDBDatabase | null = null;

  private opening: Promise<void> | null = null;

  async init(): Promise<void> {
    if (this.db || typeof window === 'undefined' || !window.indexedDB) return;
    if (this.opening) return this.opening;

    this.opening = new Promise<void>((resolve, reject) => {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        this.db = db;
        db.onversionchange = db.onclose = () => {
          if (this.db === db) this.db = null;
          db.close();
        };
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Create conversations store
        if (!db.objectStoreNames.contains(CONVERSATIONS_STORE)) {
          const conversationsStore = db.createObjectStore(CONVERSATIONS_STORE, { keyPath: 'id' });
          conversationsStore.createIndex('lastModified', 'lastModified', { unique: false });
          conversationsStore.createIndex('syncStatus', 'syncStatus', { unique: false });
        }

        // Create offline queue store
        if (!db.objectStoreNames.contains(QUEUE_STORE)) {
          const queueStore = db.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
          queueStore.createIndex('timestamp', 'timestamp', { unique: false });
          queueStore.createIndex('status', 'status', { unique: false });
          queueStore.createIndex('type', 'type', { unique: false });
        }
      };
    }).finally(() => {
      this.opening = null;
    });
    return this.opening;
  }

  private async transact<T>(
    storeName: string,
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest<T>,
    unavailable?: () => T
  ): Promise<T> {
    await this.init();
    const db = this.db;
    if (!db) {
      if (unavailable) return unavailable();
      throw new Error('IndexedDB unavailable. Offline action was not saved.');
    }

    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const request = operation(tx.objectStore(storeName));
      // A successful request can still be rolled back before the transaction commits.
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? new Error('Offline transaction aborted'));
    });
  }

  async storeConversation(conversation: CachedConversation): Promise<void> {
    await this.transact(CONVERSATIONS_STORE, 'readwrite', store => store.put(conversation), () => conversation.id);
  }

  async getConversation(id: string): Promise<CachedConversation | null> {
    const item = await this.transact(CONVERSATIONS_STORE, 'readonly', store => store.get(id), () => null);
    return item ?? null;
  }

  async getAllConversations(): Promise<CachedConversation[]> {
    return this.transact(CONVERSATIONS_STORE, 'readonly', store => store.getAll(), () => []);
  }

  async deleteConversation(id: string): Promise<void> {
    await this.transact(CONVERSATIONS_STORE, 'readwrite', store => store.delete(id), () => undefined);
  }

  async addToQueue(action: OfflineQueueItem): Promise<void> {
    await this.transact(QUEUE_STORE, 'readwrite', store => store.add(action));
  }

  async getQueuedActions(): Promise<OfflineQueueItem[]> {
    return this.transact(QUEUE_STORE, 'readonly', store => store.index('timestamp').getAll(), () => []);
  }

  async updateQueueItem(action: OfflineQueueItem): Promise<void> {
    await this.transact(QUEUE_STORE, 'readwrite', store => store.put(action));
  }

  async removeFromQueue(actionId: string): Promise<void> {
    await this.transact(QUEUE_STORE, 'readwrite', store => store.delete(actionId));
  }

  async clearQueue(): Promise<void> {
    await this.transact(QUEUE_STORE, 'readwrite', store => store.clear(), () => undefined);
  }

  async getStorageUsage(): Promise<{ used: number; quota: number }> {
    try {
      const estimate = typeof navigator !== 'undefined' && await navigator.storage?.estimate?.();
      if (estimate) return { used: estimate.usage ?? 0, quota: estimate.quota ?? 0 };
    } catch {
      // Some browsers expose the API but restrict estimates in private contexts.
    }
    return { used: 0, quota: 0 };
  }
}

export const offlineStorage = new OfflineStorage();
