import { expect, test } from '@playwright/test';
import { TtlCache } from '../../src/cache/ttl-cache.js';

function createCache(options: { ttlMs?: number; maxEntries?: number } = {}) {
  let now = 0;
  const cache = new TtlCache<string>({
    ttlMs: options.ttlMs ?? 1_000,
    maxEntries: options.maxEntries ?? 10,
    now: () => now,
  });
  return { cache, advance: (ms: number) => (now += ms) };
}

test.describe('TtlCache', () => {
  test('returns a stored value before it expires', () => {
    const { cache, advance } = createCache({ ttlMs: 1_000 });
    cache.set('a', 'value');
    advance(999);

    expect(cache.get('a')).toBe('value');
  });

  test('forgets a value once its TTL has passed', () => {
    const { cache, advance } = createCache({ ttlMs: 1_000 });
    cache.set('a', 'value');
    advance(1_000);

    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  test('overwriting a key restarts its TTL', () => {
    const { cache, advance } = createCache({ ttlMs: 1_000 });
    cache.set('a', 'old');
    advance(800);
    cache.set('a', 'new');
    advance(800);

    expect(cache.get('a')).toBe('new');
  });

  test('evicts the least recently used entry when full', () => {
    const { cache } = createCache({ maxEntries: 2 });
    cache.set('a', '1');
    cache.set('b', '2');
    cache.get('a');
    cache.set('c', '3');

    expect(cache.get('a')).toBe('1');
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBe('3');
  });

  test('TTL of 0 effectively disables caching', () => {
    const { cache } = createCache({ ttlMs: 0 });
    cache.set('a', 'value');

    expect(cache.get('a')).toBeUndefined();
  });
});
