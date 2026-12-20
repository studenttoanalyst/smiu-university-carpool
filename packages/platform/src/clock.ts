/**
 * Injectable clock so time-dependent logic is testable.
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

export function fixedClock(at: string | Date): Clock {
  const fixed = at instanceof Date ? new Date(at.getTime()) : new Date(at);
  if (Number.isNaN(fixed.getTime())) {
    throw new Error(`Invalid fixed clock time: ${String(at)}`);
  }
  return { now: () => new Date(fixed.getTime()) };
}

export function advanceableClock(start: string | Date): {
  clock: Clock;
  set(at: string | Date): void;
  advance(ms: number): void;
} {
  let current = start instanceof Date ? new Date(start.getTime()) : new Date(start);
  if (Number.isNaN(current.getTime())) {
    throw new Error(`Invalid clock start time: ${String(start)}`);
  }
  return {
    clock: { now: () => new Date(current.getTime()) },
    set(at) {
      current = at instanceof Date ? new Date(at.getTime()) : new Date(at);
    },
    advance(ms) {
      current = new Date(current.getTime() + ms);
    },
  };
}
