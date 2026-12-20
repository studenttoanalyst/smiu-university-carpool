import { describe, expect, it } from "vitest";
import {
  EventBus,
  EventRecursionError,
  MAX_EVENT_RECURSION_DEPTH,
  type DomainEvent,
} from "./events";
import { runUnitOfWork, type TransactionManager } from "./unit-of-work";

describe("EventBus recursion", () => {
  it(`allows at most ${MAX_EVENT_RECURSION_DEPTH} nested events`, async () => {
    const bus = new EventBus();
    let seen = 0;

    bus.subscribe("Ping", (event, ctx) => {
      seen += 1;
      if (ctx.depth < MAX_EVENT_RECURSION_DEPTH) {
        ctx.publish({ type: "Ping", payload: { id: event.payload.id ?? "1" } });
      }
    });

    await bus.publish({ type: "Ping", payload: { id: "1" } });
    expect(seen).toBe(MAX_EVENT_RECURSION_DEPTH + 1);
  });

  it("rejects recursion deeper than the limit", async () => {
    const bus = new EventBus();
    let seen = 0;

    bus.subscribe("Ping", (event, ctx) => {
      seen += 1;
      ctx.publish({ type: "Ping", payload: { id: event.payload.id ?? "1" } });
    });

    await expect(
      bus.publish({ type: "Ping", payload: { id: "1" } }),
    ).rejects.toBeInstanceOf(EventRecursionError);
    expect(seen).toBe(MAX_EVENT_RECURSION_DEPTH + 1);
  });
});

describe("EventBus ordering", () => {
  it("runs listeners in subscription order and nested events in FIFO order", async () => {
    const bus = new EventBus();
    const order: string[] = [];

    bus.subscribe("A", () => {
      order.push("A:1");
    });
    bus.subscribe("A", (_event, ctx) => {
      order.push("A:2");
      ctx.publish({ type: "B", payload: { id: "2" } });
    });
    bus.subscribe("A", () => {
      order.push("A:3");
    });
    bus.subscribe("B", () => {
      order.push("B:1");
    });

    await bus.publish({ type: "A", payload: { id: "1" } });
    expect(order).toEqual(["A:1", "A:2", "A:3", "B:1"]);
  });

  it("keeps independent events in publish order", async () => {
    const bus = new EventBus();
    const order: string[] = [];
    bus.subscribe("A", () => {
      order.push("A");
    });
    bus.subscribe("B", () => {
      order.push("B");
    });

    await bus.publish({ type: "A", payload: { id: "1" } });
    await bus.publish({ type: "B", payload: { id: "2" } });
    expect(order).toEqual(["A", "B"]);
  });

  it("supports unsubscribing", async () => {
    const bus = new EventBus();
    let calls = 0;
    const off = bus.subscribe("A", () => {
      calls += 1;
    });
    off();
    await bus.publish({ type: "A", payload: { id: "1" } });
    expect(calls).toBe(0);
  });
});

describe("UnitOfWork events", () => {
  function fakeTransactionManager(): {
    manager: TransactionManager<string>;
    log: string[];
  } {
    const log: string[] = [];
    return {
      log,
      manager: {
        async transaction(work) {
          log.push("begin");
          const result = await work("tx-1");
          log.push("commit");
          return result;
        },
      },
    };
  }

  it("dispatches in-transaction events before commit and post-commit after commit", async () => {
    const bus = new EventBus();
    const { manager, log } = fakeTransactionManager();

    bus.subscribe("TripChanged", (_event, ctx) => {
      log.push(`in-tx:${String(ctx.tx)}`);
    });
    bus.subscribe(
      "TripChanged",
      () => {
        log.push("post-commit");
      },
      { phase: "postCommit" },
    );

    const result = await runUnitOfWork(
      { transactionManager: manager, eventBus: bus },
      async (uow) => {
        log.push("work");
        uow.publish({ type: "TripChanged", payload: { tripId: "t1" } });
        uow.publishPostCommit({ type: "TripChanged", payload: { tripId: "t1" } });
        return 42;
      },
    );

    expect(result).toBe(42);
    expect(log).toEqual(["begin", "work", "in-tx:tx-1", "commit", "post-commit"]);
  });

  it("drops post-commit events when the transaction fails", async () => {
    const bus = new EventBus();
    let postCommitCalls = 0;
    bus.subscribe(
      "TripChanged",
      () => {
        postCommitCalls += 1;
      },
      { phase: "postCommit" },
    );

    const manager: TransactionManager<string> = {
      async transaction(work) {
        return work("tx");
      },
    };

    await expect(
      runUnitOfWork({ transactionManager: manager, eventBus: bus }, async (uow) => {
        uow.publishPostCommit({ type: "TripChanged", payload: { tripId: "t1" } });
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(postCommitCalls).toBe(0);
  });

  it("catches post-commit listener errors without failing the request", async () => {
    const bus = new EventBus();
    const seen: string[] = [];
    const errors: unknown[] = [];

    bus.subscribe(
      "TripChanged",
      () => {
        throw new Error("listener failed");
      },
      { phase: "postCommit" },
    );
    bus.subscribe(
      "TripChanged",
      () => {
        seen.push("second-listener");
      },
      { phase: "postCommit" },
    );

    const manager: TransactionManager<string> = {
      async transaction(work) {
        return work("tx");
      },
    };

    await runUnitOfWork(
      {
        transactionManager: manager,
        eventBus: bus,
        onPostCommitError: (error) => errors.push(error),
      },
      async (uow) => {
        uow.publishPostCommit({ type: "TripChanged", payload: { tripId: "t1" } });
        return "ok";
      },
    );

    expect(seen).toEqual(["second-listener"]);
    expect(errors).toHaveLength(1);
  });
});
