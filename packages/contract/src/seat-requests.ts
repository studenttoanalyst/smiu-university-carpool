import { z } from "zod";

export const SeatRequestStatusSchema = z.enum([
  "pending",
  "accepted",
  "rejected",
  "withdrawn",
  "removed",
  "expired",
  "cancelled",
]);
export type SeatRequestStatus = z.infer<typeof SeatRequestStatusSchema>;

export const SeatRequestBodySchema = z.object({
  tripId: z.uuid(),
  note: z.string().max(300).optional(),
});
export type SeatRequestBody = z.infer<typeof SeatRequestBodySchema>;

export const SeatRequestSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
  riderId: z.uuid(),
  status: SeatRequestStatusSchema,
  note: z.string().optional(),
  createdAt: z.iso.datetime(),
});
export type SeatRequest = z.infer<typeof SeatRequestSchema>;
