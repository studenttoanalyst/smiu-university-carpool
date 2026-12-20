import { describe, expect, it } from "vitest";
import { advanceableClock } from "./clock";
import { ScheduledJobRunner } from "./scheduler";

describe("ScheduledJobRunner", () => {
  it("runs due jobs once per interval and stays idempotent", async () => {
    const time = advanceableClock("2026-01-01T00:00:00.000Z");
    const runner = new ScheduledJobRunner({ clock: time.clock, tickIntervalMs: 1000 });
    let runs = 0;

    runner.register({
      name: "expire-requests",
      intervalMs: 60_000,
      run() {
        runs += 1;
      },
    });

    const first = await runner.tick();
    expect(first.map((r) => r.status)).toEqual(["ran"]);
    expect(runs).toBe(1);

    time.advance(30_000);
    const second = await runner.tick();
    expect(second.map((r) => r.status)).toEqual(["not-due"]);

    time.advance(30_000);
    const third = await runner.tick();
    expect(third.map((r) => r.status)).toEqual(["ran"]);
    expect(runs).toBe(2);
  });

  it("skips a job that is already in progress", async () => {
    const time = advanceableClock("2026-01-01T00:00:00.000Z");
    const runner = new ScheduledJobRunner({ clock: time.clock });
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let runs = 0;

    runner.register({
      name: "purge-chats",
      intervalMs: 60_000,
      async run() {
        runs += 1;
        await gate;
      },
    });

    const firstRun = runner.runJob("purge-chats");
    const overlapping = await runner.runJob("purge-chats");
    expect(overlapping.status).toBe("skipped-in-progress");
    expect(runs).toBe(1);

    release();
    expect((await firstRun).status).toBe("ran");
  });
});
