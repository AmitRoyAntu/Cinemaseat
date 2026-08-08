import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import pool from './backend/src/config/database.js';

import movieRoutes from './backend/src/routes/movie.routes.js';
import showtimeRoutes from './backend/src/routes/showtime.routes.js';
import seatRoutes from './backend/src/routes/seat.routes.js';
import bookingRoutes from './backend/src/routes/booking.routes.js';
import paymentRoutes from './backend/src/routes/payment.routes.js';
import otpRoutes from './backend/src/routes/otp.routes.js';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;

  app.use(helmet({
    contentSecurityPolicy: false
  }));
  app.use(cors());
  app.use(express.json());

  // Health check endpoints (Independent of DB / Gateway)
  app.get(['/health', '/api/health'], (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Database Health check endpoints
  app.get(['/health/db', '/api/health/db'], async (req, res) => {
    try {
      const result = await pool.query('SELECT NOW()');
      res.status(200).json({
        status: 'ok',
        database: 'connected',
        time: result.rows[0].now
      });
    } catch (error) {
      console.error('Database health check failed:', error);
      res.status(503).json({
        status: 'error',
        database: 'unavailable'
      });
    }
  });

  // Mount backend API routes BEFORE Vite middleware
  app.use('/api/movies', movieRoutes);
  app.use('/api', showtimeRoutes);
  app.use('/api', seatRoutes);
  app.use('/holds', seatRoutes);
  app.use('/api/holds', seatRoutes);
  app.use('/bookings', bookingRoutes);
  app.use('/api', bookingRoutes);
  app.use('/charge', paymentRoutes);
  app.use('/callback', paymentRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api', paymentRoutes);
  app.use('/api/otp', otpRoutes);

  // Vite integration middleware for frontend development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      root: path.resolve(process.cwd(), 'frontend'),
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'frontend', 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[CinemaSeat Engine] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
