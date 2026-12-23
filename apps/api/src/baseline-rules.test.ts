import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { EventBus, fixedClock, type TransactionManager } from "@smiu/platform";
import { createApiServices } from "./app-services";
import {
  DiskFileStore,
  FakeOtpSender,
  hashAdminPassword,
  IdentityAccessService,
  normalizeEmail,
  createInMemoryIdentityRepository,
} from "./modules/identity-access";
import { CURATED_PLACES, parsePlacesCsv } from "./modules/places";
import {
  createInMemorySeatRequestRepository,
  SeatRequestsService,
} from "./modules/seat-requests";
import { createInMemoryTripsRepository, TripsService } from "./modules/trips";

function passThroughManager(): TransactionManager<unknown> {
  return {
    async transaction(work) {
      return work(null);
    },
  };
}

describe("finalized baseline business rules & security gates", () => {
  it("normalizes Gmail dot and +suffix variants (BR-14)", () => {
    expect(normalizeEmail("  A.Sad.Ali+carpool@Gmail.com ")).toBe(
      "asadali@gmail.com",
    );
    expect(normalizeEmail("user.name+tag@googlemail.com")).toBe(
      "username@gmail.com",
    );
    expect(normalizeEmail("student.one+test@smiu.edu.pk")).toBe(
      "student.one+test@smiu.edu.pk",
    );
  });

  it("enforces 18+ confirmation and locks gender after initial setup (FR-03 / D-16)", async () => {
    const repo = createInMemoryIdentityRepository();
    const identity = new IdentityAccessService({
      repo,
      transactionManager: passThroughManager(),
      eventBus: new EventBus(),
      clock: fixedClock("2026-12-21T10:00:00.000Z"),
      otpSender: new FakeOtpSender(),
    });

    const user = await repo.insertUser(null, { email: "ayesha@gmail.com" });
    await repo.insertProfile(null, { userId: user.id });

    // Accepting terms without 18+ confirmation is rejected.
    await expect(
      identity.updateProfile(user.id, {
        fullName: "Ayesha",
        gender: "female",
        acceptTerms: true,
      }),
    ).rejects.toThrow(/18\+/i);

    const updated = await identity.updateProfile(user.id, {
      fullName: "Ayesha",
      gender: "female",
      acceptTerms: true,
      confirmAdult: true,
    });
    expect(updated.gender).toBe("female");
    expect(updated.adultConfirmed).toBe(true);
    expect(updated.termsAccepted).toBe(true);

    // Changing gender after initial setup is rejected.
    await expect(
      identity.updateProfile(user.id, { gender: "male" }),
    ).rejects.toThrow(/cannot be changed/i);
  });

  it("supports unblock and in-app account deletion (FR-05 / FR-21)", async () => {
    const services = createApiServices({ useInMemory: true });
    const repo = createInMemoryIdentityRepository();
    const identity = new IdentityAccessService({
      repo,
      transactionManager: passThroughManager(),
      eventBus: services.eventBus,
      otpSender: new FakeOtpSender(),
    });

    const u1 = await repo.insertUser(null, { email: "u1@gmail.com" });
    await repo.insertProfile(null, { userId: u1.id, fullName: "User One" });
    const u2 = await repo.insertUser(null, { email: "u2@gmail.com" });
    await repo.insertProfile(null, { userId: u2.id, fullName: "User Two" });

    await identity.blockUser(u1.id, u2.id);
    expect(await identity.listBlockedUsers(u1.id)).toHaveLength(1);
    await identity.unblockUser(u1.id, u2.id);
    expect(await identity.listBlockedUsers(u1.id)).toHaveLength(0);

    await identity.deleteAccount(u1.id);
    expect(await repo.findUserById(null, u1.id)).toBeNull();
  });

  it("enforces max 5 active trips and max 5 pending seat requests (FR-07 / BR-02)", async () => {
    const eventBus = new EventBus();
    const tm = passThroughManager();
    const identityRepo = createInMemoryIdentityRepository();
    const identity = new IdentityAccessService({
      repo: identityRepo,
      transactionManager: tm,
      eventBus,
      otpSender: new FakeOtpSender(),
    });
    const driver = await identityRepo.insertUser(null, { email: "d@gmail.com" });
    await identityRepo.insertProfile(null, { userId: driver.id, fullName: "Driver" });
    const rider = await identityRepo.insertUser(null, { email: "r@gmail.com" });
    await identityRepo.insertProfile(null, { userId: rider.id, fullName: "Rider" });

    const trips = new TripsService({
      repo: createInMemoryTripsRepository(),
      places: { placeById: (id) => CURATED_PLACES.find((p) => p.id === id) ?? null },
      identity,
      transactionManager: tm,
      eventBus,
    });
    const seatRequests = new SeatRequestsService({
      repo: createInMemorySeatRequestRepository(),
      trips,
      identity,
      transactionManager: tm,
      eventBus,
    });

    const p1 = CURATED_PLACES[0]!.id;
    const p2 = CURATED_PLACES[1]!.id;
    const tripIds: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const created = await trips.post(driver.id, {
        stopPlaceIds: [p1, p2],
        daysOfWeek: [1],
        departureTime: "08:00",
        seatsOffered: 3,
        contributionPkr: 150,
        vehicleType: "car",
        womenOnly: false,
      });
      tripIds.push(created.id);
    }

    await expect(
      trips.post(driver.id, {
        stopPlaceIds: [p1, p2],
        daysOfWeek: [2],
        departureTime: "09:00",
        seatsOffered: 2,
        contributionPkr: 150,
        vehicleType: "car",
        womenOnly: false,
      }),
    ).rejects.toThrow(/at most 5 active trips/i);

    // Pause one trip so driver can post a 6th trip
    await trips.pause(driver.id, tripIds[0]!);
    const sixth = await trips.post(driver.id, {
      stopPlaceIds: [p1, p2],
      daysOfWeek: [3],
      departureTime: "10:00",
      seatsOffered: 2,
      contributionPkr: 150,
      vehicleType: "car",
      womenOnly: false,
    });
    tripIds.push(sixth.id);

    // Rider can create 5 pending requests across active trips, 6th fails.
    const activeTrips = tripIds.slice(1); // 5 active trips
    for (const tripId of activeTrips) {
      await seatRequests.request(rider.id, { tripId, note: "Gate 1" });
    }
    const driver2 = await identityRepo.insertUser(null, { email: "d2@gmail.com" });
    await identityRepo.insertProfile(null, { userId: driver2.id, fullName: "Driver 2" });
    const extraTrip = await trips.post(driver2.id, {
      stopPlaceIds: [p1, p2],
      daysOfWeek: [4],
      departureTime: "11:00",
      seatsOffered: 2,
      contributionPkr: 150,
      vehicleType: "car",
      womenOnly: false,
    });
    await expect(
      seatRequests.request(rider.id, { tripId: extraTrip.id }),
    ).rejects.toThrow(/at most 5 pending seat requests/i);
  });

  it("parses places_fixed.csv normalizing lon -> lng (ADR-15)", () => {
    const csv = [
      "name,type,nearby_area,aliases,lat,lon",
      'SMIU Main Gate,campus,Saddar,"SMIU|Sindh Madressatul Islam University",24.848,67.033',
      "Gulshan Chowrangi,landmark,Gulshan-e-Iqbal,Gulshan,24.922,67.094",
    ].join("\n");
    const parsed = parsePlacesCsv(csv);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      name: "SMIU Main Gate",
      type: "campus",
      nearbyArea: "Saddar",
      lat: 24.848,
      lng: 67.033,
    });
  });

  it("verifies hashed admin credentials and strips EXIF metadata via DiskFileStore (ADR-11)", async () => {
    const passwordHash = hashAdminPassword("super-secret-admin-pass");
    const repo = createInMemoryIdentityRepository();
    const identity = new IdentityAccessService({
      repo,
      transactionManager: passThroughManager(),
      eventBus: new EventBus(),
      adminCredentials: { email: "admin@smiu.local", passwordHash },
    });

    const login = await identity.adminLogin({
      email: "ADMIN@smiu.local",
      password: "super-secret-admin-pass",
    });
    expect(login.token.length).toBeGreaterThan(20);
    await expect(
      identity.adminLogin({ email: "admin@smiu.local", password: "wrong" }),
    ).rejects.toThrow(/Invalid admin credentials/i);

    const dir = await mkdtemp(join(tmpdir(), "humraah-cards-"));
    try {
      const store = new DiskFileStore(dir);
      const rawJpegWithExif = await sharp({
        create: {
          width: 32,
          height: 32,
          channels: 3,
          background: { r: 244, g: 240, b: 232 },
        },
      })
        .jpeg()
        .withMetadata({ exif: { IFD0: { Make: "TestCamera" } } })
        .toBuffer();

      const savedPath = await store.save({
        bytes: rawJpegWithExif,
        contentType: "image/jpeg",
      });
      const readBack = await store.read(savedPath);
      expect(readBack).not.toBeNull();
      const meta = await sharp(readBack!.bytes).metadata();
      expect(meta.exif).toBeUndefined();
      await store.delete(savedPath);
      expect(await store.read(savedPath)).toBeNull();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("wires all 7 scheduled jobs in createApiServices (ADR-14)", async () => {
    const services = createApiServices({ useInMemory: true });
    const results = await services.scheduler.tick();
    expect(results.map((r) => r.name)).toEqual([
      "expire-pending-requests",
      "purge-old-chats",
      "purge-report-evidence",
      "sweep-leftover-cards",
      "remove-expired-otps",
      "auto-pause-stale-trips",
      "seat-drift-check",
    ]);
    expect(results.every((r) => r.status === "ran")).toBe(true);
  });

  it("passes 100 parallel runs of Q-01 seat race (10 accepts, 2 seats -> 2 successes, 0 drift)", async () => {
    for (let run = 0; run < 100; run += 1) {
      const eventBus = new EventBus();
      const idRepo = createInMemoryIdentityRepository();
      const tripsRepo = createInMemoryTripsRepository();
      const seatRepo = createInMemorySeatRequestRepository();

      // Serialized transactional manager with snapshot rollback (mimics PG row locks).
      let queue: Promise<void> = Promise.resolve();
      const tm: TransactionManager<unknown> = {
        async transaction<T>(work: (tx: unknown) => Promise<T>): Promise<T> {
          let release!: () => void;
          const prev = queue;
          queue = new Promise<void>((resolve) => {
            release = resolve;
          });
          await prev;
          const seatSnap = new Map(
            [...seatRepo.state.entries()].map(([k, v]) => [k, { ...v }]),
          );
          const tripSnap = new Map(
            [...tripsRepo.state.trips.entries()].map(([k, v]) => [k, { ...v }]),
          );
          try {
            return await work(null);
          } catch (error) {
            seatRepo.state.clear();
            for (const [k, v] of seatSnap) seatRepo.state.set(k, v);
            tripsRepo.state.trips.clear();
            for (const [k, v] of tripSnap) tripsRepo.state.trips.set(k, v);
            throw error;
          } finally {
            release();
          }
        },
      };

      const identity = new IdentityAccessService({
        repo: idRepo,
        transactionManager: tm,
        eventBus,
      });
      const trips = new TripsService({
        repo: tripsRepo,
        places: { placeById: (id) => CURATED_PLACES.find((p) => p.id === id) ?? null },
        identity,
        transactionManager: tm,
        eventBus,
      });
      const seatRequests = new SeatRequestsService({
        repo: seatRepo,
        trips,
        identity,
        transactionManager: tm,
        eventBus,
      });

      const driver = await idRepo.insertUser(null, { email: "d@gmail.com" });
      await idRepo.insertProfile(null, { userId: driver.id, fullName: "Driver" });
      const trip = await trips.post(driver.id, {
        stopPlaceIds: [CURATED_PLACES[0]!.id, CURATED_PLACES[1]!.id],
        daysOfWeek: [1],
        departureTime: "08:00",
        seatsOffered: 2,
        contributionPkr: 100,
        vehicleType: "car",
        womenOnly: false,
      });

      const reqIds: string[] = [];
      for (let i = 0; i < 10; i += 1) {
        const rider = await idRepo.insertUser(null, { email: `r${i}@gmail.com` });
        await idRepo.insertProfile(null, { userId: rider.id, fullName: `R${i}` });
        const req = await seatRequests.request(rider.id, { tripId: trip.id });
        reqIds.push(req.id);
      }

      const outcomes = await Promise.allSettled(
        reqIds.map((id) => seatRequests.accept(driver.id, id)),
      );
      const successes = outcomes.filter((o) => o.status === "fulfilled").length;
      expect(successes).toBe(2);
      const savedTrip = await tripsRepo.findTripById(null, trip.id);
      expect(savedTrip?.seatsTaken).toBe(2);
      const drift = await seatRequests.checkSeatDrift();
      expect(drift).toHaveLength(0);
    }
  }, 15_000);
});
