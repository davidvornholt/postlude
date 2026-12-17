import type { createPool } from '@postlude/db/connections';

type Pool = ReturnType<typeof createPool>;
type Subscriber = {
  readonly ready: () => void;
  readonly changed: (date: string) => void;
  readonly close: () => void;
};

/**
 * LISTEN belongs to a Postgres session. All tabs share one checkout from
 * the server's two-slot pg pool, leaving the other available for auth.
 * Destroy the session on release so a later borrower never inherits LISTEN.
 */
export const journalListener = (pool: Pool) => {
  const subscribers = new Set<Subscriber>();
  let stop: (() => void) | undefined;
  let listening = false;

  const start = () => {
    let stopped = false;
    let release: (() => void) | undefined;
    const finish = () => {
      if (stopped) {
        return;
      }
      stopped = true;
      listening = false;
      stop = undefined;
      release?.();
      // EventSource reconnects when the stream ends. Each new subscription
      // reads current data once LISTEN is in place, covering the gap.
      for (const subscriber of subscribers) {
        subscriber.close();
      }
      subscribers.clear();
    };
    stop = finish;
    const connect = async () => {
      const client = await pool.connect();
      if (stopped) {
        client.release(true);
        return;
      }
      release = () => client.release(true);
      client.on('error', finish);
      client.on('end', finish);
      client.on('notification', ({ channel, payload }) => {
        if (
          !stopped &&
          channel === 'journal_changes' &&
          payload !== undefined
        ) {
          for (const subscriber of subscribers) {
            subscriber.changed(payload);
          }
        }
      });
      await client.query('LISTEN journal_changes');
      if (!stopped) {
        listening = true;
        for (const subscriber of subscribers) {
          subscriber.ready();
        }
      }
    };
    connect().catch(finish);
  };

  return {
    subscribe(subscriber: Subscriber) {
      subscribers.add(subscriber);
      if (listening) {
        subscriber.ready();
      } else if (stop === undefined) {
        start();
      }
      return () => {
        subscribers.delete(subscriber);
        if (subscribers.size === 0) {
          stop?.();
        }
      };
    },
    close: () => stop?.(),
  };
};
