import cluster from "node:cluster";
import os from "node:os";
import { createServer } from "node:http";
import mongoose from "mongoose";
import sticky from "@socket.io/sticky";
import { createApp } from "./app.js";
import { connectDb } from "./config/db.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { closeRedis, connectRedis } from "./config/redis.js";
import { ensureContent } from "./seed/content.js";
import { startOutboxPublisher, stopOutboxPublisher } from "./jobs/publish.js";
import { closeSocketAdapter, initSocket } from "./sockets/index.js";
import { getIo } from "./sockets/io.js";
import { migrateGalleryFields } from "./modules/content/content.service.js";

const { setupMaster, setupWorker } = sticky;

if (env.NODE_ENV === "production") {
  const required = ["INNGEST_EVENT_KEY", "INNGEST_SIGNING_KEY", "ADMIN_EMAIL", "SMTP_HOST"];
  const missing = required.filter((key) => !env[key]);
  if (missing.length) throw new Error(`Missing production integrations: ${missing.join(", ")}`);
}
if (env.GOOGLE_SSO_ENABLED === "true") {
  const missingGoogle = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"].filter((key) => !env[key]);
  if (missingGoogle.length) throw new Error(`Google sign-in is enabled but missing: ${missingGoogle.join(", ")}`);
}

if (cluster.isPrimary) {
  const workerCount = Math.min(os.availableParallelism(), 2);
  const socketProxyServer = createServer();
  const readyWorkers = new Set();
  let workerOneStarted = false;
  let shuttingDown = false;

  setupMaster(socketProxyServer, { loadBalancingMethod: "least-connection" });

  function forkWorker(workerIndex) {
    const worker = cluster.fork({ WORKER_INDEX: String(workerIndex) });
    worker.workerIndex = workerIndex;
    return worker;
  }

  cluster.on("message", (worker, message) => {
    if (message?.type !== "worker-ready") return;
    readyWorkers.add(worker.id);
    if (message.workerIndex === "0" && workerCount > 1 && !workerOneStarted) {
      workerOneStarted = true;
      forkWorker(1);
    }
    if (readyWorkers.size === workerCount && !socketProxyServer.listening) {
      socketProxyServer.listen(Number(env.PORT) + 1, () => logger.info(`API socket proxy listening on ${Number(env.PORT) + 1} with ${workerCount} workers`));
    }
  });

  cluster.on("exit", (worker, code, signal) => {
    readyWorkers.delete(worker.id);
    logger.error("API worker exited", { worker: worker.workerIndex, code, signal });
    if (!shuttingDown) {
      if (worker.workerIndex === 1) workerOneStarted = true;
      forkWorker(worker.workerIndex);
    }
  });

  forkWorker(0);

  async function shutdownPrimary() {
    if (shuttingDown) return;
    shuttingDown = true;
    const serverClosed = socketProxyServer.listening ? new Promise((resolve) => socketProxyServer.close(resolve)) : Promise.resolve();
    const workers = Object.values(cluster.workers || {}).filter(Boolean);
    const exits = workers.map((worker) => new Promise((resolve) => worker.once("exit", resolve)));
    workers.forEach((worker) => worker.process.kill("SIGTERM"));
    await Promise.all(exits);
    await serverClosed;
    process.exit(0);
  }
  process.on("SIGTERM", shutdownPrimary);
  process.on("SIGINT", shutdownPrimary);
} else {
  const workerIndex = process.env.WORKER_INDEX || "0";
  const app = createApp();
  const apiServer = createServer(app);
  const socketServer = createServer();

  await connectDb();
  if (workerIndex === "0") {
    await migrateGalleryFields();
    await ensureContent();
  }
  await connectRedis();
  if (workerIndex === "0") startOutboxPublisher();
  await initSocket(socketServer);
  setupWorker(getIo());
  await new Promise((resolve, reject) => {
    apiServer.once("error", reject);
    apiServer.listen(env.PORT, () => {
      apiServer.off("error", reject);
      resolve();
    });
  });
  process.send?.({ type: "worker-ready", workerIndex });
  logger.info(`API worker ${workerIndex} ready`);

  let shuttingDown = false;
  async function shutdownWorker() {
    if (shuttingDown) return;
    shuttingDown = true;
    const io = getIo();
    if (io) await new Promise((resolve) => io.close(resolve));
    if (apiServer.listening) {
      const closed = new Promise((resolve) => apiServer.close(resolve));
      const forceCloseTimer = setTimeout(() => apiServer.closeAllConnections?.(), 10_000);
      forceCloseTimer.unref?.();
      await closed;
      clearTimeout(forceCloseTimer);
    }
    await stopOutboxPublisher();
    await mongoose.disconnect();
    await closeSocketAdapter();
    await closeRedis();
    process.exit(0);
  }
  process.on("SIGTERM", shutdownWorker);
  process.on("SIGINT", shutdownWorker);
}
