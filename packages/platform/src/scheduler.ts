import { systemClock, type Clock } from "./clock";

export interface ScheduledJobContext {
  clock: Clock;
}

export interface ScheduledJob {
  name: string;
  intervalMs: number;
  run(context: ScheduledJobContext): Promise<void> | void;
}

export type ScheduledJobRunStatus = "ran" | "failed" | "skipped-in-progress" | "not-due";

export interface ScheduledJobRunResult {
  name: string;
  status: ScheduledJobRunStatus;
  startedAt: Date;
  error?: unknown;
}

interface JobState {
  job: ScheduledJob;
  lastStartedAt: number | null;
  inFlight: boolean;
}

export interface ScheduledJobRunnerOptions {
  clock?: Clock;
  /** How often the single in-process timer calls tick(). */
  tickIntervalMs?: number;
  onError?: (job: ScheduledJob, error: unknown) => void;
}

interface TimerHost {
  setInterval(callback: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

function getTimerHost(): TimerHost {
  const host = globalThis as unknown as Partial<TimerHost>;
  if (typeof host.setInterval !== "function" || typeof host.clearInterval !== "function") {
    throw new Error("Timers are not available in this runtime");
  }
  return host as TimerHost;
}

/**
 * Idempotent scheduled-job runner (ADR-14).
 * - Uses one in-process timer and an injectable clock.
 * - A job that is already running is skipped, never started twice in parallel.
 * - tick() is deterministic and can be called directly in tests.
 */
export class ScheduledJobRunner {
  private readonly clock: Clock;
  private readonly tickIntervalMs: number;
  private readonly onError?: ((job: ScheduledJob, error: unknown) => void) | undefined;
  private readonly states = new Map<string, JobState>();
  private timer: unknown = null;

  constructor(options: ScheduledJobRunnerOptions = {}) {
    this.clock = options.clock ?? systemClock;
    this.tickIntervalMs = options.tickIntervalMs ?? 60_000;
    this.onError = options.onError;
  }

  register(job: ScheduledJob): () => void {
    if (this.states.has(job.name)) {
      throw new Error(`Scheduled job already registered: ${job.name}`);
    }
    this.states.set(job.name, {
      job,
      lastStartedAt: null,
      inFlight: false,
    });
    return () => {
      this.states.delete(job.name);
    };
  }

  start(): void {
    if (this.timer !== null) return;
    const host = getTimerHost();
    this.timer = host.setInterval(() => {
      void this.tick();
    }, this.tickIntervalMs);
  }

  stop(): void {
    if (this.timer === null) return;
    getTimerHost().clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<ScheduledJobRunResult[]> {
    const results: ScheduledJobRunResult[] = [];
    for (const state of this.states.values()) {
      results.push(await this.runState(state));
    }
    return results;
  }

  async runJob(name: string): Promise<ScheduledJobRunResult> {
    const state = this.states.get(name);
    if (!state) throw new Error(`Unknown scheduled job: ${name}`);
    return this.runState(state);
  }

  private async runState(state: JobState): Promise<ScheduledJobRunResult> {
    const now = this.clock.now();
    const nowMs = now.getTime();

    if (state.inFlight) {
      return { name: state.job.name, status: "skipped-in-progress", startedAt: now };
    }
    if (
      state.lastStartedAt !== null &&
      nowMs - state.lastStartedAt < state.job.intervalMs
    ) {
      return { name: state.job.name, status: "not-due", startedAt: now };
    }

    state.inFlight = true;
    state.lastStartedAt = nowMs;
    try {
      await state.job.run({ clock: this.clock });
      return { name: state.job.name, status: "ran", startedAt: now };
    } catch (error) {
      this.onError?.(state.job, error);
      return { name: state.job.name, status: "failed", startedAt: now, error };
    } finally {
      state.inFlight = false;
    }
  }
}
