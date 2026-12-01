import { useSyncExternalStore } from 'react';

/** Minimal external store with selector subscriptions (no third-party state library needed). */
export interface Store<S> {
  get(): S;
  set(next: S | ((prev: S) => S)): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<S>(initial: S): Store<S> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(next) {
      const value = typeof next === 'function' ? (next as (p: S) => S)(state) : next;
      if (Object.is(value, state)) return;
      state = value;
      listeners.forEach(l => l());
    },
    subscribe(l) { listeners.add(l); return () => { listeners.delete(l); }; }
  };
}

export function useStore<S, T>(store: Store<S>, selector: (s: S) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()), () => selector(store.get()));
}
