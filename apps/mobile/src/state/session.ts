import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

export const SESSION_TOKEN_KEY = "smiu.session.token";
export const SESSION_EMAIL_KEY = "smiu.session.email";

export interface KeyValueStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

/**
 * Lightweight fallback storage for unit tests and non-DOM runtimes.
 */
export class InMemoryStorage implements KeyValueStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

/**
 * Native Android/iOS builds persist session tokens in expo-secure-store;
 * Expo web falls back to localStorage.
 */
export function createExpoSecureStorage(): KeyValueStorage {
  if (Platform.OS === "web") {
    return {
      getItem(key) {
        if (typeof globalThis.localStorage === "undefined") return null;
        return globalThis.localStorage.getItem(key);
      },
      setItem(key, value) {
        if (typeof globalThis.localStorage !== "undefined") {
          globalThis.localStorage.setItem(key, value);
        }
      },
      removeItem(key) {
        if (typeof globalThis.localStorage !== "undefined") {
          globalThis.localStorage.removeItem(key);
        }
      },
    };
  }

  return {
    async getItem(key) {
      return SecureStore.getItemAsync(key);
    },
    async setItem(key, value) {
      await SecureStore.setItemAsync(key, value);
    },
    async removeItem(key) {
      await SecureStore.deleteItemAsync(key);
    },
  };
}

export interface SessionPersistence {
  loadToken(): Promise<string | null>;
  saveToken(token: string): Promise<void>;
  clearToken(): Promise<void>;
  loadEmail(): Promise<string | null>;
  saveEmail(email: string): Promise<void>;
  clearSession(): Promise<void>;
}

export function createSessionPersistence(
  storage: KeyValueStorage = new InMemoryStorage(),
): SessionPersistence {
  return {
    async loadToken() {
      return (await storage.getItem(SESSION_TOKEN_KEY)) ?? null;
    },
    async saveToken(token) {
      await storage.setItem(SESSION_TOKEN_KEY, token);
    },
    async clearToken() {
      await storage.removeItem(SESSION_TOKEN_KEY);
    },
    async loadEmail() {
      return (await storage.getItem(SESSION_EMAIL_KEY)) ?? null;
    },
    async saveEmail(email) {
      await storage.setItem(SESSION_EMAIL_KEY, email);
    },
    async clearSession() {
      await storage.removeItem(SESSION_TOKEN_KEY);
      await storage.removeItem(SESSION_EMAIL_KEY);
    },
  };
}
