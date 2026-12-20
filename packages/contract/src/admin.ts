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
