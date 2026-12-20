export const SESSION_TOKEN_KEY = "smiu.session.token";
export const SESSION_EMAIL_KEY = "smiu.session.email";

export interface KeyValueStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

/**
 * Lightweight fallback storage. Native builds can pass an adapter backed by
 * SecureStore or AsyncStorage without changing the auth store.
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
