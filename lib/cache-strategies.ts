/**
 * Cache strategies and management utilities for PWA service worker
 */

export interface CacheConfig {
  name: string;
  maxEntries?: number;
  maxAgeSeconds?: number;
  purgeOnQuotaError?: boolean;
}

export interface CacheStrategy {
  name: string;
  handler: 'CacheFirst' | 'NetworkFirst' | 'StaleWhileRevalidate' | 'NetworkOnly' | 'CacheOnly';
  urlPattern: RegExp | string;
  options: CacheConfig;
}

export interface CacheStatus {
  name: string;
  size: number;
  entryCount: number;
  lastAccessed: Date;
  quota: {
    used: number;
    available: number;
    percentage: number;
  };
}

export interface CacheManager {
  getStatus(): Promise<CacheStatus[]>;
  cleanup(): Promise<void>;
  clearExpired(): Promise<void>;
  enforceQuota(): Promise<void>;
  warmCache(urls: string[]): Promise<void>;
  getCacheSize(cacheName: string): Promise<number>;
  deleteCacheEntry(cacheName: string, url: string): Promise<boolean>;
}

/**
 * Default cache strategies for different resource types
 */
export const DEFAULT_CACHE_STRATEGIES: CacheStrategy[] = [
  // Static assets - Cache First
  {
    name: 'static-assets',
    handler: 'CacheFirst',
    urlPattern: /\.(js|css|woff|woff2|ttf|eot|ico|png|jpg|jpeg|gif|svg|webp)$/i,
    options: {
      name: 'static-assets-cache',
      maxEntries: 100,
      maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
      purgeOnQuotaError: true,
    },
  },
  // API calls - Network First
  {
    name: 'api-calls',
    handler: 'NetworkFirst',
    urlPattern: /\/api\//,
    options: {
      name: 'api-cache',
      maxEntries: 50,
      maxAgeSeconds: 60 * 60 * 24, // 24 hours
      purgeOnQuotaError: false,
    },
  },
  // HTML pages - Stale While Revalidate
  {
    name: 'html-pages',
    handler: 'StaleWhileRevalidate',
    urlPattern: /\.html$|\/$/,
    options: {
      name: 'pages-cache',
      maxEntries: 20,
      maxAgeSeconds: 60 * 60 * 24 * 7, // 7 days
      purgeOnQuotaError: true,
    },
  },
  // Fonts - Cache First with long expiration
  {
    name: 'fonts',
    handler: 'CacheFirst',
    urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com/,
    options: {
      name: 'fonts-cache',
      maxEntries: 20,
      maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
      purgeOnQuotaError: false,
    },
  },
  // Images - Stale While Revalidate
  {
    name: 'images',
    handler: 'StaleWhileRevalidate',
    urlPattern: /\/_next\/image\?/,
    options: {
      name: 'images-cache',
      maxEntries: 60,
      maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
      purgeOnQuotaError: true,
    },
  },
];

/**
 * Cache management implementation
 */
class CacheManagerImpl implements CacheManager {
  private readonly QUOTA_THRESHOLD = 0.8; // 80% of available quota
  private readonly CLEANUP_BATCH_SIZE = 10;

  private async cacheNames(): Promise<string[]> {
    try {
      return typeof window === 'undefined' ? [] : await window.caches.keys();
    } catch {
      // Private browsing and sandboxed frames may deny access to CacheStorage.
      return [];
    }
  }

  private async estimate() {
    try {
      if (typeof navigator === 'undefined') return null;
      const estimate = await navigator.storage?.estimate?.();
      const { quota, usage } = estimate ?? {};
      if (quota == null || usage == null || quota <= 0 || usage < 0 ||
          !Number.isFinite(quota) || !Number.isFinite(usage)) return null;
      return { used: usage, available: quota, percentage: usage / quota * 100 };
    } catch {
      return null;
    }
  }

  async getStatus(): Promise<CacheStatus[]> {
    const quota = await this.estimate();
    if (!quota) return [];

    const statuses: CacheStatus[] = [];
    for (const name of await this.cacheNames()) {
      try {
        const cache = await caches.open(name);
        const keys = await cache.keys();
        const size = await this.calculateCacheSize(cache, keys);
        statuses.push({ name, size, entryCount: keys.length, lastAccessed: new Date(), quota });
      } catch {
        // A cache may disappear between enumeration and opening it.
        continue;
      }
    }
    return statuses;
  }

  async cleanup(): Promise<void> {
    await this.clearExpired();
    await this.enforceQuota();
  }

  async clearExpired(): Promise<void> {
    for (const name of await this.cacheNames()) {
      const maxAge = this.findStrategyForCache(name)?.options.maxAgeSeconds;
      if (!maxAge) continue;

      try {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          try {
            const response = await cache.match(request);
            if (response && CacheUtils.isExpired(response, maxAge)) await cache.delete(request);
          } catch {
            // A corrupt or locked entry should not block its neighbors.
            continue;
          }
        }
      } catch {
        continue;
      }
    }
  }

  async enforceQuota(): Promise<void> {
    let quota = await this.estimate();
    if (!quota || quota.percentage < this.QUOTA_THRESHOLD * 100) return;

    // Only evict regenerable assets. Recheck storage after each bounded batch,
    // even if a delete fails, and stop immediately if pressure is unknown.
    for (const name of await this.cacheNames()) {
      if (!this.findStrategyForCache(name)?.options.purgeOnQuotaError) continue;
      try {
        const cache = await caches.open(name);
        const keys = await cache.keys();
        for (const key of keys.slice(0, this.CLEANUP_BATCH_SIZE)) {
          await cache.delete(key);
        }
      } catch {
        // Recheck the quota before touching another cache.
      }
      quota = await this.estimate();
      if (!quota || quota.percentage < this.QUOTA_THRESHOLD * 100) break;
    }
  }

  /**
   * Warm cache with specified URLs
   */
  async warmCache(urls: string[]): Promise<void> {
    if (typeof window === 'undefined' || !('caches' in window)) return;

    const promises = urls.map(async (url) => {
      try {
        const response = await fetch(url);
        if (CacheUtils.isCacheable(response)) {
          const strategy = this.findStrategyForUrl(url);
          if (strategy) {
            const cache = await caches.open(strategy.options.name);
            await cache.put(url, response.clone());
          }
        }
      } catch {
        console.warn('Cache warm-up failed');
      }
    });

    await Promise.allSettled(promises);
  }

  /**
   * Get size of a specific cache
   */
  async getCacheSize(cacheName: string): Promise<number> {
    if (typeof window === 'undefined' || !('caches' in window)) return 0;

    try {
      const cache = await caches.open(cacheName);
      const keys = await cache.keys();
      return this.calculateCacheSize(cache, keys);
    } catch {
      return 0;
    }
  }

  /**
   * Delete a specific cache entry
   */
  async deleteCacheEntry(cacheName: string, url: string): Promise<boolean> {
    if (typeof window === 'undefined' || !('caches' in window)) return false;

    try {
      const cache = await caches.open(cacheName);
      return await cache.delete(url);
    } catch {
      return false;
    }
  }

  /**
   * Calculate approximate cache size
   */
  private async calculateCacheSize(cache: Cache, keys: readonly Request[]): Promise<number> {
    let totalSize = 0;

    for (const request of keys) {
      try {
        const response = await cache.match(request);
        if (response) {
          const contentLength = response.headers.get('content-length');
          if (contentLength && /^\d+$/.test(contentLength)) {
            totalSize += Number(contentLength);
          } else {
            // Estimate size if content-length is not available
            const blob = await response.blob();
            totalSize += blob.size;
          }
        }
      } catch {
        // Skip entries that can't be read
      }
    }

    return totalSize;
  }

  /**
   * Find cache strategy for a given cache name
   */
  private findStrategyForCache(cacheName: string): CacheStrategy | undefined {
    // Workbox names from next.config.ts. Do not match unrelated origin caches.
    const assets = ['static-js-assets', 'static-style-assets', 'static-image-assets', 'next-image'];
    const name = assets.includes(cacheName) ? 'static-assets-cache' : cacheName;
    return DEFAULT_CACHE_STRATEGIES.find(strategy => strategy.options.name === name);
  }

  /**
   * Find cache strategy for a given URL
   */
  private findStrategyForUrl(url: string): CacheStrategy | undefined {
    return DEFAULT_CACHE_STRATEGIES.find(strategy => {
      if (typeof strategy.urlPattern === 'string') {
        return url.includes(strategy.urlPattern);
      }
      return strategy.urlPattern.test(url);
    });
  }
}

// Singleton instance
let cacheManager: CacheManager | null = null;

/**
 * Get the cache manager instance
 */
export function getCacheManager(): CacheManager {
  if (!cacheManager) {
    cacheManager = new CacheManagerImpl();
  }
  return cacheManager;
}

/**
 * Utility functions for cache operations
 */
export const CacheUtils = {
  /**
   * Check if a response is cacheable
   */
  isCacheable(response: Response): boolean {
    return (
      response.status === 200 &&
      response.type === 'basic' &&
      !response.headers.get('cache-control')?.includes('no-store')
    );
  },

  /**
   * Create a cache key from request
   */
  createCacheKey(request: Request): string {
    const url = new URL(request.url);
    // Remove cache-busting parameters
    url.searchParams.delete('_t');
    url.searchParams.delete('v');
    return url.toString();
  },

  /**
   * Add timestamp to response headers for expiration tracking
   */
  addTimestamp(response: Response): Response {
    const headers = new Headers(response.headers);
    if (!headers.has('date')) {
      headers.set('date', new Date().toISOString());
    }
    headers.set('sw-cached-at', new Date().toISOString());
    
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },

  /**
   * Check if cached response is expired
   */
  isExpired(response: Response, maxAgeSeconds: number): boolean {
    const cachedAt = response.headers.get('sw-cached-at') ?? response.headers.get('date');
    if (!cachedAt) return false;

    const cachedTime = new Date(cachedAt).getTime();
    const now = Date.now();
    return (now - cachedTime) > (maxAgeSeconds * 1000);
  },
};