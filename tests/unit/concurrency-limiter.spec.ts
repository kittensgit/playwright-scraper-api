import { expect, test } from '@playwright/test';
import { ConcurrencyLimiter } from '../../src/concurrency/concurrency-limiter.js';

test.describe('ConcurrencyLimiter', () => {
  test('grants up to maxConcurrent slots, then refuses', () => {
    const limiter = new ConcurrencyLimiter(2);

    expect(limiter.tryAcquire()).not.toBeNull();
    expect(limiter.tryAcquire()).not.toBeNull();
    expect(limiter.tryAcquire()).toBeNull();
    expect(limiter.active).toBe(2);
  });

  test('releasing a slot makes it available again', () => {
    const limiter = new ConcurrencyLimiter(1);
    const release = limiter.tryAcquire();

    release?.();

    expect(limiter.active).toBe(0);
    expect(limiter.tryAcquire()).not.toBeNull();
  });

  test('releasing the same slot twice frees it only once', () => {
    const limiter = new ConcurrencyLimiter(2);
    const first = limiter.tryAcquire();
    limiter.tryAcquire();

    first?.();
    first?.();

    expect(limiter.active).toBe(1);
  });
});
