// Offline-first data layer with automatic synchronization
import { offlineManager } from './manager';
import { fetchThreads } from '@/lib/db/threads';
import type { ChatThread } from '@/lib/types';

export interface OfflineDataLayer {
  loadThreads: (userId: string, forceRefresh?: boolean) => Promise<ChatThread[]>;
  getThread: (threadId: string, userId?: string) => Promise<ChatThread | null>;
  syncWithServer: (userId: string) => Promise<void>;
  isDataStale: (userId: string) => Promise<boolean>;
  getLastSyncTime: () => Promise<Date | null>;
}

class OfflineDataLayerImpl implements OfflineDataLayer {
  private lastSyncTimes = new Map<string, Date>();
  private readonly STALE_THRESHOLD = 5 * 60 * 1000; // 5 minutes

  private async refreshThreads(userId: string): Promise<ChatThread[]> {
    const threads = await fetchThreads(userId);
    for (const thread of threads) {
      await offlineManager.cacheConversation(thread);
    }
    this.lastSyncTimes.set(userId, new Date(Date.now()));
    return threads;
  }

  async loadThreads(userId: string, forceRefresh = false): Promise<ChatThread[]> {
    if (!offlineManager.isOnline()) return offlineManager.getCachedConversations();

    if (!forceRefresh && !(await this.isDataStale(userId))) {
      const cached = await offlineManager.getCachedConversations();
      if (cached.length > 0) return cached;
    }

    try {
      return await this.refreshThreads(userId);
    } catch (error) {
      console.error('Error refreshing threads:', error);
      return offlineManager.getCachedConversations();
    }
  }

  async getThread(threadId: string, userId?: string): Promise<ChatThread | null> {
    try {
      // First try to get from cache
      const cachedThread = await offlineManager.getCachedConversation(threadId);
      
      if (cachedThread) {
        return cachedThread;
      }
      
      // If not in cache and we're online, try to fetch all threads
      if (offlineManager.isOnline() && userId) {
        const threads = await this.loadThreads(userId, true);
        return threads.find(t => t.id === threadId) || null;
      }
      
      return null;
    } catch (error) {
      console.error('Error getting thread:', error);
      return null;
    }
  }

  async syncWithServer(userId: string): Promise<void> {
    if (!offlineManager.isOnline()) {
      throw new Error('Cannot sync while offline');
    }

    await offlineManager.syncQueuedActions();
    // Unlike loading the inbox, an explicit sync must report refresh failures.
    await this.refreshThreads(userId);
  }

  async isDataStale(userId: string): Promise<boolean> {
    const lastSync = this.lastSyncTimes.get(userId);
    if (!lastSync) {
      return true; // No sync time recorded, consider stale
    }
    
    const age = Date.now() - lastSync.getTime();
    return age < 0 || age >= this.STALE_THRESHOLD;
  }

  async getLastSyncTime(): Promise<Date | null> {
    // Return the most recent sync time across all users
    const syncTimes = Array.from(this.lastSyncTimes.values());
    if (syncTimes.length === 0) {
      return null;
    }
    
    return new Date(Math.max(...syncTimes.map(d => d.getTime())));
  }

  // Method to preload data for offline use
  async preloadForOffline(userId: string): Promise<void> {
    if (!offlineManager.isOnline()) {
      return;
    }

    try {
      // Load all threads and cache them
      await this.loadThreads(userId, true);
      
      console.log('Data preloaded for offline use');
    } catch (error) {
      console.error('Error preloading data for offline:', error);
    }
  }

  // Method to handle conflict resolution
  async resolveConflicts(userId: string): Promise<void> {
    // This would implement conflict resolution logic
    // For now, we'll use a simple "server wins" strategy
    try {
      if (offlineManager.isOnline()) {
        await this.loadThreads(userId, true);
      }
    } catch (error) {
      console.error('Error resolving conflicts:', error);
    }
  }

  // Method to clear all cached data
  async clearCache(): Promise<void> {
    await offlineManager.clearOfflineData();
    this.lastSyncTimes.clear();
  }
}

export const offlineDataLayer = new OfflineDataLayerImpl();