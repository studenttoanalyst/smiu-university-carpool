/**
 * Public entry point for the notifications module (ADR-02).
 * Other modules may import this file only.
 */
export const NOTIFICATIONS_MODULE = "notifications" as const;

export * from "./repository";
export * from "./drizzle-repository";
export * from "./service";
