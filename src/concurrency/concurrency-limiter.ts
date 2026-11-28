export type Release = () => void;

export class ConcurrencyLimiter {
  private activeCount = 0;

  constructor(readonly maxConcurrent: number) {}

  get active(): number {
    return this.activeCount;
  }

  tryAcquire(): Release | null {
    if (this.activeCount >= this.maxConcurrent) return null;

    this.activeCount += 1;
    let released = false;

    return () => {
      if (released) return;
      released = true;
      this.activeCount -= 1;
    };
  }
}
