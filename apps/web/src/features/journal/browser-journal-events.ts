import { authClient } from '#/shared/auth/auth-client.ts';
import { isJournalDate, type JournalDate } from './journal-day.ts';

type Refresh = (date?: JournalDate) => Promise<void>;

const listeners = new Set<Refresh>();
const returnListeners = new Set<() => void>();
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
      const connectAgain = async () => {
        if (!(await sessionEnded()) && reconnect === timer) {
          connect();
        }
      };
      const timer = setTimeout(() => void connectAgain(), reconnectMs);
      reconnect = timer;
      reconnectMs = Math.min(reconnectMs * 2, maxRetryMs);
    }
  };
};

// Coming back to a tab fires several events at once, which are one return.
const sameReturnMs = 500;
let returnedAt = Number.NEGATIVE_INFINITY;

const returned = () => {
  const now = Date.now();
  const same = now >= returnedAt && now - returnedAt < sameReturnMs;
  if (document.hidden || same) {
    return;
  }
  returnedAt = now;
  for (const listener of returnListeners) {
    listener();
  }
};

// A computer that sleeps with the page in view may wake without any event,
// and with a stream that died without an error. Its timers stop meanwhile, so
// a gap between two checks far above their interval is a sleep. A press checks
// too, because it can come before the first timer.
const wakeCheckMs = 1000;
const sleptMs = 15_000;
let awakeAt = 0;
let wakeChecks: ReturnType<typeof setInterval> | undefined;

const checkForWake = () => {
  const now = Date.now();
  const slept = now - awakeAt > sleptMs;
  awakeAt = now;
  if (slept && !document.hidden) {
    returned();
    disconnect();
    connect();
  }
};

const visibilityChanged = () => {
  if (document.hidden) {
    disconnect();
  } else {
    // Hidden tabs' timers are slowed down, which is not a sleep.
    awakeAt = Date.now();
    returned();
    connect();
  }
};

const pageShown = ({ persisted }: PageTransitionEvent) => {
  if (persisted) {
    awakeAt = Date.now();
    returned();
  }
  connect();
};

const focused = () => {
  returned();
  if (ready) {
    refresh();
  } else {
    connect();
  }
};

/**
 * Share a stream while at least one visible view needs live journal data.
 * `onReturn` is called at once when the reader comes back to the page after
 * time in which it may have missed a change.
 */
export const subscribeToJournal = (
  listener: Refresh,
  onReturn?: () => void,
) => {
  listeners.add(listener);
  if (onReturn !== undefined) {
    returnListeners.add(onReturn);
  }
  if (listeners.size === 1) {
    awakeAt = Date.now();
    wakeChecks = setInterval(checkForWake, wakeCheckMs);
    globalThis.addEventListener('keydown', checkForWake, true);
    globalThis.addEventListener('pointerdown', checkForWake, true);
    document.addEventListener('visibilitychange', visibilityChanged);
    window.addEventListener('focus', focused);
    globalThis.addEventListener('online', focused);
    window.addEventListener('pagehide', disconnect);
    window.addEventListener('pageshow', pageShown);
    connect();
  } else if (ready) {
    refreshJournalView(listener);
  }
  return () => {
    listeners.delete(listener);
    if (onReturn !== undefined) {
      returnListeners.delete(onReturn);
    }
    if (listeners.size === 0) {
      clearInterval(wakeChecks);
      globalThis.removeEventListener('keydown', checkForWake, true);
      globalThis.removeEventListener('pointerdown', checkForWake, true);
      document.removeEventListener('visibilitychange', visibilityChanged);
      window.removeEventListener('focus', focused);
      globalThis.removeEventListener('online', focused);
      window.removeEventListener('pagehide', disconnect);
      window.removeEventListener('pageshow', pageShown);
      disconnect();
    }
  };
};
