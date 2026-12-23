import { z } from "zod";

export const BlockBodySchema = z.object({
  targetUserId: z.uuid(),
});
export type BlockBody = z.infer<typeof BlockBodySchema>;

export const BlockedUserSchema = z.object({
  userId: z.uuid(),
  fullName: z.string(),
  createdAt: z.iso.datetime(),
});
export type BlockedUser = z.infer<typeof BlockedUserSchema>;

export const ReportBodySchema = z.object({
  targetUserId: z.uuid(),
  tripId: z.uuid().optional(),
  conversationId: z.uuid().optional(),
  reason: z.string().min(1),
  details: z.string().max(1000).optional(),
});
export type ReportBody = z.infer<typeof ReportBodySchema>;
