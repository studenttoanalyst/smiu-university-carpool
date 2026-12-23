/**
 * Public entry point for the safety-admin module (ADR-02).
 * Other modules may import this file only.
 */
export const SAFETY_ADMIN_MODULE = "safety-admin" as const;

export * from "./repository";
export * from "./drizzle-repository";
export * from "./service";
