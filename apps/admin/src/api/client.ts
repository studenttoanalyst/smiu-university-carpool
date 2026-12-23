import {
  AdminLoginBodySchema,
  AdminPlaceCreateBodySchema,
  AdminPlaceSuggestionDecisionBodySchema,
  AdminPlaceUpdateBodySchema,
  AdminReportDecisionBodySchema,
  AdminReportEvidenceSchema,
  AdminReportSchema,
  AdminSettingsSchema,
  AdminSettingsUpdateBodySchema,
  AdminTripTakedownBodySchema,
  AdminVerificationItemSchema,
  AdminWeeklyStatsSchema,
  AuditEntrySchema,
  ModerationBodySchema,
  PlaceSchema,
  PlaceSuggestionSchema,
  VerificationDecisionBodySchema,
  type AdminLoginBody,
  type AdminPlaceCreateBody,
  type AdminPlaceSuggestionDecisionBody,
  type AdminPlaceUpdateBody,
  type AdminReport,
  type AdminReportDecisionBody,
  type AdminReportEvidence,
  type AdminSettings,
  type AdminSettingsUpdateBody,
  type AdminTripTakedownBody,
  type AdminVerificationItem,
  type AdminWeeklyStats,
  type AuditEntry,
  type ModerationBody,
  type Place,
  type PlaceSuggestion,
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
      return status >= 500 ? "Internal server error." : "Request failed.";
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
  listReportEvidence(reportId: string): Promise<AdminReportEvidence[]>;
  decideReport(reportId: string, body: AdminReportDecisionBody): Promise<AdminReport>;
  moderate(userId: string, body: ModerationBody): Promise<void>;
  takedownTrip(tripId: string, body?: AdminTripTakedownBody): Promise<void>;
  listPlaces(): Promise<Place[]>;
  createPlace(body: AdminPlaceCreateBody): Promise<Place>;
  updatePlace(placeId: string, body: AdminPlaceUpdateBody): Promise<Place>;
  deletePlace(placeId: string): Promise<void>;
  listPlaceSuggestions(): Promise<PlaceSuggestion[]>;
  decidePlaceSuggestion(
    suggestionId: string,
    body: AdminPlaceSuggestionDecisionBody,
  ): Promise<{ suggestion: PlaceSuggestion; place?: Place }>;
  getSettings(): Promise<AdminSettings>;
  updateSettings(body: AdminSettingsUpdateBody): Promise<AdminSettings>;
  getWeeklyStats(): Promise<AdminWeeklyStats>;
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
      method: "GET" | "POST" | "PATCH" | "DELETE";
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
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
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

    if (response.status === 204 || options.schema === undefined) {
      return undefined as T;
    }

    const data: unknown = await response.json();
    return options.schema.parse(data);
  }

  async login(
    body: AdminLoginBody,
  ): Promise<{ user: { id: string; fullName: string } }> {
    const parsed = AdminLoginBodySchema.parse(body);
    return this.request("/admin/auth/login", {
      method: "POST",
      body: parsed,
      schema: z.object({
        user: z.object({ id: z.uuid(), fullName: z.string() }),
      }),
    });
  }

  async logout(): Promise<void> {}

  async listVerifications(): Promise<AdminVerificationItem[]> {
    return this.request("/admin/verifications", {
      method: "GET",
      schema: z.array(AdminVerificationItemSchema),
    });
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
    await this.request(
      `/admin/verifications/${encodeURIComponent(verificationId)}/decision`,
      { method: "POST", body: parsed },
    );
  }

  async listReports(): Promise<AdminReport[]> {
    return this.request("/admin/reports", {
      method: "GET",
      schema: z.array(AdminReportSchema),
    });
  }

  async listReportEvidence(reportId: string): Promise<AdminReportEvidence[]> {
    return this.request(`/admin/reports/${encodeURIComponent(reportId)}/evidence`, {
      method: "GET",
      schema: z.array(AdminReportEvidenceSchema),
    });
  }

  async decideReport(
    reportId: string,
    body: AdminReportDecisionBody,
  ): Promise<AdminReport> {
    const parsed = AdminReportDecisionBodySchema.parse(body);
    return this.request(`/admin/reports/${encodeURIComponent(reportId)}/decision`, {
      method: "POST",
      body: parsed,
      schema: AdminReportSchema,
    });
  }

  async moderate(userId: string, body: ModerationBody): Promise<void> {
    const parsed = ModerationBodySchema.parse(body);
    await this.request(`/admin/users/${encodeURIComponent(userId)}/moderate`, {
      method: "POST",
      body: parsed,
    });
  }

  async takedownTrip(
    tripId: string,
    body: AdminTripTakedownBody = {},
  ): Promise<void> {
    const parsed = AdminTripTakedownBodySchema.parse(body);
    await this.request(`/admin/trips/${encodeURIComponent(tripId)}/takedown`, {
      method: "POST",
      body: parsed,
    });
  }

  async listPlaces(): Promise<Place[]> {
    return this.request("/admin/places", {
      method: "GET",
      schema: z.array(PlaceSchema),
    });
  }

  async createPlace(body: AdminPlaceCreateBody): Promise<Place> {
    const parsed = AdminPlaceCreateBodySchema.parse(body);
    return this.request("/admin/places", {
      method: "POST",
      body: parsed,
      schema: PlaceSchema,
    });
  }

  async updatePlace(
    placeId: string,
    body: AdminPlaceUpdateBody,
  ): Promise<Place> {
    const parsed = AdminPlaceUpdateBodySchema.parse(body);
    return this.request(`/admin/places/${encodeURIComponent(placeId)}`, {
      method: "PATCH",
      body: parsed,
      schema: PlaceSchema,
    });
  }

  async deletePlace(placeId: string): Promise<void> {
    await this.request(`/admin/places/${encodeURIComponent(placeId)}`, {
      method: "DELETE",
    });
  }

  async listPlaceSuggestions(): Promise<PlaceSuggestion[]> {
    return this.request("/admin/places/suggestions", {
      method: "GET",
      schema: z.array(PlaceSuggestionSchema),
    });
  }

  async decidePlaceSuggestion(
    suggestionId: string,
    body: AdminPlaceSuggestionDecisionBody,
  ): Promise<{ suggestion: PlaceSuggestion; place?: Place }> {
    const parsed = AdminPlaceSuggestionDecisionBodySchema.parse(body);
    return this.request(
      `/admin/places/suggestions/${encodeURIComponent(suggestionId)}/decision`,
      {
        method: "POST",
        body: parsed,
        schema: z.object({
          suggestion: PlaceSuggestionSchema,
          place: PlaceSchema.optional(),
        }),
      },
    );
  }

  async getSettings(): Promise<AdminSettings> {
    return this.request("/admin/settings", {
      method: "GET",
      schema: AdminSettingsSchema,
    });
  }

  async updateSettings(body: AdminSettingsUpdateBody): Promise<AdminSettings> {
    const parsed = AdminSettingsUpdateBodySchema.parse(body);
    return this.request("/admin/settings", {
      method: "PATCH",
      body: parsed,
      schema: AdminSettingsSchema,
    });
  }

  async getWeeklyStats(): Promise<AdminWeeklyStats> {
    return this.request("/admin/stats", {
      method: "GET",
      schema: AdminWeeklyStatsSchema,
    });
  }

  async listAuditLog(limit?: number): Promise<AuditEntry[]> {
    const path =
      limit !== undefined
        ? `/admin/audit-log?limit=${encodeURIComponent(limit)}`
        : "/admin/audit-log";
    return this.request(path, {
      method: "GET",
      schema: z.array(AuditEntrySchema),
    });
  }
}

export function createAdminApiClient(
  options: AdminApiClientOptions = {},
): AdminApiClient {
  return new AdminApiClient(options);
}
