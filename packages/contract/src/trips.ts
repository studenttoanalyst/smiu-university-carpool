import { z } from "zod";
import { PlaceSchema } from "./places";

export const VehicleTypeSchema = z.enum(["car", "bike"]);
export type VehicleType = z.infer<typeof VehicleTypeSchema>;

export const TripStatusSchema = z.enum(["active", "paused", "removed"]);
export type TripStatus = z.infer<typeof TripStatusSchema>;

export const DayOfWeekSchema = z.number().int().min(1).max(7);

export const TripCreateBodySchema = z.object({
  stopPlaceIds: z.array(z.uuid()).min(2).max(5),
  daysOfWeek: z.array(DayOfWeekSchema).min(1),
  departureTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:MM"),
  seatsOffered: z.number().int().min(1).max(6),
  contributionPkr: z.number().int().min(0),
  vehicleType: VehicleTypeSchema,
  womenOnly: z.boolean().default(false),
  notes: z.string().max(500).optional(),
});
export type TripCreateBody = z.infer<typeof TripCreateBodySchema>;

export const TripUpdateBodySchema = z.object({
  stopPlaceIds: z.array(z.uuid()).min(2).max(5).optional(),
  daysOfWeek: z.array(DayOfWeekSchema).min(1).optional(),
  departureTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  seatsOffered: z.number().int().min(1).max(6).optional(),
  contributionPkr: z.number().int().min(0).optional(),
  vehicleType: VehicleTypeSchema.optional(),
  womenOnly: z.boolean().optional(),
  notes: z.string().max(500).optional(),
  status: z.enum(["active", "paused"]).optional(),
});
export type TripUpdateBody = z.infer<typeof TripUpdateBodySchema>;

export const TripSummarySchema = z.object({
  id: z.uuid(),
  driverId: z.uuid().optional(),
  driverName: z.string(),
  driverVerified: z.boolean(),
  status: TripStatusSchema,
  stops: z.array(PlaceSchema).optional(),
  daysOfWeek: z.array(z.number().int()).optional(),
  departureTime: z.string().optional(),
  seatsOffered: z.number().int(),
  seatsTaken: z.number().int(),
  contributionPkr: z.number().int(),
  vehicleType: VehicleTypeSchema,
  womenOnly: z.boolean(),
  pickupDistanceKm: z.number().optional(),
});
export type TripSummary = z.infer<typeof TripSummarySchema>;

export const TripSearchQuerySchema = z.object({
  fromPlaceId: z.uuid().optional(),
  toPlaceId: z.uuid().optional(),
  dayOfWeek: DayOfWeekSchema.optional(),
  vehicleType: VehicleTypeSchema.optional(),
  womenOnly: z.boolean().optional(),
  verifiedOnly: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
});
export type TripSearchQuery = z.infer<typeof TripSearchQuerySchema>;

export const TripSearchResponseSchema = z.object({
  items: z.array(TripSummarySchema),
  total: z.number().int(),
  radiusKm: z.number(),
});
export type TripSearchResponse = z.infer<typeof TripSearchResponseSchema>;
