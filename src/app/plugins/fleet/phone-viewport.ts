import { DestroyRef, Signal, inject, signal } from '@angular/core';

/** Matches the shell phone layout breakpoint. */
const PHONE_QUERIES = [
  '(max-width: 767px)',
  '(orientation: landscape) and (max-height: 500px) and (pointer: coarse)',
] as const;

/** Reactive phone viewport check shared by phone-only flow entry points. */
export function injectIsPhone(): Signal<boolean> {
  const destroyRef = inject(DestroyRef);
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return signal(false).asReadonly();
  }

  const lists = PHONE_QUERIES.map((query) => window.matchMedia(query));
  const matches = () => lists.some((list) => list.matches);
  const isPhone = signal(matches());
  const update = () => isPhone.set(matches());

  for (const list of lists) {
    list.addEventListener('change', update);
  }
  destroyRef.onDestroy(() => {
    for (const list of lists) {
      list.removeEventListener('change', update);
    }
  });

  return isPhone.asReadonly();
}
