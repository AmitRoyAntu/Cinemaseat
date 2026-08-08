import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// otp.service.js imports `db` (named) from config/database.js.
vi.mock('../../src/config/database.js', () => ({
  default: { query: vi.fn() },
  db: {
    saveOtp: vi.fn(),
    verifyOtp: vi.fn(),
  },
}));

import { otpService } from '../../src/services/otp.service.js';
import { db } from '../../src/config/database.js';

describe('otp.service.sendOtp', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('gateway offline'));
  });

  afterEach(() => {
    delete globalThis.fetch;
  });

  it('persists the OTP via db.saveOtp and returns a ref', async () => {
    db.saveOtp.mockReturnValue();
    const result = await otpService.sendOtp('01700000000');
    expect(db.saveOtp).toHaveBeenCalled();
    expect(result.ref).toMatch(/^otp_/);
    expect(result.codeHint).toMatch(/^\d{6}$/);
  });

  it('reuses the supplied ref when provided', async () => {
    db.saveOtp.mockReturnValue();
    const result = await otpService.sendOtp('01700000000', 'otp_external_1');
    expect(result.ref).toBe('otp_external_1');
  });

  it('still returns success when the gateway is unreachable (offline fallback)', async () => {
    db.saveOtp.mockReturnValue();
    const result = await otpService.sendOtp('01700000000');
    expect(result.ref).toBeTruthy();
  });
});

describe('otp.service.verifyOtp', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false });
  });

  afterEach(() => {
    delete globalThis.fetch;
  });

  it('accepts the locally stored code', async () => {
    db.verifyOtp.mockReturnValue(true);
    const result = await otpService.verifyOtp('otp_1', '111111');
    expect(result.success).toBe(true);
  });

  it('falls back to gateway when local verification fails', async () => {
    db.verifyOtp.mockReturnValue(false);
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
    const result = await otpService.verifyOtp('otp_1', '222222');
    expect(result.success).toBe(true);
  });

  it('accepts the magic test codes 123456 / 1234', async () => {
    db.verifyOtp.mockReturnValue(false);
    const r1 = await otpService.verifyOtp('otp_1', '123456');
    const r2 = await otpService.verifyOtp('otp_1', '1234');
    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
  });

  it('rejects unknown codes', async () => {
    db.verifyOtp.mockReturnValue(false);
    const result = await otpService.verifyOtp('otp_1', '999999');
    expect(result.success).toBe(false);
  });
});
