import { z } from "zod";

export const PlaceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  aliases: z.array(z.string()).optional(),
  type: z.string(),
  nearbyArea: z.string().optional(),
  lat: z.number(),
  lng: z.number(),
});
export type Place = z.infer<typeof PlaceSchema>;

export const PlaceSearchQuerySchema = z.object({
  q: z.string().optional(),
});
export type PlaceSearchQuery = z.infer<typeof PlaceSearchQuerySchema>;

export const PlaceSuggestionBodySchema = z.object({
  name: z.string().min(1),
  nearbyArea: z.string().optional(),
});
export type PlaceSuggestionBody = z.infer<typeof PlaceSuggestionBodySchema>;

export const PlaceSuggestionSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  nearbyArea: z.string().optional(),
  status: z.enum(["pending", "approved", "rejected"]),
  createdAt: z.iso.datetime(),
});
export type PlaceSuggestion = z.infer<typeof PlaceSuggestionSchema>;
