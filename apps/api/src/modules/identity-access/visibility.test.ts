import { describe, expect, it } from "vitest";
import { fixedClock, EventBus, notFound, type TransactionManager } from "@smiu/platform";
import {
  assertCanSee,
  canChat,
  canRequest,
  canSee,
  FakeOtpSender,
  IdentityAccessService,
  createInMemoryIdentityRepository,
  visibilityScope,
  type BlockRelation,
  type ProfileRecord,
  type UserRecord,
} from "./index";

function passThroughManager(): TransactionManager<unknown> {
  return {
    async transaction(work) {
      return work(null);
    },
  };
}

function makeService() {
  const repo = createInMemoryIdentityRepository();
  const clock = fixedClock("2026-01-01T10:00:00.000Z");
  const otpSender = new FakeOtpSender();
  const eventBus = new EventBus();
  const service = new IdentityAccessService({
    repo,
    transactionManager: passThroughManager(),
    eventBus,
    clock,
    otpSender,
  });
  return { repo, clock, otpSender, eventBus, service };
}

async function seedUser(
  repo: ReturnType<typeof createInMemoryIdentityRepository>,
  email: string,
  gender: "female" | "male" | "not_specified",
  accountStatus: "active" | "suspended" | "banned" = "active",
) {
  const user = await repo.insertUser(null, { email, accountStatus });
  const profile = await repo.insertProfile(null, { userId: user.id, gender });
  return { user, profile };
}

describe("visibilityScope", () => {
  it("collects blocks in both directions and flags women-only eligibility", () => {
    const viewer: UserRecord = {
      id: "viewer",
      email: "v@example.com",
      accountStatus: "active",
      lastActiveAt: null,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    };
    const profile: ProfileRecord = {
      id: "p1",
      userId: "viewer",
      fullName: "Viewer",
      gender: "female",
      department: null,
      semester: null,
      adultConfirmed: true,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    };
    const relations: BlockRelation[] = [
      { blockerId: "viewer", blockedId: "a" },
      { blockerId: "b", blockedId: "viewer" },
      { blockerId: "other", blockedId: "someone-else" },
    ];

    const scope = visibilityScope(viewer, profile, relations);
    expect(scope).toEqual({
      viewerId: "viewer",
      viewerAccountStatus: "active",
      blockedUserIds: ["a", "b"],
      womenOnlyAllowed: true,
    });
  });

  it("hides blocked, suspended, banned, paused and women-only targets with 404 semantics", async () => {
    const { repo, service } = makeService();
    const viewer = await seedUser(repo, "viewer@example.com", "male");
    const target = await seedUser(repo, "target@example.com", "female");
    const other = await seedUser(repo, "other@example.com", "male");

    // Target blocked viewer (reverse direction).
    await repo.insertBlock(null, {
      blockerId: target.user.id,
      blockedId: viewer.user.id,
      createdAt: new Date(),
    });
    // Viewer blocked other (forward direction).
    await repo.insertBlock(null, {
      blockerId: viewer.user.id,
      blockedId: other.user.id,
      createdAt: new Date(),
    });

    const scope = await service.visibilityScope(null, viewer.user.id);
    expect(scope.blockedUserIds).toEqual([other.user.id, target.user.id].sort());
    expect(scope.womenOnlyAllowed).toBe(false);

    // Blocked either way is hidden.
    expect(
      canSee(scope, {
        ownerId: target.user.id,
        ownerAccountStatus: "active",
        status: "active",
      }),
    ).toBe(false);
    expect(
      canSee(scope, {
        ownerId: other.user.id,
        ownerAccountStatus: "active",
        status: "active",
      }),
    ).toBe(false);

    // Women-only hidden for ineligible viewer.
    const womenOnlyTarget = await seedUser(repo, "female@example.com", "female");
    expect(
      canSee(scope, {
        ownerId: womenOnlyTarget.user.id,
        ownerAccountStatus: "active",
        status: "active",
        womenOnly: true,
      }),
    ).toBe(false);

    // Female viewer is eligible for women-only and passes.
    const femaleScope = await service.visibilityScope(null, womenOnlyTarget.user.id);
    expect(femaleScope.womenOnlyAllowed).toBe(true);
    expect(
      canSee(femaleScope, {
        ownerId: target.user.id,
        ownerAccountStatus: "active",
        status: "active",
        womenOnly: true,
      }),
    ).toBe(true);

    // Suspended/banned owner hidden; paused status hidden for viewers.
    expect(
      canSee(femaleScope, {
        ownerId: target.user.id,
        ownerAccountStatus: "suspended",
        status: "active",
      }),
    ).toBe(false);
    expect(
      canSee(femaleScope, {
        ownerId: target.user.id,
        ownerAccountStatus: "banned",
        status: "active",
      }),
    ).toBe(false);
    expect(
      canSee(femaleScope, {
        ownerId: target.user.id,
        ownerAccountStatus: "active",
        status: "paused",
      }),
    ).toBe(false);

    // Hidden and missing produce the exact same 404-shaped error.
    let hiddenError: unknown;
    try {
      assertCanSee(scope, {
        ownerId: target.user.id,
        ownerAccountStatus: "active",
        status: "active",
      }, "Trip not found.");
    } catch (error) {
      hiddenError = error;
    }
    const missingError = notFound("Trip not found.");
    expect(hiddenError).toMatchObject({
      code: "NOT_FOUND",
      statusCode: 404,
      message: "Trip not found.",
    });
    expect(missingError).toMatchObject({
      code: "NOT_FOUND",
      statusCode: 404,
      message: "Trip not found.",
    });

    // Request/chat guards: own trip, paused trip and hidden users are refused.
    expect(
      canRequest(femaleScope, {
        ownerId: target.user.id,
        ownerAccountStatus: "active",
        status: "active",
      }),
    ).toBe(true);
    expect(
      canRequest(femaleScope, {
        ownerId: womenOnlyTarget.user.id,
        ownerAccountStatus: "active",
        status: "active",
      }),
    ).toBe(false);
    expect(
      canChat(femaleScope, {
        ownerId: target.user.id,
        ownerAccountStatus: "active",
        status: "active",
      }),
    ).toBe(true);
  });

  it("suspends banned users by deleting all sessions in the same transaction", async () => {
    const { repo, service, eventBus } = makeService();
    const user = await seedUser(repo, "user@example.com", "male");
    const events: string[] = [];
    eventBus.subscribe("AccountSuspended", (event) => {
      events.push(event.type);
    });

    // Create a session directly through a successful OTP flow.
    const otpSender = new FakeOtpSender();
    const otpService = new IdentityAccessService({
      repo,
      transactionManager: passThroughManager(),
      eventBus,
      clock: fixedClock("2026-01-01T10:00:00.000Z"),
      otpSender,
    });
    await otpService.requestOtp({ email: "user@example.com" });
    const code = otpSender.lastCode("user@example.com")!;
    const session = await otpService.verifyOtp({ email: "user@example.com", code });
    expect(session.token.length).toBeGreaterThan(20);
    expect(await otpService.validateSession(session.token)).toMatchObject({
      user: { id: user.user.id, accountStatus: "active" },
    });

    await service.suspend(user.user.id, "test");
    expect(events).toEqual(["AccountSuspended"]);
    expect(repo.state.sessions.size).toBe(0);
    await expect(otpService.validateSession(session.token)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});
