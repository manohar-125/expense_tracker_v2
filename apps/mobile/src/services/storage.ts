import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { File, Paths } from 'expo-file-system';

const memoryStore = new Map<string, string>();
const KV_FILENAME = 'app-kv-store.json';

function sanitizeKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function getNativeKvFile(): File {
  return new File(Paths.document, KV_FILENAME);
}

async function readNativeBackup(): Promise<Record<string, string>> {
  try {
    const file = getNativeKvFile();
    if (!file.exists) return {};
    const raw = await file.text();
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function writeNativeBackup(updater: (data: Record<string, string>) => void): Promise<void> {
  try {
    const data = await readNativeBackup();
    updater(data);
    getNativeKvFile().write(JSON.stringify(data));
  } catch {
    // Best-effort disk fallback
  }
}

export const appStorage = {
  async getItem(key: string): Promise<string | null> {
    const safeKey = sanitizeKey(key);
    try {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined' && window.localStorage) {
          return window.localStorage.getItem(safeKey) ?? window.localStorage.getItem(key);
        }
        return memoryStore.get(safeKey) || null;
      }

      const secureVal = await SecureStore.getItemAsync(safeKey);
      if (secureVal !== null) {
        memoryStore.set(safeKey, secureVal);
        return secureVal;
      }

      const backup = await readNativeBackup();
      if (backup[safeKey] !== undefined) {
        memoryStore.set(safeKey, backup[safeKey]);
        return backup[safeKey];
      }
      return memoryStore.get(safeKey) || null;
    } catch {
      const backup = await readNativeBackup();
      return backup[safeKey] ?? memoryStore.get(safeKey) ?? null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    const safeKey = sanitizeKey(key);
    memoryStore.set(safeKey, value);
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(safeKey, value);
        }
      } catch {
        // Fallback in memory
      }
      return;
    }

    await writeNativeBackup((data) => {
      data[safeKey] = value;
    });

    try {
      await SecureStore.setItemAsync(safeKey, value);
    } catch {
      // Native file backup already persisted the value
    }
  },

  async removeItem(key: string): Promise<void> {
    const safeKey = sanitizeKey(key);
    memoryStore.delete(safeKey);
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(safeKey);
          window.localStorage.removeItem(key);
        }
      } catch {
        // Ignore storage errors
      }
      return;
    }

    await writeNativeBackup((data) => {
      delete data[safeKey];
    });

    try {
      await SecureStore.deleteItemAsync(safeKey);
    } catch {
      // Ignore SecureStore deletion errors
    }
  },
};
