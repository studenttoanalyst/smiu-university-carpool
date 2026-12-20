import { describe, expect, it } from "vitest";
import { PLATFORM_NAME, platformInfo } from "./index";

describe("S0 smoke", () => {
  it("exposes the platform name", () => {
    expect(PLATFORM_NAME).toBe("smiu-platform");
    expect(platformInfo()).toEqual({ name: PLATFORM_NAME });
  });
});
