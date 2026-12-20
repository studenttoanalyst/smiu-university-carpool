import { z } from "zod";
import { UserProfileSchema } from "./profile";

export const OtpRequestBodySchema = z.object({
  email: z.email(),
});
export type OtpRequestBody = z.infer<typeof OtpRequestBodySchema>;

export const OtpVerifyBodySchema = z.object({
  email: z.email(),
  code: z.string().regex(/^[0-9]{6}$/, "Code must be 6 digits"),
});
export type OtpVerifyBody = z.infer<typeof OtpVerifyBodySchema>;

export const SessionResponseSchema = z.object({
  token: z.string(),
  user: UserProfileSchema,
});
export type SessionResponse = z.infer<typeof SessionResponseSchema>;
