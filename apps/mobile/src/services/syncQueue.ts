import { Platform, AppState, AppStateStatus } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { appStorage } from './storage';
import { markServerOffline, markServerOnline, wakeUpServer } from './serverStatus';

export const SYNC_INTERVAL_MS = 3 * 60 * 60 * 1000; // 3 hours
const WEB_STORAGE_KEY = 'finledger_sync_queue_v1';
const WEB_LAST_SYNC_KEY = 'finledger_last_sync_at_v1';
const QUEUE_FILENAME = 'finledger-sync-queue.json';
const AUTH_TOKEN_KEY = 'auth_token';
const AUTH_USER_KEY = 'auth_user';

export interface QueuedMutation {
  id: string;
  userId?: string;
  endpoint: string;
  method: string;
  body?: string;
  headers?: Record<string, string>;
  createdAt: string;
}

type SyncListener = (state: { pendingCount: number; lastSyncAt: string | null; syncing: boolean }) => void;

type IdResolvedHandler = (tempId: string, realId: string) => void;

const listeners = new Set<SyncListener>();
let memoryQueue: QueuedMutation[] = [];
let lastSyncAt: string | null = null;
let isFlushing = false;
let autoSyncStarted = false;
let activeSyncUserId: string | null = null;
let idResolvedHandler: IdResolvedHandler | null = null;

export function setIdResolvedHandler(handler: IdResolvedHandler | null) {
  idResolvedHandler = handler;
}

export function setActiveSyncUserId(userId: string | null) {
  activeSyncUserId = userId;
  notifyListeners();
}

function getNativeQueueFile(): File {
  return new File(Paths.document, QUEUE_FILENAME);
}

async function readQueue(): Promise<QueuedMutation[]> {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(WEB_STORAGE_KEY);
        if (raw) {
          memoryQueue = JSON.parse(raw);
          return memoryQueue;
        }
      }
      return memoryQueue;
    }

    const file = getNativeQueueFile();
    if (!file.exists) {
      return memoryQueue;
    }
    const raw = await file.text();
    memoryQueue = raw ? JSON.parse(raw) : [];
    return memoryQueue;
  } catch {
    return memoryQueue;
  }
}

async function writeQueue(items: QueuedMutation[]): Promise<void> {
  memoryQueue = items;
  try {
    const serialized = JSON.stringify(items);
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(WEB_STORAGE_KEY, serialized);
      }
    } else {
      const file = getNativeQueueFile();
      file.write(serialized);
    }
  } catch {
    // Keep in memory if disk write fails
  }
  notifyListeners();
}

function getPendingCountForActiveUser(): number {
  if (!activeSyncUserId) return 0;
  return memoryQueue.filter((item) => !item.userId || item.userId === activeSyncUserId).length;
}

function notifyListeners() {
  const snapshot = {
    pendingCount: getPendingCountForActiveUser(),
    lastSyncAt,
    syncing: isFlushing,
  };
  listeners.forEach((listener) => listener(snapshot));
}

export function subscribeSyncState(listener: SyncListener): () => void {
  listeners.add(listener);
  void Promise.all([readQueue(), getCurrentAuthContext()]).then(([, auth]) => {
    if (!activeSyncUserId && auth.userId) {
      activeSyncUserId = auth.userId;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage && !lastSyncAt) {
      lastSyncAt = window.localStorage.getItem(WEB_LAST_SYNC_KEY);
    }
    listener({
      pendingCount: getPendingCountForActiveUser(),
      lastSyncAt,
      syncing: isFlushing,
    });
  });
  return () => {
    listeners.delete(listener);
  };
}

async function getCurrentAuthContext(): Promise<{ token: string | null; userId: string | null }> {
  const [token, userJson] = await Promise.all([
    appStorage.getItem(AUTH_TOKEN_KEY),
    appStorage.getItem(AUTH_USER_KEY),
  ]);
  let userId: string | null = null;
  if (userJson) {
    try {
      userId = JSON.parse(userJson)?.id || null;
    } catch {
      userId = null;
    }
  }
  return { token, userId };
}

export async function clearSyncQueue(): Promise<void> {
  await writeQueue([]);
}

export async function enqueueMutation(item: Omit<QueuedMutation, 'id' | 'createdAt'>): Promise<QueuedMutation> {
  const queue = await readQueue();
  const { userId } = await getCurrentAuthContext();
  if (userId && !activeSyncUserId) activeSyncUserId = userId;
  const ownerId = item.userId || userId || undefined;
  const method = item.method.toUpperCase();

  // Fold PUT/PATCH/DELETE targeting an unsynced pending_* temporary ID
  const pendingMatch = item.endpoint.match(/\/(pending_[A-Za-z0-9_]+)$/);
  if (pendingMatch && ['PUT', 'PATCH', 'DELETE'].includes(method)) {
    const tempId = pendingMatch[1];
    const targetIdx = queue.findIndex((q) => q.id === tempId && (!ownerId || q.userId === ownerId));
    if (targetIdx !== -1) {
      if (method === 'DELETE') {
        const nextQueue = queue.filter((q, idx) => idx !== targetIdx && !q.endpoint.endsWith(`/${tempId}`));
        await writeQueue(nextQueue);
        return {
          ...item,
          id: tempId,
          userId: ownerId,
          createdAt: new Date().toISOString(),
        };
      }
      const existing = queue[targetIdx];
      let mergedBody = item.body;
      try {
        const prevObj = existing.body ? JSON.parse(existing.body) : {};
        const patchObj = item.body ? JSON.parse(item.body) : {};
        mergedBody = JSON.stringify({ ...prevObj, ...patchObj });
      } catch {
        // Keep new body if either payload is non-JSON
      }
      const updatedQueue = [...queue];
      updatedQueue[targetIdx] = { ...existing, body: mergedBody };
      await writeQueue(updatedQueue);
      return updatedQueue[targetIdx];
    }
  }

  const entry: QueuedMutation = {
    ...item,
    userId: ownerId,
    id: `pending_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  await writeQueue([...queue, entry]);
  return entry;
}

export async function flushSyncQueue(
  getBaseUrl: () => string,
  onFlushed?: () => void,
): Promise<{ synced: number; remaining: number }> {
  if (isFlushing) {
    return { synced: 0, remaining: getPendingCountForActiveUser() };
  }

  const queue = await readQueue();
  if (queue.length === 0) {
    return { synced: 0, remaining: 0 };
  }

  const { token, userId } = await getCurrentAuthContext();
  if (userId) activeSyncUserId = userId;
  if (!token || !userId) {
    return { synced: 0, remaining: getPendingCountForActiveUser() };
  }

  isFlushing = true;
  notifyListeners();

  const remaining: QueuedMutation[] = [];
  let synced = 0;
  const baseUrl = getBaseUrl();
  const resolvedIds = new Map<string, string>();

  try {
    for (let i = 0; i < queue.length; i++) {
      let item = queue[i];
      if (item.userId && item.userId !== userId) {
        // Keep mutations belonging to other accounts untouched
        remaining.push(item);
        continue;
      }

      // Rewrite endpoint if it still points to a previously resolved tempId
      for (const [tempId, realId] of resolvedIds.entries()) {
        if (item.endpoint.includes(tempId)) {
          item = { ...item, endpoint: item.endpoint.replace(tempId, realId) };
        }
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45000);
      try {
        const res = await fetch(`${baseUrl}${item.endpoint}`, {
          method: item.method,
          body: item.body,
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            ...item.headers,
            Authorization: `Bearer ${token}`,
          },
        });
        clearTimeout(timer);

        if (res.status === 401) {
          remaining.push(...queue.slice(i));
          break;
        }

        if (res.ok) {
          markServerOnline();
          synced++;
          if (item.method.toUpperCase() === 'POST' && item.id.startsWith('pending_')) {
            try {
              const json = await res.json();
              if (json?.id && typeof json.id === 'string') {
                resolvedIds.set(item.id, json.id);
                idResolvedHandler?.(item.id, json.id);
              }
            } catch {
              // Ignore non-JSON bodies
            }
          }
        } else if (res.status >= 400 && res.status < 500) {
          // Drop item on non-retryable 4xx validation error
          markServerOnline();
          synced++;
        } else {
          markServerOffline();
          remaining.push(...queue.slice(i));
          break;
        }
      } catch {
        clearTimeout(timer);
        markServerOffline();
        remaining.push(...queue.slice(i));
        break;
      }
    }

    await writeQueue(remaining);

    if (synced > 0) {
      lastSyncAt = new Date().toISOString();
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(WEB_LAST_SYNC_KEY, lastSyncAt);
      }
      onFlushed?.();
    }
  } finally {
    isFlushing = false;
    notifyListeners();
  }

  return { synced, remaining: getPendingCountForActiveUser() };
}

export async function triggerServerWakeAndSync(
  getBaseUrl: () => string,
  onSyncedOrOnline?: () => void,
  forceWake = false,
): Promise<boolean> {
  const online = await wakeUpServer(getBaseUrl, { force: forceWake });
  if (!online) return false;
  const res = await flushSyncQueue(getBaseUrl, onSyncedOrOnline);
  if (res.synced === 0) {
    onSyncedOrOnline?.();
  }
  return true;
}

export function startAutoSync(getBaseUrl: () => string, onFlushed?: () => void): () => void {
  if (autoSyncStarted) {
    return () => {};
  }
  autoSyncStarted = true;

  // Wake Render server in background on launch, then flush queued mutations and refresh UI
  void triggerServerWakeAndSync(getBaseUrl, onFlushed, true);

  // Periodic sync every 3 hours
  const intervalId = setInterval(() => {
    void triggerServerWakeAndSync(getBaseUrl, onFlushed, true);
  }, SYNC_INTERVAL_MS);

  // Also wake server and flush when app returns to foreground
  const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
    if (nextState === 'active') {
      void triggerServerWakeAndSync(getBaseUrl, onFlushed, true);
    }
  });

  return () => {
    autoSyncStarted = false;
    clearInterval(intervalId);
    appStateSub.remove();
  };
}
