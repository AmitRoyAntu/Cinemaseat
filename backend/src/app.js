import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import pool from "./config/database.js";

import movieRoutes from "./routes/movie.routes.js";
import showtimeRoutes from "./routes/showtime.routes.js";
import seatRoutes from "./routes/seat.routes.js";
import holdRoutes from "./routes/hold.routes.js";
import bookingRoutes from "./routes/booking.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import paymentCallbackRoutes from "./routes/payment-callback.routes.js";
import otpRoutes from "./routes/otp.routes.js";
import { errorHandler, requestLogger } from "./middleware/index.js";
import { startJobs } from "./jobs/start-jobs.js";

dotenv.config();

const app = express();

app.use(helmet({
  contentSecurityPolicy: false
}));
app.use(cors());
app.use(express.json());
app.use(requestLogger);

// Health check endpoints (Independent of DB / Gateway)
app.get(["/health", "/api/health"], (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get(["/health/db", "/api/health/db"], async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");
    res.status(200).json({
      status: "ok",
      database: "connected",
      time: result.rows[0].now
    });
  } catch (error) {
    console.error("Database health check failed:", error);
    res.status(503).json({
      status: "error",
      database: "unavailable"
    });
  }
});

// Mount modular backend API routes
app.use("/api/movies", movieRoutes);
app.use("/api", showtimeRoutes);
app.use("/api", seatRoutes);
app.use("/", seatRoutes);
app.use("/api", holdRoutes);
app.use("/api", bookingRoutes);
app.use("/", bookingRoutes);
app.use("/api/payments", paymentRoutes);

// Phase 8 — gateway -> backend callback.
// Mounted at /api so the route file owns its full path: POST /api/payments/callback.
app.use("/api", paymentCallbackRoutes);
app.use("/api", paymentRoutes);
app.use("/", paymentRoutes);
app.use("/api", otpRoutes);

// Last-resort error handler — must be registered AFTER all routes
app.use(errorHandler);

// Catch-all for unmatched routes so the response is JSON, not HTML 404
app.use((req, res) => {
  res.status(404).json({ success: false, error: `Route not found: ${req.method} ${req.url}` });
});

const PORT = process.env.PORT || 5001;

if (process.env.NODE_ENV !== 'test' && process.env.RUN_DIRECT !== 'false') {
  app.listen(PORT, () => {
    console.log(`CinemaSeat backend running on port ${PORT}`);
    startJobs();
  });
}

export default app;
