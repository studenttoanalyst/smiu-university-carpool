/**
 * Shared base layer: cross-cutting helpers used by every API module.
 * It must not import anything from the apps (ADR-02).
 */
export const PLATFORM_NAME = "smiu-platform" as const;

export function platformInfo(): { name: string } {
  return { name: PLATFORM_NAME };
}
