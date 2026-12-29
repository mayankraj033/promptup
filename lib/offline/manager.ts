// Offline manager for handling offline functionality and synchronization
import { offlineStorage } from './storage';
import { safeUUID } from '@/lib/uuid';
import type { ChatThread, ChatMessage } from '@/lib/types';
import type { OfflineAction, OfflineQueueItem, CachedConversation, OfflineStatus } from './types';
import { addMessage, createThread, deleteThread, updateThreadTitle } from '@/lib/db';

export class OfflineManager {
  private lastQueuedAt = 0;
  private syncTask: Promise<void> | null = null;
  private listeners = new Set<(status: OfflineStatus) => void>();
  private syncInterval: ReturnType<typeof setInterval> | null = null;
  private syncTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (typeof window === 'undefined') return;
    // Register immediately. IndexedDB may still be opening when the network changes.
    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);
    if (this.isOnline()) this.startPeriodicSync();
  }

  dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
    }
    this.stopTimers();
    this.listeners.clear();
  }

  private handleOnline = (): void => {
    this.startPeriodicSync();
    this.backgroundSync();
  };

  private handleOffline = (): void => {
    this.stopTimers();
    this.notifyListeners();
  };

  private backgroundSync = (): void => {
    void this.syncQueuedActions().catch(error => console.warn('Background sync failed', error));
  };

  private startPeriodicSync(): void {
    if (this.syncInterval === null) {
      this.syncInterval = setInterval(this.backgroundSync, 30000);
    }
  }

  private stopTimers(): void {
    if (this.syncInterval !== null) clearInterval(this.syncInterval);
    if (this.syncTimeout !== null) clearTimeout(this.syncTimeout);
    this.syncInterval = null;
    this.syncTimeout = null;
  }

  isOnline(): boolean {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  }

  addStatusListener(listener: (status: OfflineStatus) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    if (!this.listeners.size) return;
    void this.getStatus()
      .then(status => this.listeners.forEach(listener => listener(status)))
      .catch(error => console.warn('Could not refresh offline status', error));
  }

  async getStatus(): Promise<OfflineStatus> {
    const queuedActions = await offlineStorage.getQueuedActions();
    const outstanding = queuedActions.filter(action => action.status !== 'completed');
    const conversations = await offlineStorage.getAllConversations();
    const hasConflicts = conversations.some(conv => conv.syncStatus === 'conflict');

    return {
      isOnline: this.isOnline(),
      queuedActionsCount: outstanding.length,
      failedActionsCount: outstanding.filter(action => action.status === 'failed').length,
      syncInProgress: this.syncTask !== null,
      hasConflicts
    };
  }

  // The timestamp index breaks ties by random key, which can reorder rapid edits.
  private nextQueueTime(): number {
    this.lastQueuedAt = Math.max(Date.now(), this.lastQueuedAt + 1);
    return this.lastQueuedAt;
  }

  async queueAction(action: Omit<OfflineAction, 'id' | 'retryCount'>): Promise<string> {
    const queueItem: OfflineQueueItem = {
      ...action,
      id: safeUUID(),
      status: 'pending',
      retryCount: 0,
      maxRetries: action.maxRetries || 3
    };

    await offlineStorage.addToQueue(queueItem);
    this.notifyListeners();

    // Coalesce a burst of writes into one sync.
    if (this.isOnline() && this.syncTimeout === null) {
      this.syncTimeout = setTimeout(() => {
        this.syncTimeout = null;
        this.backgroundSync();
      }, 100);
    }

    return queueItem.id;
  }

  async cacheConversation(thread: ChatThread): Promise<void> {
    const cachedConversation: CachedConversation = {
      id: thread.id,
      thread,
      lastModified: Date.now(),
      syncStatus: 'synced'
    };

    await offlineStorage.storeConversation(cachedConversation);
  }

  async getCachedConversation(id: string): Promise<ChatThread | null> {
    const cached = await offlineStorage.getConversation(id);
    return cached ? cached.thread : null;
  }

  async getCachedConversations(): Promise<ChatThread[]> {
    const cached = await offlineStorage.getAllConversations();
    return cached.map(c => c.thread).sort((a, b) => b.createdAt - a.createdAt);
  }

  syncQueuedActions({ retryFailed = false } = {}): Promise<void> {
    if (this.syncTask) return this.syncTask;
    if (!this.isOnline()) return Promise.resolve();

    this.syncTask = this.drainQueue(retryFailed).finally(() => {
      this.syncTask = null;
      this.notifyListeners();
    });
    this.notifyListeners();
    return this.syncTask;
  }

  private async drainQueue(retryFailed: boolean): Promise<void> {
    const queuedActions = await offlineStorage.getQueuedActions();
    // Older queue entries can share a timestamp. Create their parent chat first.
    queuedActions.sort((a, b) => a.timestamp - b.timestamp ||
      Number(b.type === 'CREATE_THREAD') - Number(a.type === 'CREATE_THREAD'));
    const blocked = new Set<string>();
    for (const action of queuedActions) {
      if (!this.isOnline()) break;
      if (action.status === 'completed') {
        await offlineStorage.removeFromQueue(action.id);
        continue;
      }
      const threadId = action.threadId ?? action.payload.chatId;
      if (threadId && blocked.has(threadId)) continue;
      if (action.status !== 'pending' && !(retryFailed && action.status === 'failed')) {
        if (threadId) blocked.add(threadId);
        continue;
      }

      try {
        await this.executeAction(action);
      } catch (error) {
        // Preserve order without spending later retries or stalling other chats.
        if (threadId) blocked.add(threadId);
        action.retryCount++;
        action.lastAttempt = Date.now();
        action.error = error instanceof Error ? error.message : 'Unknown error';
        action.status = action.retryCount >= action.maxRetries ? 'failed' : 'pending';
        await offlineStorage.updateQueueItem(action);
        continue;
      }

      // Local cleanup errors must not turn a successful remote send into a retry.
      action.status = 'completed';
      await offlineStorage.updateQueueItem(action);
      await offlineStorage.removeFromQueue(action.id);
    }
  }

  private async executeAction(action: OfflineQueueItem): Promise<void> {
    if (!action.userId) {
      throw new Error('User ID required for sync action');
    }

    switch (action.type) {
      case 'SEND_MESSAGE':
        await addMessage({
          id: action.id,
          userId: action.userId,
          chatId: action.payload.chatId,
          message: action.payload.message
        });
        break;

      case 'CREATE_THREAD':
        await createThread({
          id: action.threadId,
          initialMessageId: action.id,
          userId: action.userId,
          title: action.payload.title,
          projectId: action.payload.projectId,
          pageType: action.payload.pageType,
          initialMessage: action.payload.initialMessage
        });
        break;

      case 'UPDATE_TITLE':
        await updateThreadTitle(
          action.userId,
          action.payload.chatId,
          action.payload.title
        );
        break;

      case 'DELETE_THREAD':
        await deleteThread(action.userId, action.payload.chatId);
        break;

      case 'UPDATE_THREAD':
        // Handle thread updates - this might involve multiple operations
        if (action.payload.messages) {
          for (const message of action.payload.messages) {
            await addMessage({
              userId: action.userId,
              chatId: action.payload.chatId,
              message
            });
          }
        }
        break;

      default:
        throw new Error(`Unknown action type: ${action.type}`);
    }
  }

  async sendMessageOffline(
    userId: string,
    chatId: string,
    message: ChatMessage
  ): Promise<string> {
    // Cache the message locally first
    const cachedConversation = await offlineStorage.getConversation(chatId);
    if (cachedConversation) {
      cachedConversation.thread.messages.push(message);
      cachedConversation.lastModified = Date.now();
      cachedConversation.syncStatus = 'pending';
      await offlineStorage.storeConversation(cachedConversation);
    }

    // Queue the action for sync
    return this.queueAction({
      type: 'SEND_MESSAGE',
      payload: { chatId, message },
      timestamp: this.nextQueueTime(),
      userId,
      threadId: chatId,
      maxRetries: 3
    });
  }

  async createThreadOffline(
    userId: string,
    title: string,
    projectId?: string,
    pageType?: 'home' | 'compare',
    initialMessage?: ChatMessage
  ): Promise<{ thread: ChatThread; actionId: string }> {
    // Create thread locally
    const thread: ChatThread = {
      id: safeUUID(),
      title,
      messages: initialMessage ? [initialMessage] : [],
      createdAt: Date.now(),
      projectId,
      pageType
    };

    // Cache locally
    await this.cacheConversation(thread);

    // Queue for sync
    const actionId = await this.queueAction({
      type: 'CREATE_THREAD',
      payload: { title, projectId, pageType, initialMessage },
      timestamp: this.nextQueueTime(),
      userId,
      threadId: thread.id,
      maxRetries: 3
    });

    return { thread, actionId };
  }

  async deleteThreadOffline(userId: string, chatId: string): Promise<string> {
    // Remove from local cache
    await offlineStorage.deleteConversation(chatId);

    // Queue for sync
    return this.queueAction({
      type: 'DELETE_THREAD',
      payload: { chatId },
      timestamp: this.nextQueueTime(),
      userId,
      threadId: chatId,
      maxRetries: 3
    });
  }

  async updateThreadTitleOffline(
    userId: string,
    chatId: string,
    title: string
  ): Promise<string> {
    // Update local cache
    const cachedConversation = await offlineStorage.getConversation(chatId);
    if (cachedConversation) {
      cachedConversation.thread.title = title;
      cachedConversation.lastModified = Date.now();
      cachedConversation.syncStatus = 'pending';
      await offlineStorage.storeConversation(cachedConversation);
    }

    // Queue for sync
    return this.queueAction({
      type: 'UPDATE_TITLE',
      payload: { chatId, title },
      timestamp: this.nextQueueTime(),
      userId,
      threadId: chatId,
      maxRetries: 3
    });
  }

  async clearOfflineData(): Promise<void> {
    await offlineStorage.clearQueue();
    const conversations = await offlineStorage.getAllConversations();
    for (const conv of conversations) {
      await offlineStorage.deleteConversation(conv.id);
    }
    this.notifyListeners();
  }

  async getStorageUsage(): Promise<{ used: number; quota: number; percentage: number }> {
    const usage = await offlineStorage.getStorageUsage();
    return {
      ...usage,
      percentage: usage.quota > 0 ? (usage.used / usage.quota) * 100 : 0
    };
  }
}

export const offlineManager = new OfflineManager();