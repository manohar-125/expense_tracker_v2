import { Platform, NativeModules } from 'react-native';
import Constants from 'expo-constants';
import { enqueueMutation } from './syncQueue';
import { appStorage } from './storage';

const AUTH_TOKEN_KEY = '@auth_token';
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

export const API_BASE_URL = getApiBaseUrl();

// Fast in-memory cache for Stale-While-Revalidate (0ms tab switching)
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}
const apiCache = new Map<string, CacheEntry<any>>();
const CACHE_TTL_MS = 20000; // 20 seconds freshness window

export function clearApiCache(endpointPrefix?: string) {
  if (!endpointPrefix) {
    apiCache.clear();
    return;
  }
  for (const key of apiCache.keys()) {
    if (key.includes(endpointPrefix)) {
      apiCache.delete(key);
    }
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

  // If GET and cached and fresh, return cached data immediately
  const cacheKey = `${method}:${endpoint}`;
  if (method === 'GET' && !options?.skipCache) {
    const cached = apiCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.data as T;
    }
  }

  // AbortController to prevent hanging TCP connections
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  const isAuthCredentialRoute = endpoint === '/auth/login' || endpoint === '/auth/register';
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
        apiCache.clear();
        unauthorizedHandler?.();
      }
      throw new HttpStatusError(extractApiErrorMessage(errorText, res.status), res.status);
    }

    const data = await res.json();

    if (method === 'GET') {
      apiCache.set(cacheKey, { data, timestamp: Date.now() });
    } else {
      apiCache.clear();
    }

    return data as T;
  } catch (error: any) {
    clearTimeout(timer);

    const isClientHttpError =
      error instanceof HttpStatusError && error.status >= 400 && error.status < 500;

    if (method === 'GET' && !isClientHttpError) {
      const stale = apiCache.get(cacheKey);
      if (stale) {
        console.warn(`[Network] Offline/timeout for ${endpoint}, using stale cache.`);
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
      apiCache.clear();
      const parsedBody = bodyStr ? JSON.parse(bodyStr) : {};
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
