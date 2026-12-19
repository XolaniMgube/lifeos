import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPatchQueue, type QueueStatus } from './patchQueue';

type Patch = { title?: string; notes?: string };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('createPatchQueue', () => {
  it('merges quick edits to one record into a single save', async () => {
    const send = vi.fn(async () => {});
    const queue = createPatchQueue<Patch>(send, () => {});
    queue.push('a', { title: '1' });
    queue.push('a', { title: '2', notes: 'n' });
    await vi.runAllTimersAsync();
    expect(send.mock.calls).toEqual([['a', { title: '2', notes: 'n' }]]);
  });

  it('never runs two saves for one record at the same time', async () => {
    let running = 0;
    let most = 0;
    const order: (string | undefined)[] = [];
    const queue = createPatchQueue<Patch>(async (_id, patch) => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 1000));
      order.push(patch.title);
      running--;
    }, () => {});
    queue.push('a', { title: 'first' }, 0);
    await vi.advanceTimersByTimeAsync(10);
    queue.push('a', { title: 'second' }, 0);
    await vi.runAllTimersAsync();
    expect(most).toBe(1);
    expect(order).toEqual(['first', 'second']);
  });

  it('keeps a failed edit and merges it under newer ones on retry', async () => {
    const statuses: QueueStatus[] = [];
    const sent: Patch[] = [];
    let fail = true;
    const queue = createPatchQueue<Patch>(async (_id, patch) => {
      if (fail) throw new Error('offline');
      sent.push(patch);
    }, (s) => statuses.push(s));
    queue.push('a', { title: 'kept', notes: 'old' }, 0);
    await vi.runAllTimersAsync();
    expect(statuses.at(-1)).toEqual({ state: 'error', message: 'offline' });
    expect(queue.hasPending()).toBe(true);

    fail = false;
    queue.push('a', { notes: 'new' }, 10_000);
    await queue.flushAll();
    expect(sent).toEqual([{ title: 'kept', notes: 'new' }]);
    expect(statuses.at(-1)).toEqual({ state: 'saved' });
    expect(queue.hasPending()).toBe(false);
  });
});
