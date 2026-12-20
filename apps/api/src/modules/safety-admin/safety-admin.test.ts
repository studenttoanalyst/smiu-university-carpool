import { describe, expect, it } from "vitest";
import {
  createInMemoryAuditLog,
  EventBus,
  fixedClock,
  type TransactionManager,
} from "@smiu/platform";
import {
  InMemoryFileStore,
  createInMemoryIdentityRepository,
  IdentityAccessService,
} from "../identity-access";
import {
  createInMemorySafetyAdminRepository,
  SafetyAdminService,
} from "./index";

function passThroughManager(): TransactionManager<unknown> {
  return {
    async transaction(work) {
      return work(null);
    },
  };
}

describe("safety-admin verification cards", () => {
  it("lists the queue, audit-logs card views and deletes the image on decision", async () => {
    const clock = fixedClock("2026-01-01T10:00:00.000Z");
    const eventBus = new EventBus();
    const transactionManager = passThroughManager();
    const identityRepo = createInMemoryIdentityRepository();
    const fileStore = new InMemoryFileStore();
    const audit = createInMemoryAuditLog();
    const identity = new IdentityAccessService({
      repo: identityRepo,
      transactionManager,
      eventBus,
      clock,
      fileStore,
    });
    const admin = await identity.adminLogin({
      email: "admin@smiu.local",
      password: "admin",
    });
    const service = new SafetyAdminService({
      repo: createInMemorySafetyAdminRepository(),
      identity,
      fileStore,
      audit,
      transactionManager,
      eventBus,
      clock,
    });

    const user = await identityRepo.insertUser(null, {
      email: "student@example.com",
      accountStatus: "active",
    });
    await identityRepo.insertProfile(null, {
      userId: user.id,
      fullName: "Student One",
    });
    const submitted = await identity.submitCardUpload(user.id, {
      bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
      contentType: "image/jpeg",
    });
    expect(fileStore.has(submitted.cardFilePath)).toBe(true);

    const queue = await service.listPendingVerifications(admin.user.id);
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      id: submitted.id,
      userId: user.id,
      fullName: "Student One",
      status: "pending",
    });

    const image = await service.viewCard(admin.user.id, submitted.id);
    expect(image.contentType).toBe("image/jpeg");
    expect(image.bytes.length).toBe(4);

    const decided = await service.decideVerification(admin.user.id, submitted.id, {
      decision: "approved",
      reason: "Valid card",
    });
    expect(decided.status).toBe("approved");
    expect(decided.reason).toBe("Valid card");
    expect(fileStore.has(submitted.cardFilePath)).toBe(false);
    expect(await service.listPendingVerifications(admin.user.id)).toEqual([]);

    const entries = await service.listAuditLog(admin.user.id);
    expect(entries.map((entry) => entry.action)).toEqual(
      expect.arrayContaining([
        "verification.list",
        "verification.card.view",
        "verification.approve",
      ]),
    );
  });
});
