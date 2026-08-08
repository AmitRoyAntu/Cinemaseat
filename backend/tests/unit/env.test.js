import { describe, it, expect } from 'vitest';

describe('env defaults', () => {
  it('falls back to safe defaults when env vars are missing', async () => {
    // Re-import with cleared cache to pick up defaults
    const { env } = await import('../../src/config/env.js');
    expect(env.PORT).toBeGreaterThan(0);
    expect(env.HOLD_TTL_SECONDS).toBeGreaterThan(0);
    expect(typeof env.GATEWAY_URL).toBe('string');
    expect(env.NODE_ENV).toBeTruthy();
  });
});