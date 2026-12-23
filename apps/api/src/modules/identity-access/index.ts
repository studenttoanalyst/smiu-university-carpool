/**
 * Public entry point for the identity-access module (ADR-02).
 * Other modules may import this file only.
 */
export const IDENTITY_ACCESS_MODULE = "identity-access" as const;

export * from "./types";
export * from "./repository";
export * from "./drizzle-repository";
export * from "./file-store";
export * from "./service";
