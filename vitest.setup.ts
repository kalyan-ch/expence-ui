import '@testing-library/jest-dom/vitest';
import { useSyncExternalStore } from 'react';
import { afterEach, vi } from 'vitest';

/**
 * An in-memory stand-in for the App Router, so pages that read or change the URL (the shared `?month=`)
 * render in tests and re-render when it changes. A test file that mocks `next/navigation` itself wins.
 */
const nav = vi.hoisted(() => ({ path: '/', search: '', listeners: new Set<() => void>() }));

function go(url: string) {
  const u = new URL(url, 'http://test');
  nav.path = u.pathname;
  nav.search = u.search;
  nav.listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  nav.listeners.add(l);
  return () => nav.listeners.delete(l);
}

vi.mock('next/navigation', () => ({
  usePathname: () => useSyncExternalStore(subscribe, () => nav.path),
  useSearchParams: () => new URLSearchParams(useSyncExternalStore(subscribe, () => nav.search)),
  useRouter: () => ({ push: go, replace: go, back: () => {}, refresh: () => {} }),
  redirect: (url: string) => go(url),
}));

afterEach(() => go('/'));
