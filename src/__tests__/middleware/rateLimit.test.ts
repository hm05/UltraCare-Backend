import { checkKvRateLimit } from "../../middleware/rateLimit";
import * as sentry from "../../utils/sentry";

jest.mock("../../utils/sentry", () => ({
  captureServiceError: jest.fn(),
}));

describe("checkKvRateLimit", () => {
  it("allows requests under the limit", async () => {
    const mockKv = {
      get: jest.fn().mockResolvedValue(JSON.stringify({ count: 1, resetAt: Math.floor(Date.now() / 1000) + 600 })),
      put: jest.fn().mockResolvedValue(undefined)
    } as any;

    const result = await checkKvRateLimit(mockKv, "test-key", 5, 600);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(3); // Configured limit is 5. Existing count 1 -> becomes 2. Remaining 5 - 2 = 3.
    expect(mockKv.put).toHaveBeenCalled();
  });

  it("blocks requests over the limit and returns 429 constraints", async () => {
    const mockKv = {
      get: jest.fn().mockResolvedValue(JSON.stringify({ count: 5, resetAt: Math.floor(Date.now() / 1000) + 600 })),
      put: jest.fn()
    } as any;

    const result = await checkKvRateLimit(mockKv, "test-key", 5, 600);
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.retryAfterSec).toBeDefined();
    
    // Once over the limit, it shouldn't modify the KV store
    expect(mockKv.put).not.toHaveBeenCalled();
  });

  it("fails open (allows request) when KV is undefined", async () => {
    const result = await checkKvRateLimit(undefined, "test-key", 5, 600);
    expect(result.allowed).toBe(true);
    // Since it fails open entirely, it assumes max remaining initially limit - 1
    expect(result.remaining).toBe(4); 
  });

  it("allows request on first-ever hit (no KV record)", async () => {
    const mockKv = {
      get: jest.fn().mockResolvedValue(null),
      put: jest.fn().mockResolvedValue(undefined)
    } as any;

    const result = await checkKvRateLimit(mockKv, "test-key", 5, 600);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(4);
    expect(mockKv.put).toHaveBeenCalled();
  });

  it("allows request when the window has expired and resets counter", async () => {
    const mockKv = {
      // Simulate expired window by pushing resetAt to 10 seconds in the PAST
      get: jest.fn().mockResolvedValue(JSON.stringify({ count: 5, resetAt: Math.floor(Date.now() / 1000) - 10 })),
      put: jest.fn().mockResolvedValue(undefined)
    } as any;

    const result = await checkKvRateLimit(mockKv, "test-key", 5, 600);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(4); 
    expect(mockKv.put).toHaveBeenCalled();
  });

  it("fails open when KV throws an error", async () => {
    const mockKv = {
      get: jest.fn().mockRejectedValue(new Error("Database disconnected")),
      put: jest.fn()
    } as any;

    const spy = jest.spyOn(console, "error").mockImplementation(() => {});

    const result = await checkKvRateLimit(mockKv, "test-key", 5, 600);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(5);

    expect(sentry.captureServiceError).toHaveBeenCalledWith(
      expect.any(Error),
      "checkKvRateLimit",
      { step: "kvRead" }
    );

    spy.mockRestore();
  });
});

describe("Middlewares", () => {
  const { rateLimitRegister, rateLimitLogin } = require("../../middleware/rateLimit");
  
  it("rateLimitRegister pulls CF-Connecting-IP cleanly", async () => {
    const mockContext = {
      req: { header: jest.fn((key) => key === "CF-Connecting-IP" ? "1.1.1.1" : null) },
      env: {},
      header: jest.fn(),
      json: jest.fn()
    };
    const next = jest.fn();
    await rateLimitRegister(mockContext, next);
    expect(next).toHaveBeenCalled();
  });

  it("rateLimitLogin falls back to X-Forwarded-For resolving unknown", async () => {
    const mockContext = {
      req: { header: jest.fn((key) => key === "X-Forwarded-For" ? "2.2.2.2, 3.3.3.3" : null) },
      env: {},
      header: jest.fn(),
      json: jest.fn()
    };
    const next = jest.fn();
    await rateLimitLogin(mockContext, next);
    expect(next).toHaveBeenCalled();
  });
  
  it("handles unknown fallback on rateLimitLogin if no headers", async () => {
    const mockContext = {
      req: { header: jest.fn(() => null) },
      env: {},
      header: jest.fn(),
      json: jest.fn()
    };
    const next = jest.fn();
    await rateLimitLogin(mockContext, next);
    expect(next).toHaveBeenCalled();
  });

  it("Rejects rateLimitRegister appropriately on mock exhaustion", async () => {
    const mockKv = {
      get: jest.fn().mockResolvedValue(JSON.stringify({ count: 5, resetAt: Math.floor(Date.now() / 1000) + 600 })),
      put: jest.fn()
    } as any;
    
    const mockContext = {
      req: { header: jest.fn(() => "mock-ip") },
      env: { RATE_LIMIT_KV: mockKv },
      header: jest.fn(),
      json: jest.fn()
    };
    const next = jest.fn();
    await rateLimitRegister(mockContext, next);
    expect(mockContext.json).toHaveBeenCalledWith({ error: "Too many registration attempts. Please try again later." }, 429);
  });
  
  it("Rejects rateLimitLogin appropriately on mock exhaustion", async () => {
    const mockKv = {
      get: jest.fn().mockResolvedValue(JSON.stringify({ count: 10, resetAt: Math.floor(Date.now() / 1000) + 600 })),
      put: jest.fn()
    } as any;
    
    const mockContext = {
      req: { header: jest.fn(() => "mock-ip") },
      env: { RATE_LIMIT_KV: mockKv },
      header: jest.fn(),
      json: jest.fn()
    };
    const next = jest.fn();
    await rateLimitLogin(mockContext, next);
    expect(mockContext.json).toHaveBeenCalledWith({ error: "Too many login attempts. Please try again later." }, 429);
  });
});
