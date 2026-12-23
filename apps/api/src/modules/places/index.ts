/**
 * Public entry point for the places module (ADR-02).
 * Other modules may import this file only.
 */
export const PLACES_MODULE = "places" as const;

export * from "./curated";
export * from "./csv-loader";
export * from "./geometry";
export * from "./catalog";
export * from "./drizzle-repository";
export * from "./service";
