import { EventEmitter } from 'node:events';
import type { Response } from 'express';
import { HttpError } from '../http/errors.js';

const HEARTBEAT_MS = 25_000;
const MAX_STREAMS_PER_RESTAURANT = 500;

export interface Change {
  about: 'menu' | 'orders' | 'reservations' | 'stays';
  /** The table or stay whose orders changed. */
  placeId?: string | null;
}

/**
 * Tells open pages that something changed, so they load it again through the normal, checked
 * routes. The signal itself carries no data, so it can never show anyone too much.
 *
 * Signals stay inside this process. Several API servers would need PostgreSQL LISTEN/NOTIFY.
 */
export function createLive() {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(0);

  return {
    publish(restaurantId: string, change: Change) {
      emitter.emit(restaurantId, change);
    },

    /** Keeps the connection open and sends a signal for every change that matters here. */
    stream(res: Response, restaurantId: string, matters: (change: Change) => boolean) {
      if (emitter.listenerCount(restaurantId) >= MAX_STREAMS_PER_RESTAURANT) {
        throw new HttpError(503, 'BUSY', 'Too many live pages are open.');
      }
      const listener = (change: Change) => {
        if (matters(change)) res.write('data: changed\n\n');
      };
      const heartbeat = setInterval(() => res.write(': still here\n\n'), HEARTBEAT_MS);

      emitter.on(restaurantId, listener);
      res.on('close', () => {
        clearInterval(heartbeat);
        emitter.off(restaurantId, listener);
      });
      res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
      res.write('retry: 3000\n\n');
    },
  };
}

export type Live = ReturnType<typeof createLive>;
