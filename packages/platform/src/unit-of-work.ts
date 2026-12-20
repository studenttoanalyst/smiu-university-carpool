import type { DomainEvent, EventBus } from "./events";

/**
 * One unit of work per request (ADR-09).
 * In-transaction events are dispatched inside the database transaction;
 * post-commit events are best-effort and dispatched only after commit.
 */
export interface TransactionManager<Tx> {
  transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T>;
}

export interface UnitOfWork<Tx> {
  readonly tx: Tx;
  /** Queue an in-transaction event (all-or-nothing with the transaction). */
  publish(event: DomainEvent): void;
  /** Queue a best-effort event to dispatch after commit. */
  publishPostCommit(event: DomainEvent): void;
}

export interface UnitOfWorkDependencies<Tx> {
  transactionManager: TransactionManager<Tx>;
  eventBus: EventBus;
  onPostCommitError?: (error: unknown, event: DomainEvent) => void;
}

export async function runUnitOfWork<Tx, T>(
  deps: UnitOfWorkDependencies<Tx>,
  work: (uow: UnitOfWork<Tx>) => Promise<T>,
): Promise<T> {
  const { transactionManager, eventBus, onPostCommitError } = deps;

  const outcome = await transactionManager.transaction(async (tx) => {
    const inTransaction: DomainEvent[] = [];
    const postCommit: DomainEvent[] = [];

    const uow: UnitOfWork<Tx> = {
      tx,
      publish(event) {
        inTransaction.push(event);
      },
      publishPostCommit(event) {
        postCommit.push(event);
      },
    };

    const result = await work(uow);

    if (inTransaction.length > 0) {
      await eventBus.dispatch(
        inTransaction.map((event) => ({ event, depth: 0 })),
        "inTransaction",
        tx,
      );
    }

    return { result, postCommit };
  });

  if (outcome.postCommit.length > 0) {
    const errors: unknown[] = [];
    await eventBus.dispatch(
      outcome.postCommit.map((event) => ({ event, depth: 0 })),
      "postCommit",
      undefined,
      (error, event) => {
        errors.push(error);
        onPostCommitError?.(error, event);
      },
    );
    void errors;
  }

  return outcome.result;
}
