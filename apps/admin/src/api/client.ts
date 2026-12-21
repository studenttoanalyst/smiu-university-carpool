import {
  AdminLoginBodySchema,
  AdminVerificationItemSchema,
  AdminReportSchema,
  AuditEntrySchema,
  ModerationBodySchema,
  VerificationDecisionBodySchema,
  type AdminLoginBody,
  type AdminVerificationItem,
  type AdminReport,
  type AuditEntry,
  type ModerationBody,
  type VerificationDecisionBody,
} from "@smiu/contract";
import { z } from "zod";

export const DEFAULT_API_BASE_URL = "http://localhost:3000/api/v1";

export interface ApiError {
  code: string;
  message: string;
  statusCode: number;
}

export function resolveApiBaseUrl(explicit?: string): string {
  const fromEnv =
    typeof process !== "undefined" && process.env
      ? process.env.VITE_API_URL
      : undefined;
  const chosen =
    explicit !== undefined && explicit.trim().length > 0
      ? explicit
      : fromEnv !== undefined && fromEnv.trim().length > 0
        ? fromEnv
        : DEFAULT_API_BASE_URL;
  return chosen.trim().replace(/\/+$/, "");
}

function fallbackCodeForStatus(status: number): string {
  switch (status) {
    case 400:
      return "BAD_REQUEST";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 409:
      return "CONFLICT";
    case 429:
      return "TOO_MANY_REQUESTS";
    default:
      return status >= 500 ? "INTERNAL" : "BAD_REQUEST";
  }
}

function fallbackMessageForStatus(status: number): string {
  switch (status) {
    case 400:
      return "Invalid request.";
    case 401:
      return "Authentication required.";
    case 403:
      return "Forbidden.";
    case 404:
      return "Resource not found.";
    case 409:
      return "Conflict.";
    case 429:
      return "Too many requests. Try again later.";
    default:
      return status >= 500
        ? "Internal server error."
        : "Request failed.";
  }
}

export class AdminApiError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(message: string, code: string, statusCode: number) {
    super(message);
    this.name = "AdminApiError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function isApiError(error: unknown): error is AdminApiError {
  return error instanceof AdminApiError;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

export interface AdminApiClientOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export interface AdminApiClientContract {
  readonly baseUrl: string;
  login(body: AdminLoginBody): Promise<{ user: { id: string; fullName: string } }>;
  logout(): Promise<void>;
  listVerifications(): Promise<AdminVerificationItem[]>;
  viewCard(verificationId: string): Promise<{ bytes: ArrayBuffer; contentType: string }>;
  decideVerification(verificationId: string, body: VerificationDecisionBody): Promise<void>;
  listReports(): Promise<AdminReport[]>;
  moderate(userId: string, body: ModerationBody): Promise<void>;
  listAuditLog(limit?: number): Promise<AuditEntry[]>;
}

export class AdminApiClient implements AdminApiClientContract {
  readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: AdminApiClientOptions = {}) {
    this.baseUrl = resolveApiBaseUrl(options.baseUrl);
    this.fetchImpl =
      options.fetchImpl ??
      ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  }

  private async request<T>(
    path: string,
    options: {
      method: "GET" | "POST";
      body?: unknown;
      schema?: z.ZodType<T>;
    },
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = { Accept: "application/json" };
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const response = await this.fetchImpl(url, {
      method: options.method,
      headers,
      credentials: "include",
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    });

    if (!response.ok) {
      let message = fallbackMessageForStatus(response.status);
      try {
        const raw = await response.text();
        if (raw.length > 0) {
          const parsed = JSON.parse(raw) as { message?: string; code?: string };
          if (parsed.message) message = parsed.message;
        }
      } catch {
        // ignore
      }
      throw new AdminApiError(
        message,
        fallbackCodeForStatus(response.status),
        response.status,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    if (options.schema === undefined) {
      return undefined as T;
    }

    const data: unknown = await response.json();
    return options.schema.parse(data);
  }

  async login(
    body: AdminLoginBody,
  ): Promise<{ user: { id: string; fullName: string } }> {
    const parsed = AdminLoginBodySchema.parse(body);
    const response = await this.fetchImpl(`${this.baseUrl}/admin/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "include",
      body: JSON.stringify(parsed),
    });

    if (!response.ok) {
      let message = fallbackMessageForStatus(response.status);
      try {
        const raw = await response.text();
        if (raw.length > 0) {
          const parsed = JSON.parse(raw) as { message?: string };
          if (parsed.message) message = parsed.message;
        }
      } catch {
        // ignore
      }
      throw new AdminApiError(
        message,
        fallbackCodeForStatus(response.status),
        response.status,
      );
    }

    const data: unknown = await response.json();
    const schema = z.object({
      user: z.object({ id: z.uuid(), fullName: z.string() }),
    });
    return schema.parse(data);
  }

  async logout(): Promise<void> {
    // No dedicated logout endpoint; just clear client-side state.
    // The cookie will expire server-side.
  }

  async listVerifications(): Promise<AdminVerificationItem[]> {
    return this.request<AdminVerificationItem[]>(
      "/admin/verifications",
      { method: "GET", schema: z.array(AdminVerificationItemSchema) },
    );
  }

  async viewCard(
    verificationId: string,
  ): Promise<{ bytes: ArrayBuffer; contentType: string }> {
    const url = `${this.baseUrl}/admin/verifications/${encodeURIComponent(verificationId)}/card`;
    const response = await this.fetchImpl(url, {
      method: "GET",
      credentials: "include",
    });
    if (!response.ok) {
      throw new AdminApiError(
        fallbackMessageForStatus(response.status),
        fallbackCodeForStatus(response.status),
        response.status,
      );
    }
    const contentType = response.headers.get("Content-Type") ?? "image/jpeg";
    const bytes = await response.arrayBuffer();
    return { bytes, contentType };
  }

  async decideVerification(
    verificationId: string,
    body: VerificationDecisionBody,
  ): Promise<void> {
    const parsed = VerificationDecisionBodySchema.parse(body);
    await this.request<void>(
      `/admin/verifications/${encodeURIComponent(verificationId)}/decision`,
      { method: "POST", body: parsed },
    );
  }

  async listReports(): Promise<AdminReport[]> {
    return this.request<AdminReport[]>(
      "/admin/reports",
      { method: "GET", schema: z.array(AdminReportSchema) },
    );
  }

  async moderate(userId: string, body: ModerationBody): Promise<void> {
    const parsed = ModerationBodySchema.parse(body);
    await this.request<void>(
      `/admin/users/${encodeURIComponent(userId)}/moderate`,
      { method: "POST", body: parsed },
    );
  }

  async listAuditLog(limit?: number): Promise<AuditEntry[]> {
    const path =
      limit !== undefined
        ? `/admin/audit-log?limit=${encodeURIComponent(limit)}`
        : "/admin/audit-log";
    return this.request<AuditEntry[]>(
      path,
      { method: "GET", schema: z.array(AuditEntrySchema) },
    );
  }
}

export function createAdminApiClient(
  options: AdminApiClientOptions = {},
): AdminApiClient {
  return new AdminApiClient(options);
}
