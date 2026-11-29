export type ServerConnectionStatus = 'waking' | 'online' | 'offline';

type StatusListener = (status: ServerConnectionStatus) => void;

let currentStatus: ServerConnectionStatus = 'waking';
const statusListeners = new Set<StatusListener>();
let inFlightWake: Promise<boolean> | null = null;
let lastCheckedAt = 0;

function notifyStatus() {
  statusListeners.forEach((listener) => listener(currentStatus));
}

export function getServerStatus(): ServerConnectionStatus {
  return currentStatus;
}

export function subscribeServerStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  listener(currentStatus);
  return () => {
    statusListeners.delete(listener);
  };
}

export function markServerOnline() {
  lastCheckedAt = Date.now();
  if (currentStatus !== 'online') {
    currentStatus = 'online';
    notifyStatus();
  }
}

export function markServerOffline() {
  if (currentStatus !== 'offline') {
    currentStatus = 'offline';
    notifyStatus();
  }
}

export async function wakeUpServer(
  getBaseUrl: () => string,
  options?: { force?: boolean; timeoutMs?: number; onOnline?: () => void },
): Promise<boolean> {
  if (inFlightWake) {
    return inFlightWake;
  }

  // Avoid hammering /health if checked very recently and already online
  if (!options?.force && currentStatus === 'online' && Date.now() - lastCheckedAt < 15000) {
    return true;
  }

  if (currentStatus !== 'online') {
    currentStatus = 'waking';
    notifyStatus();
  }

  const baseUrl = getBaseUrl();
  const timeoutMs = options?.timeoutMs ?? 65000;

  inFlightWake = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${baseUrl}/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        markServerOnline();
        options?.onOnline?.();
        return true;
      }
      markServerOffline();
      return false;
    } catch {
      clearTimeout(timer);
      markServerOffline();
      return false;
    } finally {
      inFlightWake = null;
    }
  })();

  return inFlightWake;
}
