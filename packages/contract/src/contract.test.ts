import { describe, expect, it } from "vitest";
import {
  AdminLoginBodySchema,
  BlockBodySchema,
  ChatMessageBodySchema,
  ChatMessageSchema,
  ErrorResponseSchema,
  ModerationBodySchema,
  NotificationItemSchema,
  NotificationListResponseSchema,
  OtpRequestBodySchema,
  OtpVerifyBodySchema,
  PlaceSchema,
  ProfileUpdateBodySchema,
  ReportBodySchema,
  SeatRequestBodySchema,
  SeatRequestSchema,
  SessionResponseSchema,
  TripCreateBodySchema,
  TripSearchQuerySchema,
  TripSummarySchema,
  UserProfileSchema,
  VerificationDecisionBodySchema,
} from "./index";

const UUID = "123e4567-e89b-42d3-a456-426614174000";
const UUID2 = "123e4567-e89b-42d3-a456-426614174001";
const NOW = "2026-01-01T10:00:00.000Z";

describe("auth contract", () => {
  it("validates OTP request and verify bodies", () => {
    expect(OtpRequestBodySchema.parse({ email: "owais@example.com" })).toEqual({
      email: "owais@example.com",
    });
    expect(() => OtpRequestBodySchema.parse({ email: "not-an-email" })).toThrow();
    expect(
      OtpVerifyBodySchema.parse({ email: "owais@example.com", code: "123456" }),
    ).toEqual({ email: "owais@example.com", code: "123456" });
    expect(() =>
      OtpVerifyBodySchema.parse({ email: "owais@example.com", code: "12345" }),
    ).toThrow();
    expect(() =>
      OtpVerifyBodySchema.parse({ email: "owais@example.com", code: "abcdef" }),
    ).toThrow();
  });

  it("validates user profile and session response", () => {
    const user = UserProfileSchema.parse({
      id: UUID,
      fullName: "Owais",
      gender: "male",
      verificationStatus: "verified",
      accountStatus: "active",
    });
    expect(user.termsAccepted).toBeUndefined();
    expect(
      SessionResponseSchema.parse({ token: "raw-token", user }).token,
    ).toBe("raw-token");
    expect(() =>
      UserProfileSchema.parse({
        id: UUID,
        fullName: "Owais",
        gender: "unknown",
        verificationStatus: "verified",
        accountStatus: "active",
      }),
    ).toThrow();
  });

  it("validates profile update body", () => {
    expect(
      ProfileUpdateBodySchema.parse({ fullName: "Owais", acceptTerms: true }),
    ).toEqual({ fullName: "Owais", acceptTerms: true });
  });
});

describe("profile, places and trips contract", () => {
  it("validates places", () => {
    const place = PlaceSchema.parse({
      id: UUID,
      name: "SMIU Main Gate",
      type: "campus",
      lat: 24.86,
      lng: 67.0,
    });
    expect(place.aliases).toBeUndefined();
    expect(() => PlaceSchema.parse({ id: "bad", name: "x", type: "y", lat: 1, lng: 2 })).toThrow();
  });

  it("validates trip create body and defaults", () => {
    const parsed = TripCreateBodySchema.parse({
      stopPlaceIds: [UUID, UUID2],
      daysOfWeek: [1, 3, 5],
      departureTime: "08:00",
      seatsOffered: 3,
      contributionPkr: 200,
      vehicleType: "car",
    });
    expect(parsed.womenOnly).toBe(false);
    expect(() =>
      TripCreateBodySchema.parse({
        stopPlaceIds: [UUID],
        daysOfWeek: [1],
        departureTime: "08:00",
        seatsOffered: 8,
        contributionPkr: 200,
        vehicleType: "car",
      }),
    ).toThrow();
    expect(() =>
      TripCreateBodySchema.parse({
        stopPlaceIds: [UUID, UUID2],
        daysOfWeek: [8],
        departureTime: "08:00",
        seatsOffered: 2,
        contributionPkr: 200,
        vehicleType: "car",
      }),
    ).toThrow();
  });

  it("validates trip summary and search query defaults", () => {
    const summary = TripSummarySchema.parse({
      id: UUID,
      driverName: "Owais",
      driverVerified: true,
      status: "active",
      seatsOffered: 3,
      seatsTaken: 1,
      contributionPkr: 200,
      vehicleType: "bike",
      womenOnly: false,
    });
    expect(summary.status).toBe("active");
    expect(TripSearchQuerySchema.parse({}).page).toBe(1);
  });
});

describe("seat requests, chat and notifications contract", () => {
  it("validates seat requests", () => {
    expect(SeatRequestBodySchema.parse({ tripId: UUID, note: "Near gate" })).toEqual({
      tripId: UUID,
      note: "Near gate",
    });
    expect(() => SeatRequestBodySchema.parse({ tripId: "nope" })).toThrow();
    expect(() =>
      SeatRequestBodySchema.parse({ tripId: UUID, note: "x".repeat(141) }),
    ).toThrow();
    const request = SeatRequestSchema.parse({
      id: UUID,
      tripId: UUID2,
      riderId: UUID,
      status: "pending",
      createdAt: NOW,
    });
    expect(request.status).toBe("pending");
  });

  it("validates chat message bodies and messages", () => {
    const body = ChatMessageBodySchema.parse({
      clientMessageId: UUID,
      body: "Hello",
    });
    expect(body.body).toBe("Hello");
    expect(() =>
      ChatMessageBodySchema.parse({ clientMessageId: UUID, body: "" }),
    ).toThrow();
    expect(() =>
      ChatMessageBodySchema.parse({
        clientMessageId: UUID,
        body: "x".repeat(1001),
      }),
    ).toThrow();
    const msg = ChatMessageSchema.parse({
      id: UUID,
      conversationId: UUID2,
      senderId: UUID,
      sequenceNumber: 1,
      clientMessageId: UUID,
      body: "Hello",
      createdAt: NOW,
    });
    expect(msg.sequenceNumber).toBe(1);
  });

  it("validates notifications", () => {
    const item = NotificationItemSchema.parse({
      id: UUID,
      type: "seat_accepted",
      title: "Seat accepted",
      read: false,
      createdAt: NOW,
    });
    expect(item.read).toBe(false);
    expect(
      NotificationListResponseSchema.parse({ unreadCount: 1, items: [item] })
        .unreadCount,
    ).toBe(1);
  });
});

describe("safety, admin and error contract", () => {
  it("validates block and report bodies", () => {
    expect(BlockBodySchema.parse({ targetUserId: UUID })).toEqual({
      targetUserId: UUID,
    });
    expect(
      ReportBodySchema.parse({
        targetUserId: UUID,
        reason: "harassment",
        details: "details",
      }).reason,
    ).toBe("harassment");
    expect(() =>
      ReportBodySchema.parse({ targetUserId: UUID, reason: "x", details: "a".repeat(1001) }),
    ).toThrow();
  });

  it("validates admin request bodies", () => {
    expect(
      AdminLoginBodySchema.parse({ email: "admin@example.com", password: "secret" }),
    ).toBeTruthy();
    expect(VerificationDecisionBodySchema.parse({ decision: "approved" }).decision).toBe(
      "approved",
    );
    expect(() =>
      VerificationDecisionBodySchema.parse({ decision: "maybe" }),
    ).toThrow();
    expect(ModerationBodySchema.parse({ action: "suspend" }).action).toBe(
      "suspend",
    );
  });

  it("validates error response", () => {
    expect(
      ErrorResponseSchema.parse({ code: "NOT_FOUND", message: "Resource not found." }),
    ).toEqual({ code: "NOT_FOUND", message: "Resource not found." });
    expect(() => ErrorResponseSchema.parse({ code: "NOT_FOUND" })).toThrow();
  });
});
