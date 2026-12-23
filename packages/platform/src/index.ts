/**
 * Shared base layer: cross-cutting helpers used by every API module.
 * It must not import anything from the apps (ADR-02).
 */
export const PLATFORM_NAME = "smiu-platform" as const;

export function platformInfo(): { name: string } {
  return { name: PLATFORM_NAME };
}

export * from "./audit";
export * from "./clock";
export * from "./db/schema";
export * from "./errors";
export * from "./events";
export * from "./scheduler";
export * from "./settings";
export * from "./unit-of-work";
