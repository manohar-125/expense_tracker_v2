import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { authService, AuthUser } from '../services/authService';
import {
  clearApiCache,
  getApiBaseUrl,
  hydrateApiCache,
  markApiCacheStale,
  notifyDataSynced,
  setUnauthorizedHandler,
} from '../services/api';
import { flushSyncQueue, setActiveSyncUserId } from '../services/syncQueue';

interface AuthContextType {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: true,
  login: async () => {},
  register: async () => {},
  logout: async () => {},
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const logout = useCallback(async () => {
    await authService.logout();
    clearApiCache(undefined, true);
    setActiveSyncUserId(null);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void logout();
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [logout]);

  useEffect(() => {
    async function loadAuth() {
      try {
        const storedToken = await authService.getStoredToken();
        const storedUser = await authService.getStoredUser();
        if (storedToken && storedUser) {
          await hydrateApiCache(storedUser.id);
          setActiveSyncUserId(storedUser.id);
          setToken(storedToken);
          setUser(storedUser);
          // Silently verify with backend once online; 401 clears stale session
          authService
            .getMe()
            .then((fresh) => {
              if (fresh) setUser(fresh);
            })
            .catch((err) => {
              if (err?.status === 401) {
                clearApiCache(undefined, true);
                setActiveSyncUserId(null);
                setToken(null);
                setUser(null);
              }
            });
        }
      } catch {
      } finally {
        setIsLoading(false);
      }
    }
    loadAuth();
  }, []);

  const login = async (email: string, password: string) => {
    clearApiCache();
    const res = await authService.login(email, password);
    await hydrateApiCache(res.user.id);
    setActiveSyncUserId(res.user.id);
    setToken(res.token);
    setUser(res.user);
    void flushSyncQueue(getApiBaseUrl, () => {
      markApiCacheStale();
      notifyDataSynced();
    });
  };

  const register = async (email: string, password: string) => {
    clearApiCache();
    const res = await authService.register(email, password);
    await hydrateApiCache(res.user.id);
    setActiveSyncUserId(res.user.id);
    setToken(res.token);
    setUser(res.user);
    void flushSyncQueue(getApiBaseUrl, () => {
      markApiCacheStale();
      notifyDataSynced();
    });
  };

  const refreshProfile = async () => {
    const fresh = await authService.getMe();
    if (fresh) setUser(fresh);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        isLoading,
        login,
        register,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
