/**
 * Worker runtime. Phase 1 only establishes process lifecycle: the API and the
 * worker share one codebase and run as separate processes (workplan section 3.1).
 * BullMQ queue processors, the outbox relay and reservation expiry are added in
 * the phase that owns them.
 */
export interface WorkerRuntimeOptions {
  name: string;
  shutdownTimeoutMs?: number;
}

export class WorkerRuntime {
  private startedAt: number | null = null;
  private stopping = false;

  constructor(private readonly options: WorkerRuntimeOptions) {}

  start(): void {
    if (this.startedAt !== null) {
      return;
    }
    this.startedAt = Date.now();
    console.log(
      JSON.stringify({
        level: "info",
        service: "worker",
        name: this.options.name,
        message: "worker started",
        timestamp: new Date().toISOString(),
      }),
    );
  }

  async stop(reason: string): Promise<void> {
    if (this.stopping) {
      return;
    }
    this.stopping = true;
    const uptimeSeconds =
      this.startedAt === null ? 0 : Math.round((Date.now() - this.startedAt) / 1000);
    console.log(
      JSON.stringify({
        level: "info",
        service: "worker",
        name: this.options.name,
        message: "worker stopped",
        reason,
        uptimeSeconds,
        timestamp: new Date().toISOString(),
      }),
    );
  }

  get isRunning(): boolean {
    return this.startedAt !== null && !this.stopping;
  }
}
