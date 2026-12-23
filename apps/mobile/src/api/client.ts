import {
  BlockBodySchema,
  BlockedUserSchema,
  ChatMessageBodySchema,
  ChatMessageSchema,
  ChatMessagesQuerySchema,
  ConversationSchema,
  ErrorResponseSchema,
  NotificationListResponseSchema,
  ReportBodySchema,
  OtpRequestBodySchema,
  OtpVerifyBodySchema,
  PlaceSchema,
  PlaceSearchQuerySchema,
  PlaceSuggestionBodySchema,
  PlaceSuggestionSchema,
  ProfileUpdateBodySchema,
  SeatRequestBodySchema,
  SeatRequestSchema,
  SessionResponseSchema,
  TripCreateBodySchema,
  TripSearchQuerySchema,
  TripSearchResponseSchema,
  TripSummarySchema,
  TripUpdateBodySchema,
  UserProfileSchema,
  VerificationRequestSchema,
  type BlockBody,
  type BlockedUser,
  type ChatMessage,
  type ChatMessageBody,
  type ChatMessagesQuery,
  type Conversation,
  type ErrorResponse,
  type NotificationListResponse,
  type OtpRequestBody,
  type OtpVerifyBody,
  type Place,
  type PlaceSearchQuery,
  type ReportBody,
  type PlaceSuggestion,
  type PlaceSuggestionBody,
  type ProfileUpdateBody,
  type SeatRequestBody,
  type SeatRequest,
  type SessionResponse,
  type TripCreateBody,
  type TripSearchQuery,
  type TripSearchResponse,
  type TripSummary,
  type TripUpdateBody,
  type UserProfile,
  type VerificationRequest,
} from "@smiu/contract";
import { z } from "zod";

export const DEFAULT_API_BASE_URL = "http://localhost:3000/api/v1";

/** Structural validator shared by contract Zod schemas. */
export interface Schema<T> {
  parse(input: unknown): T;
}

const AcceptedResponseSchema = z.object({ accepted: z.literal(true) });

function stripApiV1Suffix(url: string): string {
  let trimmed = url.trim().replace(/\/+$/, "");
  while (trimmed.toLowerCase().endsWith("/api/v1")) {
    trimmed = trimmed.slice(0, -"/api/v1".length);
  }
  return trimmed;
}

export function resolveApiBaseUrl(explicit?: string): string {
  const fromEnv =
    typeof process !== "undefined" && process.env
      ? process.env.EXPO_PUBLIC_API_URL
      : undefined;
  const explicitBase =
    explicit !== undefined && explicit.trim().length > 0
      ? stripApiV1Suffix(explicit)
      : undefined;
  const fromEnvBase =
    fromEnv !== undefined && fromEnv.trim().length > 0
      ? stripApiV1Suffix(fromEnv)
      : undefined;
  const base = explicitBase ?? fromEnvBase ?? DEFAULT_API_BASE_URL;
  // Ensure /api/v1 is present exactly once at the end
  let normalized = base;
  while (normalized.toLowerCase().endsWith("/api/v1")) {
    normalized = normalized.slice(0, -"/api/v1".length);
  }
  return normalized.replace(/\/+$/, "") + "/api/v1";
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

/**
 * Clean error wrapper for the shared ErrorResponse shape.
 * Hidden resources use the same 404 NOT_FOUND shape as missing IDs (ADR-03).
 */
export class ApiError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly details?: Record<string, unknown>;

  constructor(error: ErrorResponse, statusCode: number) {
    super(error.message);
    this.name = "ApiError";
    this.code = error.code;
    this.statusCode = statusCode;
    if (error.details !== undefined) this.details = error.details;
  }

  get isNotFound(): boolean {
    return this.statusCode === 404 || this.code === "NOT_FOUND";
  }

  get isUnauthorized(): boolean {
    return this.statusCode === 401 || this.code === "UNAUTHORIZED";
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && error.isNotFound;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

export interface CardUploadFile {
  uri: string;
  name?: string;
  type?: string;
  file?: Blob;
}

function normalizeImageMime(type?: string, name?: string): string {
  const lower = (type ?? "").trim().toLowerCase();
  if (lower === "image/png") return "image/png";
  if (lower === "image/jpeg" || lower === "image/jpg") return "image/jpeg";
  if (name && name.toLowerCase().endsWith(".png")) return "image/png";
  return "image/jpeg";
}

export interface ApiClientOptions {
  baseUrl?: string;
  token?: string | null;
  getToken?: () => string | null | Promise<string | null>;
  fetchImpl?: typeof fetch;
}

export interface ApiClientContract {
  readonly baseUrl: string;
  setToken(token: string | null): void;
  getToken(): Promise<string | null>;
  requestOtp(body: OtpRequestBody): Promise<{ accepted: true }>;
  verifyOtp(body: OtpVerifyBody): Promise<SessionResponse>;
  logout(): Promise<void>;
  getProfile(): Promise<UserProfile>;
  updateProfile(body: ProfileUpdateBody): Promise<UserProfile>;
  deleteAccount(): Promise<void>;
  uploadCard(file: CardUploadFile): Promise<VerificationRequest>;
  searchPlaces(query?: string | PlaceSearchQuery): Promise<Place[]>;
  suggestPlace(body: PlaceSuggestionBody): Promise<PlaceSuggestion>;
  searchTrips(query?: Partial<TripSearchQuery>): Promise<TripSearchResponse>;
  createTrip(body: TripCreateBody): Promise<TripSummary>;
  listMyTrips(): Promise<TripSummary[]>;
  getTrip(tripId: string): Promise<TripSummary>;
  updateTrip(tripId: string, body: TripUpdateBody): Promise<TripSummary>;
  pauseTrip(tripId: string): Promise<TripSummary>;
  resumeTrip(tripId: string): Promise<TripSummary>;
  removeTrip(tripId: string): Promise<void>;
  createSeatRequest(body: SeatRequestBody): Promise<SeatRequest>;
  listBookings(): Promise<SeatRequest[]>;
  acceptSeatRequest(requestId: string): Promise<SeatRequest>;
  rejectSeatRequest(requestId: string): Promise<SeatRequest>;
  withdrawSeatRequest(requestId: string): Promise<SeatRequest>;
  listConversations(): Promise<Conversation[]>;
  listMessages(
    conversationId: string,
    afterSeq?: number,
  ): Promise<ChatMessage[]>;
  sendMessage(
    conversationId: string,
    body: ChatMessageBody,
  ): Promise<ChatMessage>;
  listNotifications(): Promise<NotificationListResponse>;
  markNotificationRead(notificationId: string): Promise<void>;
  listBlockedUsers(): Promise<BlockedUser[]>;
  blockUser(body: BlockBody): Promise<void>;
  unblockUser(targetUserId: string): Promise<void>;
  reportUser(body: ReportBody): Promise<void>;
}

interface RequestOptions<T> {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  query?: Record<string, unknown>;
  json?: unknown;
  formData?: FormData;
  schema?: Schema<T>;
}

export class ApiClient implements ApiClientContract {
  readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly getTokenCallback?: () => string | null | Promise<string | null>;
  // undefined means "defer to getToken callback"; null means "explicitly signed out".
  private token: string | null | undefined;

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = resolveApiBaseUrl(options.baseUrl);
    this.fetchImpl =
      options.fetchImpl ??
      ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
    this.getTokenCallback = options.getToken;
    this.token = options.token !== undefined ? options.token : undefined;
  }

  setToken(token: string | null): void {
    this.token = token;
  }

  async getToken(): Promise<string | null> {
    if (this.token !== undefined) return this.token;
    if (this.getTokenCallback) {
      return (await this.getTokenCallback()) ?? null;
    }
    return null;
  }

  private async request<T>(options: RequestOptions<T>): Promise<T> {
    const query = options.query ?? {};
    const queryString = Object.entries(query)
      .filter(
        ([, value]) =>
          value !== undefined && value !== null && String(value).length > 0,
      )
      .map(
        ([key, value]) =>
          `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
      )
      .join("&");
    const url = `${this.baseUrl}${options.path}${queryString ? `?${queryString}` : ""}`;

    const headers: Record<string, string> = { Accept: "application/json" };
    const token = await this.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let body: RequestInit["body"];
    if (options.json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.json);
    } else if (options.formData !== undefined) {
      body = options.formData;
    }

    const response = await this.fetchImpl(url, {
      method: options.method,
      headers,
      ...(body !== undefined ? { body } : {}),
    });

    if (!response.ok) {
      const raw = await response.text();
      let payload: unknown = null;
      if (raw.length > 0) {
        try {
          payload = JSON.parse(raw);
        } catch {
          payload = null;
        }
      }
      const parsedError = ErrorResponseSchema.safeParse(payload);
      const status = response.status;
      const error: ErrorResponse = parsedError.success
        ? {
            code:
              status === 404 ? "NOT_FOUND" : parsedError.data.code,
            message:
              parsedError.data.message.trim().length > 0
                ? parsedError.data.message
                : fallbackMessageForStatus(status),
            ...(parsedError.data.details !== undefined
              ? { details: parsedError.data.details }
              : {}),
          }
        : {
            code: fallbackCodeForStatus(status),
            message: fallbackMessageForStatus(status),
          };
      throw new ApiError(error, status);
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

  async requestOtp(input: OtpRequestBody): Promise<{ accepted: true }> {
    const body = OtpRequestBodySchema.parse(input);
    return this.request<{ accepted: true }>({
      method: "POST",
      path: "/auth/otp/request",
      json: body,
      schema: AcceptedResponseSchema,
    });
  }

  async verifyOtp(input: OtpVerifyBody): Promise<SessionResponse> {
    const body = OtpVerifyBodySchema.parse(input);
    return this.request<SessionResponse>({
      method: "POST",
      path: "/auth/otp/verify",
      json: body,
      schema: SessionResponseSchema,
    });
  }

  async logout(): Promise<void> {
    await this.request<void>({
      method: "POST",
      path: "/auth/logout",
    });
  }

  async getProfile(): Promise<UserProfile> {
    return this.request<UserProfile>({
      method: "GET",
      path: "/profile/me",
      schema: UserProfileSchema,
    });
  }

  async updateProfile(input: ProfileUpdateBody): Promise<UserProfile> {
    const body = ProfileUpdateBodySchema.parse(input);
    return this.request<UserProfile>({
      method: "PATCH",
      path: "/profile/me",
      json: body,
      schema: UserProfileSchema,
    });
  }

  async uploadCard(file: CardUploadFile): Promise<VerificationRequest> {
    const formData = new FormData();
    const fileName = file.name ?? "student-card.jpg";
    const mimeType = normalizeImageMime(file.type, fileName);
    const appendFile = formData.append.bind(formData) as unknown as (
      key: string,
      value: unknown,
      filename?: string,
    ) => void;
    const isBrowser =
      typeof (globalThis as { document?: unknown }).document !== "undefined";

    if (file.file) {
      appendFile("file", file.file, fileName);
    } else if (
      isBrowser ||
      file.uri.startsWith("blob:") ||
      file.uri.startsWith("data:")
    ) {
      const response = await this.fetchImpl(file.uri);
      const rawBlob = await response.blob();
      const resolvedMime = normalizeImageMime(
        rawBlob.type || mimeType,
        fileName,
      );
      const typedBlob =
        rawBlob.type === resolvedMime
          ? rawBlob
          : new Blob([rawBlob], {
              type: resolvedMime,
              lastModified: Date.now(),
            });
      appendFile("file", typedBlob, fileName);
    } else {
      appendFile("file", {
        uri: file.uri,
        name: fileName,
        type: mimeType,
      });
    }
    return this.request<VerificationRequest>({
      method: "POST",
      path: "/verification/card",
      formData,
      schema: VerificationRequestSchema,
    });
  }

  async searchPlaces(
    query?: string | PlaceSearchQuery,
  ): Promise<Place[]> {
    const parsed = PlaceSearchQuerySchema.parse(
      typeof query === "string" ? { q: query } : (query ?? {}),
    );
    return this.request<Place[]>({
      method: "GET",
      path: "/places",
      query: { q: parsed.q },
      schema: z.array(PlaceSchema),
    });
  }

  async suggestPlace(input: PlaceSuggestionBody): Promise<PlaceSuggestion> {
    const body = PlaceSuggestionBodySchema.parse(input);
    return this.request<PlaceSuggestion>({
      method: "POST",
      path: "/places/suggestions",
      json: body,
      schema: PlaceSuggestionSchema,
    });
  }

  async searchTrips(
    query?: Partial<TripSearchQuery>,
  ): Promise<TripSearchResponse> {
    const parsed = TripSearchQuerySchema.parse(query ?? {});
    return this.request<TripSearchResponse>({
      method: "GET",
      path: "/trips",
      query: {
        fromPlaceId: parsed.fromPlaceId,
        toPlaceId: parsed.toPlaceId,
        dayOfWeek: parsed.dayOfWeek,
        vehicleType: parsed.vehicleType,
        womenOnly: parsed.womenOnly,
        verifiedOnly: parsed.verifiedOnly,
        page: parsed.page,
      },
      schema: TripSearchResponseSchema,
    });
  }

  async createTrip(input: TripCreateBody): Promise<TripSummary> {
    const body = TripCreateBodySchema.parse(input);
    return this.request<TripSummary>({
      method: "POST",
      path: "/trips",
      json: body,
      schema: TripSummarySchema,
    });
  }

  async listMyTrips(): Promise<TripSummary[]> {
    return this.request<TripSummary[]>({
      method: "GET",
      path: "/trips/mine",
      schema: z.array(TripSummarySchema),
    });
  }

  async getTrip(tripId: string): Promise<TripSummary> {
    return this.request<TripSummary>({
      method: "GET",
      path: `/trips/${encodeURIComponent(tripId)}`,
      schema: TripSummarySchema,
    });
  }

  async updateTrip(
    tripId: string,
    input: TripUpdateBody,
  ): Promise<TripSummary> {
    const body = TripUpdateBodySchema.parse(input);
    return this.request<TripSummary>({
      method: "PATCH",
      path: `/trips/${encodeURIComponent(tripId)}`,
      json: body,
      schema: TripSummarySchema,
    });
  }

  async pauseTrip(tripId: string): Promise<TripSummary> {
    return this.updateTrip(tripId, { status: "paused" });
  }

  async resumeTrip(tripId: string): Promise<TripSummary> {
    return this.updateTrip(tripId, { status: "active" });
  }

  async removeTrip(tripId: string): Promise<void> {
    await this.request<void>({
      method: "DELETE",
      path: `/trips/${encodeURIComponent(tripId)}`,
    });
  }

  async createSeatRequest(input: SeatRequestBody): Promise<SeatRequest> {
    const body = SeatRequestBodySchema.parse(input);
    return this.request<SeatRequest>({
      method: "POST",
      path: "/seat-requests",
      json: body,
      schema: SeatRequestSchema,
    });
  }

  async listBookings(): Promise<SeatRequest[]> {
    return this.request<SeatRequest[]>({
      method: "GET",
      path: "/seat-requests/bookings",
      schema: z.array(SeatRequestSchema),
    });
  }

  async acceptSeatRequest(requestId: string): Promise<SeatRequest> {
    return this.request<SeatRequest>({
      method: "POST",
      path: `/seat-requests/${encodeURIComponent(requestId)}/accept`,
      schema: SeatRequestSchema,
    });
  }

  async rejectSeatRequest(requestId: string): Promise<SeatRequest> {
    return this.request<SeatRequest>({
      method: "POST",
      path: `/seat-requests/${encodeURIComponent(requestId)}/reject`,
      schema: SeatRequestSchema,
    });
  }

  async withdrawSeatRequest(requestId: string): Promise<SeatRequest> {
    return this.request<SeatRequest>({
      method: "POST",
      path: `/seat-requests/${encodeURIComponent(requestId)}/withdraw`,
      schema: SeatRequestSchema,
    });
  }

  async listConversations(): Promise<Conversation[]> {
    return this.request<Conversation[]>({
      method: "GET",
      path: "/conversations",
      schema: z.array(ConversationSchema),
    });
  }

  async listMessages(
    conversationId: string,
    afterSeq?: number,
  ): Promise<ChatMessage[]> {
    const query: Partial<ChatMessagesQuery> =
      afterSeq !== undefined ? { afterSeq } : {};
    const parsed = ChatMessagesQuerySchema.parse(query);
    return this.request<ChatMessage[]>({
      method: "GET",
      path: `/conversations/${encodeURIComponent(conversationId)}/messages`,
      query: { afterSeq: parsed.afterSeq },
      schema: z.array(ChatMessageSchema),
    });
  }

  async sendMessage(
    conversationId: string,
    input: ChatMessageBody,
  ): Promise<ChatMessage> {
    const body = ChatMessageBodySchema.parse(input);
    return this.request<ChatMessage>({
      method: "POST",
      path: `/conversations/${encodeURIComponent(conversationId)}/messages`,
      json: body,
      schema: ChatMessageSchema,
    });
  }

  async listNotifications(): Promise<NotificationListResponse> {
    return this.request<NotificationListResponse>({
      method: "GET",
      path: "/notifications",
      schema: NotificationListResponseSchema,
    });
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    await this.request<void>({
      method: "POST",
      path: `/notifications/${encodeURIComponent(notificationId)}/read`,
    });
  }

  async listBlockedUsers(): Promise<BlockedUser[]> {
    return this.request<BlockedUser[]>({
      method: "GET",
      path: "/blocks",
      schema: z.array(BlockedUserSchema),
    });
  }

  async blockUser(input: BlockBody): Promise<void> {
    const body = BlockBodySchema.parse(input);
    await this.request<void>({
      method: "POST",
      path: "/blocks",
      json: body,
    });
  }

  async unblockUser(targetUserId: string): Promise<void> {
    await this.request<void>({
      method: "DELETE",
      path: `/blocks/${encodeURIComponent(targetUserId)}`,
    });
  }

  async deleteAccount(): Promise<void> {
    await this.request<void>({
      method: "DELETE",
      path: "/profile/me",
    });
  }

  async reportUser(input: ReportBody): Promise<void> {
    const body = ReportBodySchema.parse(input);
    await this.request<void>({
      method: "POST",
      path: "/reports",
      json: body,
    });
  }
}

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  return new ApiClient(options);
}
