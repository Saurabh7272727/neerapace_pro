import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { cacheDel, cacheSet, getRedis, redisMode } from "../config/redis.js";
import { isParticipant, markRead, sendMessage } from "../modules/chat/chat.service.js";
import { User } from "../models/index.js";
import { readCookie } from "../utils/http.js";
import { verifyAccess } from "../utils/tokens.js";
import { setIo } from "./io.js";

let adapterClients = [];

export async function initSocket(server) {
  const io = new Server(server, {
    cors: { origin: env.CLIENT_ORIGIN, credentials: true },
  });
  setIo(io);

  if (redisMode() === "redis") {
    const redis = getRedis();
    const pubClient = redis.duplicate();
    const subClient = redis.duplicate();
    pubClient.on("error", (error) => logger.error("Socket.IO Redis publisher error", error.message));
    subClient.on("error", (error) => logger.error("Socket.IO Redis subscriber error", error.message));
    await Promise.all([pubClient.connect(), subClient.connect()]);
    io.adapter(createAdapter(pubClient, subClient));
    adapterClients = [pubClient, subClient];
  }

  io.use(async (socket, next) => {
    try {
      const token = readCookie(socket.handshake.headers.cookie || "", "np_access");
      if (!token) return next(new Error("unauthorized"));
      const payload = verifyAccess(token);
      const user = await User.findOne({ _id: payload.sub, deletedAt: null }).select("role status name authVersion").lean();
      if (!user || !["active", "pending_approval", "rejected"].includes(user.status) || (payload.ver ?? 0) !== (user.authVersion ?? 0)) return next(new Error("unauthorized"));
      socket.user = { ...user, id: String(user._id) };
      return next();
    } catch {
      return next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const userId = String(socket.user.id);
    socket.join(`user:${userId}`);
    cacheSet(`presence:${userId}`, "1", 60).catch(() => {});
    io.emit("presence", { userId, online: true });
    // This heartbeat is scoped to the socket's owning worker, unlike global jobs.
    const heartbeat = setInterval(() => {
      cacheSet(`presence:${userId}`, "1", 60).catch(() => {});
    }, 25_000);

    socket.on("conversation:join", async (conversationId, ack) => {
      try {
        const allowed = await isParticipant(conversationId, socket.user.id);
        if (!allowed) return ack?.({ ok: false });
        socket.join(`conversation:${conversationId}`);
        return ack?.({ ok: true });
      } catch {
        return ack?.({ ok: false, error: "Conversation could not be opened" });
      }
    });

    socket.on("message:send", async (payload = {}, ack) => {
      try {
        const message = await sendMessage({
          user: socket.user,
          conversationId: payload.conversationId,
          body: payload.body,
          imageUrl: payload.imageUrl,
          imagePublicId: payload.imagePublicId,
        });
        ack?.({ ok: true, message });
      } catch (error) {
        ack?.({ ok: false, error: error?.status && error.status < 500 ? error.message : "Message failed" });
      }
    });

    socket.on("typing", (payload = {}) => {
      if (!payload.conversationId || !socket.rooms.has(`conversation:${payload.conversationId}`)) return;
      socket.to(`conversation:${payload.conversationId}`).emit("typing", {
        conversationId: payload.conversationId,
        userId,
        name: socket.user.name,
      });
    });

    socket.on("conversation:read", async (payload = {}) => {
      if (!payload.conversationId) return;
      try {
        await markRead(socket.user.id, payload.conversationId);
      } catch {
        /* Read receipts are best-effort over the socket. */
      }
    });

    socket.on("disconnect", async () => {
      clearInterval(heartbeat);
      const sockets = await io.in(`user:${userId}`).fetchSockets();
      if (sockets.length === 0) {
        try {
          await cacheDel(`presence:${userId}`);
          io.emit("presence", { userId, online: false });
        } catch {
          /* Presence cleanup is best-effort. */
        }
      }
    });
  });

  return io;
}

export async function closeSocketAdapter() {
  await Promise.all(adapterClients.map((client) => client.quit().catch(() => {})));
  adapterClients = [];
}
