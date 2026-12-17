import { authClient } from '#/shared/auth/auth-client.ts';
import { isJournalDate, type JournalDate } from './journal-day.ts';

type Refresh = (date?: JournalDate) => Promise<void>;

const listeners = new Set<Refresh>();
let source: EventSource | undefined;
let ready = false;
let reconnect: ReturnType<typeof setTimeout> | undefined;
const retryMs = 3000;
const maxRetryMs = 60_000;
let reconnectMs = retryMs;

// EventSource hides the HTTP status. Only a confirmed sign-out should
// stop retries, since the same outage can also affect the session check.
const sessionEnded = async () => {
  const unauthorized = 401;
  const timeoutMs = 10_000;
  try {
    const { data, error } = await authClient.getSession({
      fetchOptions: { signal: AbortSignal.timeout(timeoutMs) },
    });
    return error === null ? data === null : error.status === unauthorized;
  } catch {
    return false;
  }
};

// A transient read failure need not interrupt the event stream. Retry that
// one read once, since there may be no further events for the day.
export const refreshJournalView = (listener: Refresh, date?: JournalDate) => {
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
    refreshJournalView(listener, date);
  }
};

const disconnect = () => {
  clearTimeout(reconnect);
  reconnect = undefined;
  source?.close();
  source = undefined;
  ready = false;
};

const connect = () => {
  if (listeners.size === 0 || document.hidden || source !== undefined) {
    return;
  }
  clearTimeout(reconnect);
  reconnect = undefined;
  const events = new EventSource('/api/journal-events');
  source = events;
  // Only the server knows when LISTEN is active. Reconcile after that point
  // on every connection, including the gap after the route's initial read.
  events.addEventListener('ready', () => {
    ready = true;
    reconnectMs = retryMs;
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
      const timer = setTimeout(async () => {
        if (!(await sessionEnded()) && reconnect === timer) {
          connect();
        }
      }, reconnectMs);
      reconnect = timer;
      reconnectMs = Math.min(reconnectMs * 2, maxRetryMs);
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
    refreshJournalView(listener);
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
