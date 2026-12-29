import './indexeddb-fixture';
import { addMessage } from '@/lib/db';
import { OfflineManager, offlineManager } from '@/lib/offline/manager';
import { offlineStorage } from '@/lib/offline/storage';
import type { ChatMessage } from '@/lib/types';

jest.mock('@/lib/db', () => ({ addMessage: jest.fn(), createThread: jest.fn() }));

// Mock navigator.onLine
Object.defineProperty(navigator, 'onLine', {
  writable: true,
  value: true,
});

// Mock navigator.storage
Object.defineProperty(navigator, 'storage', {
  value: {
    estimate: jest.fn(() => Promise.resolve({ usage: 1000, quota: 10000 })),
  },
});

describe('OfflineManager', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.mocked(addMessage).mockResolvedValue(undefined);
    Object.assign(navigator, { onLine: true });
    await offlineManager.clearOfflineData();
  });

  afterEach(() => jest.restoreAllMocks());

  it('detaches the event handlers on disposal', () => {
    const manager = new OfflineManager();
    const sync = jest.spyOn(manager, 'syncQueuedActions');
    manager.dispose();
    window.dispatchEvent(new Event('online'));
    expect(sync).not.toHaveBeenCalled();
  });

  describe('Online/Offline Detection', () => {
    it('should detect online status', () => {
      expect(offlineManager.isOnline()).toBe(true);
    });

    it('should detect offline status', () => {
      (navigator as any).onLine = false;
      expect(offlineManager.isOnline()).toBe(false);
    });

    it('should register event listeners for online/offline events', async () => {
      Object.assign(navigator, { onLine: false });
      window.dispatchEvent(new Event('offline'));
      await expect(offlineManager.getStatus()).resolves.toMatchObject({ isOnline: false });
      await offlineManager.sendMessageOffline('me', 'chat', { role: 'user', content: 'queued', ts: 1 });
      const sync = jest.spyOn(offlineManager, 'syncQueuedActions');
      Object.assign(navigator, { onLine: true });
      window.dispatchEvent(new Event('online'));
      expect(sync).toHaveBeenCalledTimes(1);
      await sync.mock.results[0].value;
      expect(addMessage).toHaveBeenCalledTimes(1);
      await expect(offlineManager.getStatus()).resolves.toMatchObject({ isOnline: true, queuedActionsCount: 0 });
    });
  });

  describe('Status Management', () => {
    it('should return correct status when online', async () => {
      const status = await offlineManager.getStatus();
      
      expect(status.isOnline).toBe(true);
      expect(status.queuedActionsCount).toBe(0);
      expect(status.syncInProgress).toBe(false);
      expect(status.hasConflicts).toBe(false);
    });

    it('delivers offline notifications and respects unsubscribe', async () => {
      const listener = jest.fn();
      const unsubscribe = offlineManager.addStatusListener(listener);
      Object.assign(navigator, { onLine: false });
      window.dispatchEvent(new Event('offline'));
      await offlineManager.getStatus();
      expect(listener).toHaveBeenCalledWith(expect.objectContaining({ isOnline: false }));
      unsubscribe();
      Object.assign(navigator, { onLine: true });
      window.dispatchEvent(new Event('online'));
      await offlineManager.syncQueuedActions();
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  describe('Retry policy', () => {
    const message: ChatMessage = { role: 'user', content: 'offline', ts: 1 };

    beforeEach(async () => {
      Object.assign(navigator, { onLine: false });
      await offlineManager.sendMessageOffline('me', 'chat', message);
      await offlineManager.syncQueuedActions();
      expect(addMessage).not.toHaveBeenCalled();
      Object.assign(navigator, { onLine: true });
    });

    it('shares the same work between simultaneous sync callers', async () => {
      const first = offlineManager.syncQueuedActions();
      const second = offlineManager.syncQueuedActions();
      expect(second).toBe(first);
      await Promise.all([first, second]);
      expect(addMessage).toHaveBeenCalledTimes(1);
      await expect(offlineStorage.getQueuedActions()).resolves.toEqual([]);
    });

    it('stops background retries after three failures and permits a manual retry', async () => {
      jest.mocked(addMessage).mockRejectedValue(new Error('Server unavailable'));
      for (let attempt = 0; attempt < 5; attempt++) await offlineManager.syncQueuedActions();
      expect(addMessage).toHaveBeenCalledTimes(3);
      await expect(offlineStorage.getQueuedActions()).resolves.toMatchObject([
        { status: 'failed', retryCount: 3, error: 'Server unavailable' },
      ]);
      await expect(offlineManager.getStatus()).resolves.toMatchObject({
        queuedActionsCount: 1, failedActionsCount: 1, syncInProgress: false,
      });

      jest.mocked(addMessage).mockResolvedValue(undefined);
      await offlineManager.syncQueuedActions({ retryFailed: true });
      expect(addMessage).toHaveBeenCalledTimes(4);
      await expect(offlineStorage.getQueuedActions()).resolves.toEqual([]);
    });

    it('does not re-send a completed action when local removal fails', async () => {
      jest.spyOn(offlineStorage, 'removeFromQueue').mockRejectedValueOnce(new Error('storage closed'));
      await expect(offlineManager.syncQueuedActions()).rejects.toThrow('storage closed');
      await offlineManager.syncQueuedActions();
      expect(addMessage).toHaveBeenCalledTimes(1);
      await expect(offlineStorage.getQueuedActions()).resolves.toEqual([]);
    });
  });

  describe('Action Queuing', () => {
    beforeEach(() => { Object.assign(navigator, { onLine: false }); });
    it('should queue actions when offline', async () => {
      const testMessage: ChatMessage = {
        role: 'user',
        content: 'Test message',
        ts: Date.now(),
      };

      const actionId = await offlineManager.queueAction({
        type: 'SEND_MESSAGE',
        payload: { chatId: 'test-chat', message: testMessage },
        timestamp: Date.now(),
        userId: 'test-user',
        threadId: 'test-chat',
        maxRetries: 3,
      });

      expect(actionId).toBeDefined();
      expect(typeof actionId).toBe('string');
    });

    it('should handle message sending offline', async () => {
      const testMessage: ChatMessage = {
        role: 'user',
        content: 'Test offline message',
        ts: Date.now(),
      };

      const actionId = await offlineManager.sendMessageOffline(
        'test-user',
        'test-chat',
        testMessage
      );

      expect(actionId).toBeDefined();
    });

    it('should handle thread creation offline', async () => {
      const result = await offlineManager.createThreadOffline(
        'test-user',
        'Test Thread',
        undefined,
        'home'
      );

      expect(result.thread).toBeDefined();
      expect(result.thread.title).toBe('Test Thread');
      expect(result.actionId).toBeDefined();
    });
  });

  describe('Caching', () => {
    it('should cache conversations', async () => {
      const testThread = {
        id: 'test-thread',
        title: 'Test Thread',
        messages: [],
        createdAt: Date.now(),
      };

      await offlineManager.cacheConversation(testThread);
      
      await expect(offlineManager.getCachedConversation(testThread.id)).resolves.toEqual(testThread);
    });

    it('should retrieve cached conversations', async () => {
      const conversations = await offlineManager.getCachedConversations();
      expect(Array.isArray(conversations)).toBe(true);
    });
  });

  describe('Storage Usage', () => {
    it('should return storage usage information', async () => {
      const usage = await offlineManager.getStorageUsage();
      
      expect(usage).toHaveProperty('used');
      expect(usage).toHaveProperty('quota');
      expect(usage).toHaveProperty('percentage');
      expect(typeof usage.used).toBe('number');
      expect(typeof usage.quota).toBe('number');
      expect(typeof usage.percentage).toBe('number');
    });
  });

  describe('Data Cleanup', () => {
    it('should clear offline data', async () => {
      Object.assign(navigator, { onLine: false });
      await offlineManager.createThreadOffline('me', 'Draft');
      await offlineManager.clearOfflineData();
      await expect(offlineStorage.getQueuedActions()).resolves.toEqual([]);
      await expect(offlineManager.getCachedConversations()).resolves.toEqual([]);
    });
  });
});