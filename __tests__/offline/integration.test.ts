import './indexeddb-fixture';
import { addMessage } from '@/lib/db/messages';
import { offlineStorage } from '@/lib/offline/storage';
import { createThread, fetchThreads, updateThreadTitle } from '@/lib/db/threads';
import { offlineManager } from '@/lib/offline/manager';
import { offlineDataLayer } from '@/lib/offline/dataLayer';
import { offlineChatActions } from '@/lib/offline/chatActionsOffline';
import type { ChatMessage, ChatThread } from '@/lib/types';

jest.mock('@/lib/db/threads', () => ({
  fetchThreads: jest.fn(), createThread: jest.fn(), updateThreadTitle: jest.fn(), deleteThread: jest.fn(),
}));
jest.mock('@/lib/db/messages', () => ({ addMessage: jest.fn() }));

describe('Offline Functionality Integration Tests', () => {
  const mockUserId = 'test-user-123';
  const mockChatId = 'test-chat-456';

  afterEach(() => jest.restoreAllMocks());

  beforeEach(async () => {
    jest.clearAllMocks();
    Object.defineProperty(navigator, 'onLine', { configurable: true, writable: true, value: true });
    await offlineDataLayer.clearCache();
    jest.mocked(fetchThreads).mockResolvedValue([
      { id: mockChatId, title: 'From server', messages: [], createdAt: 123 },
    ]);
  });

  describe('End-to-End Offline Workflow', () => {
    it('should handle complete offline message sending workflow', async () => {
      // Simulate going offline
      Object.assign(navigator, { onLine: false });

      const testMessage: ChatMessage = {
        role: 'user',
        content: 'This is a test message sent while offline',
        ts: Date.now(),
      };

      const mockUpdateUI = jest.fn();

      // Send message while offline
      await offlineChatActions.sendMessage(
        mockUserId,
        mockChatId,
        testMessage,
        mockUpdateUI
      );

      // Verify the message was queued
      const status = await offlineManager.getStatus();
      expect(status.queuedActionsCount).toBeGreaterThan(0);

      // Simulate coming back online
      Object.assign(navigator, { onLine: true });

      // Trigger sync
      await offlineManager.syncQueuedActions();

      expect(addMessage).toHaveBeenCalledTimes(1);
      expect(addMessage).toHaveBeenCalledWith({
        id: expect.any(String), userId: mockUserId, chatId: mockChatId, message: testMessage,
      });
      await expect(offlineStorage.getQueuedActions()).resolves.toEqual([]);
    });

    it('should handle thread creation and message sending offline', async () => {
      // Go offline
      Object.assign(navigator, { onLine: false });

      // Create thread offline
      const newThread = await offlineChatActions.createThread(
        mockUserId,
        'Offline Test Thread',
        undefined,
        'home'
      );

      expect(newThread.title).toBe('Offline Test Thread');
      expect(newThread.id).toBeDefined();

      // Send message to the new thread
      const testMessage: ChatMessage = {
        role: 'user',
        content: 'First message in offline thread',
        ts: Date.now(),
      };

      const mockUpdateUI = jest.fn();
      await offlineChatActions.sendMessage(
        mockUserId,
        newThread.id,
        testMessage,
        mockUpdateUI
      );

      // Verify actions were queued
      const status = await offlineManager.getStatus();
      expect(status.queuedActionsCount).toBe(2);
      expect(mockUpdateUI).toHaveBeenCalledWith({ ...newThread, messages: [testMessage] });

      const [creation, send] = await offlineStorage.getQueuedActions();
      Object.assign(navigator, { onLine: true });
      await offlineManager.syncQueuedActions();
      expect(createThread).toHaveBeenCalledWith(expect.objectContaining({
        id: newThread.id, initialMessageId: creation.id,
      }));
      expect(addMessage).toHaveBeenCalledWith({
        id: send.id, userId: mockUserId, chatId: newThread.id, message: testMessage,
      });
      expect(jest.mocked(createThread).mock.invocationCallOrder[0])
        .toBeLessThan(jest.mocked(addMessage).mock.invocationCallOrder[0]);
    });

    it('lets independent chats sync while a failed creation waits for a retry', async () => {
      Object.assign(navigator, { onLine: false });
      const { thread } = await offlineManager.createThreadOffline(mockUserId, 'Local draft');
      const message: ChatMessage = { role: 'user', content: 'hello', ts: 10 };
      await offlineManager.sendMessageOffline(mockUserId, thread.id, message);
      await offlineManager.sendMessageOffline(mockUserId, mockChatId, message);

      jest.mocked(createThread).mockRejectedValueOnce(new Error('Server unavailable'));
      Object.assign(navigator, { onLine: true });
      await offlineManager.syncQueuedActions();
      expect(addMessage).toHaveBeenCalledTimes(1);
      expect(addMessage).toHaveBeenCalledWith(expect.objectContaining({ chatId: mockChatId }));
      await expect(offlineStorage.getQueuedActions()).resolves.toMatchObject([
        { type: 'CREATE_THREAD', retryCount: 1 },
        { type: 'SEND_MESSAGE', retryCount: 0 },
      ]);

      await offlineManager.syncQueuedActions();
      expect(addMessage).toHaveBeenLastCalledWith(expect.objectContaining({ chatId: thread.id }));
      await expect(offlineStorage.getQueuedActions()).resolves.toEqual([]);
    });

    it('should handle data synchronization after reconnection', async () => {
      jest.spyOn(Date, 'now').mockReturnValue(123456789);
      // Start offline
      Object.assign(navigator, { onLine: false });

      // Perform multiple offline actions
      const thread = await offlineChatActions.createThread(
        mockUserId,
        'Multi-action Thread'
      );

      const messages: ChatMessage[] = [
        { role: 'user', content: 'Message 1', ts: Date.now() },
        { role: 'user', content: 'Message 2', ts: Date.now() + 1000 },
        { role: 'user', content: 'Message 3', ts: Date.now() + 2000 },
      ];

      const mockUpdateUI = jest.fn();
      for (const message of messages) {
        await offlineChatActions.sendMessage(
          mockUserId,
          thread.id,
          message,
          mockUpdateUI
        );
      }

      // Update thread title
      const mockTitleUpdateUI = jest.fn();
      await offlineChatActions.updateThreadTitle(
        mockUserId,
        thread.id,
        'Updated Thread Title',
        mockTitleUpdateUI
      );

      // Verify multiple actions queued
      const statusBeforeSync = await offlineManager.getStatus();
      expect(statusBeforeSync.queuedActionsCount).toBeGreaterThan(3);

      // Come back online and sync
      Object.assign(navigator, { onLine: true });
      await offlineManager.syncQueuedActions();

      // Verify sync completed
      const statusAfterSync = await offlineManager.getStatus();
      expect(statusAfterSync.syncInProgress).toBe(false);
      expect(statusAfterSync.queuedActionsCount).toBe(0);
      expect(jest.mocked(addMessage).mock.calls.map(([params]) => params.message)).toEqual(messages);
      expect(updateThreadTitle).toHaveBeenCalledWith(mockUserId, thread.id, 'Updated Thread Title');
    });
  });

  describe('Data Layer Integration', () => {
    it('should seamlessly switch between online and offline data sources', async () => {
      // Start online - should fetch from server
      const onlineThreads = await offlineDataLayer.loadThreads(mockUserId);
      expect(onlineThreads[0].title).toBe('From server');

      // Go offline - should use cached data
      Object.assign(navigator, { onLine: false });
      const offlineThreads = await offlineDataLayer.loadThreads(mockUserId);
      expect(offlineThreads).toEqual(onlineThreads);
      expect(fetchThreads).toHaveBeenCalledTimes(1);

      // Come back online - should sync and refresh
      Object.assign(navigator, { onLine: true });
      await offlineDataLayer.syncWithServer(mockUserId);
      
      const syncedThreads = await offlineDataLayer.loadThreads(mockUserId);
      expect(syncedThreads).toEqual(onlineThreads);
      expect(fetchThreads).toHaveBeenCalledTimes(2);
    });

    it('should handle data staleness detection', async () => {
      // Fresh data should not be stale
      await offlineDataLayer.loadThreads(mockUserId, true);
      const isStaleInitially = await offlineDataLayer.isDataStale(mockUserId);
      expect(isStaleInitially).toBe(false);

      jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 10 * 60 * 1000);
      await expect(offlineDataLayer.isDataStale(mockUserId)).resolves.toBe(true);
    });
  });

  describe('Error Handling and Recovery', () => {
    it('uses the original message id after a response is lost', async () => {
      Object.assign(navigator, { onLine: false });
      const id = await offlineManager.sendMessageOffline(mockUserId, mockChatId, {
        role: 'user', content: 'Test', ts: Date.now(),
      });
      Object.assign(navigator, { onLine: true });
      jest.mocked(addMessage).mockRejectedValueOnce(new Error('Response lost'));
      await offlineManager.syncQueuedActions();
      await expect(offlineStorage.getQueuedActions()).resolves.toMatchObject([
        { id, retryCount: 1, status: 'pending' },
      ]);
      await offlineManager.syncQueuedActions();
      expect(jest.mocked(addMessage).mock.calls.map(([params]) => params.id)).toEqual([id, id]);
      await expect(offlineStorage.getQueuedActions()).resolves.toEqual([]);
    });

    it('should handle storage quota exceeded scenarios', async () => {
      // Mock storage quota exceeded
      Object.defineProperty(navigator, 'storage', {
        value: {
          estimate: jest.fn(() => Promise.resolve({ 
            usage: 9500, 
            quota: 10000 // 95% full
          })),
        },
      });

      const usage = await offlineManager.getStorageUsage();
      expect(usage.percentage).toBeGreaterThan(90);

      // In a real implementation, this would trigger cleanup
      expect(usage.used).toBe(9500);
      expect(usage.quota).toBe(10000);
    });
  });

  describe('Performance and Optimization', () => {
    it('should efficiently handle large numbers of queued actions', async () => {
      const startTime = Date.now();

      Object.assign(navigator, { onLine: false });
      // Queue many actions
      const promises = [];
      for (let i = 0; i < 100; i++) {
        promises.push(offlineManager.queueAction({
          type: 'SEND_MESSAGE',
          payload: { 
            chatId: `chat-${i}`, 
            message: { role: 'user', content: `Message ${i}`, ts: Date.now() } 
          },
          timestamp: Date.now(),
          userId: mockUserId,
          maxRetries: 3,
        }));
      }

      await Promise.all(promises);

      const endTime = Date.now();
      const duration = endTime - startTime;

      // Should complete within reasonable time (adjust threshold as needed)
      expect(duration).toBeLessThan(5000); // 5 seconds

      const status = await offlineManager.getStatus();
      expect(status.queuedActionsCount).toBe(100);
    });

    it('should efficiently cache and retrieve conversations', async () => {
      const testThreads: ChatThread[] = [];
      
      // Create test threads
      for (let i = 0; i < 50; i++) {
        testThreads.push({
          id: `thread-${i}`,
          title: `Test Thread ${i}`,
          messages: [
            { role: 'user', content: `Message ${i}`, ts: Date.now() },
            { role: 'assistant', content: `Response ${i}`, ts: Date.now() + 1000 },
          ],
          createdAt: Date.now() - (i * 1000),
        });
      }

      const startTime = Date.now();

      // Cache all threads
      for (const thread of testThreads) {
        await offlineManager.cacheConversation(thread);
      }

      // Retrieve all threads
      const cachedThreads = await offlineManager.getCachedConversations();

      const endTime = Date.now();
      const duration = endTime - startTime;

      // Should complete within reasonable time
      expect(duration).toBeLessThan(3000); // 3 seconds
      expect(cachedThreads.length).toBe(testThreads.length);
    });
  });
});