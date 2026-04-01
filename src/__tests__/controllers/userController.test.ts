import { getProfile, createProfile, profilePicture } from "../../controllers/userController";
import * as userService from "../../services/userService";

jest.mock("../../db", () => ({
  getSupabase: jest.fn(() => ({})),
  getSupabaseAdmin: jest.fn(() => ({})),
}));

jest.mock("../../services/userService", () => ({
  getProfileService: jest.fn(),
  updateProfileService: jest.fn(),
  uploadProfilePictureService: jest.fn(),
}));

const makeCtx = () => ({
  env: {},
  req: {
    json: jest.fn().mockResolvedValue({}),
    parseBody: jest.fn(),
  },
  get: jest.fn().mockReturnValue({ id: "user-1" }),
  json: jest.fn().mockImplementation((data, status) => ({ data, status })),
});

describe("userController", () => {
  beforeEach(() => jest.clearAllMocks());

  it("getProfile returns 200", async () => {
    const ctx = makeCtx() as any;
    (userService.getProfileService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await getProfile(ctx);
    expect(res.status).toBe(200);
  });

  it("getProfile returns service error status", async () => {
    const ctx = makeCtx() as any;
    (userService.getProfileService as jest.Mock).mockResolvedValue({ error: "failed", status: 404 });
    const res = await getProfile(ctx);
    expect(res.status).toBe(404);
  });

  it("getProfile falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    (userService.getProfileService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await getProfile(ctx);
    expect(res.status).toBe(500);
  });

  it("getProfile returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    (userService.getProfileService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await getProfile(ctx);
    expect(res.status).toBe(500);
  });

  it("createProfile returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ firstName: "A" });
    (userService.updateProfileService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await createProfile(ctx);
    expect(res.status).toBe(200);
  });

  it("createProfile returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ firstName: "A" });
    (userService.updateProfileService as jest.Mock).mockResolvedValue({ error: "failed", status: 422 });
    const res = await createProfile(ctx);
    expect(res.status).toBe(422);
  });

  it("createProfile falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ firstName: "A" });
    (userService.updateProfileService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await createProfile(ctx);
    expect(res.status).toBe(500);
  });

  it("createProfile returns 200 when json parsing fails and payload falls back", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    (userService.updateProfileService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await createProfile(ctx);
    expect(res.status).toBe(200);
  });

  it("profilePicture returns 200", async () => {
    const ctx = makeCtx() as any;
    const fakeFile = { name: "x.png", size: 1, type: "image/png" };
    ctx.req.parseBody.mockResolvedValue({ file: fakeFile });
    (userService.uploadProfilePictureService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await profilePicture(ctx);
    expect(res.status).toBe(200);
  });

  it("profilePicture returns service error status", async () => {
    const ctx = makeCtx() as any;
    const fakeFile = { name: "x.png", size: 1, type: "image/png" };
    ctx.req.parseBody.mockResolvedValue({ file: fakeFile });
    (userService.uploadProfilePictureService as jest.Mock).mockResolvedValue({ error: "failed", status: 413 });
    const res = await profilePicture(ctx);
    expect(res.status).toBe(413);
  });

  it("profilePicture falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    const fakeFile = { name: "x.png", size: 1, type: "image/png" };
    ctx.req.parseBody.mockResolvedValue({ file: fakeFile });
    (userService.uploadProfilePictureService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await profilePicture(ctx);
    expect(res.status).toBe(500);
  });

  it("profilePicture returns 400 when file missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.parseBody.mockResolvedValue({});
    const res = await profilePicture(ctx);
    expect(res.status).toBe(400);
  });

  it("profilePicture returns 400 when file is a string", async () => {
    const ctx = makeCtx() as any;
    ctx.req.parseBody.mockResolvedValue({ file: "not-a-file" });
    const res = await profilePicture(ctx);
    expect(res.status).toBe(400);
  });

  it("profilePicture returns 500 when parseBody throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.parseBody.mockRejectedValue(new Error("boom"));
    const res = await profilePicture(ctx);
    expect(res.status).toBe(500);
  });

  it("createProfile returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ firstName: "A" });
    jest.spyOn(userService, "updateProfileService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await createProfile(ctx);
    expect(res.status).toBe(500);
  });
});
