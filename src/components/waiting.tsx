'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useSyncExternalStore, useTransition } from 'react';

/*
 * One bar at the top of the page says that something was pressed and is being worked on. Everything
 * that can take a while reports here, so no button is ever silent.
 */

let count = 0;
const listeners = new Set<() => void>();
const change = (by: number) => {
  count += by;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Shows the bar until the function it gives back is called. */
export function beginWaiting(): () => void {
  let isOver = false;
  change(1);
  return () => {
    if (!isOver) change(-1);
    isOver = true;
  };
}

/** Shows the bar until the work is done, whether it goes well or not. */
export async function whileWaiting<T>(work: Promise<T>): Promise<T> {
  const end = beginWaiting();
  try {
    return await work;
  } finally {
    end();
  }
}

export function useWaiting(isWaiting: boolean): void {
  useEffect(() => (isWaiting ? beginWaiting() : undefined), [isWaiting]);
}

export function WaitingBar() {
  const isWaiting = useSyncExternalStore(
    subscribe,
    () => count > 0,
    () => false,
  );
  return isWaiting && <div className="waiting no-print" role="progressbar" aria-label="Loading" />;
}

/** The router, for code that opens or refreshes a page itself. */
export function useWaitingRouter() {
  const router = useRouter();
  const [isWaiting, start] = useTransition();
  useWaiting(isWaiting);
  return useMemo(
    () => ({
      replace: (path: string) => start(() => router.replace(path)),
      refresh: () => start(() => router.refresh()),
    }),
    [router],
  );
}
