/**
 * Public entry point for the trips module (ADR-02).
 * Other modules may import this file only.
 */
export const TRIPS_MODULE = "trips" as const;

export * from "./types";
export * from "./repository";
export * from "./drizzle-repository";
export * from "./service";
