import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import path from "path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import cookieParser from "cookie-parser";
import { Server } from "socket.io";

import authRoutes from "./routes/authRouter.js";
import adminRoutes from "./routes/adminRouter.js";
import translateRoutes from "./routes/translateRouter.js";
import dictionaryRoutes from "./routes/dictionaryRoutes.js";
import { LiveTranslateSession } from "./services/liveTranslateService.js";
import { DIALECTS } from "./constants/dialects.js";
import type { Frame } from "./db/db.types.js";

const app = express();
const server = createServer(app);
const PORT = process.env.PORT || 8080;
const isProduction = process.env.NODE_ENV === "production";
const CLIENT_DIST = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../client/dist",
);

const ALLOWED_DIALECTS = new Set<string>(DIALECTS);
const MIN_FRAME_INTERVAL_MS = 50;
const MAX_SOCKET_MESSAGE_BYTES = 256 * 1024;

if (process.env.TRUST_PROXY) {
  app.set("trust proxy", Number(process.env.TRUST_PROXY));
}

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "default-src": ["'self'"],
        "script-src": [
          "'self'",
          "'wasm-unsafe-eval'",
          "https://cdn.jsdelivr.net",
        ],
        "connect-src": [
          "'self'",
          "https://cdn.jsdelivr.net",
          "https://storage.googleapis.com",
        ],
        "worker-src": ["'self'", "blob:"],
        "img-src": ["'self'", "data:", "blob:"],
      },
    },
  }),
);

app.use(cookieParser());
app.use(morgan(isProduction ? "combined" : "dev"));
app.use("/api/admin", express.json({ limit: "5mb" }));
app.use(express.json());

if (process.env.NODE_ENV === "development") {
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || "http://localhost:5173",
      credentials: true,
    }),
  );
}

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/translate", translateRoutes);
app.use("/api/dictionary", dictionaryRoutes);
app.get("/api/health", (_, res) => res.json({ status: "ok" }));
app.use("/api", (_req, res) => {
  res.status(404).json({ message: "not found" });
});

const io = new Server(server, {
  path: "/ws/translate",
  maxHttpBufferSize: MAX_SOCKET_MESSAGE_BYTES,
  cors: { origin: process.env.CORS_ORIGIN || "http://localhost:5173" },
});

function isValidHand(hand: unknown): boolean {
  if (hand === null || hand === undefined) return true;
  const landmarks = (hand as { landmarks?: unknown }).landmarks;
  return Array.isArray(landmarks) && landmarks.length === 21;
}

function isValidFrame(frame: unknown): frame is Frame {
  if (!frame || typeof frame !== "object") return false;
  const f = frame as Partial<Frame>;
  if (typeof f.timestamp !== "number" || !Number.isFinite(f.timestamp)) {
    return false;
  }
  if (!f.hands || typeof f.hands !== "object") return false;
  if (!isValidHand(f.hands.left) || !isValidHand(f.hands.right)) return false;
  if (
    f.pose &&
    (!Array.isArray(f.pose.landmarks) || f.pose.landmarks.length > 10)
  ) {
    return false;
  }
  if (
    f.face &&
    (!Array.isArray(f.face.landmarks) || f.face.landmarks.length > 500)
  ) {
    return false;
  }
  return true;
}

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  let session: LiveTranslateSession | null = null;
  let lastFrameAt = 0;
  let lastTimestamp = 0;

  socket.on("translate:start", async (payload: unknown) => {
    const dialect = (payload as { dialect?: unknown } | null | undefined)
      ?.dialect;
    if (typeof dialect !== "string" || !ALLOWED_DIALECTS.has(dialect)) {
      socket.emit("translate:error", { message: "لهجة غير مدعومة" });
      return;
    }

    try {
      console.log(`Starting translation session for dialect: ${dialect}`);
      session?.reset();
      session = await LiveTranslateSession.create(dialect);
      lastFrameAt = 0;
      lastTimestamp = 0;
      socket.emit("translate:ready");
      console.log("Translation session ready for client:", socket.id);
    } catch (err) {
      console.error("فشل بناء فهرس اللهجة:", err);
      socket.emit("translate:error", {
        message: "تعذّر تهيئة الجلسة. تأكد من وجود بيانات اللهجة.",
      });
    }
  });

  socket.on("translate:frame", (frame: unknown) => {
    if (!session) {
      socket.emit("translate:error", {
        message: "أرسل translate:start أولاً",
      });
      return;
    }

    const receivedAt = Date.now();
    if (receivedAt - lastFrameAt < MIN_FRAME_INTERVAL_MS) return;
    lastFrameAt = receivedAt;

    if (!isValidFrame(frame)) {
      socket.emit("translate:error", { message: "إطار غير صالح" });
      return;
    }

    try {
      lastTimestamp = Math.max(frame.timestamp * 1000, lastTimestamp + 1);
      const events = session.pushFrame(frame, lastTimestamp);
      for (const event of events) {
        socket.emit("translate:event", event);
      }
    } catch (err) {
      console.error("Error processing frame:", err);
      socket.emit("translate:error", {
        message: "حدث خطأ أثناء معالجة الفريم",
      });
    }
  });

  socket.on("translate:reset", () => {
    console.log("Resetting session for client:", socket.id);
    session?.reset();
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
    session?.reset();
    session = null;
  });
});

if (isProduction) {
  app.use(express.static(CLIENT_DIST));
  app.get("/{*path}", (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, "index.html"));
  });
}

server
  .listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  })
  .on("error", (err) => {
    console.error("Server failed to start:", err);
  });
