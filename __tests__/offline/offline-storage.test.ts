import './indexeddb-fixture';
import { IDBFactory } from 'fake-indexeddb';
import { OfflineStorage } from '@/lib/offline/storage';
import type { CachedConversation, OfflineQueueItem } from '@/lib/offline/types';

const conversation: CachedConversation = {
  id: 'chat',
  thread: { id: 'chat', title: 'Ideas', messages: [], createdAt: 1 },
  lastModified: 2,
  syncStatus: 'synced',
};

const action: OfflineQueueItem = {
  id: 'job', type: 'UPDATE_TITLE', timestamp: 5, userId: 'me', threadId: 'chat',
  payload: { chatId: 'chat', title: 'Revised' }, status: 'pending', retryCount: 0, maxRetries: 3,
};

describe('OfflineStorage', () => {
  let storage: OfflineStorage;

  beforeEach(() => {
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: new IDBFactory() });
    Object.defineProperty(navigator, 'storage', { configurable: true, value: undefined });
    storage = new OfflineStorage();
  });

  afterEach(() => jest.restoreAllMocks());

  it('shares a single open request while the first writes are waiting', async () => {
    const open = jest.spyOn(indexedDB, 'open');
    await Promise.all([storage.init(), storage.addToQueue(action), storage.storeConversation(conversation)]);
    await storage.init();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('OpenFiestaOffline', 1);
  });

  it('creates both stores on upgrade and persists data across connections', async () => {
    await storage.addToQueue(action);
    await storage.storeConversation(conversation);
    const other = new OfflineStorage();
    await expect(other.getConversation('chat')).resolves.toEqual(conversation);
    await expect(other.getQueuedActions()).resolves.toEqual([action]);
  });

  it('retries initialization after an open error', async () => {
    jest.spyOn(indexedDB, 'open').mockImplementationOnce(() => { throw new Error('open failed'); });
    await expect(storage.init()).rejects.toThrow('open failed');
    await expect(storage.getQueuedActions()).resolves.toEqual([]);
  });

  it('does not acknowledge a queue entry when storage is unavailable', async () => {
    Object.defineProperty(window, 'indexedDB', { value: undefined });
    await expect(storage.getQueuedActions()).resolves.toEqual([]);
    await expect(storage.getAllConversations()).resolves.toEqual([]);
    await expect(storage.addToQueue(action)).rejects.toThrow('not saved');
  });

  it('rejects an aborted transaction even after the write request succeeds', async () => {
    const add = IDBObjectStore.prototype.add;
    jest.spyOn(IDBObjectStore.prototype, 'add').mockImplementationOnce(function (this: IDBObjectStore, item) {
      const request = add.call(this, item);
      request.onsuccess = () => this.transaction.abort();
      return request;
    });
    await expect(storage.addToQueue(action)).rejects.toThrow('aborted');
    await expect(storage.getQueuedActions()).resolves.toEqual([]);
  });

  it('stores a snapshot of the conversation', async () => {
    const input = { ...conversation };
    await storage.storeConversation(input);
    input.lastModified++;
    await expect(storage.getConversation('chat')).resolves.toEqual(conversation);
  });

  it('replaces an existing conversation by id', async () => {
    await storage.storeConversation(conversation);
    const changed = { ...conversation, lastModified: 23 };
    await storage.storeConversation(changed);
    await expect(storage.getConversation('chat')).resolves.toEqual(changed);
  });

  it('returns null for a missing conversation', async () => {
    await expect(storage.getConversation('missing')).resolves.toBeNull();
  });

  it('lists all conversations', async () => {
    const second = { ...conversation, id: 'other', thread: { ...conversation.thread, id: 'other' } };
    await storage.storeConversation(conversation);
    await storage.storeConversation(second);
    await expect(storage.getAllConversations()).resolves.toEqual([conversation, second]);
  });

  it('deletes a cached conversation', async () => {
    await storage.storeConversation(conversation);
    await storage.deleteConversation('chat');
    await expect(storage.getConversation('chat')).resolves.toBeNull();
  });

  it('reports a duplicate queue id without overwriting the existing action', async () => {
    await storage.addToQueue(action);
    await expect(storage.addToQueue({ ...action, timestamp: 10 })).rejects.toMatchObject({ name: 'ConstraintError' });
    await expect(storage.getQueuedActions()).resolves.toEqual([action]);
  });

  it('reads the queue in timestamp order instead of key order', async () => {
    const earlier = { ...action, id: 'z', timestamp: 1 };
    await storage.addToQueue(action);
    await storage.addToQueue(earlier);
    await expect(storage.getQueuedActions()).resolves.toEqual([earlier, action]);
  });

  it('persists retry updates', async () => {
    await storage.addToQueue(action);
    const retried = { ...action, retryCount: 1 };
    await storage.updateQueueItem(retried);
    await expect(storage.getQueuedActions()).resolves.toEqual([retried]);
  });

  it('removes only the requested action', async () => {
    await storage.addToQueue(action);
    await storage.addToQueue({ ...action, id: 'another' });
    await storage.removeFromQueue('another');
    await expect(storage.getQueuedActions()).resolves.toEqual([action]);
  });

  it('clears the queue without clearing chats', async () => {
    await storage.storeConversation(conversation);
    await storage.addToQueue(action);
    await storage.clearQueue();
    await expect(storage.getQueuedActions()).resolves.toEqual([]);
    await expect(storage.getConversation('chat')).resolves.toEqual(conversation);
  });

  it('reads storage usage when supported', async () => {
    Object.defineProperty(navigator, 'storage', { value: { estimate: async () => ({ usage: 9, quota: 20 }) } });
    await expect(storage.getStorageUsage()).resolves.toEqual({ used: 9, quota: 20 });
  });

  it('handles an unavailable estimate', async () => {
    await expect(storage.getStorageUsage()).resolves.toEqual({ used: 0, quota: 0 });
  });

  it('handles a rejected estimate', async () => {
    Object.defineProperty(navigator, 'storage', { value: { estimate: async () => { throw new Error('denied'); } } });
    await expect(storage.getStorageUsage()).resolves.toEqual({ used: 0, quota: 0 });
  });
});
