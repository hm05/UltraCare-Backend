import { contactRequestSchema } from "../../schemas/contact";

describe("contactRequestSchema", () => {
  it("passes with all required fields", () => {
    const result = contactRequestSchema.safeParse({
      name: "Dr. Smith",
      email: "smith@example.com",
      message: "I would like to enquire about a referral.",
    });
    expect(result.success).toBe(true);
  });

  it("passes with optional subject included", () => {
    const result = contactRequestSchema.safeParse({
      name: "Dr. Smith",
      email: "smith@example.com",
      subject: "Referral Query",
      message: "I would like to enquire about a referral.",
    });
    expect(result.success).toBe(true);
  });

  it("fails when name is empty", () => {
    const result = contactRequestSchema.safeParse({
      name: "",
      email: "smith@example.com",
      message: "Hello.",
    });
    expect(result.success).toBe(false);
  });

  it("fails with invalid email", () => {
    const result = contactRequestSchema.safeParse({
      name: "Dr. Smith",
      email: "not-an-email",
      message: "Hello.",
    });
    expect(result.success).toBe(false);
  });

  it("fails when message is empty", () => {
    const result = contactRequestSchema.safeParse({
      name: "Dr. Smith",
      email: "smith@example.com",
      message: "",
    });
    expect(result.success).toBe(false);
  });

  it("fails when message exceeds 5000 characters", () => {
    const result = contactRequestSchema.safeParse({
      name: "Dr. Smith",
      email: "smith@example.com",
      message: "a".repeat(5001),
    });
    expect(result.success).toBe(false);
  });

  it("subject is optional — omitting it still passes", () => {
    const result = contactRequestSchema.safeParse({
      name: "Dr. Smith",
      email: "smith@example.com",
      // subject deliberately omitted
      message: "Just checking in.",
    });
    expect(result.success).toBe(true);
  });
});
