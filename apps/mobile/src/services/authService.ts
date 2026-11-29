import { fetchFromApi } from './api';
import { appStorage } from './storage';

export interface AuthUser {
  id: string;
  email: string;
  createdAt?: string;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
}

export const AUTH_TOKEN_KEY = 'auth_token';
export const AUTH_USER_KEY = 'auth_user';

export const authService = {
  async register(email: string, password: string): Promise<AuthResponse> {
    const res = await fetchFromApi<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), password }),
    });
    if (res.token) {
      await appStorage.setItem(AUTH_TOKEN_KEY, res.token);
      await appStorage.setItem(AUTH_USER_KEY, JSON.stringify(res.user));
    }
    return res;
  },

  async login(email: string, password: string): Promise<AuthResponse> {
    const res = await fetchFromApi<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim(), password }),
    });
    if (res.token) {
      await appStorage.setItem(AUTH_TOKEN_KEY, res.token);
      await appStorage.setItem(AUTH_USER_KEY, JSON.stringify(res.user));
    }
    return res;
  },

  async getStoredToken(): Promise<string | null> {
    return appStorage.getItem(AUTH_TOKEN_KEY);
  },

  async getStoredUser(): Promise<AuthUser | null> {
    const str = await appStorage.getItem(AUTH_USER_KEY);
    if (!str) return null;
    try {
      return JSON.parse(str);
    } catch {
      return null;
    }
  },

  async getMe(): Promise<AuthUser | null> {
    const token = await this.getStoredToken();
    if (!token) return null;
    try {
      const user = await fetchFromApi<AuthUser>('/auth/me', {
        skipCache: true,
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      await appStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
      return user;
    } catch (error: any) {
      if (error?.status === 401) {
        await this.logout();
        throw error;
      }
      return null;
    }
  },

  async logout(): Promise<void> {
    await appStorage.removeItem(AUTH_TOKEN_KEY);
    await appStorage.removeItem(AUTH_USER_KEY);
  },
};
