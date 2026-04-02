import {
  organizationSetupSchema,
  organizationPricingSchema,
  createStaffSchema,
} from "../../schemas/organization";

describe("organization schemas", () => {
  describe("organizationSetupSchema", () => {
    it("passes with just organizationName", () => {
      const result = organizationSetupSchema.safeParse({
        organizationName: "UltraCare",
      });

      expect(result.success).toBe(true);
    });

    it("fails when organizationName is empty", () => {
      const result = organizationSetupSchema.safeParse({
        organizationName: "",
      });

      expect(result.success).toBe(false);
    });

    it("all other fields are optional", () => {
      const result = organizationSetupSchema.safeParse({
        organizationName: "UltraCare",
      });

      expect(result.success).toBe(true);
    });

    it("nested pricing object is optional", () => {
      const result = organizationSetupSchema.safeParse({
        organizationName: "UltraCare",
      });

      expect(result.success).toBe(true);
    });

    it("fails when pricing contains negative values", () => {
      const result = organizationSetupSchema.safeParse({
        organizationName: "UltraCare",
        pricing: {
          xrayPrice: -10,
        },
      });

      expect(result.success).toBe(false);
    });
  });

  describe("organizationPricingSchema", () => {
    it("passes with all prices as positive numbers", () => {
      const result = organizationPricingSchema.safeParse({
        xrayPrice: 100,
        ctPrice: 200,
        mriPrice: 300,
        sonographyPrice: 150,
        obsSonographyPrice: 180,
        defaultPrice: 120,
      });

      expect(result.success).toBe(true);
    });

    it("fails with negative price", () => {
      const result = organizationPricingSchema.safeParse({
        xrayPrice: -1,
        ctPrice: 200,
        mriPrice: 300,
        sonographyPrice: 150,
        obsSonographyPrice: 180,
      });

      expect(result.success).toBe(false);
    });

    it("defaultPrice is optional", () => {
      const result = organizationPricingSchema.safeParse({
        xrayPrice: 100,
        ctPrice: 200,
        mriPrice: 300,
        sonographyPrice: 150,
        obsSonographyPrice: 180,
      });

      expect(result.success).toBe(true);
    });
  });

  describe("createStaffSchema", () => {
    it("passes with valid username, password, firstName, and lastName", () => {
      const result = createStaffSchema.safeParse({
        username: "user_name123",
        password: "password123",
        firstName: "John",
        lastName: "Doe",
      });

      expect(result.success).toBe(true);
    });

    it("fails with username shorter than 3 chars", () => {
      const result = createStaffSchema.safeParse({
        username: "ab",
        password: "password123",
        firstName: "John",
        lastName: "Doe",
      });

      expect(result.success).toBe(false);
    });

    it("fails with username longer than 30 chars", () => {
      const result = createStaffSchema.safeParse({
        username: "a".repeat(31),
        password: "password123",
        firstName: "John",
        lastName: "Doe",
      });

      expect(result.success).toBe(false);
    });

    it("fails with special chars in username", () => {
      const result = createStaffSchema.safeParse({
        username: "user@name",
        password: "password123",
        firstName: "John",
        lastName: "Doe",
      });

      expect(result.success).toBe(false);
    });

    it("fails with password shorter than 8 chars", () => {
      const result = createStaffSchema.safeParse({
        username: "user_name",
        password: "pass",
        firstName: "John",
        lastName: "Doe",
      });

      expect(result.success).toBe(false);
    });

    it("salary is optional", () => {
      const result = createStaffSchema.safeParse({
        username: "user_name",
        password: "password123",
        firstName: "John",
        lastName: "Doe",
      });

      expect(result.success).toBe(true);
    });

    it("fails when salary is negative", () => {
      const result = createStaffSchema.safeParse({
        username: "user_name",
        password: "password123",
        firstName: "John",
        lastName: "Doe",
        salary: -1,
      });

      expect(result.success).toBe(false);
    });
  });
});
