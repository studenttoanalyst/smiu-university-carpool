import type {
  BlockedUser,
  ProfileUpdateBody,
  UserProfile,
  VerificationRequest,
} from "@smiu/contract";
import {
  ApiError,
  errorMessage,
  type ApiClientContract,
  type CardUploadFile,
} from "../api/client";
import type { SessionPersistence } from "./session";
import { BaseStore } from "./store";

export type AuthStatus = "loading" | "unauthenticated" | "authenticated";

export interface AuthState {
  status: AuthStatus;
  token: string | null;
  email: string | null;
  user: UserProfile | null;
  busy: boolean;
  error: string | null;
  otpSentAt: number | null;
}

export interface AuthStoreDeps {
  client: ApiClientContract;
  persistence: SessionPersistence;
}

export class AuthStore extends BaseStore<AuthState> {
  private readonly client: ApiClientContract;
  private readonly persistence: SessionPersistence;

  constructor(deps: AuthStoreDeps) {
    super({
      status: "loading",
      token: null,
      email: null,
      user: null,
      busy: false,
      error: null,
      otpSentAt: null,
    });
    this.client = deps.client;
    this.persistence = deps.persistence;
  }

  async restore(): Promise<void> {
    this.patchState({ status: "loading", error: null });
    try {
      const token = await this.persistence.loadToken();
      const email = await this.persistence.loadEmail();
      if (!token) {
        this.client.setToken(null);
        this.patchState({
          status: "unauthenticated",
          token: null,
          email,
          user: null,
        });
        return;
      }
      this.client.setToken(token);
      const user = await this.client.getProfile();
      this.patchState({
        status: "authenticated",
        token,
        email,
        user,
        busy: false,
        error: null,
      });
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.isUnauthorized || error.isNotFound)
      ) {
        this.client.setToken(null);
        await this.persistence.clearToken();
      }
      this.patchState({
        status: "unauthenticated",
        token: null,
        user: null,
        busy: false,
        error: error instanceof ApiError && !error.isUnauthorized ? errorMessage(error) : null,
      });
    }
  }

  async requestOtp(email: string): Promise<boolean> {
    const normalized = email.trim();
    this.patchState({ busy: true, error: null });
    try {
      await this.client.requestOtp({ email: normalized });
      this.patchState({
        busy: false,
        email: normalized,
        otpSentAt: Date.now(),
      });
      return true;
    } catch (error) {
      this.patchState({ busy: false, error: errorMessage(error) });
      return false;
    }
  }

  async verifyOtp(email: string, code: string): Promise<UserProfile | null> {
    const normalized = email.trim().toLowerCase();
    this.patchState({ busy: true, error: null });
    try {
      const session = await this.client.verifyOtp({
        email: normalized,
        code: code.trim(),
      });
      this.client.setToken(session.token);
      await this.persistence.saveToken(session.token);
      await this.persistence.saveEmail(normalized);
      this.patchState({
        status: "authenticated",
        token: session.token,
        email: normalized,
        user: session.user,
        otpSentAt: null,
        busy: false,
        error: null,
      });
      return session.user;
    } catch (error) {
      this.patchState({ busy: false, error: errorMessage(error) });
      return null;
    }
  }

  async refreshProfile(): Promise<UserProfile | null> {
    this.patchState({ busy: true, error: null });
    try {
      const user = await this.client.getProfile();
      this.patchState({ user, busy: false, error: null });
      return user;
    } catch (error) {
      this.patchState({ busy: false, error: errorMessage(error) });
      return null;
    }
  }

  async updateProfile(
    body: ProfileUpdateBody,
  ): Promise<UserProfile | null> {
    this.patchState({ busy: true, error: null });
    try {
      const user = await this.client.updateProfile(body);
      this.patchState({ user, busy: false, error: null });
      return user;
    } catch (error) {
      this.patchState({ busy: false, error: errorMessage(error) });
      return null;
    }
  }

  async acceptTerms(): Promise<boolean> {
    const user = await this.updateProfile({
      acceptTerms: true,
      confirmAdult: true,
    });
    return user !== null;
  }

  async listBlockedUsers(): Promise<BlockedUser[]> {
    return this.client.listBlockedUsers();
  }

  async unblockUser(targetUserId: string): Promise<void> {
    await this.client.unblockUser(targetUserId);
  }

  async deleteAccount(): Promise<boolean> {
    this.patchState({ busy: true, error: null });
    try {
      await this.client.deleteAccount();
      this.client.setToken(null);
      await this.persistence.clearSession();
      this.setState({
        status: "unauthenticated",
        token: null,
        email: null,
        user: null,
        busy: false,
        error: null,
        otpSentAt: null,
      });
      return true;
    } catch (error) {
      this.patchState({ busy: false, error: errorMessage(error) });
      return false;
    }
  }

  async uploadCard(
    file: CardUploadFile,
  ): Promise<VerificationRequest | null> {
    this.patchState({ busy: true, error: null });
    try {
      const request = await this.client.uploadCard(file);
      const user = await this.client.getProfile();
      this.patchState({ user, busy: false, error: null });
      return request;
    } catch (error) {
      this.patchState({ busy: false, error: errorMessage(error) });
      return null;
    }
  }

  clearError = (): void => {
    this.patchState({ error: null });
  };

  async logout(): Promise<void> {
    this.patchState({ busy: true, error: null });
    try {
      if (this.state.token) {
        await this.client.logout();
      }
    } catch {
      // Local sign-out must still succeed when the session is already gone.
    } finally {
      this.client.setToken(null);
      await this.persistence.clearSession();
      this.setState({
        status: "unauthenticated",
        token: null,
        email: null,
        user: null,
        busy: false,
        error: null,
        otpSentAt: null,
      });
    }
  }
}
