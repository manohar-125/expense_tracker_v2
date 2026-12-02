import { Platform, NativeModules } from 'react-native';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import { enqueueMutation, setIdResolvedHandler } from './syncQueue';
import { appStorage } from './storage';
import {
  getServerStatus,
  markServerOffline,
  markServerOnline,
  wakeUpServer,
} from './serverStatus';
import {
  applyOptimisticMutationToCache,
  replaceTempIdInCache,
} from './localOptimisticStore';

const AUTH_TOKEN_KEY = 'auth_token';
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

/**
 * Dynamically resolves the API host:
 * 1. Explicit remote HTTPS URL in EXPO_PUBLIC_API_URL (if configured)
 * 2. Web uses localhost
 * 3. Extracts live LAN IP from Expo Metro dev server (adapts automatically across Wi-Fi networks)
 * 4. Fallbacks for Android Emulator (10.0.2.2) and iOS Simulator (localhost)
 */
export function getApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl && envUrl.startsWith('https://')) {
    return envUrl.replace(/\/+$/, '');
  }

  if (Platform.OS === 'web') {
    return envUrl || 'http://localhost:3001';
  }

  // Extract host IP dynamically from Metro bundler URL (handles Wi-Fi IP changes automatically)
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest?.debuggerHost ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost;

  let metroHost: string | null = null;
  if (hostUri) {
    metroHost = hostUri.split(':')[0];
  } else if (NativeModules?.SourceCode?.scriptURL) {
    const match = NativeModules.SourceCode.scriptURL.match(/^https?:\/\/([^:/]+)/);
    if (match?.[1]) {
      metroHost = match[1];
    }
  }

  if (metroHost && metroHost !== 'localhost' && metroHost !== '127.0.0.1') {
    return `http://${metroHost}:3001`;
  }

  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:3001';
  }

  return 'http://localhost:3001';
}

// Persistent + in-memory cache for Stale-While-Revalidate (0ms launch & tab switching)
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}
const apiCache = new Map<string, CacheEntry<any>>();
const CACHE_TTL_MS = 20000; // 20 seconds freshness window
let activeCacheUserId: string | null = null;
const inFlightRevalidations = new Set<string>();
const dataSyncListeners = new Set<() => void>();

export function subscribeDataSync(listener: () => void): () => void {
  dataSyncListeners.add(listener);
  return () => {
    dataSyncListeners.delete(listener);
  };
}

export function notifyDataSynced() {
  dataSyncListeners.forEach((listener) => {
    try {
      listener();
    } catch {}
  });
}

function getCacheStorageKey(userId: string) {
  return `finledger_api_cache_v1_${userId}`;
}

function getNativeCacheFile(userId: string): File {
  return new File(Paths.document, `finledger-api-cache-${userId}.json`);
}

async function persistCacheToDisk() {
  if (!activeCacheUserId) return;
  try {
    const serialized = JSON.stringify(Object.fromEntries(apiCache.entries()));
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(getCacheStorageKey(activeCacheUserId), serialized);
      }
      return;
    }
    const file = getNativeCacheFile(activeCacheUserId);
    file.write(serialized);
  } catch {
    // Keep in-memory cache even if disk persistence fails
  }
}

export async function hydrateApiCache(userId: string): Promise<void> {
  if (!userId) return;
  if (activeCacheUserId === userId && apiCache.size > 0) return;
  activeCacheUserId = userId;
  apiCache.clear();

  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.localStorage) {
        raw = window.localStorage.getItem(getCacheStorageKey(userId));
      }
    } else {
      const file = getNativeCacheFile(userId);
      if (file.exists) {
        raw = await file.text();
      }
    }

    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, CacheEntry<any>>;
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v === 'object' && 'data' in v) {
          // Force background refresh of categories after app startup so schema/preset updates show up
          const timestamp = k.startsWith('GET:/categories') ? 0 : Number(v.timestamp) || 0;
          apiCache.set(k, { data: v.data, timestamp });
        }
      }
    }
  } catch {
    // Ignore corrupt cache files
  }
}

export function markApiCacheStale(endpointPrefix?: string) {
  for (const [key, entry] of apiCache.entries()) {
    if (!endpointPrefix || key.includes(endpointPrefix)) {
      apiCache.set(key, { ...entry, timestamp: 0 });
    }
  }
  void persistCacheToDisk();
}

export function clearApiCache(endpointPrefix?: string, clearDisk = false) {
  if (!endpointPrefix) {
    apiCache.clear();
    if (clearDisk && activeCacheUserId) {
      const uid = activeCacheUserId;
      activeCacheUserId = null;
      try {
        if (Platform.OS === 'web') {
          if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.removeItem(getCacheStorageKey(uid));
          }
        } else {
          const file = getNativeCacheFile(uid);
          if (file.exists) file.delete();
        }
      } catch {}
    }
    return;
  }
  for (const key of apiCache.keys()) {
    if (key.includes(endpointPrefix)) {
      apiCache.delete(key);
    }
  }
  if (clearDisk) {
    void persistCacheToDisk();
  }
}

function extractApiErrorMessage(rawText: string, status: number): string {
  if (!rawText) return `API error: ${status}`;
  try {
    const parsed = JSON.parse(rawText);
    if (Array.isArray(parsed?.message)) {
      return parsed.message.join(', ');
    }
    if (typeof parsed?.message === 'string') {
      return parsed.message;
    }
  } catch {
    // Not JSON, return raw text
  }
  return rawText;
}

export const DEFAULT_API_TIMEOUT_MS = 45000;

function safeParseJson(raw?: string): Record<string, any> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

setIdResolvedHandler((tempId, realId) => {
  if (replaceTempIdInCache(apiCache, tempId, realId)) {
    void persistCacheToDisk();
  }
});

function isQueueableMutation(method: string, endpoint: string): boolean {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return false;
  if (endpoint.startsWith('/auth/') || endpoint === '/expenses/parse-text') return false;
  return true;
}

class HttpStatusError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export async function fetchFromApi<T>(
  endpoint: string,
  options?: RequestInit & { skipCache?: boolean; timeoutMs?: number },
): Promise<T> {
  const method = (options?.method || 'GET').toUpperCase();
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${endpoint}`;
  const timeoutMs = options?.timeoutMs || DEFAULT_API_TIMEOUT_MS;
  const isAuthCredentialRoute = endpoint === '/auth/login' || endpoint === '/auth/register';
  const isHealthRoute = endpoint === '/health';
  const isUserAuthCheck = endpoint === '/auth/me';

  const cacheKey = `${method}:${endpoint}`;
  const cached = method === 'GET' ? apiCache.get(cacheKey) : undefined;

  // 1. Instant local-first read: return cached data immediately on launch/tab switch,
  //    and revalidate in background when server is online (or wake server if asleep).
  if (method === 'GET' && !options?.skipCache && !isHealthRoute && !isUserAuthCheck && cached) {
    const isFresh = Date.now() - cached.timestamp < CACHE_TTL_MS;
    if (!isFresh) {
      if (getServerStatus() === 'online' && !inFlightRevalidations.has(cacheKey)) {
        inFlightRevalidations.add(cacheKey);
        void fetchFromApi<T>(endpoint, { ...options, skipCache: true })
          .then(() => notifyDataSynced())
          .catch(() => {})
          .finally(() => {
            inFlightRevalidations.delete(cacheKey);
          });
      } else if (getServerStatus() !== 'online') {
        void wakeUpServer(getApiBaseUrl, {
          onOnline: () => {
            markApiCacheStale();
            notifyDataSynced();
          },
        });
      }
    }
    return cached.data as T;
  }

  // 2. If server is waking up or offline, queue mutations immediately (0ms) & update local cache
  if (isQueueableMutation(method, endpoint) && getServerStatus() !== 'online') {
    const bodyStr = typeof options?.body === 'string' ? options.body : undefined;
    const queued = await enqueueMutation({
      endpoint,
      method,
      body: bodyStr,
      headers: options?.headers as Record<string, string> | undefined,
    });
    applyOptimisticMutationToCache(apiCache, endpoint, method, bodyStr, queued.id);
    void persistCacheToDisk();
    notifyDataSynced();
    void wakeUpServer(getApiBaseUrl);
    const parsedBody = safeParseJson(bodyStr);
    return { ...parsedBody, id: queued.id, _queuedOffline: true } as T;
  }

  // AbortController to prevent hanging TCP connections
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  const existingHeaders = (options?.headers || {}) as Record<string, string>;
  let authHeaders: Record<string, string> = {};
  if (!isAuthCredentialRoute && !existingHeaders.Authorization && !existingHeaders.authorization) {
    const token = await appStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
      authHeaders = { Authorization: `Bearer ${token}` };
    }
  }

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
        ...existingHeaders,
      },
    });

    clearTimeout(timer);

    if (!res.ok) {
      const errorText = await res.text();
      if (res.status === 401 && !isAuthCredentialRoute) {
        clearApiCache(undefined, true);
        unauthorizedHandler?.();
      }
      throw new HttpStatusError(extractApiErrorMessage(errorText, res.status), res.status);
    }

    const data = await res.json();
    markServerOnline();

    if (method === 'GET' && !isHealthRoute && !isUserAuthCheck) {
      apiCache.set(cacheKey, { data, timestamp: Date.now() });
      void persistCacheToDisk();
    } else if (method !== 'GET' && !isAuthCredentialRoute) {
      applyOptimisticMutationToCache(
        apiCache,
        endpoint,
        method,
        typeof options?.body === 'string' ? options.body : undefined,
        data?.id,
      );
      markApiCacheStale();
      notifyDataSynced();
    }

    return data as T;
  } catch (error: any) {
    clearTimeout(timer);

    const isClientHttpError =
      error instanceof HttpStatusError && error.status >= 400 && error.status < 500;

    if (!isClientHttpError) {
      markServerOffline();
    }

    if (method === 'GET' && !isClientHttpError) {
      const stale = apiCache.get(cacheKey);
      if (stale) {
        console.warn(`[Network] Offline/timeout for ${endpoint}, using local cache.`);
        return stale.data as T;
      }
    }

    const isRetryableNetworkFailure = !isClientHttpError;

    if (isRetryableNetworkFailure && isQueueableMutation(method, endpoint)) {
      const bodyStr = typeof options?.body === 'string' ? options.body : undefined;
      const queued = await enqueueMutation({
        endpoint,
        method,
        body: bodyStr,
        headers: options?.headers as Record<string, string> | undefined,
      });
      applyOptimisticMutationToCache(apiCache, endpoint, method, bodyStr, queued.id);
      void persistCacheToDisk();
      notifyDataSynced();
      const parsedBody = safeParseJson(bodyStr);
      return { ...parsedBody, id: queued.id, _queuedOffline: true } as T;
    }

    if (
      error?.name === 'AbortError' ||
      error?.message?.toLowerCase().includes('canceled') ||
      error?.message?.toLowerCase().includes('aborted')
    ) {
      throw new Error(`Connection timed out after ${timeoutMs / 1000}s. Check if API server is running at ${baseUrl}`);
    }
    throw error;
  }
}

export function parseAmountInput(raw: string): number {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return NaN;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}
