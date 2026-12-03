export type LoadingSetter = (isLoading: boolean) => void;

export type LatestRequestGuard = {
  next(): number;
  isCurrent(id: number): boolean;
  invalidate(): void;
  runLatest<TResult>(setLoading: LoadingSetter | null, task: (isCurrent: () => boolean) => Promise<TResult>): Promise<TResult | undefined>;
};

export function createLatestRequestGuard(): LatestRequestGuard {
  let current = 0;

  function next(): number {
    current += 1;
    return current;
  }

  function isCurrent(id: number): boolean {
    return id === current;
  }

  function invalidate(): void {
    current += 1;
  }

  async function runLatest<TResult>(setLoading: LoadingSetter | null, task: (isCurrent: () => boolean) => Promise<TResult>): Promise<TResult | undefined> {
    const id = next();
    const checkCurrent = () => isCurrent(id);
    setLoading?.(true);
    try {
      const result = await task(checkCurrent);
      return checkCurrent() ? result : undefined;
    } finally {
      if (checkCurrent()) {
        setLoading?.(false);
      }
    }
  }

  return { next, isCurrent, invalidate, runLatest };
}
