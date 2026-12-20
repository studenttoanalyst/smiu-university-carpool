/**
 * Shared API contract (types and Zod schemas) used by mobile and admin.
 * Schemas match docs/api/openapi.yaml.
 */
export const CONTRACT_VERSION = "0.0.0" as const;

export * from "./admin";
export * from "./auth";
export * from "./chat";
export * from "./errors";
export * from "./notifications";
export * from "./places";
export * from "./profile";
export * from "./safety";
export * from "./seat-requests";
export * from "./trips";
