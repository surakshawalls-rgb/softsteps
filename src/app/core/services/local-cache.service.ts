import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';

interface CacheEnvelope<T> {
  key: string;
  value: T;
  storedAt: number;
  expiresAt: number;
}

const DB_NAME = 'softsteps_cache_v1';
const DB_VERSION = 1;
const STORE_NAME = 'entries';

/**
 * Lightweight, SSR-safe IndexedDB cache with TTL and stale-offline fallback.
 * Chosen over SQLite because IndexedDB runs natively in all browsers and
 * Capacitor Android WebView with zero WASM/native plugin overhead.
 */
@Injectable({ providedIn: 'root' })
export class LocalCacheService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly memory = new Map<string, CacheEnvelope<unknown>>();
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  /** Reactive metrics for the admin dashboard cache widget. */
  readonly entryCount = signal(0);
  readonly cacheHits = signal(0);
  readonly lastClearedAt = signal<string | null>(null);

  async get<T>(key: string, allowStale = false): Promise<T | null> {
    const now = Date.now();

    // 1. Fast L1 in-memory lookup
    const mem = this.memory.get(key) as CacheEnvelope<T> | undefined;
    if (mem && (allowStale || mem.expiresAt > now)) {
      this.cacheHits.update(v => v + 1);
      return mem.value;
    }

    // 2. Persistent L2 IndexedDB lookup (browser & Capacitor WebView only)
    const db = await this.openDb();
    if (!db) return null;

    const record = await this.readRecord<T>(db, key);
    if (!record) return null;

    if (allowStale || record.expiresAt > now) {
      this.memory.set(key, record);
      this.cacheHits.update(v => v + 1);
      return record.value;
    }

    return null;
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    const now = Date.now();
    const envelope: CacheEnvelope<T> = {
      key,
      value,
      storedAt: now,
      expiresAt: now + Math.max(1000, ttlMs),
    };

    this.memory.set(key, envelope);

    const db = await this.openDb();
    if (!db) {
      this.entryCount.set(this.memory.size);
      return;
    }

    await new Promise<void>(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(envelope);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });

    void this.refreshStats();
  }

  async remove(key: string): Promise<void> {
    this.memory.delete(key);
    const db = await this.openDb();
    if (!db) {
      this.entryCount.set(this.memory.size);
      return;
    }

    await new Promise<void>(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });

    void this.refreshStats();
  }

  async invalidatePrefix(prefix: string): Promise<void> {
    for (const key of Array.from(this.memory.keys())) {
      if (key.startsWith(prefix)) {
        this.memory.delete(key);
      }
    }

    const db = await this.openDb();
    if (!db) {
      this.entryCount.set(this.memory.size);
      return;
    }

    await new Promise<void>(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.openKeyCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
            store.delete(cursor.key);
          }
          cursor.continue();
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });

    void this.refreshStats();
  }

  async clearAll(): Promise<void> {
    this.memory.clear();
    const db = await this.openDb();
    if (db) {
      await new Promise<void>(resolve => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      });
    }
    this.entryCount.set(0);
    this.lastClearedAt.set(new Date().toISOString());
  }

  async refreshStats(): Promise<number> {
    const db = await this.openDb();
    if (!db) {
      const size = this.memory.size;
      this.entryCount.set(size);
      return size;
    }

    return new Promise<number>(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).count();
        req.onsuccess = () => {
          const count = Number(req.result || 0);
          this.entryCount.set(count);
          resolve(count);
        };
        req.onerror = () => resolve(this.memory.size);
      } catch {
        resolve(this.memory.size);
      }
    });
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (!isPlatformBrowser(this.platformId) || typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase | null>(resolve => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  private readRecord<T>(db: IDBDatabase, key: string): Promise<CacheEnvelope<T> | null> {
    return new Promise<CacheEnvelope<T> | null>(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve((req.result as CacheEnvelope<T>) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
}
