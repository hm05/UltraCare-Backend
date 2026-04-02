import { submitContact } from "../../controllers/contactController";
import * as contactService from "../../services/contactService";

jest.mock("../../db", () => ({
  getSupabaseAdmin: jest.fn(() => ({})),
}));

jest.mock("../../services/contactService", () => ({
  submitContactService: jest.fn(),
}));

describe("contactController", () => {
  beforeEach(() => jest.clearAllMocks());

  it("submitContact returns 201", async () => {
    const ctx: any = {
      env: {},
      req: {
        json: jest.fn().mockResolvedValue({ name: "A", email: "a@example.com", message: "Hello" }),
      },
      json: jest.fn().mockImplementation((data, status) => ({ data, status })),
    };

    (contactService.submitContactService as jest.Mock).mockResolvedValue({
      data: { id: "req-1" },
    });

    const res = await submitContact(ctx);
    expect(res.status).toBe(201);
  });

  it("submitContact returns 400 for invalid payload", async () => {
    const ctx: any = {
      env: {},
      req: {
        json: jest.fn().mockResolvedValue({ name: "", email: "bad", message: "" }),
      },
      json: jest.fn().mockImplementation((data, status) => ({ data, status })),
    };

    const res = await submitContact(ctx);
    expect(res.status).toBe(400);
  });

  it("submitContact returns service error status", async () => {
    const ctx: any = {
      env: {},
      req: {
        json: jest.fn().mockResolvedValue({ name: "A", email: "a@example.com", message: "Hello" }),
      },
      json: jest.fn().mockImplementation((data, status) => ({ data, status })),
    };

    (contactService.submitContactService as jest.Mock).mockResolvedValue({ error: "failed", status: 502 });

    const res = await submitContact(ctx);
    expect(res.status).toBe(502);
  });

  it("submitContact falls back to 500 when service status is missing", async () => {
    const ctx: any = {
      env: {},
      req: {
        json: jest.fn().mockResolvedValue({ name: "A", email: "a@example.com", message: "Hello" }),
      },
      json: jest.fn().mockImplementation((data, status) => ({ data, status })),
    };

    (contactService.submitContactService as jest.Mock).mockResolvedValue({ error: "failed" });

    const res = await submitContact(ctx);
    expect(res.status).toBe(500);
  });

  it("submitContact returns 400 when json parsing fails", async () => {
    const ctx: any = {
      env: {},
      req: {
        json: jest.fn().mockRejectedValue(new Error("boom")),
      },
      json: jest.fn().mockImplementation((data, status) => ({ data, status })),
    };

    const res = await submitContact(ctx);
    expect(res.status).toBe(400);
  });

  it("submitContact returns 500 when service throws", async () => {
    const ctx: any = {
      env: {},
      req: {
        json: jest.fn().mockResolvedValue({ name: "A", email: "a@example.com", message: "Hello" }),
      },
      json: jest.fn().mockImplementation((data, status) => ({ data, status })),
    };

    jest.spyOn(contactService, "submitContactService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await submitContact(ctx);
    expect(res.status).toBe(500);
  });
});
