/**
 * Debounced, per-record saving.
 *
 * Edits to one record are merged and sent in order, one request at a time, so a
 * slow early save can never overwrite a later one. A failed patch is kept and
 * merged underneath newer edits; it goes out again on retry or the next edit.
 */
export type QueueStatus = { state: 'saving' | 'saved' } | { state: 'error'; message: string };

export function createPatchQueue<P extends object>(
  send: (id: string, patch: P) => Promise<void>,
  onStatus: (status: QueueStatus) => void
) {
  const pending = new Map<string, P>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const inFlight = new Map<string, Promise<void>>();

  async function flush(id: string): Promise<void> {
    clearTimeout(timers.get(id));
    timers.delete(id);
    const running = inFlight.get(id);
    if (running) {
      await running;
      return flush(id);
    }
    const patch = pending.get(id);
    if (!patch) return;
    pending.delete(id);
    onStatus({ state: 'saving' });

    const request = send(id, patch).then(
      () => {
        inFlight.delete(id);
        if (pending.size === 0 && inFlight.size === 0) onStatus({ state: 'saved' });
      },
      (error: unknown) => {
        inFlight.delete(id);
        pending.set(id, { ...patch, ...pending.get(id) });
        onStatus({
          state: 'error',
          message: error instanceof Error ? error.message : 'Could not save your change.',
        });
      }
    );
    inFlight.set(id, request);
    await request;
  }

  return {
    push(id: string, patch: P, delay = 500) {
      pending.set(id, { ...pending.get(id), ...patch } as P);
      onStatus({ state: 'saving' });
      clearTimeout(timers.get(id));
      timers.set(id, setTimeout(() => void flush(id), delay));
    },
    /** Sends everything waiting, including earlier failures. */
    async flushAll() {
      await Promise.all([...pending.keys()].map(flush));
    },
    /** Forgets unsent edits, e.g. because the record was deleted. */
    drop(id: string) {
      clearTimeout(timers.get(id));
      timers.delete(id);
      pending.delete(id);
    },
    reset() {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
      pending.clear();
    },
    hasPending: () => pending.size > 0 || inFlight.size > 0,
  };
}
