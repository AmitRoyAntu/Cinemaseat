/**
 * Vitest global setup.
 *
 * - Forces NODE_ENV=test so app.js doesn't auto-listen on a port.
 * - Exposes a tiny `vi` import for convenience.
 * - Per-file stubs of the `db` and `pool` modules are injected via
 *   `vi.mock(...)` inside individual test files. This file only sets up
 *   environment defaults shared by every test.
 */
process.env.NODE_ENV = 'test';
process.env.RUN_DIRECT = 'false';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/test';
process.env.GATEWAY_URL = process.env.GATEWAY_URL || 'http://localhost:9999';
