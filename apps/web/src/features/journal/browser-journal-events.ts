import { isJournalDate, type JournalDate } from './journal-day.ts';

type Refresh = (date?: JournalDate) => Promise<void>;

const listeners = new Set<Refresh>();
let source: EventSource | undefined;
let ready = false;
let reconnect: ReturnType<typeof setTimeout> | undefined;
const retryMs = 3000;
let retried = false;

// A transient read failure need not interrupt the event stream. Retry that
// one read once, since there may be no further events for the day.
const deliver = (listener: Refresh, date?: JournalDate) => {
  const retry = () => {
    if (listeners.has(listener) && !document.hidden) {
      listener(date).catch(() => undefined);
    }
  };
  listener(date).catch(() => {
    setTimeout(retry, retryMs);
  });
};

const refresh = (date?: JournalDate) => {
  for (const listener of listeners) {
    deliver(listener, date);
  }
};

const disconnect = () => {
  clearTimeout(reconnect);
  source?.close();
  source = undefined;
  ready = false;
};

const connect = () => {
  if (listeners.size === 0 || document.hidden || source !== undefined) {
    return;
  }
  clearTimeout(reconnect);
  const events = new EventSource('/api/journal-events');
  source = events;
  // Only the server knows when LISTEN is active. Reconcile after that point
  // on every connection, including the gap after the route's initial read.
  events.addEventListener('ready', () => {
    ready = true;
    retried = false;
    refresh();
  });
  events.onmessage = ({ data }) => {
    if (typeof data === 'string' && isJournalDate(data)) {
      refresh(data);
    }
  };
  events.onerror = () => {
    ready = false;
    // EventSource retries interrupted streams itself, but stops on an HTTP
    // error such as a proxy returning 502 during a deployment.
    if (events.readyState === EventSource.CLOSED) {
      disconnect();
      if (!retried) {
        retried = true;
        reconnect = setTimeout(connect, retryMs);
      }
    }
  };
};

const visibilityChanged = () => {
  if (document.hidden) {
    disconnect();
  } else {
    connect();
  }
};

const focused = () => {
  if (ready) {
    refresh();
  } else {
    connect();
  }
};

/** Share a stream while at least one visible view needs live journal data. */
export const subscribeToJournal = (listener: Refresh) => {
  listeners.add(listener);
  if (listeners.size === 1) {
    document.addEventListener('visibilitychange', visibilityChanged);
    window.addEventListener('focus', focused);
    globalThis.addEventListener('online', focused);
    window.addEventListener('pagehide', disconnect);
    window.addEventListener('pageshow', connect);
    connect();
  } else if (ready) {
    deliver(listener);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      document.removeEventListener('visibilitychange', visibilityChanged);
      window.removeEventListener('focus', focused);
      globalThis.removeEventListener('online', focused);
      window.removeEventListener('pagehide', disconnect);
      window.removeEventListener('pageshow', connect);
      disconnect();
    }
  };
};
