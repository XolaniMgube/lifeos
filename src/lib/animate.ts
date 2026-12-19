import { flushSync } from 'react-dom';

/** Applies a change as a view transition, or directly where that is not possible. */
export function animate(change: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
  const transition = document.startViewTransition(() => flushSync(change));
  // Skipped animations reject; the change itself has still been made.
  transition.ready.catch(() => {});
}
