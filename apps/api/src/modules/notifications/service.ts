import type {
  NotificationItem,
  NotificationListResponse,
} from "@smiu/contract";
import {
  notFound,
  runUnitOfWork,
  systemClock,
  type Clock,
  type DomainEvent,
  type EventBus,
  type TransactionManager,
} from "@smiu/platform";
import type {
  NotificationRecord,
  NotificationRepository,
} from "./repository";

export interface NotificationsServiceDeps<Tx> {
  repo: NotificationRepository<Tx>;
  transactionManager: TransactionManager<Tx>;
  eventBus: EventBus;
  clock?: Clock;
  onPostCommitError?: (error: unknown, event: DomainEvent) => void;
}

export function toContractNotification(record: NotificationRecord): NotificationItem {
  const item: NotificationItem = {
    id: record.id,
    type: record.type,
    title: record.title,
    read: record.read,
    createdAt: record.createdAt.toISOString(),
  };
  if (record.body !== null) item.body = record.body;
  return item;
}

export interface CreateNotificationInput {
  userId: string;
  type: string;
  title: string;
  body?: string;
}

export class NotificationsService<Tx = unknown> {
  private readonly deps: NotificationsServiceDeps<Tx>;
  private readonly repo: NotificationRepository<Tx>;
  private readonly clock: Clock;

  constructor(deps: NotificationsServiceDeps<Tx>) {
    this.deps = deps;
    this.repo = deps.repo;
    this.clock = deps.clock ?? systemClock;
  }

  async create(input: CreateNotificationInput): Promise<NotificationItem> {
    const record = await runUnitOfWork(this.deps, (uow) =>
      this.createInTx(uow.tx, input),
    );
    return toContractNotification(record);
  }

  /** Insert a notification inside the caller's transaction (event listeners). */
  async createInTx(
    tx: Tx,
    input: CreateNotificationInput,
  ): Promise<NotificationRecord> {
    return this.repo.insertNotification(tx, {
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      createdAt: this.clock.now(),
    });
  }

  async list(userId: string): Promise<NotificationListResponse> {
    return runUnitOfWork(this.deps, async (uow) => {
      const tx = uow.tx;
      const [items, unreadCount] = await Promise.all([
        this.repo.listByUser(tx, userId),
        this.repo.countUnreadByUser(tx, userId),
      ]);
      return {
        unreadCount,
        items: items.map(toContractNotification),
      };
    });
  }

  async unreadCount(userId: string): Promise<number> {
    return runUnitOfWork(this.deps, (uow) =>
      this.repo.countUnreadByUser(uow.tx, userId),
    );
  }

  async markRead(userId: string, notificationId: string): Promise<void> {
    await runUnitOfWork(this.deps, async (uow) => {
      const changed = await this.repo.markReadForUser(
        uow.tx,
        notificationId,
        userId,
      );
      if (!changed) throw notFound("Notification not found.");
    });
  }

  async deleteForUserInTx(tx: Tx, userId: string): Promise<number> {
    return this.repo.deleteByUser(tx, userId);
  }
}

export function registerNotificationEventListeners<Tx>(
  eventBus: EventBus,
  service: NotificationsService<Tx>,
): () => void {
  const unsubscribers: Array<() => void> = [];

  const listen = (
    type: string,
    build: (
      payload: Readonly<Record<string, string>>,
    ) => CreateNotificationInput | null,
  ) => {
    unsubscribers.push(
      eventBus.subscribe(type, async (event, context) => {
        const input = build(event.payload);
        if (!input) return;
        await service.createInTx(context.tx as Tx, input);
      }),
    );
  };

  listen("SeatAccepted", (payload) => {
    const userId = payload.riderId;
    if (!userId) return null;
    return {
      userId,
      type: "seat_accepted",
      title: "Seat request accepted",
      body: "Your seat request was accepted.",
    };
  });

  listen("SeatEnded", (payload) => {
    const userId = payload.riderId;
    if (!userId) return null;
    return {
      userId,
      type: "seat_ended",
      title: "Seat request ended",
      body: "Your seat request is no longer active.",
    };
  });

  listen("AccountSuspended", (payload) => {
    const userId = payload.userId;
    if (!userId) return null;
    return { userId, type: "account_suspended", title: "Account suspended" };
  });

  listen("AccountBanned", (payload) => {
    const userId = payload.userId;
    if (!userId) return null;
    return { userId, type: "account_banned", title: "Account banned" };
  });

  listen("AccountReinstated", (payload) => {
    const userId = payload.userId;
    if (!userId) return null;
    return { userId, type: "account_reinstated", title: "Account reinstated" };
  });

  listen("VerificationRevoked", (payload) => {
    const userId = payload.userId;
    if (!userId) return null;
    return {
      userId,
      type: "verification_revoked",
      title: "Verification revoked",
    };
  });

  unsubscribers.push(
    eventBus.subscribe("AccountDeleted", async (event, context) => {
      const userId = event.payload.userId;
      if (!userId) return;
      await service.deleteForUserInTx(context.tx as Tx, userId);
    }),
  );

  return () => {
    for (const unsubscribe of unsubscribers) unsubscribe();
  };
}
