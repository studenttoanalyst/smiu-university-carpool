import { z } from "zod";

export const AdminLoginBodySchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});
export type AdminLoginBody = z.infer<typeof AdminLoginBodySchema>;

export const VerificationDecisionBodySchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().optional(),
});
export type VerificationDecisionBody = z.infer<
  typeof VerificationDecisionBodySchema
>;

export const ModerationBodySchema = z.object({
  action: z.enum(["suspend", "ban", "reinstate"]),
  reason: z.string().optional(),
});
export type ModerationBody = z.infer<typeof ModerationBodySchema>;

export const AdminVerificationItemSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  fullName: z.string().optional(),
  status: z.enum(["pending", "approved", "rejected"]),
  createdAt: z.iso.datetime(),
});
export type AdminVerificationItem = z.infer<
  typeof AdminVerificationItemSchema
>;

export const AdminReportSchema = z.object({
  id: z.uuid(),
  reporterId: z.uuid(),
  targetUserId: z.uuid(),
  tripId: z.uuid().optional(),
  conversationId: z.uuid().optional(),
  reason: z.string(),
  details: z.string().optional(),
  status: z.enum(["open", "reviewing", "closed"]),
  createdAt: z.iso.datetime(),
});
export type AdminReport = z.infer<typeof AdminReportSchema>;

export const AuditEntrySchema = z.object({
  id: z.uuid(),
  actorId: z.uuid().optional(),
  action: z.string(),
  targetType: z.string().optional(),
  targetId: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  createdAt: z.iso.datetime(),
});
export type AuditEntry = z.infer<typeof AuditEntrySchema>;

export const AdminSettingsSchema = z.object({
  maxActiveTripsPerUser: z.number().int().min(1).max(20),
  maxPendingRequestsPerUser: z.number().int().min(1).max(20),
  searchPrimaryRadiusKm: z.number().min(0.5).max(10),
  searchFallbackRadiusKm: z.number().min(0.5).max(20),
});
export type AdminSettings = z.infer<typeof AdminSettingsSchema>;

export const AdminSettingsUpdateBodySchema = AdminSettingsSchema.partial();
export type AdminSettingsUpdateBody = z.infer<
  typeof AdminSettingsUpdateBodySchema
>;

export const AdminWeeklyStatsSchema = z.object({
  windowDays: z.number().int(),
  totalUsers: z.number().int(),
  verifiedUsers: z.number().int(),
  activeTrips: z.number().int(),
  tripsCreatedThisWeek: z.number().int(),
  pendingSeatRequests: z.number().int(),
  acceptedSeatRequestsThisWeek: z.number().int(),
  pendingVerifications: z.number().int(),
  openReports: z.number().int(),
  pendingPlaceSuggestions: z.number().int(),
});
export type AdminWeeklyStats = z.infer<typeof AdminWeeklyStatsSchema>;

export const AdminPlaceCreateBodySchema = z.object({
  name: z.string().min(1).max(200),
  aliases: z.array(z.string().min(1)).default([]),
  type: z.string().min(1).max(60),
  nearbyArea: z.string().max(200).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type AdminPlaceCreateBody = z.infer<typeof AdminPlaceCreateBodySchema>;

export const AdminPlaceUpdateBodySchema = AdminPlaceCreateBodySchema.partial();
export type AdminPlaceUpdateBody = z.infer<typeof AdminPlaceUpdateBodySchema>;

export const AdminPlaceSuggestionDecisionBodySchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().max(500).optional(),
  type: z.string().min(1).max(60).optional(),
  nearbyArea: z.string().max(200).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  aliases: z.array(z.string().min(1)).optional(),
});
export type AdminPlaceSuggestionDecisionBody = z.infer<
  typeof AdminPlaceSuggestionDecisionBodySchema
>;

export const AdminTripTakedownBodySchema = z.object({
  reason: z.string().max(500).optional(),
});
export type AdminTripTakedownBody = z.infer<typeof AdminTripTakedownBodySchema>;

export const AdminReportEvidenceSchema = z.object({
  id: z.uuid(),
  reportId: z.uuid(),
  kind: z.string(),
  snapshot: z.record(z.string(), z.unknown()).nullable().optional(),
  createdAt: z.iso.datetime(),
});
export type AdminReportEvidence = z.infer<typeof AdminReportEvidenceSchema>;

export const AdminReportDecisionBodySchema = z.object({
  status: z.enum(["reviewing", "closed"]),
});
export type AdminReportDecisionBody = z.infer<
  typeof AdminReportDecisionBodySchema
>;
