import dotenv from 'dotenv';
dotenv.config();

export const env = {
  PORT: process.env.PORT || 3000,
  HOLD_TTL_SECONDS: parseInt(process.env.HOLD_TTL_SECONDS || '120', 10),
  GATEWAY_URL: process.env.GATEWAY_URL || 'http://localhost:9000',
  DATABASE_URL: process.env.DATABASE_URL || '',
  NODE_ENV: process.env.NODE_ENV || 'development'
};
