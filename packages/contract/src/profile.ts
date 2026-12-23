import { z } from "zod";

export const GenderSchema = z.enum(["female", "male", "not_specified"]);
export type Gender = z.infer<typeof GenderSchema>;

export const VerificationStatusSchema = z.enum([
  "unverified",
  "pending",
  "verified",
  "rejected",
  "revoked",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const AccountStatusSchema = z.enum(["active", "suspended", "banned"]);
export type AccountStatus = z.infer<typeof AccountStatusSchema>;

export const UserProfileSchema = z.object({
  id: z.uuid(),
  fullName: z.string(),
  gender: GenderSchema,
  department: z.string().optional(),
  semester: z.string().optional(),
  verificationStatus: VerificationStatusSchema,
  accountStatus: AccountStatusSchema,
  termsAccepted: z.boolean().optional(),
  adultConfirmed: z.boolean().optional(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const ProfileUpdateBodySchema = z.object({
  fullName: z.string().min(1).optional(),
  gender: GenderSchema.optional(),
  department: z.string().optional(),
  semester: z.string().optional(),
  acceptTerms: z.boolean().optional(),
  confirmAdult: z.boolean().optional(),
});
export type ProfileUpdateBody = z.infer<typeof ProfileUpdateBodySchema>;

export const VerificationRequestSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  status: z.enum(["pending", "approved", "rejected"]),
  reason: z.string().optional(),
  createdAt: z.iso.datetime(),
  decidedAt: z.iso.datetime().optional(),
});
export type VerificationRequest = z.infer<typeof VerificationRequestSchema>;
