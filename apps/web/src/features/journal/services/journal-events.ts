import { hasAuthorizedSession } from '#/shared/auth/session.ts';
import { journalChanges } from '#/shared/db/database.ts';
import { isJournalDate } from '../journal-day.ts';

// Keep idle streams alive through Bun and the reverse proxy.
const heartbeatMs = 5000;
const encoder = new TextEncoder();

export const journalEvents = (request: Request): Response => {
  let cancel: (() => void) | undefined;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      // eslint-disable-next-line prefer-const -- `cleanup` can read it before it is set.
      let unsubscribe: (() => void) | undefined;
      const send = (message: string) => {
        if (!closed) {
          controller.enqueue(encoder.encode(message));
        }
      };
      const heartbeat = setInterval(() => send(': alive\n\n'), heartbeatMs);
      const cleanup = () => {
        closed = true;
        clearInterval(heartbeat);
        request.signal.removeEventListener('abort', close);
        unsubscribe?.();
      };
      const close = () => {
        if (!closed) {
          cleanup();
          controller.close();
        }
      };
      cancel = cleanup;
      if (request.signal.aborted) {
        close();
        return;
      }
      request.signal.addEventListener('abort', close);
      send(': connected\n\n');
      unsubscribe = journalChanges.subscribe({
        close,
        ready: () => send('event: ready\ndata: ready\n\n'),
        changed: (date) => {
          if (!isJournalDate(date)) {
            return;
          }
          // The session could have expired since the stream opened.
          hasAuthorizedSession(request.headers).then((authorized) => {
            if (authorized) {
              send(`data: ${date}\n\n`);
            } else {
              close();
            }
          }, close);
        },
      });
    },
    cancel: () => cancel?.(),
  });
  return new Response(body, {
    headers: {
      'content-type': 'text/event-stream',
      'x-accel-buffering': 'no',
    },
  });
};
