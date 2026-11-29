"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.apiCache = exports.CacheService = void 0;
/**
 * Bounded in-memory TTL cache for external API lookups (RDAP, Wikipedia, Wikidata, GDELT, Fact Check).
 */
class CacheService {
    maxEntries;
    defaultTtlMs;
    store = new Map();
    constructor(maxEntries = 500, defaultTtlMs = 10 * 60 * 1000) {
        this.maxEntries = maxEntries;
        this.defaultTtlMs = defaultTtlMs;
    }
    get(key) {
        const entry = this.store.get(key);
        if (!entry)
            return undefined;
        if (Date.now() > entry.expiresAt) {
            this.store.delete(key);
            return undefined;
        }
        // Refresh insertion order for basic LRU eviction
        this.store.delete(key);
        this.store.set(key, entry);
        return entry.value;
    }
    set(key, value, ttlMs = this.defaultTtlMs) {
        if (this.store.has(key)) {
            this.store.delete(key);
        }
        while (this.store.size >= this.maxEntries) {
            const oldestKey = this.store.keys().next().value;
            if (oldestKey === undefined)
                break;
            this.store.delete(oldestKey);
        }
        this.store.set(key, {
            value,
            expiresAt: Date.now() + Math.max(0, ttlMs),
        });
    }
    delete(key) {
        return this.store.delete(key);
    }
    clear() {
        this.store.clear();
    }
    size() {
        return this.store.size;
    }
}
exports.CacheService = CacheService;
exports.apiCache = new CacheService(500, 10 * 60 * 1000);
