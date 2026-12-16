import express from "express";
import cors from "cors";
import "dotenv/config";
import { isIP } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { propertiesRouter } from "./routes/properties.js";
import { experiencesRouter } from "./routes/experiences.js";
import { destinationsRouter } from "./routes/destinations.js";
import { toursRouter } from "./routes/tours.js";
import { bookingsRouter } from "./routes/bookings.js";
import { searchRouter } from "./routes/search.js";
import { inventoryRouter } from "./routes/inventory.js";
import { cartRouter } from "./routes/cart.js";
import { vendorRouter } from "./routes/vendor.js";
import { commoditiesRouter } from "./routes/commodities.js";
import { ordersRouter } from "./routes/orders.js";
import { paymentsRouter } from "./routes/payments.js";
import { adminRouter } from "./routes/admin.js";
import { authRouter } from "./routes/auth.js";
import { reviewsRouter } from "./routes/reviews.js";
import { photographyRouter } from "./routes/photography.js";
import { startLockCleanup } from "./inventory.js";

const app = express();
const serverDirectory = path.dirname(fileURLToPath(import.meta.url));

const configuredClientOrigins = new Set([
  "http://localhost:3000",
  ...(process.env.CLIENT_ORIGIN || "").split(","),
  ...(process.env.CLIENT_ORIGINS || "").split(","),
].map((origin) => origin.trim()).filter(Boolean));
const clientPort = process.env.CLIENT_PORT || "3000";

function isLocalNetworkHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  const family = isIP(host);
  if (family === 4) {
    const [first, second] = host.split(".").map(Number);
    return first === 10 || first === 127 || (first === 192 && second === 168) ||
      (first === 172 && second >= 16 && second <= 31) || (first === 169 && second === 254);
  }
  if (family === 6) {
    return host === "::1" || /^f[cd]/.test(host) || /^fe[89ab]/.test(host);
  }
  return false;
}

app.use(cors({
  origin(origin, callback) {
    if (!origin || configuredClientOrigins.has(origin)) return callback(null, true);
    try {
      const clientOrigin = new URL(origin);
      const allowedLanOrigin = clientOrigin.protocol === "http:" &&
        clientOrigin.port === clientPort &&
        isLocalNetworkHost(clientOrigin.hostname);
      return callback(null, allowedLanOrigin);
    } catch {
      return callback(null, false);
    }
  },
}));
app.use(express.json({
  verify: (req, res, buffer) => {
    req.rawBody = buffer;
  },
}));

// Release any stale locks as the server boots, then every minute.
startLockCleanup();

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/commodities", commoditiesRouter);
app.use("/api/orders", ordersRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/auth", authRouter);
app.use("/api/admin", adminRouter);
app.use("/api/properties", propertiesRouter);
app.use("/api/stays", propertiesRouter);
app.use("/api/experiences", experiencesRouter);
app.use("/api/destinations", destinationsRouter);
app.use("/api/tours", toursRouter);
app.use("/api/reviews", reviewsRouter);
app.use("/api/search", searchRouter);
app.use("/api/locks", inventoryRouter);
app.use("/api/cart", cartRouter);
app.use("/api/vendor", vendorRouter);
app.use("/api/bookings", bookingsRouter);
app.use("/api/photography", photographyRouter);
app.use("/uploads", express.static(path.join(serverDirectory, "../uploads"), {
  fallthrough: true,
  maxAge: "1d",
}));

app.use((req, res) => res.status(404).json({ error: "Not found" }));

const port = process.env.PORT || 4000;
const server = app.listen(port, "0.0.0.0", () => {
  console.log(`Vibrantcalmness API listening on all interfaces at port ${port}`);
});
server.on("error", (error) => {
  console.error(`[api] Could not listen on port ${port}`, error);
  process.exit(1);
});
