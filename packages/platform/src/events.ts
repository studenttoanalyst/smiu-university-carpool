/**
 * In-process event bus (ADR-09).
 * Events carry IDs only. Max recursion depth is 5.
 */

export const MAX_EVENT_RECURSION_DEPTH = 5 as const;

export const DOMAIN_EVENT_TYPES = [
  "UserBlocked",
  "AccountSuspended",
  "AccountBanned",
  "AccountReinstated",
  "VerificationRevoked",
  "TripChanged",
  "TripPaused",
  "TripRemoved",
  "SeatAccepted",
  "SeatEnded",
] as const;

export type DomainEventType = (typeof DOMAIN_EVENT_TYPES)[number];

export type EventPayload = Readonly<Record<string, string>>;

export interface DomainEvent<T extends string = string> {
  type: T;
  payload: EventPayload;
}

export type EventPhase = "inTransaction" | "postCommit";

export interface EventContext {
  readonly phase: EventPhase;
  readonly depth: number;
  readonly tx: unknown;
  /** Publish a follow-up event in the same phase (subject to recursion limit). */
  publish(event: DomainEvent): void;
}

export type EventListener<T extends string = string> = (
  event: DomainEvent<T>,
  context: EventContext,
) => void | Promise<void>;

export interface PublishOptions {
  phase?: EventPhase;
  tx?: unknown;
  /** When set, listener errors are reported here and dispatch continues. */
  onError?: (error: unknown, event: DomainEvent) => void;
}

export class EventRecursionError extends Error {
  constructor(depth: number) {
    super(
      `Event recursion depth ${depth} exceeds maximum of ${MAX_EVENT_RECURSION_DEPTH}`,
    );
    this.name = "EventRecursionError";
  }
}

interface QueueItem {
  event: DomainEvent;
  depth: number;
}

export class EventBus {
  private readonly listeners = new Map<string, Set<EventListener>>();

  subscribe<T extends string = DomainEventType>(
    type: T,
    listener: EventListener<T>,
    options: { phase?: EventPhase } = {},
  ): () => void {
    const phase = options.phase ?? "inTransaction";
    const key = `${phase}:${type}`;
    let set = this.listeners.get(key);
    if (!set) {
      set = new Set();
      this.listeners.set(key, set);
    }
    const entry = listener as EventListener;
    set.add(entry);
    return () => {
      set?.delete(entry);
    };
  }

  async publish(
    event: DomainEvent,
    options: PublishOptions = {},
  ): Promise<void> {
    const phase = options.phase ?? "inTransaction";
    await this.dispatch([{ event, depth: 0 }], phase, options.tx, options.onError);
  }

  /**
   * Dispatches all items in FIFO order. Events published by listeners are
   * appended to the queue with depth + 1. Listener order is subscription order.
   */
  async dispatch(
    initial: ReadonlyArray<QueueItem>,
    phase: EventPhase,
    tx?: unknown,
    onError?: (error: unknown, event: DomainEvent) => void,
  ): Promise<void> {
    const queue: QueueItem[] = initial.map((item) => ({ ...item }));
    for (let i = 0; i < queue.length; i += 1) {
      const item = queue[i]!;
      if (item.depth > MAX_EVENT_RECURSION_DEPTH) {
        throw new EventRecursionError(item.depth);
      }
      const set = this.listeners.get(`${phase}:${item.event.type}`);
      if (!set || set.size === 0) continue;

      const context: EventContext = {
        phase,
        depth: item.depth,
        tx,
        publish: (next) => {
          const nextDepth = item.depth + 1;
          if (nextDepth > MAX_EVENT_RECURSION_DEPTH) {
            throw new EventRecursionError(nextDepth);
          }
          queue.push({ event: next, depth: nextDepth });
        },
      };

      for (const listener of Array.from(set)) {
        try {
          await listener(item.event, context);
        } catch (error) {
          if (!onError) throw error;
          onError(error, item.event);
        }
      }
    }
  }
}
