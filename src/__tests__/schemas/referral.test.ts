import {
  createReferralDoctorSchema,
  dateRangeQuerySchema,
  modifiedCollectionExportSchema,
} from "../../schemas/referral";

describe("referral schemas", () => {
  describe("createReferralDoctorSchema", () => {
    it("passes with doctorName, hospitalName, referralPercentage", () => {
      const result = createReferralDoctorSchema.safeParse({
        doctorName: "Dr. Smith",
        hospitalName: "City Hospital",
        referralPercentage: 25,
      });

      expect(result.success).toBe(true);
    });

    it("fails when doctorName is empty", () => {
      const result = createReferralDoctorSchema.safeParse({
        doctorName: "",
        hospitalName: "City Hospital",
        referralPercentage: 25,
      });

      expect(result.success).toBe(false);
    });

    it("fails when referralPercentage is negative", () => {
      const result = createReferralDoctorSchema.safeParse({
        doctorName: "Dr. Smith",
        hospitalName: "City Hospital",
        referralPercentage: -1,
      });

      expect(result.success).toBe(false);
    });

    it("fails when referralPercentage exceeds 100", () => {
      const result = createReferralDoctorSchema.safeParse({
        doctorName: "Dr. Smith",
        hospitalName: "City Hospital",
        referralPercentage: 101,
      });

      expect(result.success).toBe(false);
    });

    it("phone is optional", () => {
      const result = createReferralDoctorSchema.safeParse({
        doctorName: "Dr. Smith",
        hospitalName: "City Hospital",
        referralPercentage: 30,
      });

      expect(result.success).toBe(true);
    });
  });

  describe("dateRangeQuerySchema", () => {
    it("passes with valid YYYY-MM-DD dates", () => {
      const result = dateRangeQuerySchema.safeParse({
        startDate: "2024-01-01",
        endDate: "2024-12-31",
      });

      expect(result.success).toBe(true);
    });

    it("fails with DD-MM-YYYY format", () => {
      const result = dateRangeQuerySchema.safeParse({
        startDate: "01-01-2024",
        endDate: "31-12-2024",
      });

      expect(result.success).toBe(false);
    });

    it("passes when both dates are omitted", () => {
      const result = dateRangeQuerySchema.safeParse({});
      expect(result.success).toBe(true);
    });
  });

  describe("modifiedCollectionExportSchema", () => {
    it("passes with percentage 0-100 and valid format", () => {
      const result = modifiedCollectionExportSchema.safeParse({
        percentage: 50,
        format: "pdf",
      });

      expect(result.success).toBe(true);
    });

    it("fails with percentage > 100", () => {
      const result = modifiedCollectionExportSchema.safeParse({
        percentage: 101,
        format: "xlsx",
      });

      expect(result.success).toBe(false);
    });

    it("fails with invalid format", () => {
      const result = modifiedCollectionExportSchema.safeParse({
        percentage: 50,
        format: "csv",
      });

      expect(result.success).toBe(false);
    });

    it("startDate and endDate are optional", () => {
      const result = modifiedCollectionExportSchema.safeParse({
        percentage: 0,
        format: "md",
      });

      expect(result.success).toBe(true);
    });
  });
});
