import { WorkerRuntime } from "./runtime.js";

const runtime = new WorkerRuntime({ name: "bd-commerce-worker" });
runtime.start();

const shutdown = (signal: NodeJS.Signals): void => {
  void runtime.stop(signal).finally(() => {
    process.exit(0);
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
